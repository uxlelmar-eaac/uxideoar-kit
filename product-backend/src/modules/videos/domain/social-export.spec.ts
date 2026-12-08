import {
  assertQueueRoom,
  normalizeSocialExport,
  SocialExportRuleError,
} from './social-export';

describe('social export', () => {
  it('maps aspects to render templates and keeps known platforms', () => {
    expect(
      normalizeSocialExport({
        aspects: ['16:9', '9:16', '9:16'],
        burnSubtitles: true,
        platforms: ['linkedin', 'x', 'youtube'],
      }),
    ).toEqual({
      templateIds: ['vertical-reel', 'explainer-horizontal'],
      burnSubtitles: true,
      platforms: ['youtube', 'linkedin'],
    });
  });

  it('needs one aspect', () => {
    expect(() =>
      normalizeSocialExport({
        aspects: ['4:3'],
        burnSubtitles: false,
        platforms: [],
      }),
    ).toThrow(SocialExportRuleError);
  });

  it('needs queue room for every frame before starting', () => {
    expect(() => assertQueueRoom(0, 3, 3)).not.toThrow();
    expect(() => assertQueueRoom(1, 3, 3)).toThrow(/tienes 1 en proceso/);
    expect(() => assertQueueRoom(9, 3, 0)).not.toThrow();
  });
});
