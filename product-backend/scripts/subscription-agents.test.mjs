/**
 * Pruebas de los agentes de suscripción con programas falsos en lugar de los oficiales.
 * Uso: node --test scripts/subscription-agents.test.mjs
 */
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, before, test } from 'node:test'

const HOME = mkdtempSync(join(tmpdir(), 'uxideoar-agents-test-'))
const TOKEN = 'token-de-prueba-0123456789abcdef'
process.env.UXIDEOAR_BRIDGE_HOME = HOME
// Llaves que nunca deben llegar a los agentes.
process.env.ANTHROPIC_API_KEY = 'sk-ant-fuga'
process.env.OPENAI_API_KEY = 'sk-fuga'
process.env.XAI_API_KEY = 'xai-fuga'
process.env.DATABASE_URL = 'postgres://fuga'

const agents = await import('./subscription-agents.mjs')
const { ENGINES } = agents

const LEAK = `const leaked = ['ANTHROPIC_API_KEY','OPENAI_API_KEY','XAI_API_KEY','DATABASE_URL','UXIDEOAR_BRIDGE_HOME'].filter((k) => process.env[k]);
const fs = require('node:fs'), path = require('node:path');`

const RPC = `
const send = (m) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\\n');
let buffer = '';
process.stdin.on('data', (d) => {
  buffer += d;
  let i;
  while ((i = buffer.indexOf('\\n')) >= 0) {
    const line = buffer.slice(0, i); buffer = buffer.slice(i + 1);
    if (line.trim()) handle(JSON.parse(line));
  }
});
`

const FAKES = {
  'claude-code': `${LEAK}
const args = process.argv.slice(2);
const marker = path.join(process.env.CLAUDE_CONFIG_DIR, '.credentials.json');
if (args[0] === 'auth' && args[1] === 'status') {
  console.log(JSON.stringify(fs.existsSync(marker) ? { loggedIn: true, email: 'ana@ejemplo.com', subscriptionType: 'max' } : { loggedIn: false }));
} else if (args[0] === 'auth' && args[1] === 'login') {
  console.log('Opening browser to sign in…');
  console.log("If the browser didn't open, visit: https://claude.com/cai/oauth/authorize?code=true&state=s1");
  process.stdout.write('Paste code here if prompted > ');
  process.stdin.on('data', (d) => {
    if (String(d).trim() === 'codigo-valido#s1') { fs.mkdirSync(path.dirname(marker), { recursive: true }); fs.writeFileSync(marker, '{}'); process.exit(0); }
    process.exit(1);
  });
} else if (args[0] === 'auth' && args[1] === 'logout') {
  fs.rmSync(marker, { force: true });
} else if (args[0] === '-p') {
  let input = '';
  process.stdin.on('data', (d) => (input += d));
  process.stdin.on('end', () => console.log('claude dice: ' + (leaked.length ? 'FUGA ' + leaked : 'limpio') + ' | ' + input.split('\\n')[0]));
}`,
  codex: `${LEAK}
const args = process.argv.slice(2);
if (args[0] === 'app-server') {
  ${RPC}
  function handle(m) {
    if (m.method === 'initialize') return send({ id: m.id, result: {} });
    if (m.method === 'account/read') return send({ id: m.id, result: { account: { type: 'chatgpt', email: 'beto@ejemplo.com', planType: 'plus' } } });
    if (m.method === 'account/rateLimits/read') return send({ id: m.id, result: { rateLimits: { primary: { usedPercent: 42, windowDurationMins: 300, resetsAt: 1900000000 }, secondary: { usedPercent: 7, windowDurationMins: 10080 } } } });
    if (m.method === 'account/login/start') {
      send({ id: m.id, result: { loginId: 'l1', authUrl: 'https://auth.openai.com/oauth/authorize?x=1' } });
      setTimeout(() => send({ method: 'account/login/completed', params: { loginId: 'l1', success: true } }), 200);
    }
  }
} else if (args[0] === 'exec') {
  const out = args[args.indexOf('--output-last-message') + 1];
  let input = '';
  process.stdin.on('data', (d) => (input += d));
  process.stdin.on('end', () => fs.writeFileSync(out, 'codex dice: ' + (leaked.length ? 'FUGA ' + leaked : 'limpio')));
}`,
  'grok-build': `${LEAK}
const args = process.argv.slice(2);
const marker = path.join(process.env.HOME, '.grok', 'auth.json');
if (args[0] === 'models') console.log(fs.existsSync(marker) ? 'You are logged in with grok.com' : 'Not logged in');
else if (args[0] === 'login') {
  console.log('To sign in, open this URL in your browser:\\n\\n  https://accounts.x.ai/oauth2/device?user_code=ZYV7-VK56\\n\\nConfirm this code in your browser:\\n\\n  ZYV7-VK56\\n\\nWaiting for authorization...');
  setTimeout(() => { fs.mkdirSync(path.dirname(marker), { recursive: true }); fs.writeFileSync(marker, '{}'); process.exit(0); }, 400);
} else if (args[0] === 'agent') {
  ${RPC}
  function handle(m) {
    if (m.method === 'initialize') return send({ id: m.id, result: { protocolVersion: 1 } });
    if (m.method === 'session/new') return send({ id: m.id, result: { sessionId: 'g1' } });
    if (m.method === 'session/prompt') {
      send({ id: 99, method: 'session/request_permission', params: { options: [{ optionId: 'a', kind: 'allow_once' }] } });
      send({ method: 'session/update', params: { sessionId: 'g1', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'grok dice: ' + (leaked.length ? 'FUGA ' + leaked : 'limpio') } } } });
      return send({ id: m.id, result: { stopReason: 'end_turn' } });
    }
  }
}`,
  antigravity: `${LEAK}
const token = path.join(process.env.GEMINI_HOME, 'antigravity-acp', 'acp_token.json');
${RPC}
function handle(m) {
  if (m.method === 'initialize') return send({ id: m.id, result: { protocolVersion: 1 } });
  if (m.method === 'authenticate') {
    if (fs.existsSync(token)) return send({ id: m.id, result: {} });
    process.stderr.write('Open the following link to authenticate the ACP server: https://accounts.google.com/o/oauth2/auth?agy=1\\n');
    return setTimeout(() => { fs.writeFileSync(token, '{}'); send({ id: m.id, result: {} }); }, 1000);
  }
  if (m.method === 'session/new') return send({ id: m.id, result: { sessionId: 'a1' } });
  if (m.method === 'session/prompt') {
    send({ method: 'session/update', params: { sessionId: 'a1', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'agy dice: ' + (leaked.length ? 'FUGA ' + leaked : 'limpio') } } } });
    return send({ id: m.id, result: { stopReason: 'end_turn' } });
  }
}`
}

/** Pone el programa falso donde quedaría el bajado. */
function installFake(id) {
  const exe = ENGINES[id].exe(join(HOME, 'agentes', id, ENGINES[id].version))
  mkdirSync(dirname(exe), { recursive: true })
  writeFileSync(exe, `#!${process.execPath}\n${FAKES[id]}\n`)
  chmodSync(exe, 0o755)
}

let server
let base

before(async () => {
  server = agents.createAgentsServer(TOKEN)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  agents.shutdownAgents()
  await new Promise((resolve) => server.close(resolve))
  // El puerto de prueba debe quedar libre.
  await new Promise((resolve, reject) => {
    const probe = agents.createAgentsServer(TOKEN)
    probe.once('error', reject)
    probe.listen(Number(new URL(base).port), '127.0.0.1', () => probe.close(resolve))
  })
  rmSync(HOME, { recursive: true, force: true })
})

const call = (path, { method = 'GET', body, token = TOKEN } = {}) =>
  fetch(`${base}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  })

const engine = async (uid, id) => (await call(`/u/${uid}/v1/engines/${id}`)).json()
const act = async (uid, id, action, body) => (await call(`/u/${uid}/v1/engines/${id}/${action}`, { method: 'POST', body })).json()

const chat = async (uid, model) => {
  const res = await call(`/u/${uid}/v1/chat/completions`, { method: 'POST', body: { model, messages: [{ role: 'user', content: 'Hola' }] } })
  return { status: res.status, body: await res.json() }
}

const until = async (check, ms = 5000) => {
  const start = Date.now()
  while (Date.now() - start < ms) {
    const value = await check()
    if (value) return value
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('No ocurrió a tiempo.')
}

test('rechaza un token equivocado y rutas sin usuario', async () => {
  assert.equal((await call('/u/1/v1/engines/codex', { token: 'otro' })).status, 401)
  assert.equal((await call('/v1/engines/codex')).status, 404)
  assert.equal((await call('/u/x/v1/engines/codex')).status, 404)
  assert.equal((await fetch(`${base}/health`)).status, 200)
})

test('un motor sin bajar no está instalado y una descarga a medias no cuenta', async () => {
  const status = await engine(1, 'claude-code')
  assert.equal(status.installed, false)
  assert.equal(status.size, '290 MB')
  installFake('claude-code')
  const marker = join(HOME, 'agentes', 'claude-code', ENGINES['claude-code'].version, '.bajando')
  writeFileSync(marker, '')
  assert.equal(agents.enginePath('claude-code'), null)
  rmSync(marker)
  assert.ok(agents.enginePath('claude-code'))
})

test('Claude: enlace oficial, código pegado y sesión solo para ese usuario', async () => {
  installFake('claude-code')
  assert.equal((await engine(1, 'claude-code')).account.connected, false)

  await act(1, 'claude-code', 'login')
  const connecting = await until(async () => (await engine(1, 'claude-code')).account.connecting?.url && (await engine(1, 'claude-code')).account.connecting)
  assert.equal(connecting.url, 'https://claude.com/cai/oauth/authorize?code=true&state=s1')
  assert.equal(connecting.needsCode, true)

  assert.equal((await call('/u/1/v1/engines/claude-code/code', { method: 'POST', body: { code: 'con espacios' } })).status, 400)
  await act(1, 'claude-code', 'code', { code: 'codigo-valido#s1' })
  const done = await until(async () => {
    const s = await engine(1, 'claude-code')
    return s.account.connecting === null && s
  })
  assert.equal(done.account.connected, true)
  assert.equal(done.account.who, 'ana@ejemplo.com')
  assert.equal(done.account.plan, 'max')

  assert.equal((await engine(2, 'claude-code')).account.connected, false)
  assert.equal((await call('/u/2/v1/models/claude-code')).status, 409)
  assert.equal((await call('/u/1/v1/models/claude-code')).status, 200)

  const { status, body } = await chat(1, 'claude-code')
  assert.equal(status, 200)
  assert.match(body.choices[0].message.content, /^claude dice: limpio \| Hola/)

  assert.equal((await act(1, 'claude-code', 'logout')).account.connected, false)
})

test('Grok: enlace y código de dispositivo, sin terminal', async () => {
  installFake('grok-build')
  await act(3, 'grok-build', 'login')
  const connecting = await until(async () => (await engine(3, 'grok-build')).account.connecting?.userCode && (await engine(3, 'grok-build')).account.connecting)
  assert.equal(connecting.url, 'https://accounts.x.ai/oauth2/device?user_code=ZYV7-VK56')
  assert.equal(connecting.userCode, 'ZYV7-VK56')
  assert.equal(connecting.needsCode, false)
  await until(async () => (await engine(3, 'grok-build')).account.connected)
  const { body } = await chat(3, 'grok-build')
  assert.equal(body.choices[0].message.content, 'grok dice: limpio')
})

test('Codex: cuenta por app-server, límites y enlace de ChatGPT', async () => {
  installFake('codex')
  const status = await engine(4, 'codex')
  assert.equal(status.account.who, 'beto@ejemplo.com')
  assert.deepEqual(status.limits.map((w) => [w.name, w.used]), [['Sesión de 5 horas', 42], ['Semana', 7]])
  const login = await act(4, 'codex', 'login')
  assert.equal(login.account.connecting.url, 'https://auth.openai.com/oauth/authorize?x=1')
  await until(async () => (await engine(4, 'codex')).account.connecting === null)
  const { body } = await chat(4, 'codex')
  assert.equal(body.choices[0].message.content, 'codex dice: limpio')
})

test('Antigravity: enlace de Google y token en la carpeta del usuario', async () => {
  installFake('antigravity')
  assert.equal((await chat(5, 'antigravity')).status, 502)
  await act(5, 'antigravity', 'login')
  const link = await until(async () => (await engine(5, 'antigravity')).account.connecting?.url)
  assert.equal(link, 'https://accounts.google.com/o/oauth2/auth?agy=1')
  await until(async () => (await engine(5, 'antigravity')).account.connected)
  assert.ok(existsSync(join(HOME, 'usuarios', '5', 'antigravity', 'antigravity-acp', 'acp_token.json')))
  const { body } = await chat(5, 'antigravity')
  assert.equal(body.choices[0].message.content, 'agy dice: limpio')
  assert.equal((await act(5, 'antigravity', 'logout')).account.connected, false)
})

test('cancelar deja de esperar el inicio de sesión', async () => {
  await act(6, 'claude-code', 'login')
  await until(async () => (await engine(6, 'claude-code')).account.connecting?.url)
  assert.equal((await act(6, 'claude-code', 'cancel')).account.connecting, null)
})

test('huella del zip, entorno sin llaves y modelos', () => {
  assert.throws(() => agents.assertSha256(Buffer.from('otro zip'), '0'.repeat(64)), /no es el que publica/)
  const env = agents.userContext(7).env()
  assert.equal(env.ANTHROPIC_API_KEY, undefined)
  assert.equal(env.DATABASE_URL, undefined)
  assert.equal(env.HOME, join(HOME, 'usuarios', '7'))
  assert.match(agents.antigravityError('Usage Limit Reached. Your quota will reset in 3 hours.'), /renueva/)
  assert.equal(agents.parseModel('codex:gpt-5').variant, 'gpt-5')
  assert.equal(agents.parseModel('codex:$(rm)'), null)
  assert.throws(() => agents.userContext('../etc'))
})

test('la carpeta de cada usuario es privada aunque ya existiera abierta', { skip: process.platform === 'win32' }, () => {
  const home = join(HOME, 'usuarios', '8')
  mkdirSync(home, { recursive: true })
  chmodSync(home, 0o777)
  agents.userContext(8)
  assert.equal(statSync(home).mode & 0o777, 0o700)
  assert.equal(statSync(join(HOME, 'usuarios')).mode & 0o777, 0o700)
})

test('el limitador no deja pasar más tareas de las permitidas', async () => {
  const limit = agents.createLimiter(2)
  let active = 0
  let peak = 0
  const task = () =>
    limit(async () => {
      active++
      peak = Math.max(peak, active)
      await new Promise((resolve) => setTimeout(resolve, 5))
      active--
      return 'ok'
    })
  const results = await Promise.all(Array.from({ length: 7 }, task))
  assert.equal(peak, 2)
  assert.deepEqual(new Set(results), new Set(['ok']))
  await assert.rejects(limit(async () => { throw new Error('falla') }), /falla/)
  assert.equal(await limit(async () => 'sigue'), 'sigue')
})
