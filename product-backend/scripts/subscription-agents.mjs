#!/usr/bin/env node
/**
 * Agentes oficiales de suscripción para Uxideoar, como en Sloth.
 *
 *   claude-code  -> Claude Code     Claude Pro / Max
 *   codex        -> Codex           ChatGPT Plus / Pro
 *   grok-build   -> Grok Build      SuperGrok / X Premium+
 *   antigravity  -> Antigravity     Google AI Pro / Ultra
 *
 * El backend lo arranca solo (`SubscriptionAgents`) y le habla por loopback con un token que cambia en cada arranque.
 * Cada agente se descarga en una versión fija y cada usuario de Uxideoar tiene su propia carpeta (`usuarios/<id>`):
 * ahí guarda cada agente su sesión, como la guarda siempre. El inicio de sesión es el oficial de cada uno, sin terminal:
 * se captura el enlace que imprime y, si la página da un código, se le pasa al agente.
 *
 * Uso:  node subscription-agents.mjs [--port 0] [--host 127.0.0.1]
 */

import { execFile, spawn } from 'node:child_process'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { brotliDecompressSync } from 'node:zlib'

export const VERSION = '3.0.0'
const MAX_BODY_BYTES = 512 * 1024
const MAX_PROMPT_CHARS = 100_000
const RUN_TIMEOUT_MS = 170_000
/** Lo más que se espera a que la persona autorice en el navegador. */
const LOGIN_WAIT_MS = 15 * 60_000
const VARIANT_PATTERN = /^[\w.\-]{1,60}$/
const USER_PATTERN = /^\d{1,12}$/
const WINDOWS = process.platform === 'win32'
const PLATFORM = `${process.platform}-${process.arch}`

const HOME = process.env.UXIDEOAR_BRIDGE_HOME?.trim() || join(homedir(), '.uxideoar-bridge')
const AGENTS_DIR = join(HOME, 'agentes')
const USERS_DIR = join(HOME, 'usuarios')
/** Turnos de agente a la vez en todo el servidor; cada uno es un proceso pesado. */
const MAX_PARALLEL_RUNS = Math.max(1, Number(process.env.UXIDEOAR_BRIDGE_MAX_RUNS) || 3)
/** Descargas de agentes a la vez: cientos de MB cada una. */
const MAX_PARALLEL_INSTALLS = Math.max(1, Number(process.env.UXIDEOAR_BRIDGE_MAX_INSTALLS) || 1)

/** Carpeta privada del proceso: `mode` solo aplica al crearla, así que se reafirma si ya existía. */
function privateDir(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  if (!WINDOWS) chmodSync(dir, 0o700)
}

/**
 * Como mucho `max` tareas a la vez; las demás esperan en orden. Al terminar una, su lugar pasa directo a la
 * siguiente, para que nadie se cuele entre medias.
 */
export function createLimiter(max) {
  let active = 0
  const waiting = []
  const release = () => {
    const next = waiting.shift()
    if (next) next()
    else active--
  }
  return async (task) => {
    if (active >= max) await new Promise((resolve) => waiting.push(resolve))
    else active++
    try {
      return await task()
    } finally {
      release()
    }
  }
}

const limitRuns = createLimiter(MAX_PARALLEL_RUNS)
const limitInstalls = createLimiter(MAX_PARALLEL_INSTALLS)

// ---------------------------------------------------------------------------------------------------------------------
// Entorno: siempre la suscripción, nunca una llave del entorno

/**
 * Las llaves y endpoints del entorno mandarían sobre la cuenta y cobrarían en ella sin que se eligiera (Sloth:
 * `entornoSinLlaves`). Las carpetas de cada agente las pone el usuario (`userContext`), no el entorno del servidor.
 */
const KEY_VARIABLES =
  /^(ANTHROPIC_API_KEY|ANTHROPIC_AUTH_TOKEN|ANTHROPIC_BASE_URL|CLAUDE_CODE_OAUTH_TOKEN|CLAUDE_CONFIG_DIR|OPENAI_API_KEY|OPENAI_BASE_URL|CODEX_API_KEY|CODEX_ACCESS_TOKEN|CODEX_HOME|OPENAI_IDENTITY_TOKEN_FILE|OPENAI_FEDERATION_RULE_ID|XAI_API_KEY|GROK_MODELS_BASE_URL|GROK_DEPLOYMENT_KEY|GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_APPLICATION_CREDENTIALS|GOOGLE_CLOUD_.*|GOOGLE_GENAI_USE_VERTEXAI|GCLOUD_PROJECT|CLOUDSDK_CORE_PROJECT|AGY_ACP_.*|GEMINI_HOME|ANTIGRAVITY_HARNESS_PATH|ELECTRON_RUN_AS_NODE|DATABASE_URL|JWT_SECRET|AI_SECRET_KEY|GOOGLE_OAUTH_.*|UXIDEOAR_BRIDGE_.*)$/i

export function envWithoutKeys(extra = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !KEY_VARIABLES.test(name)))
  return { ...env, NO_COLOR: '1', ...extra }
}

/** La carpeta de un usuario: su HOME para los agentes, con sus sesiones aparte de las de los demás. */
export function userContext(uid) {
  const id = String(uid)
  if (!USER_PATTERN.test(id)) throw new Error('Usuario inválido.')
  const home = join(USERS_DIR, id)
  privateDir(HOME)
  privateDir(USERS_DIR)
  privateDir(home)
  return {
    uid: id,
    home,
    agyHome: join(home, 'antigravity'),
    env: (extra = {}) =>
      envWithoutKeys({
        HOME: home,
        USERPROFILE: home,
        CLAUDE_CONFIG_DIR: join(home, '.claude'),
        CODEX_HOME: join(home, '.codex'),
        // El enlace lo abre Uxideoar en el navegador de la persona, no el agente en el del servidor.
        BROWSER: WINDOWS ? 'echo' : 'true',
        ...extra
      })
  }
}

const keyOf = (ctx, id) => `${ctx.uid}:${id}`
const stripAnsi = (text) => String(text ?? '').replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '')

function execOut(command, args, { env = envWithoutKeys(), timeout = 30_000, cwd } = {}) {
  return new Promise((resolve) => {
    try {
      execFile(command, args, { env, timeout, cwd, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) =>
        resolve({ code: error ? (typeof error.code === 'number' ? error.code : 1) : 0, stdout: String(stdout ?? ''), stderr: String(stderr ?? ''), error })
      )
    } catch (error) {
      resolve({ code: 1, stdout: '', stderr: '', error })
    }
  })
}

// ---------------------------------------------------------------------------------------------------------------------
// Instalación con versión fija (Sloth: server/agentes.ts)

const CODEX_TRIPLES = {
  'win32-x64': 'x86_64-pc-windows-msvc', 'win32-arm64': 'aarch64-pc-windows-msvc',
  'darwin-x64': 'x86_64-apple-darwin', 'darwin-arm64': 'aarch64-apple-darwin',
  'linux-x64': 'x86_64-unknown-linux-musl', 'linux-arm64': 'aarch64-unknown-linux-musl'
}

/** El servidor ACP de Antigravity que publica Google, con su huella: no se corre un zip que no sea el suyo. */
const ANTIGRAVITY_ZIPS = {
  'darwin-arm64': { url: 'macos/agy-acp-server-1.4.1-darwin-arm64.zip', sha256: 'f9bdd68291ae78c38d2141e63bc86b84e6cc7b9f60f71652c68435a7943deb17' },
  'darwin-x64': { url: 'macos/agy-acp-server-1.4.1-darwin-x86_64.zip', sha256: '27e31f096874704f14167b07ef9e84cc77134615ee41d024f7b1c957add85307' },
  'linux-x64': { url: 'linux/agy-acp-server-1.4.1-linux-x86_64.zip', sha256: '2e37012ceb2a5c7fc7309b6e6596234fb637ee3c62a5199f65d4cbe777871384' },
  'linux-arm64': { url: 'linux/agy-acp-server-1.4.1-linux-arm64.zip', sha256: '609336a1c97545487e3ddd55dbd153dc0f40f4e6534486cc1c5f4c0ebb85c2da' },
  'win32-x64': { url: 'windows/agy-acp-server-1.4.1-windows-x86_64.zip', sha256: '5f5b7d0328df17c128b2be338d4567b0d24e56ace8196e88794fec37d1372554' },
  'win32-arm64': { url: 'windows/agy-acp-server-1.4.1-windows-arm64.zip', sha256: '24c52bbc12aae20f55eb53d373669412d95a9c44fd59be4ea4e355918b91fbf7' }
}

/** Falla si el archivo no es el publicado. */
export function assertSha256(buffer, expected) {
  const actual = createHash('sha256').update(buffer).digest('hex')
  if (actual !== expected) throw new Error('El archivo descargado no es el que publica el proveedor. Vuelve a intentarlo.')
}

function npmInstall(dir, pkg) {
  return new Promise((resolve, reject) => {
    const args = ['install', '--prefix', dir, '--no-save', '--no-audit', '--no-fund', '--ignore-scripts', '--loglevel=error', pkg]
    const child = spawn(WINDOWS ? 'npm.cmd' : 'npm', args, { cwd: dir, env: envWithoutKeys(), windowsHide: true, shell: WINDOWS, stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    child.stderr.on('data', (chunk) => (stderr = (stderr + chunk).slice(-2000)))
    child.on('error', (error) => reject(new Error(`No encontré npm (${error.message}).`)))
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`npm terminó con código ${code}: ${stripAnsi(stderr).trim().slice(-300)}`))))
  })
}

const GROK_EXE = join('node_modules', '@xai-official', `grok-${PLATFORM}`, 'bin', WINDOWS ? 'grok.exe' : 'grok')

/** Cada motor: cómo se descarga, dónde queda su programa y qué pesa. Las versiones son las que usa Sloth. */
export const ENGINES = {
  'claude-code': {
    label: 'Claude Code',
    version: '0.3.318',
    size: '290 MB',
    // Solo el programa de Claude Code, sin modificar: el SDK no se usa.
    install(dir) {
      return npmInstall(dir, `@anthropic-ai/claude-agent-sdk-${PLATFORM}@${this.version}`)
    },
    exe: (dir) => join(dir, 'node_modules', '@anthropic-ai', `claude-agent-sdk-${PLATFORM}`, WINDOWS ? 'claude.exe' : 'claude')
  },
  codex: {
    label: 'Codex',
    version: '0.164.0',
    size: '460 MB',
    install(dir) {
      return npmInstall(dir, `@openai/codex@${this.version}`)
    },
    exe: (dir) =>
      CODEX_TRIPLES[PLATFORM]
        ? join(dir, 'node_modules', '@openai', `codex-${PLATFORM}`, 'vendor', CODEX_TRIPLES[PLATFORM], 'bin', WINDOWS ? 'codex.exe' : 'codex')
        : null
  },
  'grok-build': {
    label: 'Grok Build',
    version: '1.0.70',
    size: '170 MB',
    // Viene comprimido con brotli para caber en npm: se descomprime al bajarlo.
    async install(dir) {
      await npmInstall(dir, `@xai-official/grok-${PLATFORM}@${this.version}`)
      const exe = join(dir, GROK_EXE)
      if (!existsSync(`${exe}.br`)) throw new Error(`Grok no trae un programa para esta computadora (${PLATFORM}).`)
      writeFileSync(exe, brotliDecompressSync(readFileSync(`${exe}.br`)))
      if (!WINDOWS) chmodSync(exe, 0o755)
      rmSync(`${exe}.br`)
    },
    exe: (dir) => join(dir, GROK_EXE)
  },
  antigravity: {
    label: 'Antigravity',
    version: '1.4.1',
    size: '230 MB',
    async install(dir) {
      const zip = ANTIGRAVITY_ZIPS[PLATFORM]
      if (!zip) throw new Error(`Antigravity no trae un programa para esta computadora (${PLATFORM}).`)
      const response = await fetch(`https://dl.google.com/agy-extensions/releases/${zip.url}`)
      if (!response.ok) throw new Error(`Google respondió ${response.status} al pedir Antigravity.`)
      const buffer = Buffer.from(await response.arrayBuffer())
      assertSha256(buffer, zip.sha256)
      const file = join(dir, 'antigravity.zip')
      writeFileSync(file, buffer)
      const unpack = process.platform === 'linux'
        ? await execOut('unzip', ['-o', '-q', file, '-d', dir], { timeout: 300_000 })
        : await execOut(WINDOWS ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar', ['-xf', file, '-C', dir], { timeout: 300_000 })
      rmSync(file, { force: true })
      if (unpack.code !== 0) throw new Error(`No se pudo descomprimir Antigravity${process.platform === 'linux' ? ' (instala unzip)' : ''}.`)
      if (!WINDOWS) for (const name of readdirSync(dir)) chmodSync(join(dir, name), 0o755)
    },
    exe: (dir) => join(dir, WINDOWS ? 'agy_acp_server.exe' : 'agy_acp_server.par')
  }
}

const DOWNLOADING = '.bajando'
const engineDir = (id) => join(AGENTS_DIR, id, ENGINES[id].version)
const installing = new Map()
const installErrors = new Map()

/** El programa del motor si está completo; `null` si falta o se está bajando. */
export function enginePath(id) {
  if (installing.has(id)) return null
  const dir = engineDir(id)
  if (existsSync(join(dir, DOWNLOADING))) return null
  const exe = ENGINES[id].exe(dir)
  return exe && existsSync(exe) ? exe : null
}

/** Baja el motor si falta. Si ya se está bajando, espera esa misma descarga. */
function ensureEngine(id) {
  const ready = enginePath(id)
  if (ready) return Promise.resolve(ready)
  if (installing.has(id)) return installing.get(id)
  installErrors.delete(id)
  const engine = ENGINES[id]
  const download = (async () => {
    const dir = engineDir(id)
    // Lo de otra versión o de una descarga cortada se va: npm daría por instalado un paquete a medias.
    rmSync(join(AGENTS_DIR, id), { recursive: true, force: true })
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, DOWNLOADING), '')
    await limitInstalls(() => engine.install(dir))
    rmSync(join(dir, DOWNLOADING))
    const exe = engine.exe(dir)
    if (!exe || !existsSync(exe)) throw new Error(`${engine.label} no trae un programa para esta computadora (${PLATFORM}).`)
    return exe
  })()
  installing.set(id, download)
  download.then(
    () => installing.delete(id),
    (error) => {
      installing.delete(id)
      installErrors.set(id, `No se pudo descargar ${engine.label}: ${error.message}`)
    }
  )
  return download
}

// ---------------------------------------------------------------------------------------------------------------------
// JSON-RPC por líneas (Sloth: server/rpc-lineas.ts): Codex app-server y los agentes ACP

export class LineRpc {
  constructor(name, command, args, { cwd, env }, events) {
    this.name = name
    this.events = events
    this.next = 0
    this.pending = new Map()
    this.buffer = ''
    this.stderr = ''
    this.closed = false
    this.proc = spawn(command, args, { cwd, env, windowsHide: true, stdio: 'pipe' })
    this.proc.stdout.setEncoding('utf8')
    this.proc.stdout.on('data', (data) => this.read(data))
    this.proc.stderr.setEncoding('utf8')
    this.proc.stderr.on('data', (data) => {
      this.stderr = (this.stderr + data).slice(-4000)
      for (const line of data.split('\n')) if (line.trim()) this.events.onText?.(line.trim())
    })
    this.proc.on('error', (error) => this.finish(error))
    this.proc.on('exit', (code) => this.finish(new Error(`${name} se cerró (código ${code})${this.lastError()}.`), false))
    this.proc.stdin.on('error', (error) => this.finish(error))
  }

  lastError() {
    const line = stripAnsi(this.stderr).trim().split('\n').pop()?.trim()
    return line ? `: ${line.slice(0, 300)}` : ''
  }

  read(chunk) {
    this.buffer += chunk
    let index
    while ((index = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, index).replace(/\r$/, '')
      this.buffer = this.buffer.slice(index + 1)
      if (!line.trim()) continue
      let message
      try {
        message = JSON.parse(line)
      } catch {
        this.events.onText?.(line.trim())
        continue
      }
      if (message.method && message.id !== undefined) void this.answer(message.id, message.method, message.params)
      else if (message.method) this.events.onNotify?.(message.method, message.params)
      else if (typeof message.id === 'number') {
        const waiting = this.pending.get(message.id)
        if (!waiting) continue
        clearTimeout(waiting.timer)
        this.pending.delete(message.id)
        if (message.error) waiting.reject(new Error(message.error.message ?? 'Error del agente.'))
        else waiting.resolve(message.result)
      }
    }
  }

  async answer(id, method, params) {
    try {
      this.write({ jsonrpc: '2.0', id, result: (await this.events.onRequest?.(method, params)) ?? null })
    } catch (error) {
      this.write({ jsonrpc: '2.0', id, error: { code: -32601, message: error instanceof Error ? error.message : String(error) } })
    }
  }

  write(message) {
    if (!this.closed) this.proc.stdin.write(JSON.stringify(message) + '\n')
  }

  /** Sin `wait` (0), espera lo que tarde. */
  request(method, params = {}, wait = 60_000) {
    if (this.closed) return Promise.reject(new Error(`${this.name} ya está cerrado.`))
    const id = ++this.next
    return new Promise((resolve, reject) => {
      const timer = wait
        ? setTimeout(() => {
            this.pending.delete(id)
            reject(new Error(`${this.name} no contestó a tiempo (${method}).`))
          }, wait)
        : undefined
      this.pending.set(id, { resolve, reject, timer })
      this.write({ jsonrpc: '2.0', id, method, params })
    })
  }

  notify(method, params = {}) {
    this.write({ jsonrpc: '2.0', method, params })
  }

  close() {
    this.finish(undefined, true)
  }

  finish(error, kill = true) {
    if (this.closed) return
    this.closed = true
    for (const waiting of this.pending.values()) {
      clearTimeout(waiting.timer)
      waiting.reject(error ?? new Error(`Se cerró ${this.name}.`))
    }
    this.pending.clear()
    if (kill) killTree(this.proc)
    this.events.onClose?.(error)
  }
}

function killTree(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  if (WINDOWS && child.pid) spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on('error', () => child.kill())
  else child.kill()
}

// ---------------------------------------------------------------------------------------------------------------------
// Cuentas (Sloth: cuenta.ts, cuenta-codex.ts, antigravity.ts), una por usuario

/** Mientras se conecta: el enlace, el código que muestra el agente y si espera que se le pegue uno. */
const logins = new Map()
const loginError = new Map()
/** La cuenta se pregunta como mucho cada 10 s: preguntar es arrancar el programa del agente. */
const statusCache = new Map()

function endLogin(key) {
  logins.delete(key)
  statusCache.delete(key)
}

/**
 * El inicio de sesión de la CLI, sin terminal: imprime el enlace oficial y espera. Claude espera además el código que
 * da su página (se pega en Uxideoar); Grok muestra un código para confirmar en la página de xAI.
 */
function loginByProcess(ctx, id, command, args, env) {
  const key = keyOf(ctx, id)
  const login = { starting: true }
  logins.set(key, login)
  const child = spawn(command, args, { cwd: ctx.home, env, windowsHide: true, stdio: 'pipe' })
  login.child = child
  login.cancel = () => killTree(child)
  let output = ''
  const read = (chunk) => {
    output = (output + stripAnsi(chunk)).slice(-8000)
    const url = /https:\/\/[^\s"'<>]+/.exec(output)?.[0]
    if (url && !login.url) {
      login.url = url
      login.starting = false
      login.needsCode = /paste code/i.test(output) || id === 'claude-code'
    }
    const code = /^\s*([A-Z0-9]{4}-[A-Z0-9]{4})\s*$/m.exec(output)?.[1]
    if (code) login.userCode = code
  }
  child.stdout.on('data', read)
  child.stderr.on('data', read)
  child.stdin.on('error', () => {})
  const timer = setTimeout(() => killTree(child), LOGIN_WAIT_MS)
  child.on('error', (error) => loginError.set(key, `No se pudo abrir el inicio de sesión: ${error.message}`))
  child.on('exit', () => {
    clearTimeout(timer)
    if (logins.get(key) !== login) return
    void ACCOUNTS[id]
      .status(ctx)
      .catch(() => ({ connected: false }))
      .then((account) => {
        if (logins.get(key) !== login) return
        if (!account.connected) loginError.set(key, 'No se terminó de iniciar sesión. Vuelve a intentarlo.')
        endLogin(key)
      })
  })
}

// Claude: `claude auth status --json` sale con 1 sin sesión, pero escribe el JSON igual.
const claude = {
  async status(ctx) {
    const exe = enginePath('claude-code')
    if (!exe) return { connected: false }
    const out = await execOut(exe, ['auth', 'status', '--json'], { env: ctx.env(), timeout: 15_000, cwd: ctx.home })
    try {
      const data = JSON.parse(out.stdout)
      return { connected: !!data.loggedIn, who: data.email, plan: data.subscriptionType }
    } catch {
      return { connected: false }
    }
  },
  login(ctx, exe) {
    loginByProcess(ctx, 'claude-code', exe, ['auth', 'login', '--claudeai'], ctx.env())
  },
  async logout(ctx, exe) {
    await execOut(exe, ['auth', 'logout'], { env: ctx.env(), timeout: 30_000, cwd: ctx.home })
  }
}

// Codex: su app-server oficial por JSON-RPC, uno por usuario. Las credenciales las guarda Codex en su CODEX_HOME.
const CODEX_CONFIG = ['-c', 'model_provider="openai"', '-c', 'forced_login_method="chatgpt"']
const codexClients = new Map()
const codexLimits = new Map()

function codexClient(ctx) {
  const existing = codexClients.get(ctx.uid)
  if (existing && !existing.closed) {
    clearTimeout(existing.idle)
    return existing
  }
  const exe = enginePath('codex')
  if (!exe) throw new Error('Codex aún no está instalado.')
  const key = keyOf(ctx, 'codex')
  mkdirSync(join(ctx.home, '.codex'), { recursive: true })
  const rpc = new LineRpc('Codex', exe, ['app-server', '--listen', 'stdio://', ...CODEX_CONFIG], { cwd: ctx.home, env: ctx.env() }, {
    onNotify(method, params) {
      if (method !== 'account/login/completed') return
      const login = logins.get(key)
      if (!login || params?.loginId !== login.loginId) return
      endLogin(key)
      codexLimits.delete(ctx.uid)
      if (!params.success) loginError.set(key, params.error ?? 'No se pudo conectar la cuenta de ChatGPT.')
      codexRest(ctx)
    },
    onRequest() {
      throw new Error('No se admiten peticiones interactivas.')
    },
    onClose() {
      if (codexClients.get(ctx.uid) === rpc) codexClients.delete(ctx.uid)
      if (logins.has(key)) {
        endLogin(key)
        loginError.set(key, 'Se cerró el inicio de sesión. Vuelve a intentarlo.')
      }
    }
  })
  rpc.ready = rpc
    .request('initialize', { clientInfo: { name: 'uxideoar', title: 'Uxideoar', version: VERSION } })
    .then(() => rpc.notify('initialized'))
  rpc.ready.catch(() => {})
  codexClients.set(ctx.uid, rpc)
  return rpc
}

/** Se cierra un minuto después de usarse, salvo mientras se espera un inicio de sesión. */
function codexRest(ctx) {
  const rpc = codexClients.get(ctx.uid)
  if (!rpc) return
  clearTimeout(rpc.idle)
  if (!logins.has(keyOf(ctx, 'codex'))) rpc.idle = setTimeout(() => rpc.close(), 60_000).unref()
}

/** Las cuotas de Codex en ventanas con nombre (Sloth: limites-codex.ts). */
export function codexWindows(response) {
  const groups = response?.rateLimitsByLimitId && Object.keys(response.rateLimitsByLimitId).length
    ? Object.entries(response.rateLimitsByLimitId)
    : response?.rateLimits ? [[response.rateLimits.limitId ?? 'codex', response.rateLimits]] : []
  const windows = []
  for (const [id, limit] of groups) {
    for (const [position, w] of [limit?.primary, limit?.secondary].entries()) {
      if (!w || !Number.isFinite(w.usedPercent)) continue
      const mins = w.windowDurationMins
      const name = typeof mins === 'number' && mins > 0
        ? mins >= 43200 ? 'Mes' : mins >= 10080 ? 'Semana' : mins === 300 ? 'Sesión de 5 horas' : mins >= 60 ? `Sesión de ${mins / 60} horas` : `Sesión de ${mins} minutos`
        : position === 0 ? 'Sesión' : 'Semana'
      const resets = typeof w.resetsAt === 'number' && w.resetsAt > 0 ? new Date(w.resetsAt * 1000) : undefined
      windows.push({
        name: id === 'codex' ? name : `${name} · ${limit.limitName || id}`,
        used: Math.max(0, Math.min(100, w.usedPercent)),
        resetsAt: resets && Number.isFinite(resets.getTime()) ? resets.toISOString() : undefined
      })
    }
  }
  return windows
}

const codex = {
  async status(ctx) {
    if (!enginePath('codex')) return { connected: false }
    const rpc = codexClient(ctx)
    try {
      await rpc.ready
      const result = await rpc.request('account/read', { refreshToken: false }, 20_000)
      const account = result?.account
      return { connected: account?.type === 'chatgpt', who: account?.email, plan: account?.planType }
    } finally {
      codexRest(ctx)
    }
  },
  async login(ctx) {
    const key = keyOf(ctx, 'codex')
    const rpc = codexClient(ctx)
    logins.set(key, { starting: true, cancel: () => rpc.close() })
    await rpc.ready
    const result = await rpc.request('account/login/start', { type: 'chatgpt' })
    logins.set(key, { loginId: result.loginId, url: result.authUrl, cancel: () => rpc.close() })
  },
  async logout(ctx, exe) {
    codexClients.get(ctx.uid)?.close()
    codexLimits.delete(ctx.uid)
    await execOut(exe, ['logout', ...CODEX_CONFIG], { env: ctx.env(), timeout: 30_000, cwd: ctx.home })
  },
  /** Sin abrir un turno ni gastar tokens. Un minuto de caché. */
  limits(ctx) {
    const cached = codexLimits.get(ctx.uid)
    if (cached && Date.now() - cached.at < 60_000) return cached.value
    const value = (async () => {
      const rpc = codexClient(ctx)
      try {
        await rpc.ready
        return codexWindows(await rpc.request('account/rateLimits/read', {}, 20_000))
      } finally {
        codexRest(ctx)
      }
    })()
    codexLimits.set(ctx.uid, { at: Date.now(), value })
    value.catch(() => codexLimits.delete(ctx.uid))
    return value
  }
}

// Grok: `grok models` dice si hay sesión. `--device-auth` da un enlace y un código, sin terminal ni puerto local.
const GROK_ENV = { GROK_DISABLE_AUTOUPDATER: '1' }
const grok = {
  async status(ctx) {
    const exe = enginePath('grok-build')
    if (!exe) return { connected: false }
    const loggedIn = (text) => /logged in/i.test(text) && !/not (authenticated|logged in)/i.test(text)
    const ask = async () => stripAnsi((await execOut(exe, ['models'], { env: ctx.env(GROK_ENV), cwd: ctx.home })).stdout)
    // Con la sesión vencida, la primera pregunta la renueva.
    return { connected: loggedIn(await ask()) || loggedIn(await ask()) }
  },
  login(ctx, exe) {
    loginByProcess(ctx, 'grok-build', exe, ['login', '--device-auth'], ctx.env(GROK_ENV))
  },
  async logout(ctx, exe) {
    await execOut(exe, ['logout'], { env: ctx.env(GROK_ENV), cwd: ctx.home })
  }
}

// Antigravity: su sesión de Google va en la carpeta del usuario (`GEMINI_HOME`).
const agyToken = (ctx) => join(ctx.agyHome, 'antigravity-acp', 'acp_token.json')
const agySettings = (ctx) => join(ctx.agyHome, 'antigravity-acp', 'settings.json')
const AGY_LINK = /Open the following link to authenticate the ACP server:\s*(\S+)/i
/** Desempaca cientos de MB en cada arranque: en una computadora lenta pasa de los 3 min. */
const AGY_UNPACK_MS = 10 * 60_000
const AGY_IDLE_MS = 10 * 60_000

const antigravity = {
  async status(ctx) {
    return { connected: !!enginePath('antigravity') && existsSync(agyToken(ctx)) && !logins.has(keyOf(ctx, 'antigravity')) }
  },
  /** El servidor ACP imprime el enlace de Google y espera en su puerto local a que vuelva. */
  login(ctx) {
    const key = keyOf(ctx, 'antigravity')
    const login = { starting: true }
    logins.set(key, login)
    closeShared(ctx, 'antigravity')
    const connection = acpConnection(ctx, 'antigravity', {
      onText(line) {
        const match = AGY_LINK.exec(line)
        if (match) {
          login.url = match[1]
          login.starting = false
        }
      }
    })
    login.cancel = () => connection.rpc.close()
    connection.ready
      .then(() => releaseShared(ctx, 'antigravity'))
      .catch((error) => {
        if (logins.get(key) === login) loginError.set(key, existsSync(agyToken(ctx)) ? error.message : `No se terminó de iniciar sesión (${error.message}).`)
      })
      .finally(() => {
        if (logins.get(key) === login) endLogin(key)
      })
  },
  async logout(ctx) {
    closeShared(ctx, 'antigravity')
    rmSync(agyToken(ctx), { force: true })
  }
}

const ACCOUNTS = { 'claude-code': claude, codex, 'grok-build': grok, antigravity }

// ---------------------------------------------------------------------------------------------------------------------
// ACP (Sloth: server/acp.ts): Grok y Antigravity

/** Cómo se lanza cada agente ACP. Sin permisos de herramientas: cualquier petición se rechaza. */
const ACP = {
  'grok-build': {
    launch: (exe, ctx) => ({ command: exe, args: ['agent', 'stdio'], env: ctx.env(GROK_ENV) }),
    shared: false
  },
  antigravity: {
    launch(exe, ctx) {
      if (!existsSync(agySettings(ctx))) {
        mkdirSync(dirname(agySettings(ctx)), { recursive: true })
        writeFileSync(agySettings(ctx), JSON.stringify({ auth: { type: 'oauth-personal' } }, null, 2))
      }
      const temp = join(tmpdir(), `uxideoar-agy-${randomBytes(3).toString('hex')}`)
      mkdirSync(temp, { recursive: true })
      return {
        command: exe,
        args: process.platform === 'linux' ? ['--uid='] : [],
        env: ctx.env({
          GEMINI_HOME: ctx.agyHome,
          AGY_ACP_FORCE_FILE_STORAGE: '1',
          PYTHONUNBUFFERED: '1',
          ANTIGRAVITY_HARNESS_PATH: join(dirname(exe), WINDOWS ? 'localharness_external.exe' : 'localharness_external'),
          ...(WINDOWS ? { TEMP: temp, TMP: temp } : { TMPDIR: temp })
        }),
        cleanup: () => setTimeout(() => void rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 1000 }).catch(() => {}), 3000).unref()
      }
    },
    // Solo ofrece todos sus modelos a clientes que conoce (T3 Code y Sloth se presentan como Zed).
    clientInfo: { name: 'zed', version: '0.0.0' },
    authenticate: 'oauth-personal',
    initWait: AGY_UNPACK_MS,
    shared: true
  }
}

const sharedConnections = new Map()

/** Un proceso ACP con su `initialize` (y su `authenticate`). Los textos de cada sesión llegan a `listeners`. */
function acpConnection(ctx, id, { onText } = {}) {
  const spec = ACP[id]
  const exe = enginePath(id)
  if (!exe) throw new Error(`${ENGINES[id].label} aún no está instalado.`)
  const key = keyOf(ctx, id)
  const launch = spec.launch(exe, ctx)
  const connection = { listeners: new Map(), uses: 0 }
  connection.rpc = new LineRpc(ENGINES[id].label, launch.command, launch.args, { cwd: ctx.home, env: launch.env }, {
    onText,
    onNotify(method, params) {
      if (method !== 'session/update') return
      connection.listeners.get(params?.sessionId)?.(params.update)
    },
    onRequest(method) {
      if (method === 'session/request_permission') return { outcome: { outcome: 'cancelled' } }
      throw new Error('Responde solo con texto: no hay herramientas.')
    },
    onClose() {
      launch.cleanup?.()
      if (sharedConnections.get(key) === connection) sharedConnections.delete(key)
    }
  })
  connection.ready = (async () => {
    await connection.rpc.request('initialize', {
      protocolVersion: 1,
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
      clientInfo: spec.clientInfo ?? { name: 'uxideoar', version: VERSION }
    }, spec.initWait ?? 180_000)
    if (spec.authenticate) await connection.rpc.request('authenticate', { methodId: spec.authenticate }, LOGIN_WAIT_MS)
  })()
  connection.ready.catch(() => sharedConnections.get(key) === connection && sharedConnections.delete(key))
  if (spec.shared) sharedConnections.set(key, connection)
  return connection
}

function closeShared(ctx, id) {
  const key = keyOf(ctx, id)
  const connection = sharedConnections.get(key)
  sharedConnections.delete(key)
  connection?.rpc.close()
}

/** La compartida se cierra un rato después del último uso, para no pagar el arranque en cada borrador. */
function releaseShared(ctx, id) {
  const connection = sharedConnections.get(keyOf(ctx, id))
  if (!connection || --connection.uses > 0) return
  connection.uses = 0
  clearTimeout(connection.idle)
  connection.idle = setTimeout(() => closeShared(ctx, id), AGY_IDLE_MS)
  connection.idle.unref()
}

/** Antigravity devuelve los errores del modelo como si fueran su respuesta (Sloth: errorAntigravity). */
export function antigravityError(text) {
  const t = String(text ?? '').trim()
  if (t.length > 2000) return null
  if (/^Usage Limit Reached\b/i.test(t)) {
    const when = /reset in ([^.\n]+)/i.exec(t)?.[1]
    return `Se acabó tu cuota de Antigravity.${when ? ` Se renueva en ${when}.` : ''}`
  }
  if (/\btokens?\b/i.test(t) && /exceed|too long|maximum/i.test(t) && /^(?:Error:?\s*)?(?:Requested token count|The input\b|Prompt is too long|Input length)/i.test(t)) {
    return 'El texto se pasó del tamaño que aguanta el modelo.'
  }
  return null
}

async function acpTurn(ctx, id, prompt, cwd) {
  const spec = ACP[id]
  if (id === 'antigravity' && !existsSync(agyToken(ctx))) throw new Error('Inicia sesión con tu cuenta de Google en la tarjeta de Antigravity.')
  let connection = spec.shared ? sharedConnections.get(keyOf(ctx, id)) : undefined
  if (!connection || connection.rpc.closed) connection = acpConnection(ctx, id)
  if (spec.shared) {
    connection.uses++
    clearTimeout(connection.idle)
  }
  try {
    await connection.ready
    const session = await connection.rpc.request('session/new', { cwd, mcpServers: [] }, 180_000)
    let text = ''
    connection.listeners.set(session.sessionId, (update) => {
      if (update?.sessionUpdate === 'agent_message_chunk' && update.content?.type === 'text') text += update.content.text
    })
    try {
      const result = await connection.rpc.request('session/prompt', { sessionId: session.sessionId, prompt: [{ type: 'text', text: prompt }] }, RUN_TIMEOUT_MS)
      if (result?.stopReason === 'refusal') throw new Error(`${ENGINES[id].label} se negó a responder.`)
    } finally {
      connection.listeners.delete(session.sessionId)
    }
    const known = id === 'antigravity' ? antigravityError(text) : null
    if (known) throw new Error(known)
    return text.trim()
  } finally {
    if (spec.shared) releaseShared(ctx, id)
    else connection.rpc.close()
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Turnos

/** Un turno a la vez por usuario y motor: una suscripción es una persona, no un pool. */
const queues = new Map()
function enqueue(key, task) {
  const next = (queues.get(key) ?? Promise.resolve()).catch(() => undefined).then(task)
  queues.set(key, next)
  return next
}

function runOnce(id, exe, args, { cwd, env, stdin }) {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { cwd, env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new Error(`${ENGINES[id].label} tardó más de ${RUN_TIMEOUT_MS / 1000} s.`))
    }, RUN_TIMEOUT_MS)
    child.stdout.on('data', (chunk) => (stdout += chunk))
    child.stderr.on('data', (chunk) => (stderr = (stderr + chunk).slice(-4000)))
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(new Error(`No se pudo ejecutar ${ENGINES[id].label}: ${error.message}`))
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      if (code === 0) return resolve(stdout)
      const detail = stripAnsi(stderr || stdout).trim().slice(-400)
      const hint = /auth|login|sign.?in|unauthori|credential/i.test(detail) ? ' Vuelve a iniciar sesión en su tarjeta.' : ''
      reject(new Error(`${ENGINES[id].label} terminó con código ${code}. ${detail}${hint}`))
    })
    child.stdin.end(stdin ?? '')
  })
}

async function runEngine(ctx, id, variant, prompt) {
  const exe = enginePath(id)
  if (!exe) throw new Error(`${ENGINES[id].label} no está instalado. Inicia sesión desde su tarjeta.`)
  // Carpeta vacía y desechable: el agente no ve ningún archivo.
  const cwd = await mkdtemp(join(tmpdir(), 'uxideoar-turno-'))
  try {
    if (id === 'claude-code') {
      const args = ['-p', '--output-format', 'text', ...(variant ? ['--model', variant] : [])]
      return stripAnsi(await runOnce(id, exe, args, { cwd, env: ctx.env(), stdin: prompt })).trim()
    }
    if (id === 'codex') {
      const last = join(cwd, 'last-message.txt')
      const args = ['exec', ...CODEX_CONFIG, '--skip-git-repo-check', '--sandbox', 'read-only', '--color', 'never', '-C', cwd, '--output-last-message', last, ...(variant ? ['--model', variant] : []), '-']
      const out = await runOnce(id, exe, args, { cwd, env: ctx.env(), stdin: prompt })
      const text = await readFile(last, 'utf8').catch(() => '')
      return (text.trim() || stripAnsi(out)).trim()
    }
    return await acpTurn(ctx, id, variant ? `${prompt}\n\n(Modelo preferido: ${variant})` : prompt, cwd)
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
}

/** Chat messages flattened into one prompt, since the agents take a single turn. */
export function promptFrom(messages) {
  const parts = []
  for (const message of messages) {
    const content =
      typeof message?.content === 'string'
        ? message.content
        : Array.isArray(message?.content)
          ? message.content.map((part) => (typeof part?.text === 'string' ? part.text : '')).join('\n')
          : ''
    if (!content.trim()) continue
    if (message.role === 'system') parts.push(`Instrucciones:\n${content}`)
    else if (message.role === 'assistant') parts.push(`Respuesta anterior:\n${content}`)
    else parts.push(content)
  }
  parts.push('Responde solo con el texto pedido. No ejecutes comandos ni edites archivos.')
  return parts.join('\n\n')
}

export function parseModel(raw) {
  const [id, variant] = String(raw ?? '').split(':', 2)
  if (!ENGINES[id]) return null
  if (variant && !VARIANT_PATTERN.test(variant)) return null
  return { id, variant: variant || null }
}

// ---------------------------------------------------------------------------------------------------------------------
// Estado y acciones de cada motor, por usuario

async function accountOf(ctx, id, fresh = false) {
  if (!enginePath(id)) return { connected: false }
  const key = keyOf(ctx, id)
  const cached = statusCache.get(key)
  if (!fresh && !logins.has(key) && cached && Date.now() - cached.at < 10_000) return cached.value
  const value = await ACCOUNTS[id].status(ctx).catch((error) => ({ connected: false, error: error.message }))
  if (!logins.has(key)) statusCache.set(key, { at: Date.now(), value })
  return value
}

export async function engineStatus(ctx, id, { fresh = false } = {}) {
  const engine = ENGINES[id]
  const key = keyOf(ctx, id)
  const installed = !!enginePath(id)
  const account = installed ? await accountOf(ctx, id, fresh) : { connected: false }
  const login = logins.get(key)
  let limits = null
  if (id === 'codex' && account.connected) limits = await codex.limits(ctx).catch(() => null)
  return {
    id,
    label: engine.label,
    version: engine.version,
    size: engine.size,
    installed,
    installing: installing.has(id),
    installError: installErrors.get(id) ?? null,
    account: {
      connected: !!account.connected,
      who: account.who ?? null,
      plan: account.plan ?? null,
      connecting: login
        ? { url: login.url ?? null, userCode: login.userCode ?? null, needsCode: !!login.needsCode, codeSent: !!login.codeSent, starting: !login.url }
        : null,
      error: loginError.get(key) ?? account.error ?? null
    },
    limits
  }
}

/** Si falta el agente, primero se baja (mientras, la tarjeta dice que se está descargando). */
async function startLogin(ctx, id) {
  const key = keyOf(ctx, id)
  if (logins.has(key)) return
  loginError.delete(key)
  statusCache.delete(key)
  const fail = (error) => {
    endLogin(key)
    loginError.set(key, error.message)
  }
  const ready = enginePath(id)
  if (ready) return Promise.resolve(ACCOUNTS[id].login(ctx, ready)).catch(fail)
  const waiting = { starting: true }
  logins.set(key, waiting)
  ensureEngine(id)
    .then((exe) => {
      if (logins.get(key) !== waiting) return
      logins.delete(key)
      return ACCOUNTS[id].login(ctx, exe)
    })
    .catch(fail)
}

function sendCode(ctx, id, code) {
  const login = logins.get(keyOf(ctx, id))
  if (!login?.child || !login.needsCode) throw new Error('Este inicio de sesión no espera un código.')
  const clean = String(code ?? '').trim()
  if (!clean || clean.length > 2000 || /\s/.test(clean)) throw new Error('El código no es válido.')
  login.child.stdin.write(`${clean}\n`)
  login.codeSent = true
}

function cancelLogin(ctx, id) {
  const key = keyOf(ctx, id)
  const login = logins.get(key)
  endLogin(key)
  login?.cancel?.()
}

async function logout(ctx, id) {
  cancelLogin(ctx, id)
  const exe = enginePath(id)
  loginError.delete(keyOf(ctx, id))
  if (exe) await ACCOUNTS[id].logout(ctx, exe)
  statusCache.delete(keyOf(ctx, id))
}

// ---------------------------------------------------------------------------------------------------------------------
// HTTP (solo loopback, con el token del backend)

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

const fail = (res, status, message, type = 'invalid_request_error') => send(res, status, { error: { message, type } })

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('too_large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

const readJson = async (req) => {
  const raw = await readBody(req)
  return raw ? JSON.parse(raw) : {}
}

export function createAgentsServer(token) {
  const expected = Buffer.from(token)
  const authorized = (req) => {
    const header = req.headers.authorization ?? ''
    const given = Buffer.from(header.startsWith('Bearer ') ? header.slice(7).trim() : '')
    return given.length === expected.length && timingSafeEqual(given, expected)
  }

  return createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://agents')
    const path = url.pathname.replace(/\/+$/, '')
    try {
      if (path === '/health') return send(res, 200, { ok: true, version: VERSION })
      if (!authorized(req)) return fail(res, 401, 'Token inválido.', 'authentication_error')

      const scoped = path.match(/^\/u\/(\d{1,12})\/v1(\/.*)$/)
      if (!scoped) return fail(res, 404, 'Ruta desconocida.', 'not_found_error')
      const ctx = userContext(scoped[1])
      const rest = scoped[2]

      const engineRoute = rest.match(/^\/engines\/([\w-]+)(?:\/(login|code|cancel|logout))?$/)
      if (engineRoute) {
        const [, id, action] = engineRoute
        if (!ENGINES[id]) return fail(res, 404, 'Motor desconocido.', 'not_found_error')
        if (req.method === 'GET' && !action) return send(res, 200, await engineStatus(ctx, id))
        if (req.method !== 'POST' || !action) return fail(res, 405, 'Método no admitido.')
        if (action === 'login') await startLogin(ctx, id)
        if (action === 'code') {
          try {
            sendCode(ctx, id, (await readJson(req)).code)
          } catch (error) {
            return fail(res, 400, error.message)
          }
        }
        if (action === 'cancel') cancelLogin(ctx, id)
        if (action === 'logout') await logout(ctx, id)
        return send(res, 200, await engineStatus(ctx, id, { fresh: action === 'logout' }))
      }

      const single = rest.match(/^\/models\/([\w.:\-]+)$/)
      if (req.method === 'GET' && single) {
        const parsed = parseModel(single[1])
        if (!parsed || !enginePath(parsed.id)) return fail(res, 404, 'El agente aún no está instalado. Inicia sesión desde su tarjeta.', 'not_found_error')
        const account = await accountOf(ctx, parsed.id, true)
        if (!account.connected) return fail(res, 409, 'Inicia sesión con tu cuenta desde su tarjeta.', 'authentication_error')
        return send(res, 200, { id: parsed.id, object: 'model', owned_by: 'uxideoar' })
      }

      if (req.method === 'POST' && rest === '/chat/completions') {
        let body
        try {
          body = await readJson(req)
        } catch (error) {
          return fail(res, error?.message === 'too_large' ? 413 : 400, 'Cuerpo inválido.')
        }
        const parsed = parseModel(body?.model)
        if (!parsed) return fail(res, 400, `Modelo desconocido. Usa uno de: ${Object.keys(ENGINES).join(', ')}.`)
        const prompt = promptFrom(Array.isArray(body.messages) ? body.messages : [])
        if (prompt.length > MAX_PROMPT_CHARS) return fail(res, 413, 'El texto es demasiado largo.')
        try {
          // Un solo turno por usuario (con cualquier agente) y un tope para todo el servidor.
          const content = await enqueue(ctx.uid, () => limitRuns(() => runEngine(ctx, parsed.id, parsed.variant, prompt)))
          if (!content) return fail(res, 502, `${ENGINES[parsed.id].label} no devolvió texto.`, 'api_error')
          return send(res, 200, {
            id: `chatcmpl-${randomBytes(8).toString('hex')}`,
            object: 'chat.completion',
            created: Math.floor(Date.now() / 1000),
            model: body.model,
            choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }]
          })
        } catch (error) {
          return fail(res, 502, error.message, 'api_error')
        }
      }

      return fail(res, 404, 'Ruta desconocida.', 'not_found_error')
    } catch (error) {
      return fail(res, 500, error instanceof Error ? error.message : String(error), 'api_error')
    }
  })
}

/** Cierra todo lo que sigue vivo: app-servers de Codex, Antigravity y los inicios de sesión abiertos. */
export function shutdownAgents() {
  for (const rpc of codexClients.values()) rpc.close()
  for (const connection of sharedConnections.values()) connection.rpc.close()
  sharedConnections.clear()
  for (const login of logins.values()) login.cancel?.()
  logins.clear()
}

// ---------------------------------------------------------------------------------------------------------------------
// Arranque

function argValue(name, fallback) {
  const index = process.argv.indexOf(name)
  return index > -1 && process.argv[index + 1] ? process.argv[index + 1] : fallback
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href

if (isMain) {
  const token = process.env.UXIDEOAR_BRIDGE_TOKEN?.trim()
  if (!token || token.length < 24) {
    console.error('Falta UXIDEOAR_BRIDGE_TOKEN: este proceso lo arranca el backend de Uxideoar.')
    process.exit(1)
  }
  const server = createAgentsServer(token)
  const stop = () => {
    shutdownAgents()
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 3000).unref()
  }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  // Si el backend se va (incluso sin avisar), su lado del pipe se cierra y este proceso también.
  process.stdin.on('end', stop)
  process.stdin.on('error', stop)
  process.stdin.resume()
  server.listen(Number(argValue('--port', '0')), argValue('--host', '127.0.0.1'), () => {
    console.log(`UXIDEOAR_AGENTS_READY ${server.address().port}`)
  })
}
