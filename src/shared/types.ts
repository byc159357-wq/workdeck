/**
 * Shared types across main / preload / renderer.
 * Pure types only: no runtime imports, safe for both tsconfig projects.
 */

export interface Project {
  id: string
  name: string
  description: string
  status: string
  color: string
  deadline: string | null
  created_at: string
  updated_at: string
}

export interface FileRow {
  id: string
  path: string
  name: string
  ext: string
  type: string
  size: number
  mtime: number
  status: 'available' | 'missing'
  file_identity: string | null
  previous_path: string | null
  relocation_candidate_path: string | null
  relocated_at: string | null
  hash: string | null
  first_seen_at: string
  last_seen_at: string
  tags_json: string
}

export interface FileWithProject extends FileRow {
  project_id: string
  added_at: string
}

export interface AddReferenceResult {
  file: FileRow
  linked: boolean
}

export type Density = 'comfortable' | 'default' | 'compact'

export type Wallpaper = 'none' | 'aurora' | 'dusk' | 'midnight' | 'porcelain' | 'dawn' | 'spring'

export type WidgetKind = 'today' | 'clock' | 'tasks' | 'continue' | 'inbox' | 'recent-files'

export interface LayoutItem {
  id: string
  kind: WidgetKind
  x: number
  y: number
  w: number
  h: number
  title?: string
}

export interface HomeLayout {
  version: 1
  items: LayoutItem[]
}

export interface Settings {
  'ui.density': Density
  'app.accentColor': string
  'app.theme': 'dark' | 'light'
  'app.wallpaper': Wallpaper
}

export type ProjectPatch = Partial<
  Pick<Project, 'name' | 'description' | 'status' | 'color' | 'deadline'>
>

export interface WatchedFolder {
  id: string
  path: string
  kind: 'desktop' | 'downloads' | 'screenshots' | 'custom'
  enabled: number
}

export interface LibraryQueryInput {
  type?: string
  query?: string
  sort?: 'mtime' | 'name' | 'size'
  order?: 'desc' | 'asc'
  limit?: number
}

export interface LibraryFile extends FileRow {
  projects: string[]
}

export interface MoveResult {
  from: string
  to: string
}

export interface AuditRow {
  id: number
  ts: string
  action: string
  detail: string
}

export type TaskStatus = 'todo' | 'doing' | 'done'
export type TaskPriority = 'low' | 'medium' | 'high'

export interface Task {
  id: string
  project_id: string | null
  title: string
  description: string
  status: TaskStatus
  priority: TaskPriority
  due_date: string | null
  scheduled_date: string | null
  completed_at: string | null
  sort_order: number
  created_at: string
  updated_at: string
}

export interface TaskWithFiles extends Task {
  fileIds: string[]
}

export interface TaskInput {
  projectId?: string | null
  title: string
  description?: string
  priority?: TaskPriority
  dueDate?: string | null
  scheduledDate?: string | null
}

export type TaskPatch = Partial<
  Pick<Task, 'title' | 'description' | 'status' | 'priority' | 'due_date' | 'scheduled_date'>
>

export interface TodayTasks {
  overdue: Task[]
  today: Task[]
}

export interface Note {
  id: string
  path: string
  title: string | null
  project_id: string | null
  content_hash: string | null
  outline_json: string
  tags_json: string
  created_at: string
  updated_at: string
}

export interface NoteContent {
  note: Note
  content: string
  externallyModified: boolean
}

export type SearchKind = 'file' | 'note' | 'task' | 'project'

export interface SearchResult {
  kind: SearchKind
  rowId: string
  title: string
  content: string
  path: string | null
}

export interface CalendarEvent {
  id: string
  title: string
  description: string
  start_at: string
  end_at: string
  all_day: number
  project_id: string | null
  created_at: string
  updated_at: string
}

export interface ScheduledTaskEntry {
  kind: 'task'
  id: string
  title: string
  start_at: string
  end_at: string
  all_day: number
  project_id: string | null
}

export interface EventInput {
  title: string
  description?: string
  startAt: string
  endAt: string
  allDay?: boolean
  projectId?: string | null
}

export interface CalendarRange {
  events: CalendarEvent[]
  scheduledTasks: ScheduledTaskEntry[]
}

export type AiAction =
  | 'create_task'
  | 'create_event'
  | 'create_note'
  | 'move_file'
  | 'summarize'
  | 'search'

export interface AiIntent {
  action: AiAction
  params: Record<string, string | null>
  confidence: number
  explanation: string
}

export interface AiParseResult {
  intent: AiIntent | null
  matches: AiIntent[]
}

export type UpdateStatus =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'available'; version: string }
  | { state: 'not-available' }
  | { state: 'downloading'; percent: number }
  | { state: 'downloaded'; version: string }
  | { state: 'error'; message: string }

export type AiProviderKind = 'openai-compat' | 'ollama' | 'off'

export interface AiConfig {
  provider: AiProviderKind
  baseUrl: string
  model: string
  hasApiKey: boolean
  apiKey: string | null
}

export interface AiQueryResult {
  intent: AiIntent | null
  source: 'llm' | 'rules'
}

export interface AiSummaryResult {
  text: string
  source: 'llm' | 'rules'
}

export interface ChatMsg {
  role: 'user' | 'assistant'
  content: string
}

/** The whitelisted surface exposed to the renderer via window.workdeck. */
export interface WorkdeckApi {
  project: {
    list: () => Promise<Project[]>
    create: (input: { name: string }) => Promise<Project>
    update: (id: string, patch: ProjectPatch) => Promise<Project>
    archive: (id: string) => Promise<void>
  }
  file: {
    listByProject: (projectId: string) => Promise<FileWithProject[]>
    refreshProject: (projectId: string) => Promise<FileWithProject[]>
    addReference: (projectId: string, filePath: string) => Promise<AddReferenceResult>
    pickAndAdd: (projectId: string) => Promise<AddReferenceResult | null>
    removeFromProject: (projectId: string, fileId: string) => Promise<void>
    relocate: (fileId: string, newPath: string) => Promise<FileRow>
    updateTags: (fileId: string, tags: string[]) => Promise<FileRow>
    moveToProjectFolder: (fileId: string, targetFolder: string) => Promise<MoveResult>
    thumbnail: (fileId: string, size?: number) => Promise<string | null>
    pickFile: () => Promise<string | null>
    pickFolder: () => Promise<string | null>
    open: (fileId: string) => Promise<void>
    openPath: (path: string) => Promise<string>
    reveal: (fileId: string) => Promise<void>
  }
  library: {
    list: (q?: LibraryQueryInput) => Promise<LibraryFile[]>
    count: () => Promise<number>
  }
  task: {
    listByProject: (projectId: string) => Promise<TaskWithFiles[]>
    listToday: () => Promise<TodayTasks>
    create: (input: TaskInput) => Promise<Task>
    update: (id: string, patch: TaskPatch) => Promise<Task>
    complete: (id: string) => Promise<Task>
    reopen: (id: string) => Promise<Task>
    remove: (id: string) => Promise<void>
    addFile: (taskId: string, fileId: string) => Promise<void>
    removeFile: (taskId: string, fileId: string) => Promise<void>
  }
  note: {
    listByProject: (projectId: string) => Promise<Note[]>
    add: (path: string, projectId?: string | null) => Promise<Note>
    create: (projectId?: string | null) => Promise<Note | null>
    get: (id: string) => Promise<NoteContent>
    save: (id: string, content: string) => Promise<Note>
    remove: (id: string) => Promise<void>
    backlinks: (id: string) => Promise<Note[]>
  }
  search: {
    query: (query: string) => Promise<SearchResult[]>
    sync: () => Promise<{ indexed: number }>
  }
  calendar: {
    listRange: (from: string, to: string) => Promise<CalendarRange>
    create: (input: EventInput) => Promise<CalendarEvent>
    update: (id: string, patch: Partial<EventInput>) => Promise<CalendarEvent>
    remove: (id: string) => Promise<void>
    exportIcs: () => Promise<string | null>
    importIcs: () => Promise<number | null>
  }
  ai: {
    parse: (text: string) => Promise<AiParseResult>
    query: (text: string) => Promise<AiQueryResult>
    summarize: (projectId: string) => Promise<AiSummaryResult>
    chat: (input: {
      messages: ChatMsg[]
      text: string
      projectId?: string | null
      noteId?: string | null
    }) => Promise<AiSummaryResult>
    configGet: () => Promise<AiConfig>
    configSave: (input: {
      provider: AiProviderKind
      baseUrl: string
      model: string
      apiKey?: string | null
    }) => Promise<AiConfig>
    test: (input: {
      provider: AiProviderKind
      baseUrl: string
      model: string
      apiKey?: string | null
    }) => Promise<{ ok: boolean; reply: string }>
  }
  home: {
    getLayout: () => Promise<HomeLayout | null>
    saveLayout: (layout: HomeLayout) => Promise<void>
  }
  update: {
    check: () => Promise<void>
    download: () => Promise<void>
    install: () => Promise<void>
    status: () => Promise<UpdateStatus>
  }
  onUpdateStatus: (cb: (status: UpdateStatus) => void) => () => void
  inbox: {
    list: () => Promise<FileRow[]>
    count: () => Promise<number>
    markHandled: (fileId: string) => Promise<void>
    markAll: () => Promise<void>
  }
  watched: {
    list: () => Promise<WatchedFolder[]>
    add: (path: string, kind: WatchedFolder['kind']) => Promise<void>
    remove: (id: string) => Promise<void>
    scan: (folder: string) => Promise<unknown>
  }
  audit: {
    list: (limit?: number) => Promise<AuditRow[]>
  }
  settings: {
    getAll: () => Promise<Settings>
    set: <K extends keyof Settings>(key: K, value: Settings[K]) => Promise<void>
  }
  window: {
    minimize: () => Promise<void>
    maximize: () => Promise<void>
    unmaximize: () => Promise<void>
    isMaximized: () => Promise<boolean>
    close: () => Promise<void>
  }
  app: {
    version: () => Promise<string>
  }
  onFilesChanged: (cb: () => void) => () => void
}
