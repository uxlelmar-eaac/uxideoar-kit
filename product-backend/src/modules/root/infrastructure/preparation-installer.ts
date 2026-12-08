import { ConflictException, Injectable } from '@nestjs/common';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import type { InstallPlan, InstallStep } from '../domain/preparation-actions';
import {
  isPreparationStorageDir,
  resolveStorageDir,
} from './preparation-facts.probe';

/** Big image pulls and apt on a slow mirror can take a while. */
const JOB_TIMEOUT_MS = 20 * 60_000;
const LOG_TAIL_CHARS = 6000;

export type InstallJobStatus = 'running' | 'done' | 'failed';

export interface InstallJob {
  readonly id: string;
  readonly checkId: string;
  readonly status: InstallJobStatus;
  readonly startedAt: string;
  readonly finishedAt?: string;
  /** Last lines of the commands' output, for the ROOT to read. */
  readonly log: string;
}

const describe = (step: InstallStep): string =>
  [
    '$',
    ...Object.entries(step.env ?? {}).map(
      ([name, value]) => `${name}=${value}`,
    ),
    step.command,
    ...step.args,
  ].join(' ');

// Colour and cursor codes from compose and apt only add noise to the log.
// eslint-disable-next-line no-control-regex
const ANSI_ESCAPES = /\u001b\[[0-9;?]*[A-Za-z]/g;

/**
 * Runs one allowlisted install plan at a time, in the background. Commands
 * are spawned without a shell and with fixed arguments from the domain
 * recipes, so nothing from the request can reach them.
 */
@Injectable()
export class PreparationInstaller {
  private job: InstallJob | null = null;

  current(): InstallJob | null {
    return this.job;
  }

  start(
    checkId: string,
    plan: InstallPlan,
    onFinished: () => void,
  ): InstallJob {
    if (this.job?.status === 'running') {
      throw new ConflictException({
        code: 'install_in_progress',
        message: 'Ya hay una instalación en curso. Espera a que termine.',
      });
    }
    const job: InstallJob = {
      id: randomUUID(),
      checkId,
      status: 'running',
      startedAt: new Date().toISOString(),
      log: '',
    };
    this.job = job;
    void this.run(job.id, plan).then(isOk => {
      this.update(job.id, {
        status: isOk ? 'done' : 'failed',
        finishedAt: new Date().toISOString(),
      });
      onFinished();
    });
    return job;
  }

  private update(id: string, changes: Partial<InstallJob>): void {
    if (this.job?.id !== id) return;
    this.job = { ...this.job, ...changes };
  }

  private append(id: string, text: string): void {
    if (this.job?.id !== id) return;
    this.update(id, { log: (this.job.log + text).slice(-LOG_TAIL_CHARS) });
  }

  private async run(id: string, plan: InstallPlan): Promise<boolean> {
    try {
      if (plan.kind === 'mkdir') {
        if (!isPreparationStorageDir(plan.storageDir)) return false;
        const path = resolveStorageDir(plan.storageDir);
        this.append(id, `$ mkdir -p ${path}\n`);
        await mkdir(path, { recursive: true });
        return true;
      }
      const deadline = Date.now() + JOB_TIMEOUT_MS;
      for (const step of plan.steps) {
        this.append(id, `${describe(step)}\n`);
        const exitCode = await this.spawnStep(id, step, deadline - Date.now());
        if (exitCode !== 0) {
          this.append(
            id,
            `\n(código de salida ${exitCode ?? 'desconocido'})\n`,
          );
          if (!step.okIfFailed) return false;
        }
      }
      return true;
    } catch (error) {
      this.append(
        id,
        `\n${error instanceof Error ? error.message : String(error)}\n`,
      );
      return false;
    }
  }

  private spawnStep(
    id: string,
    step: InstallStep,
    timeoutMs: number,
  ): Promise<number | null> {
    return new Promise(done => {
      const child = spawn(step.command, [...step.args], {
        cwd: process.cwd(),
        env: { ...process.env, ...step.env },
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: Math.max(timeoutMs, 1000),
      });
      const onOutput = (chunk: Buffer) =>
        this.append(id, chunk.toString('utf8').replace(ANSI_ESCAPES, ''));
      child.stdout.on('data', onOutput);
      child.stderr.on('data', onOutput);
      child.on('error', error => {
        this.append(id, `${error.message}\n`);
        done(null);
      });
      child.on('close', code => done(code));
    });
  }
}
