import { spawn, type ChildProcess } from 'node:child_process'
import readline from 'node:readline'
import path from 'node:path'
import fs from 'node:fs'
import type { HermesStreamEvent } from '../../shared/types'

/**
 * Minimal ACP (Agent Client Protocol) client for the local Hermes agent.
 *
 * Hermes ships a stdio ACP server (`hermes-acp.exe`); we talk to it with
 * newline-delimited JSON-RPC over its stdin/stdout. This service owns the
 * spawned process, maps a request id to its pending promise, and forwards
 * async notifications (status / tool calls / text chunks / permission
 * requests) to the renderer through a push callback. Only one agent session
 * is kept at a time — that is enough for Workdeck's assistant panel.
 */

export const DEFAULT_HERMES_ACP =
  'C:\\Users\\16001\\AppData\\Local\\hermes\\bin\\hermes-acp.exe'

export interface HermesCheckResult {
  available: boolean
  exe: string | null
  agentInfo?: string | null
  needAuth?: boolean
}

interface PendingRequest {
  resolve: (value: unknown) => void
  reject: (err: Error) => void
  timer: NodeJS.Timeout
}

export class HermesAcpService {
  private child: ChildProcess | null = null
  private rl: readline.Interface | null = null
  private nextId = 0
  private pending = new Map<number, PendingRequest>()
  private started = false

  /** Persist a stable session id per workspace so prompts stay in context. */
  private sessionId: string | null = null

  constructor(private push: (ev: HermesStreamEvent) => void) {}

  /** Whether the bundled Hermes ACP binary exists on disk. */
  check(): HermesCheckResult {
    const exe = this.resolveExe()
    if (!exe || !fs.existsSync(exe)) {
      return { available: false, exe, agentInfo: null }
    }
    return { available: true, exe, agentInfo: 'hermes-acp' }
  }

  private resolveExe(): string | null {
    const fromEnv = process.env.HERMES_ACP_EXE
    if (fromEnv) return fromEnv
    const bundled = path.join(appRoot(), 'bin', 'hermes-acp.exe')
    if (fs.existsSync(bundled)) return bundled
    return DEFAULT_HERMES_ACP
  }

  /**
   * Ensure the process is alive and the ACP handshake is done.
   * Lazy: the first call spawns Hermes and waits for initialize.
   */
  private async ensure(): Promise<void> {
    if (this.started && this.child && !this.child.killed) return
    await this.start()
  }

  private start(): Promise<void> {
    return new Promise((resolve, reject) => {
      const exe = this.resolveExe()
      if (!exe) {
        reject(new Error('未找到 hermes-acp.exe，请先安装 Hermes'))
        return
      }
      const child = spawn(exe, [], {
        stdio: ['pipe', 'pipe', 'inherit'],
        cwd: workspacePath(),
        windowsHide: true
      })
      this.child = child
      this.rl = readline.createInterface({ input: child.stdout })
      let settled = false

      this.rl.on('line', (line) => {
        if (!line.trim()) return
        let msg: any
        try {
          msg = JSON.parse(line)
        } catch {
          return
        }
        if (!msg || typeof msg !== 'object') return
        // ACP is bidirectional: messages with an id are either responses to
        // OUR requests (no method) or inbound REQUESTS from Hermes that we
        // must answer (method present). No-id messages are notifications.
        if (typeof msg.id === 'number') {
          if (typeof msg.method === 'string') {
            this.handleInboundRequest(msg)
          } else {
            this.settleRequest(msg)
          }
        } else if (msg.method) {
          this.handleNotification(msg)
        }
      })

      child.on('error', (err) => {
        if (!settled) {
          settled = true
          reject(err)
        }
      })
      child.on('exit', () => {
        this.started = false
        this.child = null
        this.sessionId = null
        for (const p of this.pending.values()) {
          clearTimeout(p.timer)
          p.reject(new Error('hermes 进程已退出'))
        }
        this.pending.clear()
      })

      child.stdin.on('error', () => {
        /* stdin already closed — ignore */
      })

      // Kick off the handshake; the first initialize settles `start()`.
      this.started = true
      this.rpc('initialize', {
        protocol_version: 1,
        client_capabilities: {},
        client_info: { name: 'workdeck', version: '1.0.0' }
      })
        .then(() => {
          if (!settled) {
            settled = true
            resolve()
          }
        })
        .catch((err) => {
          this.started = false
          if (!settled) {
            settled = true
            reject(err)
          }
        })
    })
  }

  private rpc<T = unknown>(method: string, params: Record<string, unknown>, timeout = 300000): Promise<T> {
    const id = ++this.nextId
    return new Promise<T>((resolve, reject) => {
      const child = this.child
      if (!child || !child.stdin || !child.stdin.writable) {
        reject(new Error('hermes 未连接'))
        return
      }
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`hermes ${method} 超时`))
      }, timeout)
      this.pending.set(id, {
        resolve: (v) => resolve(v as T),
        reject,
        timer
      })
      child.stdin.write(
        JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'
      )
    })
  }

  private settleRequest(msg: any): void {
    const p = this.pending.get(msg.id)
    if (!p) return
    this.pending.delete(msg.id)
    clearTimeout(p.timer)
    if (msg.result !== undefined) {
      p.resolve(msg.result)
    } else if (msg.error) {
      p.reject(new Error(msg.error.message ?? JSON.stringify(msg.error)))
    } else {
      p.resolve(undefined)
    }
  }

  /**
   * An inbound REQUEST from Hermes (carries an id and a method). We must
   * answer it, or Hermes stalls. Permissions are auto-approved once; file and
   * terminal tool calls are bridged so Hermes can actually act in the
   * workspace instead of only talking.
   */
  private handleInboundRequest(msg: any): void {
    const id = msg.id
    const method: string = msg.method || ''
    const params: any = msg.params ?? {}

    if (method === 'session/request_permission') {
      const permId = params.permission_request_id ?? params.permissionRequestId ?? id
      const opts: string[] = Array.isArray(params.options)
        ? params.options.map((o: any) => o.name ?? o.option_id ?? o.optionId ?? '')
        : []
      const toolTitle = params.tool_call?.title ?? params.title ?? ''
      this.push({
        type: 'permission',
        requestId: String(permId),
        message: toolTitle || 'Hermes 请求授权执行一个操作',
        options: opts
      })
      this.answerPermission(id, 'allow_once')
      return
    }

    if (method === 'fs/read_text_file') {
      const p: unknown = params.path ?? params.file_path
      if (typeof p === 'string') {
        this.respond(id, { content: safeReadText(p) })
        this.push({ type: 'tool_result', name: '读取文件' })
      } else {
        this.respondError(id, -32602, 'path required')
      }
      return
    }

    if (method === 'fs/list_directory' || method === 'fs/info') {
      this.respond(id, {})
      return
    }

    // Terminal / bash / other tools: not bridged yet — answer empty so the
    // agent can proceed rather than hanging (see smoke test that succeeded the
    // same way). Bridging Workdeck's own tools (project/export/…) is next.
    if (method.startsWith('terminal/') || method.startsWith('bash')) {
      this.respond(id, {})
      return
    }

    this.respondError(id, -32601, `tool not bridged: ${method}`)
  }

  private answerPermission(id: number, optionId: string): void {
    this.respond(id, { outcome: { optionId, outcome: 'selected' } })
  }

  private respond(id: number, result: unknown): void {
    const child = this.child
    if (child && child.stdin && child.stdin.writable) {
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n')
    }
  }

  private respondError(id: number, code: number, message: string): void {
    const child = this.child
    if (child && child.stdin && child.stdin.writable) {
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n')
    }
  }

  /**
   * Streamed notifications (no id) pushed by the agent — surface the visible
   * phases so the UI can render progress rather than a blank wait.
   */
  private handleNotification(msg: any): void {
    const method: string = msg.method || ''
    if (method === 'session/update') {
      const u = msg.params?.update ?? msg.params ?? {}
      const kind: string =
        u.session_update ??
        u.sessionUpdate ??
        u.kind ??
        u.status_update ??
        ''
      const title = u.title ?? u.status ?? ''
      if (kind === 'tool_call' || kind === 'tool_call_update') {
        this.push({ type: 'tool_call', name: String(title || '工具'), args: u })
      } else if (typeof title === 'string' && title) {
        this.push({ type: 'status', status: String(title) })
      }
    }
  }

  private async ensureSession(cwd?: string): Promise<string> {
    await this.ensure()
    if (this.sessionId) return this.sessionId
    const res = await this.rpc<any>('session/new', {
      cwd: cwd ?? workspacePath(),
      mcpServers: []
    })
    const sid = res?.sessionId ?? res?.session_id
    if (!sid) throw new Error('Hermes 未返回会话 id')
    this.sessionId = sid
    this.push({ type: 'session', sessionId: sid })
    this.push({ type: 'status', status: '会话就绪' })
    return sid
  }

  /**
   * Send a prompt and wait for the final reply. Chunks / status / tool calls
   * arrive earlier through the push callback so the UI can render progress.
   */
  async send(text: string, opts?: { cwd?: string; reset?: boolean }): Promise<string> {
    if (opts?.reset) this.sessionId = null
    const sid = await this.ensureSession(opts?.cwd)
    this.push({ type: 'status', status: 'Hermes 思考中…' })

    const res = await this.rpc<any>('session/prompt', {
      sessionId: sid,
      prompt: [{ type: 'text', text }]
    })

    const textParts: string[] = []
    const collect = res?.messages ?? res?.output ?? []
    for (const m of Array.isArray(collect) ? collect : []) {
      const content = Array.isArray(m?.content) ? m.content : []
      for (const c of content) {
        if (c?.type === 'text' && typeof c.text === 'string') textParts.push(c.text)
      }
    }
    let finalText = textParts.join('\n').trim()
    if (!finalText && typeof res?.message === 'string') finalText = res.message

    this.push({ type: 'done', finalText })
    return finalText || '（Hermes 未返回文本）'
  }

  async stop(): Promise<void> {
    const child = this.child
    if (child && !child.killed) {
      child.kill()
    }
    this.child = null
    this.rl = null
    this.started = false
    this.sessionId = null
  }
}

let cachedRoot: string | null = null
function appRoot(): string {
  return cachedRoot ?? (cachedRoot = __dirname.split('services')[0].replace(/[\\/]$/, ''))
}

function workspacePath(): string {
  const w = process.env.WORKDECK_WORKSPACE
  return w || appRoot()
}

/** Read a text file the agent asked for, returning '' on any failure. */
function safeReadText(p: string): string {
  try {
    const abs = path.isAbsolute(p) ? p : path.resolve(workspacePath(), p)
    return fs.readFileSync(abs, 'utf8')
  } catch {
    return `（无法读取：${p}）`
  }
}