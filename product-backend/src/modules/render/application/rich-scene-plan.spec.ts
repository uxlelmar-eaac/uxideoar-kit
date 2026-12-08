import type { RenderJob } from '../domain/render-job.type';
import { planRichScenes } from './rich-scene-plan';

const jobWith = (mode: string, scenes: unknown[], styleId: string | null = 'explicativo') =>
  ({ styleId, source: { animation: { mode } }, scenes }) as unknown as RenderJob;

const scenes = [
  { index: 0, text: 'Bienvenidos al curso', backgroundId: null },
  { index: 1, text: 'Las ventas subieron 40% en 2024 y 65% en 2025', backgroundId: null },
];

describe('planRichScenes', () => {
  it('plans kinds from the style card when no scene has one', async () => {
    const kindsOf = jest.fn(() => Promise.resolve(['motion-graphics', 'diagram'] as const));
    const planned = await planRichScenes(jobWith('rich', scenes), kindsOf);
    expect(kindsOf).toHaveBeenCalledWith('explicativo');
    expect(planned?.map((scene) => scene.kind)).toEqual(['motion-graphics', 'diagram']);
  });

  it('falls back to the default kinds without a card', async () => {
    const planned = await planRichScenes(jobWith('rich', scenes, null), () => Promise.resolve(undefined));
    expect(planned?.[1].kind).toBe('diagram');
  });

  it('leaves other modes and scenes the user already typed alone', async () => {
    const kindsOf = jest.fn(() => Promise.resolve(undefined));
    expect(await planRichScenes(jobWith('ai', scenes), kindsOf)).toBe(scenes);
    const typed = [{ ...scenes[0], kind: 'cartoon', spec: {} }, scenes[1]];
    expect(await planRichScenes(jobWith('rich', typed), kindsOf)).toBe(typed);
    expect(kindsOf).not.toHaveBeenCalled();
  });
});
