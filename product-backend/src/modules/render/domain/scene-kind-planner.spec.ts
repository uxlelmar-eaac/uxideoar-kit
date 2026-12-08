import type { SceneKind } from './scene-kind';
import { planSceneKind, planSceneKinds } from './scene-kind-planner';

const ALL: ReadonlySet<SceneKind> = new Set<SceneKind>([
  'motion-graphics',
  'whiteboard',
  'diagram',
  'cartoon',
  'still',
]);

describe('planSceneKind', () => {
  it('charts two or more figures', () => {
    const planned = planSceneKind('Las ventas subieron 40 % en marzo y 25 % en abril.', 3, ALL);
    expect(planned).toEqual({
      kind: 'diagram',
      spec: expect.objectContaining({ chart: 'bars', values: [40, 25], labels: ['marzo', 'abril'], unit: '%' }),
    });
  });

  it('names figures by their years and charts bare years as a timeline', () => {
    expect(planSceneKind('Las ventas subieron 40% en 2024 y 65% en 2025.', 3, ALL)?.spec).toMatchObject({
      chart: 'line',
      values: [40, 65],
      labels: ['2024', '2025'],
      unit: '%',
    });
    expect(planSceneKind('De 1990 a 2010 todo cambió.', 3, ALL)?.spec).toMatchObject({
      chart: 'timeline',
      steps: ['1990', '2010'],
    });
    expect(planSceneKind('En 2024 vendimos 300 casas.', 3, ALL)?.spec).toMatchObject({ layout: 'stat', stat: { value: '300' } });
  });

  it('shows a single figure as a big stat', () => {
    const planned = planSceneKind('Hoy hay 8 millones de lectores.', 2, ALL);
    expect(planned?.kind).toBe('motion-graphics');
    expect(planned?.spec).toMatchObject({ layout: 'stat', stat: { value: '8' } });
  });

  it('lets a character say a quote', () => {
    const planned = planSceneKind('Mi abuela decía «come despacio y vive feliz».', 2, ALL);
    expect(planned).toEqual({
      kind: 'cartoon',
      spec: expect.objectContaining({ action: 'talk', speech: 'come despacio y vive feliz' }),
    });
  });

  it('turns a list into bullets and the opening into a title', () => {
    expect(planSceneKind('Necesitas harina, agua, sal y levadura.', 2, ALL)?.spec).toMatchObject({ layout: 'bullets' });
    expect(planSceneKind('Así se hace pan en casa. Empecemos.', 0, ALL)?.spec).toEqual({
      layout: 'title',
      headline: 'Así se hace pan en casa.',
    });
  });

  it('only uses the kinds the style allows', () => {
    const onlyStill = new Set<SceneKind>(['still']);
    expect(planSceneKind('Subió 40 % y bajó 10 %.', 1, onlyStill)).toBeNull();
    expect(planSceneKind('Una historia tranquila', 1, new Set<SceneKind>(['ai-video']))?.kind).toBe('ai-video');
  });
});

describe('planSceneKinds', () => {
  it('keeps what the user chose and leaves everything alone without allowed kinds', () => {
    const scenes = [
      { text: 'Hola a todos.', kind: 'still' as const },
      { text: 'Subió 40 % y bajó 10 %.' },
    ];
    expect(planSceneKinds(scenes, undefined)).toEqual(scenes);
    const planned = planSceneKinds(scenes, ['diagram', 'motion-graphics']);
    expect(planned[0]).toBe(scenes[0]);
    expect(planned[1].kind).toBe('diagram');
  });
});
