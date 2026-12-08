import { PUBLISH_PLATFORMS, type PublishPlatform } from './video';

/** The three frames a project is exported to for social networks. */
export const SOCIAL_FORMATS = [
  { aspect: '9:16', templateId: 'vertical-reel' },
  { aspect: '1:1', templateId: 'quote-card' },
  { aspect: '16:9', templateId: 'explainer-horizontal' },
] as const;
export type SocialAspect = (typeof SOCIAL_FORMATS)[number]['aspect'];
export const SOCIAL_ASPECTS: readonly SocialAspect[] = SOCIAL_FORMATS.map(
  format => format.aspect,
);

export interface SocialExportRequest {
  readonly aspects: readonly string[];
  readonly burnSubtitles: boolean;
  readonly platforms: readonly string[];
}

export interface NormalizedSocialExport {
  readonly templateIds: string[];
  readonly burnSubtitles: boolean;
  readonly platforms: PublishPlatform[];
}

export class SocialExportRuleError extends Error {}

/** Known aspects and platforms only, without repeats; at least one aspect. */
export const normalizeSocialExport = (
  request: SocialExportRequest,
): NormalizedSocialExport => {
  const templateIds = SOCIAL_FORMATS.filter(format =>
    request.aspects.includes(format.aspect),
  ).map(format => format.templateId);
  if (templateIds.length === 0)
    throw new SocialExportRuleError(
      'Elige al menos un formato: 9:16, 1:1 o 16:9.',
    );
  const platforms = PUBLISH_PLATFORMS.filter(platform =>
    request.platforms.includes(platform),
  );
  return { templateIds, burnSubtitles: request.burnSubtitles, platforms };
};

/**
 * Every frame is its own render, so the queue must have room for all of them
 * before anything is written; otherwise half the export would start.
 * `maxOpen` of 0 means no limit. Shown to the user as-is, hence Spanish.
 */
export const assertQueueRoom = (
  openJobs: number,
  needed: number,
  maxOpen: number,
): void => {
  if (maxOpen === 0 || openJobs + needed <= maxOpen) return;
  throw new SocialExportRuleError(
    `Exportar ${needed} formato(s) necesita ${needed} render(s) libres y tienes ${openJobs} en proceso (máximo ${maxOpen} a la vez). Espera a que terminen o elige menos formatos.`,
  );
};
