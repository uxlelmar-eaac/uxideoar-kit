/**
 * Port for avatar stills (AV-1.1), apart from `ai/domain/image-generation.ts`
 * so scene stills keep working as they are. Each route says whether it takes
 * reference images, whether it honours a seed, what one image costs and
 * whether the user can use it; the planner tries them cheapest first.
 */

export const AVATAR_ROUTE_IDS = ['gpu', 'gemini', 'grok', 'openai'] as const;
export type AvatarRouteId = (typeof AVATAR_ROUTE_IDS)[number];

export interface AvatarImageRequest {
  readonly prompt: string;
  /** PNG or JPEG bytes: the anchor, approved shots or a style reference. */
  readonly references: readonly Buffer[];
  readonly seed: number | null;
}

export interface AvatarImageResult {
  readonly bytes: Buffer;
  readonly routeId: AvatarRouteId;
  /** Real cost when the provider reports usage, else the route estimate. */
  readonly costUsd: number;
  readonly seed: number | null;
}

export interface AvatarImageRoute {
  readonly id: AvatarRouteId;
  readonly acceptsReferences: boolean;
  readonly supportsSeed: boolean;
  /** Cost of one image in USD while the route is in its free quota: 0. */
  readonly estimatedCostUsd: number;
  generate(request: AvatarImageRequest): Promise<AvatarImageResult>;
}

export type AvatarRouteFailureKind =
  | 'quota'
  | 'moderation'
  | 'unavailable'
  | 'invalid'
  | 'error';

/** A route failure the planner understands: it moves on, and remembers why. */
export class AvatarRouteError extends Error {
  constructor(
    readonly routeId: AvatarRouteId,
    readonly kind: AvatarRouteFailureKind,
    message: string,
  ) {
    super(message);
    this.name = 'AvatarRouteError';
  }
}

export class NoAvatarRouteError extends Error {
  constructor(
    readonly failures: readonly AvatarRouteError[],
    message: string,
  ) {
    super(message);
    this.name = 'NoAvatarRouteError';
  }
}

/** Cheapest first (plan, answer 34); free routes always before paid ones. Stable on ties. */
export const orderRoutesByCost = (
  routes: readonly AvatarImageRoute[],
  needsReferences: boolean,
): AvatarImageRoute[] =>
  routes
    .map((route, index) => ({ route, index }))
    .filter(({ route }) => !needsReferences || route.acceptsReferences)
    .sort(
      (a, b) =>
        a.route.estimatedCostUsd - b.route.estimatedCostUsd ||
        a.index - b.index,
    )
    .map(({ route }) => route);

const MODERATION_HINT =
  'El proveedor rechazó la descripción por sus reglas de contenido. Reformúlala sin marcas, nombres de famosos ni detalles sensibles y vuelve a intentar.';

/** The user-facing reason when every route failed (AV-5.3). */
export const explainRouteFailures = (
  failures: readonly AvatarRouteError[],
): string => {
  if (failures.length === 0) {
    return 'No hay ninguna ruta de imagen disponible: conecta una llave de Gemini, Grok u OpenAI en Conexiones de IA, o un servidor GPU.';
  }
  if (failures.some(failure => failure.kind === 'moderation'))
    return MODERATION_HINT;
  if (failures.every(failure => failure.kind === 'quota')) {
    return 'Se agotó la cuota de todas las rutas de imagen conectadas. Espera a que se renueve o conecta otra llave.';
  }
  const last = failures[failures.length - 1];
  return `No se pudo generar la imagen (${last.routeId}): ${last.message}`;
};

/**
 * Tries each route in cost order and returns the first image (AV-1.4). Every
 * failure moves on to the next route; when all fail the error explains why.
 */
export const generateWithFallback = async (
  routes: readonly AvatarImageRoute[],
  request: AvatarImageRequest,
): Promise<AvatarImageResult> => {
  const failures: AvatarRouteError[] = [];
  for (const route of orderRoutesByCost(
    routes,
    request.references.length > 0,
  )) {
    try {
      return await route.generate(
        route.acceptsReferences ? request : { ...request, references: [] },
      );
    } catch (error) {
      failures.push(
        error instanceof AvatarRouteError
          ? error
          : new AvatarRouteError(
              route.id,
              'error',
              error instanceof Error ? error.message : String(error),
            ),
      );
    }
  }
  throw new NoAvatarRouteError(failures, explainRouteFailures(failures));
};

/** Estimated cost of generating `count` images with the cheapest usable route. */
export const estimateSetCostUsd = (
  routes: readonly AvatarImageRoute[],
  count: number,
  needsReferences = true,
): number => {
  const cheapest = orderRoutesByCost(routes, needsReferences)[0];
  return cheapest
    ? Math.round(cheapest.estimatedCostUsd * count * 10_000) / 10_000
    : 0;
};

/** Maps an HTTP status from a provider to the planner's failure kinds. */
export const failureKindFromStatus = (
  status: number,
  body: string,
): AvatarRouteFailureKind => {
  if (
    status === 429 ||
    /RESOURCE_EXHAUSTED|quota|insufficient_quota|billing/i.test(body)
  )
    return 'quota';
  if (
    /safety|moderation|content[_ ]policy|blocked|PROHIBITED|SAFETY/i.test(body)
  )
    return 'moderation';
  if (status === 401 || status === 403 || status === 404 || status >= 500)
    return 'unavailable';
  return 'error';
};
