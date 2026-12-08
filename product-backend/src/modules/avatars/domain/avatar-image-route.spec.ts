import {
  AvatarRouteError,
  NoAvatarRouteError,
  estimateSetCostUsd,
  failureKindFromStatus,
  generateWithFallback,
  orderRoutesByCost,
  type AvatarImageRoute,
  type AvatarRouteFailureKind,
  type AvatarRouteId,
} from './avatar-image-route';
import {
  CHROMA_GREEN,
  CHROMA_MAGENTA,
  backdropFor,
  candidatePrompt,
  shotPrompt,
} from './avatar-prompt';

const route = (
  id: AvatarRouteId,
  cost: number,
  outcome: AvatarRouteFailureKind | 'ok',
  acceptsReferences = true,
): AvatarImageRoute & { calls: number } => ({
  id,
  acceptsReferences,
  supportsSeed: false,
  estimatedCostUsd: cost,
  calls: 0,
  async generate(request) {
    this.calls += 1;
    await Promise.resolve();
    if (outcome !== 'ok')
      throw new AvatarRouteError(id, outcome, `${id} falló`);
    return {
      bytes: Buffer.from(id),
      routeId: id,
      costUsd: cost,
      seed: request.seed,
    };
  },
});

const request = { prompt: 'p', references: [Buffer.from('ref')], seed: 7 };

describe('avatar image routes', () => {
  it('orders free routes first and keeps ties stable', () => {
    const ordered = orderRoutesByCost(
      [
        route('openai', 0.06, 'ok'),
        route('gemini', 0.067, 'ok'),
        route('gpu', 0, 'ok'),
      ],
      false,
    );
    expect(ordered.map(r => r.id)).toEqual(['gpu', 'openai', 'gemini']);
  });

  it('falls back to the next route on quota', async () => {
    const gpu = route('gpu', 0, 'quota');
    const gemini = route('gemini', 0.067, 'ok');
    const result = await generateWithFallback([gemini, gpu], request);
    expect(result.routeId).toBe('gemini');
    expect(gpu.calls).toBe(1);
  });

  it('explains moderation and empty route lists', async () => {
    await expect(
      generateWithFallback([route('grok', 0.04, 'moderation')], request),
    ).rejects.toThrow(/reglas de contenido/);
    await expect(generateWithFallback([], request)).rejects.toBeInstanceOf(
      NoAvatarRouteError,
    );
    await expect(generateWithFallback([], request)).rejects.toThrow(
      /Conexiones de IA/,
    );
  });

  it('says when every route is out of quota', async () => {
    await expect(
      generateWithFallback(
        [route('gemini', 0.067, 'quota'), route('openai', 0.06, 'quota')],
        request,
      ),
    ).rejects.toThrow(/cuota/);
  });

  it('skips routes without references when the shot needs one', async () => {
    const textOnly = route('gpu', 0, 'ok', false);
    const result = await generateWithFallback(
      [textOnly, route('openai', 0.06, 'ok')],
      request,
    );
    expect(result.routeId).toBe('openai');
    expect(textOnly.calls).toBe(0);
  });

  it('estimates a set with the cheapest route', () => {
    expect(
      estimateSetCostUsd(
        [route('openai', 0.06, 'ok'), route('gemini', 0.067, 'ok')],
        24,
      ),
    ).toBe(1.44);
    expect(estimateSetCostUsd([], 24)).toBe(0);
  });

  it('maps provider statuses', () => {
    expect(failureKindFromStatus(429, '')).toBe('quota');
    expect(failureKindFromStatus(400, '{"status":"RESOURCE_EXHAUSTED"}')).toBe(
      'quota',
    );
    expect(failureKindFromStatus(400, 'content_policy_violation')).toBe(
      'moderation',
    );
    expect(failureKindFromStatus(503, '')).toBe('unavailable');
    expect(failureKindFromStatus(400, 'bad size')).toBe('error');
  });
});

describe('avatar prompts', () => {
  const avatar = {
    kind: 'illustrated',
    framing: 'bust',
    description: 'Ana, cabello rizado',
    stylePreset: 'anime',
    stylePrompt: null,
  };

  it('asks for a clean flat backdrop with no frame', () => {
    const prompt = candidatePrompt(avatar, 'frontal');
    expect(prompt).toContain(CHROMA_GREEN);
    expect(prompt).toMatch(/No frame, no border/);
    expect(prompt).toMatch(/anime/);
  });

  it('switches to magenta for green characters', () => {
    expect(backdropFor('rana verde')).toBe(CHROMA_MAGENTA);
  });

  it('keeps identity and adds the correction note', () => {
    const prompt = shotPrompt(avatar, 'mouth_A', { note: 'boca mas abierta' });
    expect(prompt).toMatch(/Same character as the reference/);
    expect(prompt).toMatch(/Correction: boca mas abierta/);
  });
});
