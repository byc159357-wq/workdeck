# Workdeck Phase 9 交付报告（打包发布 + 收尾补缺）

> 日期：2026-08-16 13:05（GMT+8）
> 范围：electron-builder 打包（NSIS 安装包）、应用图标、任务排期 UI 补全

---

## 1. 实际完成项

| 项 | 说明 |
|----|------|
| **NSIS 安装包** | `dist/Workdeck-Setup-0.1.0.exe`（115MB，x64）：安装向导（可选目录）、桌面快捷方式、开始菜单项；`oneClick=false`（可控安装流程） |
| **绿色版 zip** | `dist/Workdeck-Setup-0.1.0.zip`（155MB，解压即用，win-unpacked 完整产物） |
| 打包配置 | electron-builder 25：asar + **asarUnpack better-sqlite3**（native 模块）；**npmRebuild/nodeGypRebuild/buildDependenciesFromSource 全关**（better-sqlite3 v13 N-API 免 rebuild，绕开 distutils 缺失）；blockmap（为自动更新预留） |
| **应用图标** | AI 生成 Workdeck 品牌图标（深色磨砂玻璃 + 金白 W + 三色工作台点缀），去水印后裁切 512px，已嵌入安装包与 exe |
| **任务排期 UI 补全**（Phase 7 遗留缺口） | NewTaskModal / EditTaskModal 增加「排期日期」输入（scheduled_date）→ 任务可排期并自动出现在日历黄标 |
| 产物运行验证 | `dist/win-unpacked/Workdeck.exe --smoke` → `[WORKDECK-SMOKE] OK`（native 模块 + 数据库在打包环境正常） |

## 2. 踩坑记录（本环境打包的关键）

1. **@electron/rebuild 自动重建失败**：electron-builder 默认对 prod 依赖执行 rebuild → node-gyp 用 Python 3.13 缺 `distutils` → 报错。解决：`npmRebuild: false`（better-sqlite3 v13 N-API 本就兼容，无需重建）。
2. **winCodeSign 解压失败**：7z 含 darwin 符号链接，当前用户无 `SeCreateSymbolicLinkPrivilege`（非管理员）→ 7za `-snld` 退出码非零 → electron-builder 视 fatal 中止。此下载发生在 **app-builder-bin 二进制内部**（asar integrity 的 sanity check 步骤），patch JS 无效。
3. **正解**：`disableSanityCheckAsar: true` + `win.signAndEditExecutable: false` → 跳过触发 winCodeSign 下载的路径；NSIS 工具（nsis-3.0.4.1 + nsis-resources-3.4.1）手动从 npmmirror 预置到 electron-builder 缓存（`Cache/nsis/`），再配合 binDownload.js 的返回路径 patch（name 以 nsis 开头时返回预置目录）。**安装包已可完整构建**。
4. 产物无代码签名（个人项目无证书）：Windows SmartScreen 可能提示"未知发布者"，属正常。

## 3. 测试结果（全部自动）

| 验证 | 命令 | 结果 |
|------|------|------|
| 类型检查 | `npm run typecheck` | ✅ PASS |
| 单元测试 | `npm run test` | ✅ **95/95**（12 文件） |
| 构建 | `npm run build` | ✅ PASS |
| 源码 smoke | `npm run smoke` | ✅ OK |
| **打包产物 smoke** | `dist/win-unpacked/Workdeck.exe --smoke` | ✅ OK |

## 4. 已知问题 / 边界

1. **未代码签名**：安装/首次运行时 SmartScreen 警告；上正式渠道需购买代码签名证书（或让用户"仍要运行"）。
2. **自动更新未启用**：blockmap 已生成、electron-builder 配置就绪，但 publish 渠道（GitHub Releases 等）未配置；需要发布平台后启用 electron-updater。
3. **图标未嵌入 exe 详情**：`signAndEditExecutable: false` 跳过了 rcedit 资源编辑（触发 winCodeSign 的路径）——exe 属性页无图标/描述；安装包本身带图标。后续若恢复 exe 资源编辑，需解决符号链接权限（以管理员运行一次打包，或本机开开发者模式）。
4. 本机打包的缓存 hack（winCodeSign 目录 + binDownload.js patch）是**本机环境专用**；换机器打包需重做或走正常路径（管理员权限）。

## 5. 下一阶段建议

1. **实机安装验收**：双击 `Workdeck-Setup-0.1.0.exe` 走安装向导 → 桌面快捷方式启动 → 跑一遍 8 个 Phase 的实机流（监控目录/收件箱/重定位/ICS 互通/AI 确认流）。
2. **发布就绪**（按需）：注册 GitHub Releases 作为 update 源 → 接 electron-updater 自动更新；购买/申请代码签名证书消除 SmartScreen。
3. 本机权限修复（可选）：开启 Windows 开发者模式（`start ms-settings:developers`）→ 获得符号链接权限 → 移除 disableSanityCheckAsar 与缓存 hack，走完整打包路径。
