import { app, dialog, ipcMain, shell, type BrowserWindow } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import type { Db } from '../services/db'
import { ProjectService, type ProjectPatch } from '../services/project.service'
import { FileReferenceService } from '../services/file-reference.service'
import { SettingsService, type SettingsMap } from '../services/settings.service'
import { TaskService, type TaskInput, type TaskPatch } from '../services/task.service'
import { NoteService } from '../services/note.service'
import { SearchService } from '../services/search.service'
import { CalendarService, type EventInput } from '../services/calendar.service'
import { generateIcs, parseIcs } from '../services/ics'
import { parseIntent } from '../services/ai.service'
import { AiConfigService, type AiProviderKind } from '../services/ai-config.service'
import { OpenAiCompatClient } from '../services/ai-provider'
import { HomeLayoutService } from '../services/home-layout.service'
import { buildLocalSummary, buildPromptContext, type ProjectContextInput } from '../services/ai-summary'
import {
  buildChatSystem,
  buildChatMessages,
  LLM_REQUIRED_HINT,
  type ChatMsg
} from '../services/ai-chat'

interface AiConfigSaveInput {
  provider: AiProviderKind
  baseUrl: string
  model: string
  apiKey?: string | null
}
import { FileIndexService } from '../services/file-index.service'
import { LibraryService, type LibraryQuery } from '../services/library.service'
import { InboxService } from '../services/inbox.service'
import {
  AuditLogService,
  FsMutationService,
  WatchedFolderService
} from '../services/fs-mutation.service'
import { getThumbnailDataUrl } from '../services/thumbnails'
import { UpdateService, type UpdateStatus } from '../services/update.service'
import { IPC, EVENTS } from './channels'

export interface IpcServices {
  indexer: FileIndexService
  watchedFolders: WatchedFolderService
  search: SearchService
  updater: UpdateService
  notifyFilesChanged: () => void
}

export function registerIpc(
  db: Db,
  opts: { getWindow: () => BrowserWindow | null }
): IpcServices {
  const projects = new ProjectService(db)
  const files = new FileReferenceService(db, {
    open: (filePath) => {
      void shell.openPath(filePath)
    },
    reveal: (filePath) => {
      shell.showItemInFolder(filePath)
    }
  })
  const settings = new SettingsService(db)
  const indexer = new FileIndexService(db)
  const library = new LibraryService(db)
  const inbox = new InboxService(db)
  const audit = new AuditLogService(db)
  const tasks = new TaskService(db)
  const notes = new NoteService(db, audit)
  const search = new SearchService(db)
  const calendar = new CalendarService(db)
  const updater = new UpdateService(opts.getWindow)
  updater.init()
  const aiConfig = new AiConfigService(db)
  const homeLayout = new HomeLayoutService(db)
  const watchedFolders = new WatchedFolderService(db)
  const fsMutation = new FsMutationService(db, audit)

  const notifyFilesChanged = () => opts.getWindow()?.webContents.send(EVENTS.FILE_CHANGED)

  // ---------- Projects ----------
  ipcMain.handle(IPC.PROJECT_LIST, () => projects.list())
  ipcMain.handle(IPC.PROJECT_CREATE, (_e, input: { name: string }) => projects.create(input))
  ipcMain.handle(IPC.PROJECT_UPDATE, (_e, payload: { id: string; patch: ProjectPatch }) =>
    projects.update(payload.id, payload.patch)
  )
  ipcMain.handle(IPC.PROJECT_ARCHIVE, (_e, payload: { id: string }) => projects.archive(payload.id))

  // ---------- File references ----------
  ipcMain.handle(IPC.FILE_LIST_BY_PROJECT, (_e, payload: { projectId: string }) =>
    files.listByProject(payload.projectId)
  )
  ipcMain.handle(IPC.FILE_REFRESH_PROJECT, (_e, payload: { projectId: string }) =>
    files.refreshProjectFiles(payload.projectId)
  )
  ipcMain.handle(IPC.FILE_ADD_REFERENCE, (_e, payload: { projectId: string; filePath: string }) =>
    files.addReference(payload.projectId, payload.filePath)
  )
  ipcMain.handle(IPC.FILE_REMOVE_FROM_PROJECT, (_e, payload: { projectId: string; fileId: string }) =>
    files.removeFromProject(payload.projectId, payload.fileId)
  )
  ipcMain.handle(IPC.FILE_RELOCATE, (_e, payload: { fileId: string; newPath: string }) =>
    files.relocate(payload.fileId, payload.newPath)
  )
  ipcMain.handle(IPC.FILE_UPDATE_TAGS, (_e, payload: { fileId: string; tags: string[] }) =>
    files.updateTags(payload.fileId, payload.tags)
  )
  ipcMain.handle(
    IPC.FILE_MOVE_TO_PROJECT,
    (_e, payload: { fileId: string; targetFolder: string }) => {
      const file = files.get(payload.fileId)
      if (!file) throw new Error(`文件引用不存在：${payload.fileId}`)
      return fsMutation.moveToProjectFolder(file, payload.targetFolder)
    }
  )
  ipcMain.handle(IPC.FILE_THUMBNAIL, (_e, payload: { fileId: string; size?: number }) => {
    const file = files.get(payload.fileId)
    if (!file) return null
    return getThumbnailDataUrl(file.path, payload.size ?? 96)
  })
  ipcMain.handle(IPC.FILE_PICK_AND_ADD, async (_e, payload: { projectId: string }) => {
    const win = opts.getWindow()
    if (!win) return null
    const result = await dialog.showOpenDialog(win, {
      title: '选择要加入项目的文件',
      properties: ['openFile']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return files.addReference(payload.projectId, result.filePaths[0])
  })
  ipcMain.handle(IPC.FILE_OPEN, (_e, payload: { fileId: string }) => files.open(payload.fileId))
  ipcMain.handle(IPC.FILE_OPEN_PATH, (_e, payload: { path: string }) =>
    shell.openPath(payload.path)
  )
  ipcMain.handle(IPC.FILE_REVEAL, (_e, payload: { fileId: string }) => files.reveal(payload.fileId))
  ipcMain.handle(IPC.FILE_PICK_FILE, async () => {
    const win = opts.getWindow()
    if (!win) return null
    const result = await dialog.showOpenDialog(win, {
      title: '选择文件',
      properties: ['openFile']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })
  ipcMain.handle(IPC.FILE_PICK_FOLDER, async () => {
    const win = opts.getWindow()
    if (!win) return null
    const result = await dialog.showOpenDialog(win, {
      title: '选择文件夹',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  // ---------- Library ----------
  ipcMain.handle(IPC.LIBRARY_LIST, (_e, q: LibraryQuery) => library.list(q))
  ipcMain.handle(IPC.LIBRARY_COUNT, () => library.count())

  // ---------- Tasks ----------
  ipcMain.handle(IPC.TASK_LIST_BY_PROJECT, (_e, payload: { projectId: string }) =>
    tasks.listWithFiles(payload.projectId)
  )
  ipcMain.handle(IPC.TASK_LIST_TODAY, () => tasks.listForToday())
  ipcMain.handle(IPC.TASK_CREATE, (_e, input: TaskInput) => tasks.create(input))
  ipcMain.handle(IPC.TASK_UPDATE, (_e, payload: { id: string; patch: TaskPatch }) =>
    tasks.update(payload.id, payload.patch)
  )
  ipcMain.handle(IPC.TASK_COMPLETE, (_e, payload: { id: string }) => tasks.complete(payload.id))
  ipcMain.handle(IPC.TASK_REOPEN, (_e, payload: { id: string }) => tasks.reopen(payload.id))
  ipcMain.handle(IPC.TASK_REMOVE, (_e, payload: { id: string }) => tasks.remove(payload.id))
  ipcMain.handle(IPC.TASK_ADD_FILE, (_e, payload: { taskId: string; fileId: string }) =>
    tasks.addFile(payload.taskId, payload.fileId)
  )
  ipcMain.handle(IPC.TASK_REMOVE_FILE, (_e, payload: { taskId: string; fileId: string }) =>
    tasks.removeFile(payload.taskId, payload.fileId)
  )

  // ---------- Notes ----------
  ipcMain.handle(IPC.NOTE_LIST_BY_PROJECT, (_e, payload: { projectId: string }) =>
    notes.listByProject(payload.projectId)
  )
  ipcMain.handle(IPC.NOTE_ADD, (_e, payload: { path: string; projectId?: string | null }) =>
    notes.add(payload.path, payload.projectId)
  )
  ipcMain.handle(IPC.NOTE_CREATE, async (_e, payload: { projectId?: string | null }) => {
    const win = opts.getWindow()
    if (!win) return null
    const result = await dialog.showSaveDialog(win, {
      title: '新建 Markdown 笔记',
      defaultPath: 'note.md',
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    })
    if (result.canceled || !result.filePath) return null
    writeFileSync(result.filePath, '# 新笔记\n\n', 'utf-8')
    return notes.add(result.filePath, payload.projectId)
  })
  ipcMain.handle(IPC.NOTE_GET, (_e, payload: { id: string }) => notes.getWithContent(payload.id))
  ipcMain.handle(IPC.NOTE_SAVE, (_e, payload: { id: string; content: string }) =>
    notes.save(payload.id, payload.content)
  )
  ipcMain.handle(IPC.NOTE_REMOVE, (_e, payload: { id: string }) => notes.remove(payload.id))
  ipcMain.handle(IPC.NOTE_BACKLINKS, (_e, payload: { id: string }) => notes.backlinks(payload.id))

  // ---------- Search ----------
  ipcMain.handle(IPC.SEARCH_QUERY, (_e, payload: { query: string }) =>
    search.search(payload.query)
  )
  ipcMain.handle(IPC.SEARCH_SYNC, () => search.sync())

  // ---------- Calendar ----------
  ipcMain.handle(IPC.EVENT_LIST_RANGE, (_e, payload: { from: string; to: string }) => ({
    events: calendar.listRange(payload.from, payload.to),
    scheduledTasks: calendar.listScheduledTasks(payload.from, payload.to)
  }))
  ipcMain.handle(IPC.EVENT_CREATE, (_e, input: EventInput) => calendar.create(input))
  ipcMain.handle(IPC.EVENT_UPDATE, (_e, payload: { id: string; patch: unknown }) =>
    calendar.update(payload.id, payload.patch as never)
  )
  ipcMain.handle(IPC.EVENT_REMOVE, (_e, payload: { id: string }) => calendar.remove(payload.id))
  ipcMain.handle(IPC.EVENT_EXPORT_ICS, async () => {
    const win = opts.getWindow()
    if (!win) return null
    const result = await dialog.showSaveDialog(win, {
      title: '导出日历',
      defaultPath: 'workdeck-calendar.ics',
      filters: [{ name: 'iCalendar', extensions: ['ics'] }]
    })
    if (result.canceled || !result.filePath) return null
    const events = calendar.listRange('1970-01-01T00:00:00', '2999-12-31T23:59:59').map((e) => ({
      uid: e.id,
      summary: e.title,
      description: e.description || undefined,
      startAt: e.start_at,
      endAt: e.end_at,
      allDay: e.all_day === 1
    }))
    writeFileSync(result.filePath, generateIcs(events), 'utf-8')
    audit.record('calendar.export', { path: result.filePath, count: events.length })
    return result.filePath
  })
  ipcMain.handle(IPC.EVENT_IMPORT_ICS, async () => {
    const win = opts.getWindow()
    if (!win) return null
    const result = await dialog.showOpenDialog(win, {
      title: '导入日历',
      properties: ['openFile'],
      filters: [{ name: 'iCalendar', extensions: ['ics'] }]
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const content = readFileSync(result.filePaths[0], 'utf-8')
    const parsed = parseIcs(content)
    let imported = 0
    for (const e of parsed) {
      try {
        calendar.create({
          title: e.summary,
          description: e.description,
          startAt: e.startAt,
          endAt: e.endAt,
          allDay: e.allDay
        })
        imported++
      } catch {
        /* skip invalid entries */
      }
    }
    audit.record('calendar.import', { path: result.filePaths[0], imported })
    return imported
  })

  // ---------- AI ----------
  ipcMain.handle(IPC.AI_PARSE, (_e, payload: { text: string }) => parseIntent(payload.text))
  ipcMain.handle(IPC.AI_CONFIG_GET, () => aiConfig.getConfig(false))
  ipcMain.handle(IPC.AI_CONFIG_SAVE, (_e, payload: AiConfigSaveInput) => {
    aiConfig.save(payload)
    return aiConfig.getConfig(false)
  })
  ipcMain.handle(IPC.AI_QUERY, async (_e, payload: { text: string }) => {
    const client = aiConfig.buildClient()
    if (client) {
      try {
        const intent = await client.parseIntent(payload.text)
        return { intent, source: 'llm' as const }
      } catch (err) {
        console.error('[ai] LLM parse failed, falling back to rules:', String(err))
      }
    }
    return { intent: parseIntent(payload.text).intent, source: 'rules' as const }
  })
  ipcMain.handle(IPC.AI_TEST, async (_e, payload: { config: AiConfigSaveInput }) => {
    const cfg = payload.config
    const incoming = (cfg.apiKey ?? '').trim()
    // Fallback to the saved key when the user left the input blank
    // ("已保存，留空则不修改" — tests should still reflect what's persisted).
    const saved = aiConfig.getConfig(true).apiKey ?? ''
    const apiKey = incoming || saved
    // OpenAI-compatible providers need a key; Ollama doesn't.
    if (cfg.provider === 'openai-compat' && !apiKey) {
      return { ok: false, error: '未配置 API Key：请填入后重试' }
    }
    if (!cfg.baseUrl.trim() || !cfg.model.trim()) {
      return { ok: false, error: 'Base URL 和 模型 不能为空' }
    }
    const client = new OpenAiCompatClient({
      baseUrl: cfg.baseUrl,
      apiKey: apiKey || null,
      model: cfg.model
    })
    try {
      // Use a lightweight chat completion (not parseIntent, which falls back
      // to local rules) so we test the actual connection + model.
      const reply = await client.chatRaw([{ role: 'user', content: 'reply with the word ok' }])
      return { ok: true, reply: reply.slice(0, 120) }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      return { ok: false, error: msg }
    }
  })
  const buildProjectContextInput = (projectId: string): ProjectContextInput | null => {
    const project = projects.list().find((p) => p.id === projectId)
    if (!project) return null
    const projectTasks = tasks.listWithFiles(projectId)
    const today = new Date().toISOString().slice(0, 10)
    const in3Days = new Date()
    in3Days.setDate(in3Days.getDate() + 3)
    const in3DaysIso = in3Days.toISOString().slice(0, 10)
    const open = projectTasks.filter((t) => t.status !== 'done')
    const overdue = open.filter((t) => t.due_date && t.due_date < today)
    const dueSoon = open
      .filter((t) => t.due_date && t.due_date >= today && t.due_date <= in3DaysIso)
      .map((t) => t.title)
      .slice(0, 5)
    const noteRows = notes.listByProject(projectId)
    const fileRows = files.listByProject(projectId)
    return {
      name: project.name,
      status: project.status,
      openTasks: open.length,
      overdueTasks: overdue.length,
      doneTasks: projectTasks.length - open.length,
      notes: noteRows.length,
      files: fileRows.length,
      dueSoon
    }
  }

  ipcMain.handle(IPC.AI_SUMMARIZE, async (_e, payload: { projectId: string }) => {
    const ctx = buildProjectContextInput(payload.projectId)
    if (!ctx) return { text: '项目不存在', source: 'rules' as const }
    const client = aiConfig.buildClient()
    if (client) {
      try {
        const text = await client.summarize(buildPromptContext(ctx))
        return { text, source: 'llm' as const }
      } catch (err) {
        console.error('[ai] LLM summarize failed, falling back:', String(err))
      }
    }
    return { text: buildLocalSummary(ctx), source: 'rules' as const }
  })
  ipcMain.handle(
    IPC.AI_CHAT,
    async (
      _e,
      payload: {
        messages: ChatMsg[]
        text: string
        projectId?: string | null
        noteId?: string | null
      }
    ) => {
      const client = aiConfig.buildClient()
      if (!client) {
        return { text: LLM_REQUIRED_HINT, source: 'rules' as const }
      }
      const projectCtx = payload.projectId ? buildProjectContextInput(payload.projectId) : null
      let noteTitle: string | null = null
      if (payload.noteId) {
        try {
          noteTitle = notes.getWithContent(payload.noteId).note.title
        } catch {
          noteTitle = null
        }
      }
      try {
        const system = buildChatSystem(
          projectCtx ? buildPromptContext(projectCtx) : null,
          noteTitle
        )
        const reply = await client.chatRaw(buildChatMessages(system, payload.messages, payload.text), 0.5)
        return { text: reply.trim(), source: 'llm' as const }
      } catch (err) {
        console.error('[ai] chat failed:', String(err))
        return {
          text: `对话请求失败：${String(err)}（请检查 设置 → AI 智能解析 的连接配置）`,
          source: 'rules' as const
        }
      }
    }
  )

  // ---------- Inbox ----------
  ipcMain.handle(IPC.INBOX_LIST, () => inbox.list())
  ipcMain.handle(IPC.INBOX_COUNT, () => inbox.count())
  ipcMain.handle(IPC.INBOX_MARK_HANDLED, (_e, payload: { fileId: string }) =>
    inbox.markHandled(payload.fileId)
  )
  ipcMain.handle(IPC.INBOX_MARK_ALL, () => inbox.markAllHandled())

  // ---------- Watched folders ----------
  ipcMain.handle(IPC.WATCHED_LIST, () => watchedFolders.list())
  ipcMain.handle(IPC.WATCHED_ADD, (_e, payload: { path: string; kind: string }) =>
    watchedFolders.add(payload.path, payload.kind as never)
  )
  ipcMain.handle(IPC.WATCHED_REMOVE, (_e, payload: { id: string }) =>
    watchedFolders.remove(payload.id)
  )
  ipcMain.handle(IPC.WATCHED_SCAN, async (_e, payload: { folder: string }) => {
    const stats = await indexer.scanFolder(payload.folder, 'rescan')
    notifyFilesChanged()
    return stats
  })

  // ---------- Audit ----------
  ipcMain.handle(IPC.AUDIT_LIST, (_e, payload?: { limit?: number }) =>
    audit.list(payload?.limit ?? 100)
  )

  // ---------- Settings ----------
  ipcMain.handle(IPC.SETTINGS_GET, (_e, key: keyof SettingsMap) => settings.get(key))
  ipcMain.handle(IPC.SETTINGS_SET, (_e, payload: { key: keyof SettingsMap; value: unknown }) =>
    settings.set(payload.key, payload.value as never)
  )
  ipcMain.handle(IPC.SETTINGS_GET_ALL, () => settings.getAll())

  // ---------- Window ----------
  ipcMain.handle(IPC.WINDOW_MINIMIZE, () => opts.getWindow()?.minimize())
  ipcMain.handle(IPC.WINDOW_MAXIMIZE, () => {
    try {
      const w = opts.getWindow()
      if (!w) return false
      const active = w.isFullScreen() || w.isMaximized()
      if (active) {
        // Restore: prefer unmaximize, fall back to fullscreen-off.
        if (w.isMaximized()) w.unmaximize()
        else w.setFullScreen(false)
        return false
      }
      // Maximize: fullscreen is the reliable path on macOS frameless;
      // fall back to maximized bounds if fullscreen fails.
      try {
        w.setFullScreen(true)
      } catch {
        w.maximize()
      }
      return true
    } catch (err) {
      console.error('[WINDOW_MAXIMIZE]', err)
      return false
    }
  })
  ipcMain.handle(IPC.WINDOW_UNMAXIMIZE, () => {
    try {
      const w = opts.getWindow()
      if (!w) return
      if (w.isMaximized()) w.unmaximize()
      else w.setFullScreen(false)
    } catch (err) {
      console.error('[WINDOW_UNMAXIMIZE]', err)
    }
  })
  ipcMain.handle(IPC.WINDOW_IS_MAXIMIZED, () => {
    const w = opts.getWindow()
    return w?.isFullScreen() || w?.isMaximized() || false
  })
  ipcMain.handle(IPC.WINDOW_CLOSE, () => opts.getWindow()?.close())

  // ---------- App ----------
  ipcMain.handle(IPC.APP_VERSION, () => app.getVersion())

  // ---------- Updates ----------
  ipcMain.handle(IPC.UPDATE_CHECK, () => updater.checkNow())
  ipcMain.handle(IPC.UPDATE_DOWNLOAD, () => updater.download())
  ipcMain.handle(IPC.UPDATE_INSTALL, () => updater.quitAndInstall())
  ipcMain.handle(IPC.UPDATE_STATUS, () => updater.status() as UpdateStatus)

  // ---------- Home dashboard layout ----------
  ipcMain.handle(IPC.HOME_LAYOUT_GET, () => homeLayout.get())
  ipcMain.handle(IPC.HOME_LAYOUT_SET, (_e, payload) => {
    homeLayout.save(payload)
  })

  return { indexer, watchedFolders, search, updater, notifyFilesChanged }
}
