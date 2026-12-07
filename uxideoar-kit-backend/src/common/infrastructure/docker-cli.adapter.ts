import { existsSync } from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { composeFile, kitEnvFile } from '../config/kit-paths';
import type {
  DockerCliPort,
  DockerRunOptions,
  DockerRunResult,
} from './docker-cli.port';

/**
 * Adaptador real de Docker. Regla de seguridad del plan: SIEMPRE
 * `spawn('docker', args)` con arreglo de argumentos y `shell: false`; jamás
 * `exec` con interpolación de strings.
 */
export class DockerCliAdapter implements DockerCliPort {
  async available(): Promise<boolean> {
    const result = await this.run(['--version'], { timeoutMs: 10_000 });
    return result.code === 0;
  }

  run(
    args: readonly string[],
    options: DockerRunOptions = {},
  ): Promise<DockerRunResult> {
    return this.spawnProcess('docker', args, options);
  }

  compose(
    args: readonly string[],
    options: DockerRunOptions = {},
  ): Promise<DockerRunResult> {
    return this.spawnProcess('docker', this.composeArgs(args), options);
  }

  composeFollow(
    args: readonly string[],
    options: DockerRunOptions,
  ): Promise<{ stop(): void; done: Promise<DockerRunResult> }> {
    const child = spawn('docker', ['compose', '-f', composeFile(), ...args], {
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...options.extraEnv },
      cwd: options.cwd,
    });
    const stdout: string[] = [];
    const stderr: string[] = [];
    const stdoutBytes: Buffer[] = [];
    const done = new Promise<DockerRunResult>(resolve => {
      child.stdout?.on('data', (chunk: Buffer) => {
        stdoutBytes.push(chunk);
        const text = chunk.toString();
        stdout.push(text);
        for (const line of text.split('\n')) {
          const trimmed = line.trimEnd();
          if (trimmed && options.onStdoutLine) options.onStdoutLine(trimmed);
        }
      });
      child.stderr?.on('data', (chunk: Buffer) => {
        const text = chunk.toString();
        stderr.push(text);
        for (const line of text.split('\n')) {
          const trimmed = line.trimEnd();
          if (trimmed && options.onStderrLine) options.onStderrLine(trimmed);
        }
      });
      child.on('error', () =>
        resolve({
          code: -1,
          stdout: stdout.join(''),
          stderr: stderr.join(''),
          stdoutBytes: Buffer.concat(stdoutBytes),
        }),
      );
      child.on('close', code =>
        resolve({
          code: code ?? -1,
          stdout: stdout.join(''),
          stderr: stderr.join(''),
          stdoutBytes: Buffer.concat(stdoutBytes),
        }),
      );
    });
    const stop = (): void => {
      if (!child.killed) child.kill('SIGTERM');
    };
    options.signal?.addEventListener('abort', stop, { once: true });
    return Promise.resolve({ stop, done });
  }

  /**
   * Argumentos base de compose: proyecto propio, `.env` del Kit para la
   * interpolación (POSTGRES_PASSWORD, puertos, imágenes) y `KIT_ENV_FILE`
   * resuelto para los `env_file` de los servicios. Sin esto, Compose no ve
   * los secretos generados: los interpolados del shell están vacíos.
   */
  private composeArgs(args: readonly string[]): string[] {
    const composePath = composeFile();
    const envPath = kitEnvFile();
    return [
      'compose',
      '--project-directory',
      path.dirname(composePath),
      ...(existsSync(envPath) ? ['--env-file', envPath] : []),
      '-f',
      composePath,
      ...args,
    ];
  }

  private spawnProcess(
    command: 'docker',
    args: readonly string[],
    options: DockerRunOptions,
  ): Promise<DockerRunResult> {
    return new Promise(resolve => {
      const child = spawn(command, [...args], {
        shell: false,
        stdio: [options.stdin ? 'pipe' : 'ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          KIT_ENV_FILE: kitEnvFile(),
          ...options.extraEnv,
        },
        cwd: options.cwd,
      });
      if (options.stdin) {
        child.stdin?.end(options.stdin);
      }
      const stdout: string[] = [];
      const stderr: string[] = [];
      const stdoutBytes: Buffer[] = [];
      let timer: NodeJS.Timeout | undefined;
      if (options.timeoutMs) {
        timer = setTimeout(() => child.kill('SIGTERM'), options.timeoutMs);
      }
      const finish = (code: number | null, killed: boolean): void => {
        if (timer) clearTimeout(timer);
        resolve({
          code: killed ? -1 : (code ?? -1),
          stdout: stdout.join(''),
          stderr: stderr.join(''),
          stdoutBytes: Buffer.concat(stdoutBytes),
        });
      };
      child.stdout?.on('data', (chunk: Buffer) => {
        stdoutBytes.push(chunk);
        const text = chunk.toString();
        stdout.push(text);
        if (options.onStdoutLine) {
          for (const line of text.split('\n')) {
            const trimmed = line.trimEnd();
            if (trimmed) options.onStdoutLine(trimmed);
          }
        }
      });
      child.stderr?.on('data', (chunk: Buffer) => {
        const text = chunk.toString();
        stderr.push(text);
        if (options.onStderrLine) {
          for (const line of text.split('\n')) {
            const trimmed = line.trimEnd();
            if (trimmed) options.onStderrLine(trimmed);
          }
        }
      });
      child.on('error', () => finish(null, false));
      child.on('close', code => finish(code, child.killed));
      options.signal?.addEventListener('abort', () => child.kill('SIGTERM'), {
        once: true,
      });
    });
  }
}
