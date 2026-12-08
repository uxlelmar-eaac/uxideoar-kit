import { buildMusicPlanPrompt, parseMusicPlan, parseSfxSuggestions, type TimedBlock } from './audio-prompts';

const timed: TimedBlock[] = [
  { block: { id: 'h', kind: 'hook', text: 'Gancho [pausa 1s]', sourceText: '' }, durationMs: 4000 },
  { block: { id: 'b', kind: 'body', text: 'Desarrollo', sourceText: '' }, durationMs: 20000 },
  { block: { id: 'c', kind: 'cta', text: 'Cierre', sourceText: '' }, durationMs: 6000 },
];

describe('audio prompts', () => {
  it('lists blocks without narrator marks', () => {
    const prompt = buildMusicPlanPrompt({ title: 'T', tone: 'cercano', blocks: timed });
    expect(prompt.user).toContain('[1] (gancho, 4.0 s) Gancho');
    expect(prompt.user).not.toContain('pausa');
  });

  it('turns the model plan into sections timed by the narration', () => {
    const raw =
      '```json\n{"prompt":"warm lofi","sections":[{"block":1,"label":"Intro","style":"soft"},{"block":2,"label":"Cuerpo"}]}\n```';
    const plan = parseMusicPlan(raw, timed);
    expect(plan?.prompt).toBe('warm lofi');
    expect(plan?.sections).toEqual([
      { id: 'm1', blockId: 'h', label: 'Intro', style: 'soft', durationMs: 4000 },
      { id: 'm2', blockId: 'b', label: 'Cuerpo', style: '', durationMs: 26000 },
    ]);
  });

  it('falls back to one section when the model gives none', () => {
    const plan = parseMusicPlan('{"prompt":"ambient"}', timed);
    expect(plan?.sections).toHaveLength(1);
    expect(plan?.sections[0].durationMs).toBe(30000);
  });

  it('drops sections out of order and unreadable answers', () => {
    const raw = '{"sections":[{"block":2,"label":"A"},{"block":1,"label":"B"},{"block":3,"label":"C"}]}';
    expect(parseMusicPlan(raw, timed)?.sections.map((section) => section.label)).toEqual(['A', 'C']);
    expect(parseMusicPlan('no json', timed)).toBeNull();
  });

  it('keeps effects on real blocks and inside them', () => {
    const raw = '{"effects":[{"block":1,"prompt":"whoosh","seconds":1.5,"at":9},{"block":7,"prompt":"boom"}]}';
    expect(parseSfxSuggestions(raw, timed)).toEqual([
      { blockId: 'h', prompt: 'whoosh', durationMs: 1500, offsetMs: 4000 },
    ]);
  });
});
