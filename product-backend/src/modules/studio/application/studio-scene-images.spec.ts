import {
  mapWithConcurrency,
  orientationForFormat,
  parseStoredScenes,
  sceneImagePrompt,
} from './studio-scene-images';
import { VISUAL_STYLE_IDS, visualStyleOrNull } from '../../render/domain/visual-style';

describe('studio scene images', () => {
  it('matches the still to the video frame', () => {
    expect(orientationForFormat('tiktok')).toBe('portrait');
    expect(orientationForFormat('instagram-square')).toBe('square');
    expect(orientationForFormat('youtube')).toBe('landscape');
    expect(orientationForFormat('unknown')).toBe('landscape');
  });

  it('asks for an image without text and keeps the prompt under the API cap', () => {
    const prompt = sceneImagePrompt('agua', 'x'.repeat(2000));
    expect(prompt).toContain('"agua"');
    expect(prompt).toContain('No text');
    expect(prompt.length).toBeLessThanOrEqual(1000);
  });

  it.each(VISUAL_STYLE_IDS)('draws every scene in the %s style within the API cap', (id) => {
    const style = visualStyleOrNull(id)!;
    const prompt = sceneImagePrompt('t'.repeat(200), 's'.repeat(600), style);
    expect(prompt.length).toBeLessThanOrEqual(1000);
    expect(prompt.endsWith(style.imagePromptStyle)).toBe(true);
    expect(prompt).not.toContain('Cinematic');
  });

  it('keeps the cinematic line without a visual style', () => {
    expect(sceneImagePrompt('agua', 'un rio')).toContain('Cinematic, well lit');
  });

  it('keeps order and never runs more than the limit at once', async () => {
    let running = 0;
    let peak = 0;
    const result = await mapWithConcurrency([30, 10, 20, 5], 2, async (ms, index) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, ms));
      running -= 1;
      return index;
    });
    expect(result).toEqual([0, 1, 2, 3]);
    expect(peak).toBe(2);
  });

  it('reads scenes.json as strings or as scenes with a still', () => {
    expect(parseStoredScenes('["a","b"]')).toEqual([
      { text: 'a', backgroundId: null },
      { text: 'b', backgroundId: null },
    ]);
    expect(parseStoredScenes('[{"text":"a","backgroundId":7}]')).toEqual([
      { text: 'a', backgroundId: 7 },
    ]);
    expect(parseStoredScenes('not json')).toBeNull();
    expect(parseStoredScenes(null)).toBeNull();
  });
});
