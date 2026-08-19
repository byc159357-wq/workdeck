import { app, BrowserWindow, shell } from 'electron'
import path from 'node:path'
import { openDb, type Db } from './services/db'
import { registerIpc, type IpcServices } from './ipc/register'
import { FileWatchService } from './services/file-watch.service'
import { isSmokeRun } from './lib/smoke'

let mainWindow: BrowserWindow | null = null
let db: Db | null = null
let services: IpcServices | null = null
let watcher: FileWatchService | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 720,
    minHeight: 560,
    frame: false,
    // macOS: hide the system traffic-light buttons so the title bar
    // content (Workdeck name + custom min/max/close) truly starts at x=0.
    titleBarStyle: 'hidden',
    backgroundColor: '#14151A',
    show: false,
    title: 'Workdeck',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // Open external links in the default browser, never inside Workdeck.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    void mainWindow.loadURL(devUrl)
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

// Smoke/CI runs usually have no usable GPU: fall back to software rendering.
if (isSmokeRun()) {
  app.disableHardwareAcceleration()
}

app.whenReady().then(() => {
  const dbPath = path.join(app.getPath('userData'), 'workdeck.db')
  db = openDb(dbPath)
  services = registerIpc(db, { getWindow: () => mainWindow })
  createWindow()

  // Start incremental watchers + initial scan for every watched folder.
  // Runs async after the window is up; never blocks first paint.
  const scanAll = async (mode: 'initial' | 'rescan'): Promise<void> => {
    if (!services) return
    const folders = services.watchedFolders.list()
    await Promise.all(
      folders.map((f) =>
        services?.indexer.scanFolder(f.path, mode).then(() => services?.notifyFilesChanged())
      )
    )
  }

  const startIndexing = async (): Promise<void> => {
    if (!services) return
    const folders = services.watchedFolders.list()
    watcher = new FileWatchService((folder) => {
      void services?.indexer
        .scanFolder(folder, 'rescan')
        .then(() => services?.notifyFilesChanged())
        .then(() => services?.search.sync())
    })
    for (const f of folders) {
      watcher.watchFolder(f.path)
    }
    await scanAll('initial')
    console.log(`[workdeck] indexed ${folders.length} watched folder(s)`)
  }
  void startIndexing()

  // Silent update check shortly after startup (packed builds only).
  services.updater.scheduleInitialCheck(4000)

  // Fallback rescan (architecture §6.3 promise): focus-triggered + every 30 min.
  // fs.watch can drop events; these sweeps guarantee eventual consistency.
  let focusTimer: ReturnType<typeof setTimeout> | null = null
  app.on('browser-window-focus', () => {
    if (focusTimer) clearTimeout(focusTimer)
    focusTimer = setTimeout(() => {
      void scanAll('rescan')
      void services?.search.sync()
    }, 5000)
  })
  const fallbackTimer = setInterval(() => {
    void scanAll('rescan')
    void services?.search.sync()
  }, 30 * 60 * 1000)
  app.on('before-quit', () => clearInterval(fallbackTimer))

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })

  // Automated smoke check: `electron . --smoke`
  // Verifies: app ready → window created → renderer loaded. Exits 0 on success.
  if (isSmokeRun()) {
    mainWindow?.webContents.once('did-finish-load', () => {
      setTimeout(() => {
        console.log('[WORKDECK-SMOKE] OK')
        app.exit(0)
      }, 1500)
    })
    mainWindow?.webContents.on('did-fail-load', (_e, code, desc) => {
      console.error(`[WORKDECK-SMOKE] FAIL renderer load: ${code} ${desc}`)
      app.exit(1)
    })
  }
})

app.on('before-quit', () => {
  watcher?.unwatchAll()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
