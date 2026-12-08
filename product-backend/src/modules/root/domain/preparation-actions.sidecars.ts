/**
 * Compose recipes for optional sidecars (motion, manim, GPU, voice, matte).
 * Kept beside preparation-actions so that module stays under the line limit.
 */
import type {
  ComposeEngine,
  InstallBlockedReason,
  InstallPlan,
  InstallStep,
  PreparationPlatform,
} from './preparation-actions';

/** Compose profile and service of each optional engine (docker-compose.yml). */
export const SIDECAR_COMPOSE_SERVICES: Readonly<
  Record<string, readonly [profile: string, service: string]>
> = {
  'sidecar:MOTION_RENDERER_URL': ['motion', 'motion'],
  'sidecar:MANIM_RENDERER_URL': ['manim', 'manim'],
  'sidecar:GPU_WORKER_URL': ['gpu', 'gpu'],
  'sidecar:VOICE_CLONE_URL': ['voz', 'voice-clone'],
  'sidecar:MATTE_URL': ['avatares', 'matte'],
};

export const SIDECAR_PREFIX = 'sidecar:';

type PlanResult =
  | { readonly plan: InstallPlan; readonly manualCommand?: string }
  | {
      readonly blockedReason: InstallBlockedReason;
      readonly manualCommand?: string;
    };

const commandsPlan = (steps: readonly InstallStep[]): InstallPlan => ({
  kind: 'commands',
  steps,
});

export const describeSidecarSteps = (steps: readonly InstallStep[]): string =>
  steps
    .map(step =>
      [
        ...Object.entries(step.env ?? {}).map(
          ([name, value]) => `${name}=${value}`,
        ),
        step.command,
        ...step.args,
      ]
        .map(part => (/[\s"'<>|&;]/.test(part) ? `"${part}"` : part))
        .join(' '),
    )
    .join('\n');

/** Install plan for a sidecar check id, or why the button cannot run it. */
export function planSidecarInstall(
  id: string,
  platform: PreparationPlatform,
  describeSteps: (
    steps: readonly InstallStep[],
  ) => string = describeSidecarSteps,
): PlanResult | null {
  const compose = SIDECAR_COMPOSE_SERVICES[id];
  if (!compose) return null;
  const [profile, service] = compose;
  const envFile = platform.composeEnvFile;
  const engine: ComposeEngine = platform.composeEngine ?? 'docker';
  // Compose declares both as `external: true` and checks them even when a
  // sidecar only joins `internal`. Names match docker-compose.yml defaults
  // (project `.env` can override; the install env does not feed interpolation).
  const appNetwork = `rd_${(process.env.APP_SLUG ?? 'uxideoar').trim() || 'uxideoar'}`;
  const proxyNetwork =
    (process.env.PROXY_NETWORK ?? 'rd_proxy').trim() || 'rd_proxy';
  // Compose interpolates ${MOTION_RENDERER_TOKEN} etc. from project `.env`
  // only; when the recipe uses `.env.development`, link it so tokens apply.
  const linkEnv: InstallStep[] =
    envFile && envFile !== '.env'
      ? [{ command: 'ln', args: ['-sfn', envFile, '.env'] }]
      : [];
  const steps: InstallStep[] = [
    ...linkEnv,
    {
      command: engine,
      args: ['network', 'create', appNetwork],
      okIfFailed: true,
    },
    {
      command: engine,
      args: ['network', 'create', proxyNetwork],
      okIfFailed: true,
    },
    {
      command: engine,
      // --build: a sidecar whose code changed is rebuilt instead of reusing a stale image.
      args: ['compose', '--profile', profile, 'up', '-d', '--build', service],
      // The backend and worker services require an env file even when
      // only a sidecar starts; local setups use .env.development.
      ...(envFile && envFile !== '.env' ? { env: { ENV_FILE: envFile } } : {}),
    },
  ];
  const manualCommand = describeSteps(steps);
  if (!platform.composeEngine) return { blockedReason: 'needs-docker' };
  if (service === 'gpu' && !platform.hasNvidiaGpu) {
    return { blockedReason: 'needs-nvidia', manualCommand };
  }
  if (!envFile) return { blockedReason: 'needs-env-file', manualCommand };
  return { plan: commandsPlan(steps), manualCommand };
}

/** Sidecar URL var behind a switchable check id, or null. */
export const sidecarUrlVarOf = (checkId: string): string | null =>
  SIDECAR_COMPOSE_SERVICES[checkId]
    ? checkId.slice(SIDECAR_PREFIX.length)
    : null;
