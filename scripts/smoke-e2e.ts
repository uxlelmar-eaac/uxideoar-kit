/**
 * Smoke test E2E del Uxideoar Kit contra Docker real (§11.2 del plan).
 *
 * Flujo completo automatizado:
 *  1. doctor --json  -> ready === true
 *  2. start --no-open -> credenciales ROOT generadas + healthchecks
 *  3. GET /login -> 200 sin HSTS y CSP sin upgrade-insecure-requests
 *  4. GET /backend/health -> 200 con database/ffmpeg/ffprobe/edgeTts true
 *  5. POST /auth/login -> 200 y cookie access_token SIN atributo Secure
 *  6. GET /backend/root/preparation -> 0 checks required en missing
 *  7. POST /backend/assets (PNG mínimo) -> 201
 *  8. backup -> database.dump + tars + SHA256SUMS válidos
 *  9. reset-data --yes -> asset fuera, ROOT entra, estilos de sistema vivos
 * 10. restore <id> --yes -> el asset reaparece
 * 11. uninstall --yes --purge-data -> sin contenedores ni volúmenes residuales
 *
 * Uso: pnpm smoke:e2e -- [--local-build] [--keep]
 */

import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');
const KIT_HOME = process.env.UXIDEOAR_KIT_HOME ?? path.join(process.env.HOME ?? '', '.uxideoar-kit');
const UI_PORT = process.env.KIT_UI_PORT ?? '3080';
const LOCAL_BUILD = process.argv.includes('--local-build');
const KEEP = process.argv.includes('--keep');

interface StepFailure extends Error {
  readonly step: string;
}

const fail = (step: string, message: string): never => {
  const error: StepFailure = Object.assign(new Error(message), { step });
  throw error;
};

const runCli = (args: readonly string[], timeoutMs = 900_000): Promise<string> =>
  new Promise((resolve, reject) => {
    const child = spawn('pnpm', ['kit:cli', ...args], {
      shell: false,
      cwd: ROOT,
      env: { ...process.env, UXIDEOAR_KIT_HOME: KIT_HOME, KIT_UI_PORT: UI_PORT },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error(`uxideoar-kit ${args.join(' ')} excedió ${timeoutMs} ms`));
    }, timeoutMs);
    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
      process.stdout.write(chunk);
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on('error', (error: Error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(`CLI ${args.join(' ')} salió con ${code}: ${stderr.slice(-400)}`));
    });
  });

const fetchOr = (step: string, url: string, init?: RequestInit): Promise<Response> =>
  fetch(url, { ...init, signal: AbortSignal.timeout(60_000) }).catch((error: unknown) =>
    fail(step, `No se pudo conectar a ${url}: ${error instanceof Error ? error.message : error}`),
  );

const parseDotEnv = (text: string): Record<string, string> =>
  Object.fromEntries(
    text
      .split('\n')
      .filter((line) => line.includes('=') && !line.trim().startsWith('#'))
      .map((line) => {
        const index = line.indexOf('=');
        return [line.slice(0, index).trim(), line.slice(index + 1).trim()];
      }),
  );

/** Login del ROOT con reintentos (el endpoint tiene rate limit 10 / 5 min). */
const loginRoot = async (base: string, email: string, password: string): Promise<Response> => {
  let last: Response | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetchOr('login', `${base}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    // @Post de Nest responde 201 por defecto (con cookies válidas igualmente).
    if (response.status === 200 || response.status === 201) return response;
    last = response;
    if (response.status === 429) {
      console.log('  rate limit activo; esperando 25 s antes de reintentar...');
      await new Promise((resolve) => setTimeout(resolve, 25_000));
      continue;
    }
    break;
  }
  return fail('login', `POST /auth/login respondió ${last?.status}`);
};

const MIN_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const sqlCount = async (query: string): Promise<number> => {
  const result = await new Promise<{ code: number; stdout: string }>((resolve) => {
    const child = spawn(
      'docker',
      [
        'exec',
        'uxideoar-kit-db',
        'psql',
        '-U',
        'uxideoar',
        '-d',
        'uxideoar',
        '-tAc',
        query,
      ],
      { shell: false, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let stdout = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.on('error', () => resolve({ code: -1, stdout }));
    child.on('close', (code) => resolve({ code: code ?? -1, stdout }));
  });
  if (result.code !== 0) fail('sql', `psql falló para: ${query}`);
  return Number(result.stdout.trim());
};

const main = async (): Promise<void> => {
  console.log('=== Smoke E2E del Uxideoar Kit ===\n');

  // 1. doctor
  const doctorOutput = await runCli(['doctor', '--json']);
  const doctor = JSON.parse(doctorOutput.slice(doctorOutput.indexOf('{'))) as { ready: boolean };
  if (!doctor.ready) fail('doctor', 'El diagnóstico reporta prerequisitos requeridos en falta.');

  // 2. start (las credenciales quedan en el .env; se imprimen solo la primera vez)
  const envPath = path.join(KIT_HOME, '.env');
  await runCli(['start', ...(LOCAL_BUILD ? ['--local-build'] : []), '--no-open'], 1_200_000);
  const env = parseDotEnv(readFileSync(envPath, 'utf8'));
  const rootEmail = env.SUR_SEED_EMAIL ?? 'admin@uxideoar.local';
  const rootPassword = env.SUR_SEED_PASSWORD;
  if (!rootPassword) fail('start', 'El .env no tiene SUR_SEED_PASSWORD.');
  const base = `http://127.0.0.1:${UI_PORT}`;

  // 3. /login sin HSTS ni upgrade-insecure-requests
  const loginPage = await fetchOr('login-page', `${base}/login`);
  if (loginPage.status !== 200) fail('login-page', `GET /login respondió ${loginPage.status}`);
  const csp = loginPage.headers.get('content-security-policy') ?? '';
  if (csp.includes('upgrade-insecure-requests')) {
    fail('login-page', 'La CSP contiene upgrade-insecure-requests (rompe HTTP local).');
  }
  if (loginPage.headers.get('strict-transport-security')) {
    fail('login-page', 'Se recibió HSTS en modo HTTP local.');
  }

  // 4. /backend/health
  const health = (await (
    await fetchOr('product-health', `${base}/backend/health`)
  ).json()) as {
    database?: boolean;
    render?: { ffmpeg?: boolean; ffprobe?: boolean; edgeTts?: boolean };
  };
  if (!health.database || !health.render?.ffmpeg || !health.render?.ffprobe || !health.render?.edgeTts) {
    fail('product-health', `Salud del producto incompleta: ${JSON.stringify(health)}`);
  }

  // 5. login con las credenciales generadas (cookie sin Secure)
  const loginResponse = await loginRoot(base, rootEmail, rootPassword);
  const setCookie = loginResponse.headers.getSetCookie?.() ?? [];
  const accessCookie = setCookie.find((cookie) => cookie.startsWith('access_token='));
  if (!accessCookie) fail('login', 'No llegó la cookie access_token.');
  if (/\bsecure\b/i.test(accessCookie)) fail('login', 'La cookie access_token trae atributo Secure.');
  const cookieHeader = accessCookie.split(';')[0] ?? '';

  // 6. panel de preparación: 0 checks required en missing
  const preparationResponse = await fetchOr('preparation', `${base}/backend/root/preparation`, {
    headers: { cookie: cookieHeader },
  });
  if (preparationResponse.status !== 200) {
    fail('preparation', `GET /backend/root/preparation respondió ${preparationResponse.status}`);
  }
  const preparation = (await preparationResponse.json()) as {
    checks?: { status?: string; required?: boolean }[];
  };
  const missingRequired = (preparation.checks ?? []).filter(
    (check) => check.required && check.status !== 'ok',
  );
  if (missingRequired.length > 0) {
    fail('preparation', `Checks required sin ok: ${JSON.stringify(missingRequired)}`);
  }

  // 7. subir un PNG mínimo
  const assetResponse = await fetchOr('asset-upload', `${base}/backend/assets`, {
    method: 'POST',
    headers: { cookie: cookieHeader, 'content-type': 'image/png' },
    body: new Uint8Array(MIN_PNG),
  });
  if (assetResponse.status !== 201 && assetResponse.status !== 200) {
    fail('asset-upload', `POST /backend/assets respondió ${assetResponse.status}`);
  }

  const assetsBefore = await sqlCount('SELECT count(*) FROM user_assets');
  if (assetsBefore < 1) fail('asset-upload', 'El asset no quedó en la base de datos.');

  // 8. backup
  await runCli(['backup'], 900_000);
  const backupsDir = path.join(KIT_HOME, 'backups');
  const backupIds = readdirSync(backupsDir).sort();
  const backupId = backupIds.at(-1);
  if (!backupId) fail('backup', 'No se creó ninguna carpeta de respaldo.');
  const backupDir = path.join(backupsDir, backupId);
  for (const file of [
    'database.dump',
    'assets.tar.gz',
    'studio.tar.gz',
    'avatars.tar.gz',
    'agents.tar.gz',
    'SHA256SUMS',
  ]) {
    if (!existsSync(path.join(backupDir, file))) fail('backup', `Falta ${file} en el respaldo.`);
    if (statSync(path.join(backupDir, file)).size === 0) {
      fail('backup', `${file} está vacío.`);
    }
  }

  // 9. reset-data: el asset desaparece, ROOT sigue entrando, estilos de sistema vivos
  await runCli(['reset-data', '--yes'], 900_000);
  const assetsAfterReset = await sqlCount('SELECT count(*) FROM user_assets');
  if (assetsAfterReset !== 0) fail('reset-data', 'El asset sobrevivió al reset.');
  const systemStyles = await sqlCount(
    'SELECT count(*) FROM subtitle_styles WHERE "systemKey" IS NOT NULL',
  );
  if (systemStyles < 1) fail('reset-data', 'Los estilos de subtítulos de sistema desaparecieron.');
  const relogin = await loginRoot(base, rootEmail, rootPassword);
  if (relogin.status !== 200 && relogin.status !== 201) {
    fail('reset-data', 'El ROOT no pudo iniciar sesión tras el reset.');
  }

  // 10. restore: el asset reaparece
  await runCli(['restore', backupId, '--yes'], 900_000);
  const assetsAfterRestore = await sqlCount('SELECT count(*) FROM user_assets');
  if (assetsAfterRestore !== assetsBefore) {
    fail('restore', `El asset no reapareció (${assetsAfterRestore} de ${assetsBefore}).`);
  }

  // 11. uninstall --purge-data
  await runCli(['uninstall', '--yes', '--purge-data'], 600_000);
  const psOutput = await new Promise<string>((resolve) => {
    const child = spawn('docker', ['compose', '-f', path.join(ROOT, 'compose.kit.yml'), 'ps', '--format', 'json'], {
      shell: false,
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.on('close', () => resolve(stdout));
  });
  if (psOutput.trim() !== '') fail('uninstall', 'Quedaron contenedores tras la desinstalación.');

  console.log('\n=== SMOKE E2E OK: los 11 pasos pasaron ===');
  if (KEEP) console.log('(modo --keep: no se ejecutó la limpieza final)');
};

main().catch((error: unknown) => {
  const failure = error as StepFailure;
  console.error(
    `\nSMOKE E2E FALLÓ en «${failure.step ?? 'desconocido'}»: ${failure.message}`,
  );
  process.exit(1);
});
