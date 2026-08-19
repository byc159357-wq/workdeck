# Workdeck 数据库设计文档（Phase 0）

> 版本：0.1（Phase 0 评审稿）
> 引擎：SQLite（better-sqlite3，WAL）
> 原则：数据库只存元数据、任务、关系、设置。**永不存储用户原始文件内容。**

### Source of Truth 声明（整个数据模型的地基）

- **真实本地文件是唯一 Source of Truth**：`.md` 是真实文件，图片 / PSD / PDF 是真实文件；数据库里的对应记录只是引用与缓存。
- 数据库中的 `notes.title`、`outline_json`、front matter 缓存等：任何时刻都可以从真实文件重建，与文件不一致时**以文件为准**。
- **禁止把 Markdown 正文存进数据库**，禁止「导出时才生成 .md」的数据库软件模式。
- 数据库丢失的后果边界：文件全部完好，仅丢失索引、任务、关联与设置；通过重建索引 + 导入备份可恢复绝大部分。
- 推论：所有缓存字段（title / outline / tags 等）允许丢失与重建，不允许成为唯一数据源。

---

## 1. 实体总览

```
Project(项目) ──┬──< Task(任务)
               ├──< Note(笔记，指向真实 .md 文件)
               ├──< CalendarEvent(日历事件)
               ├──< ProjectFile(项目-文件关联，多对多)
               └──< WorkspaceSession(专注会话)

FileIndex(文件索引) ──< ProjectFile ──> Project
                │
                ├──< FileTag(文件-标签)
                └──< SmartCollection(查询规则，不落文件)

Tag(标签) ──< FileTag ──> FileIndex

Note ──< NoteLink(反向链接，笔记间引用)

WatchedFolder(监控目录)
AuditLog(操作审计)
Setting(键值设置)
```

### ER 图（mermaid）

```mermaid
erDiagram
    PROJECT ||--o{ TASK : contains
    PROJECT ||--o{ NOTE : owns
    PROJECT ||--o{ CALENDAR_EVENT : schedules
    PROJECT ||--o{ PROJECT_FILE : references
    PROJECT ||--o{ WORKSPACE_SESSION : tracks
    FILE_INDEX ||--o{ PROJECT_FILE : linked_by
    PROJECT_FILE }o--|| PROJECT : references
    FILE_INDEX ||--o{ FILE_TAG : tagged
    TAG ||--o{ FILE_TAG : used_by
    FILE_INDEX ||--o{ NOTE : backs
    NOTE ||--o{ NOTE_LINK : source
    NOTE ||--o{ NOTE_LINK : target
    TASK ||--o{ TASK_FILE : attaches
    FILE_INDEX ||--o{ TASK_FILE : attached_by
    WATCHED_FOLDER ||--o{ FILE_INDEX : scans
    SETTING ||--o{ WATCHED_FOLDER : configures
```

---

## 2. 表结构（DDL 草案）

### 2.1 `projects`

```sql
CREATE TABLE projects (
  id            TEXT PRIMARY KEY,            -- UUID v4
  name          TEXT NOT NULL,
  description   TEXT DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active','paused','archived','completed')),
  color         TEXT DEFAULT '#7C6FF0',      -- 项目标记色（设计 token 子集）
  deadline      TEXT,                        -- ISO 8601 date（YYYY-MM-DD）
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
  archived_at   TEXT
);

CREATE INDEX idx_projects_status ON projects(status);
CREATE INDEX idx_projects_updated ON projects(updated_at DESC);
```

删除语义：**软删除**。删除 = `status='archived'`，保留数据。物理清理只在「清空回收站」显式操作后执行，且**绝不触碰文件系统**。

### 2.2 `tasks`

```sql
CREATE TABLE tasks (
  id            TEXT PRIMARY KEY,
  project_id    TEXT REFERENCES projects(id) ON DELETE SET NULL,
  title         TEXT NOT NULL,
  description   TEXT DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'todo'
                CHECK (status IN ('todo','doing','done')),
  priority      TEXT NOT NULL DEFAULT 'medium'
                CHECK (priority IN ('low','medium','high')),
  due_date      TEXT,                        -- 截止（date）
  scheduled_date TEXT,                       -- 排期（datetime，日历用）
  completed_at  TEXT,
  sort_order    INTEGER DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_tasks_project ON tasks(project_id);
CREATE INDEX idx_tasks_due ON tasks(due_date);
CREATE INDEX idx_tasks_status ON tasks(status);
CREATE INDEX idx_tasks_scheduled ON tasks(scheduled_date);
```

**逾期判定**（运行时计算，不落库）：`status != 'done' AND due_date < today`。

### 2.3 `files`（文件索引）

```sql
CREATE TABLE files (
  id            TEXT PRIMARY KEY,
  path          TEXT NOT NULL UNIQUE,        -- 规范化绝对路径
  name          TEXT NOT NULL,               -- 含扩展名
  ext           TEXT NOT NULL DEFAULT '',    -- 小写，不含点
  type          TEXT NOT NULL DEFAULT 'other'
                CHECK (type IN ('image','design','document','video',
                                'markdown','archive','screenshot',
                                'ai','audio','other')),
  size          INTEGER DEFAULT 0,
  mtime         INTEGER NOT NULL,            -- epoch ms
  status        TEXT NOT NULL DEFAULT 'available'
                CHECK (status IN ('available','missing')),
  file_identity TEXT,                        -- 惰性标识：识别改名/移动（见 4.3）
  previous_path TEXT,                        -- 重定位历史：原路径（relocated 过程记录）
  relocation_candidate_path TEXT,            -- missing 时检测到的候选新路径（待用户确认）
  relocated_at  TEXT,                        -- 最近一次重定位时间
  hash          TEXT,                        -- 可选，lazy 计算，默认关闭（见 4.3）
  first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at  TEXT NOT NULL DEFAULT (datetime('now')),
  tags_json     TEXT DEFAULT '[]'            -- 便捷冗余；权威在 file_tags
);

CREATE INDEX idx_files_path ON files(path);
CREATE INDEX idx_files_type ON files(type);
CREATE INDEX idx_files_mtime ON files(mtime DESC);
CREATE INDEX idx_files_status ON files(status);
```

**path 唯一约束**：同一物理文件只有一条索引。大小写规范化在应用层完成（`path-utils.ts`），Windows 下统一首字符大小写与分隔符。

### 2.4 关联表

```sql
-- 文件 ⇄ 项目（多对多；一个文件可属于多个项目）
CREATE TABLE project_files (
  project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  file_id     TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  added_at    TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (project_id, file_id)
);
CREATE INDEX idx_project_files_file ON project_files(file_id);

-- 任务 ⇄ 文件（多对多）
CREATE TABLE task_files (
  task_id  TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  file_id  TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, file_id)
);
CREATE INDEX idx_task_files_file ON task_files(file_id);

-- 标签
CREATE TABLE tags (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);
CREATE TABLE file_tags (
  file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  tag_id  TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (file_id, tag_id)
);
CREATE INDEX idx_file_tags_tag ON file_tags(tag_id);
```

**级联语义**：删除项目只删关联（`project_files` CASCADE），**文件索引与物理文件均不受影响**。删除文件索引（仅用户显式「移除索引」）不触碰物理文件。

### 2.5 `notes`（Markdown 引用）

```sql
CREATE TABLE notes (
  id          TEXT PRIMARY KEY,
  path        TEXT NOT NULL UNIQUE,          -- 真实 .md 文件绝对路径
  title       TEXT,                          -- 取自 front matter title 或首行 H1
  project_id  TEXT REFERENCES projects(id) ON DELETE SET NULL,
  content_hash TEXT,                         -- 内容指纹，用于检测外部编辑
  outline_json TEXT DEFAULT '[]',            -- 标题树缓存
  tags_json   TEXT DEFAULT '[]',
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 反向链接（Wiki 链接 [[note]] 解析结果）
CREATE TABLE note_links (
  source_note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  target_note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  PRIMARY KEY (source_note_id, target_note_id)
);
CREATE INDEX idx_note_links_target ON note_links(target_note_id);
```

**权威性**：`.md` 文件本体是真相源。数据库中的 title / outline / front matter 只是缓存；打开时读取真实文件，外部修改（VS Code 编辑）后内容 hash 变化即刷新缓存。

### 2.6 `calendar_events`

```sql
CREATE TABLE calendar_events (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT DEFAULT '',
  start_at    TEXT NOT NULL,                 -- ISO 8601 datetime
  end_at      TEXT NOT NULL,                 -- ISO 8601 datetime
  all_day     INTEGER DEFAULT 0,
  project_id  TEXT REFERENCES projects(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_events_range ON calendar_events(start_at, end_at);
CREATE INDEX idx_events_project ON calendar_events(project_id);
```

### 2.7 `smart_collections`

```sql
CREATE TABLE smart_collections (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  rules_json TEXT NOT NULL,                  -- 规则 AST，见下
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

规则 JSON 示例：

```json
{
  "match": "all",
  "rules": [
    { "field": "ext",      "op": "=",      "value": "psd" },
    { "field": "mtime",    "op": ">",      "value": "now-7d" }
  ]
}
```

支持字段：`ext` / `type` / `path`（contains）/ `name`（contains）/ `mtime` / `size` / `tags`（has）。**查询时实时执行，永不移动文件。**

### 2.8 `watched_folders`

```sql
CREATE TABLE watched_folders (
  id         TEXT PRIMARY KEY,
  path       TEXT NOT NULL UNIQUE,
  kind       TEXT DEFAULT 'custom'
             CHECK (kind IN ('desktop','downloads','screenshots','custom')),
  enabled    INTEGER DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### 2.9 `workspace_sessions`（专注模式）

```sql
CREATE TABLE workspace_sessions (
  id         TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  started_at TEXT NOT NULL,
  ended_at   TEXT
);
```

### 2.10 `settings` / `audit_log`

```sql
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL                        -- JSON 序列化
);

CREATE TABLE audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ts         TEXT NOT NULL DEFAULT (datetime('now')),
  action     TEXT NOT NULL,                  -- file.move / project.delete / ...
  detail     TEXT                            -- JSON：源路径、目标、文件数
);
```

**审计**：所有 W 级写操作（移动/删除/批量）落 audit_log，这是防误操作的最后兜底。

---

## 3. 关系与一致性规则

### 3.0 删除语义（架构级规则，不是 UI 提示）

四种删除操作，边界钉死：

| 操作 | 删除什么 | 不删除什么 |
|------|---------|-----------|
| Delete Project | Project metadata、ProjectTask 关联、ProjectFile 关联、ProjectNote 关联、ProjectEvent 关联 | 真实文件、FileReference、物理目录 |
| Remove File from Project | 仅 project_files 关联行 | FileReference 本身、物理文件 |
| Delete FileReference | 仅 Workdeck 索引（files 行 + 其关联） | 磁盘文件（默认）；物理文件删除是独立操作 |
| Delete physical file | 磁盘文件 | 走 Windows 回收站（Recycle Bin），且必须明确确认 |

- 「Delete physical file」是唯一触碰磁盘的操作，必须：二次确认弹窗 + 移入回收站（不用永久删除）+ 写 audit_log。
- 任何自动化（含 AI）不得触发物理文件删除（见 architecture.md ADR-006）。
- 以上规则在服务层强制（fs-service.ts），UI 只是入口；绕过 UI 的调用同样受约束。

### 3.1 关系与级联表

| 关系 | 类型 | 删除语义 |
|------|------|---------|
| Project → Task | 1:N | 删项目：任务 project_id 置 NULL（保留任务，可归入 Inbox） |
| Project → Note | 1:N | 删项目：notes.project_id 置 NULL |
| Project → File | M:N | 删项目：只删 project_files 关联 |
| Project → Event | 1:N | 删项目：event.project_id 置 NULL |
| Task → File | M:N | 删任务：级联删 task_files |
| File → Project | M:N | 删文件索引：级联删关联，物理文件不动 |
| Note → Note | M:N | 反向链接，删笔记级联清 links |

**事务边界**：涉及多表写入（创建项目+任务+关联文件）用单事务；索引批量更新按 500 条一批提交，防长事务。

---

## 4. 文件路径稳定性与失效处理

### 4.1 规范化

```
path-utils.normalize(path):
  - 统一使用反斜杠或统一正斜杠（选一种，落地为 Windows 原生风格）
  - drive letter 首字母大写
  - 去除尾部分隔符与 '.'/'..' 冗余
  - 大小写不敏感比较（Windows）：比较时统一 lower()
```

### 4.2 生命周期

**永久状态只有两个：`available` 与 `missing`。`relocated` 不是长期状态，而是重定位过程 / 历史信息（记录于 previous_path / relocated_at）。**

```
文件状态机：
  available ⇄ missing（永久两态）

重定位过程（不改变长期状态语义）：
  missing + 身份识别命中候选 → 显示「检测到文件被移动」+ 候选路径
  → 用户确认 → 更新 path、填 previous_path / relocated_at → available
```

- 打开 / 增量扫描时 `fs.existsSync` 失败 → `status='missing'`，UI 红色标记。
- Missing 文件仍保留索引与关联（Project / Task / Tag 全保留），等待重定位或手动移除。
- 重定位：识别命中候选（relocation_candidate_path）→ 用户确认 → 更新 path → available；原路径写入 previous_path，relocated_at 记时间。关联关系原样保留。

### 4.3 fileIdentity（改名 / 移动识别，惰性）

- 目标：文件被改名或移动时，识别「它还是同一个文件」，而不是简单标记 Missing 后丢失关联。
- 机制：`file_identity` 字段存轻量指纹（文件名根 + size + mtime 组合，或小文件 hash）。
- **惰性原则（硬约束）**：
  - **禁止启动或首次扫描时对所有大型文件执行完整 hash**。启动 / 首扫只记录 name + size + mtime，不计算内容 hash。
  - 身份识别（更昂贵的操作）只在文件变 missing、且需要重定位时才执行。
  - 文件 < 8MB 可快速 xxhash；大文件（视频 / 超大 PSD）用 name + size + mtime 组合判断，永不强制 hash。
- 流程：文件 missing → 扫描监控目录找候选（size 相同或名字相似）→ 计算轻量指纹比对 → 命中则写入 `relocation_candidate_path`，UI 提示「检测到文件被移动」→ 用户确认重定位 → 更新引用。
- 与 hash 的关系：`hash` 字段默认 NULL，仅重定位识别时按需填充；不追求内容级去重。

---

## 5. 导出格式

### 5.1 Project 导出（JSON）

```json
{
  "format": "workdeck-project",
  "version": 1,
  "exported_at": "2026-08-15T22:00:00+08:00",
  "project": {
    "id": "p_abc",
    "name": "Brand Refresh",
    "description": "...",
    "status": "active",
    "deadline": "2026-09-01"
  },
  "tasks": [
    { "title": "导出 Logo", "status": "todo",
      "priority": "high", "due_date": "2026-08-20" }
  ],
  "files": [
    { "path": "C:\\Users\\me\\Desktop\\logo-final.ai",
      "relation": "reference" }
  ],
  "notes": [
    { "path": "D:\\projects\\brand\\overview.md" }
  ],
  "events": [
    { "title": "评审会", "start_at": "...", "end_at": "..." }
  ]
}
```

### 5.2 Project 导出（Markdown）

```markdown
# Brand Refresh

> 状态：active | 截止：2026-09-01

## 任务
- [ ] 导出 Logo（高优先级，2026-08-20）
- [x] 收集参考图

## 文件
- [logo-final.ai](C:\Users\me\Desktop\logo-final.ai)
- [overview.md](D:\projects\brand\overview.md)

## 日历
- 2026-08-18 14:00 评审会
```

### 5.3 全量备份

- Settings 一键导出：`VACUUM INTO 'workdeck-backup-YYYYMMDD.db'`（在线一致快照）。
- 恢复：选择备份文件 → 先自动备份当前库 → 替换 → 重启加载。
- 附带导出 `settings.json`（与 db 同目录）。

---

## 6. 迁移机制

```ts
// src/main/services/db.ts
const MIGRATIONS: Array<{ version: number; up: (db: Database) => void }> = [
  { version: 1, up: (db) => { /* 初始 schema */ } },
  // 后续每个 Phase 追加，禁止修改已发布条目
];

function migrate(db: Database) {
  const current = db.pragma('user_version', { simple: true });
  for (const m of MIGRATIONS) {
    if (m.version > current) {
      db.transaction(() => { m.up(db); db.pragma(`user_version = ${m.version}`); })();
    }
  }
}
```

规则：已发布的迁移条目只增不改；破坏性变更先复制数据到新表再替换。

---

## 7. Settings 键约定

| key | 类型 | 说明 |
|-----|------|------|
| `app.windowBounds` | JSON | 窗口位置/大小 |
| `app.theme` | string | dark / light / system |
| `app.accentColor` | string | 主题色 |
| `app.wallpaper` | string | 壁纸路径（默认内置） |
| `inbox.enabled` | boolean | 是否启用 Desktop Inbox |
| `inbox.autoIndex` | boolean | 是否自动索引新文件 |
| `ai.provider` | string | openai-compatible |
| `ai.baseUrl` | string | API 地址 |
| `ai.apiKey` | string | 存储于系统凭据（safeStorage），不入库明文 |
| `ai.defaultScope` | string | document / project / workspace（默认 project） |
| `index.excludes` | JSON | 排除目录列表 |
| `library.view` | string | grid / list |
| `library.sort` | string | 默认排序 |

**安全**：API Key 使用 Electron `safeStorage`（Windows DPAPI 加密）落盘，settings 表只存引用句柄，不存明文。

---

## 8. 待确认

1. 任务删除语义：直接删 vs 进「已完成/已归档」区（推荐后者，与软删除一致）。
2. 文件哈希：默认不启用（节省扫描时间），是否需要「启用内容级变更检测」开关。
3. 备份保留份数：默认保留最近 5 份自动备份，是否调整。
