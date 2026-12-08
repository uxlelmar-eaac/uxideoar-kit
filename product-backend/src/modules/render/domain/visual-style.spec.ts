import {
  MAX_VISUAL_STYLE_PROMPT_CHARACTERS,
  VISUAL_STYLE_IDS,
  isVisualStyleId,
  visualStyleOrNull,
  withVisualStyle,
} from './visual-style';

/** Providers refuse or rewrite prompts that name brands, films or studios. */
const BRAND_NAMES = [
  'matrix',
  'ghibli',
  'aardman',
  'blade runner',
  'pixar',
  'disney',
  'tron',
];

describe('visual style catalog', () => {
  it('treats unknown and absent ids as no style', () => {
    expect(visualStyleOrNull('x')).toBeNull();
    expect(visualStyleOrNull(null)).toBeNull();
    expect(visualStyleOrNull(undefined)).toBeNull();
    expect(isVisualStyleId('plano')).toBe(false);
  });

  it.each(VISUAL_STYLE_IDS)('%s has a usable entry', id => {
    const style = visualStyleOrNull(id);
    expect(style?.id).toBe(id);
    expect(style!.imagePromptStyle.length).toBeLessThanOrEqual(
      MAX_VISUAL_STYLE_PROMPT_CHARACTERS,
    );
    expect(style!.fallbackBackground).toMatch(/^#[0-9a-f]{6}$/);
    const prompt = style!.imagePromptStyle.toLowerCase();
    const motion = (style!.clipMotionStyle ?? '').toLowerCase();
    for (const brand of BRAND_NAMES) {
      expect(prompt).not.toContain(brand);
      expect(motion).not.toContain(brand);
    }
  });

  it('ends a free prompt with the style and trims the prompt, never the style', () => {
    const style = visualStyleOrNull('anime')!;
    const prompt = withVisualStyle('p'.repeat(1000), style);
    expect(prompt).toHaveLength(1000);
    expect(prompt.endsWith(style.imagePromptStyle)).toBe(true);
    expect(withVisualStyle('  un gato  ', null)).toBe('un gato');
  });

  it('animated-3d asks the AI clips for 3D motion without lip-sync', () => {
    const style = visualStyleOrNull('animated-3d')!;
    expect(style.requiresImages).toBe(true);
    expect(style.aiVideoStyle).toBe('3d');
    expect(style.clipMotionStyle).toContain('no lip-sync');
    expect(style.imagePromptStyle).toContain('3D animated');
  });

  it('only claymation changes the cadence', () => {
    const paced = VISUAL_STYLE_IDS.filter(
      id => visualStyleOrNull(id)!.framesPerSecond !== undefined,
    );
    expect(paced).toEqual(['claymation']);
  });
});
