import {
  DEFAULT_SHOTS,
  READY_SLOTS,
  SET_TEMPLATES,
  nextCustomSlot,
  planSetSlots,
  slotLabel,
} from './avatar-shot-catalog';
import {
  AvatarRuleViolationError,
  normalizeAvatarDescription,
  normalizeAvatarName,
  parseAvatarKind,
} from './avatar.rules';

describe('avatar shot catalog', () => {
  it('has the 24 default shots: 6 angles, 6 mouths, 8 expressions and 4 poses', () => {
    expect(DEFAULT_SHOTS).toHaveLength(24);
    const groups = DEFAULT_SHOTS.reduce<Record<string, number>>(
      (count, shot) => ({
        ...count,
        [shot.group]: (count[shot.group] ?? 0) + 1,
      }),
      {},
    );
    expect(groups).toEqual({ angle: 6, mouth: 6, expression: 8, pose: 4 });
    expect(new Set(DEFAULT_SHOTS.map(shot => shot.slot)).size).toBe(24);
  });

  it('keeps the talking minimum in every template, even when removed', () => {
    for (const template of Object.keys(
      SET_TEMPLATES,
    ) as (keyof typeof SET_TEMPLATES)[]) {
      const slots = planSetSlots(template, [], ['frontal', 'mouth_A']);
      for (const ready of READY_SLOTS) expect(slots).toContain(ready);
    }
  });

  it('adds catalog extras and drops unknown or removed slots', () => {
    const slots = planSetSlots(
      'custom',
      ['blink_closed', 'not-a-slot'],
      ['smile'],
    );
    expect(slots).toContain('blink_closed');
    expect(slots).not.toContain('not-a-slot');
    expect(planSetSlots('default', [], ['smile'])).not.toContain('smile');
  });

  it('numbers free shots after the highest one', () => {
    expect(nextCustomSlot([])).toBe('custom-1');
    expect(nextCustomSlot(['custom-1', 'custom-4', 'smile'])).toBe('custom-5');
    expect(slotLabel('custom-2')).toBe('Toma libre 2');
    expect(slotLabel('candidate-3')).toBe('Candidata 3');
  });
});

describe('avatar rules', () => {
  it('normalizes the name and refuses an empty one', () => {
    expect(normalizeAvatarName('  Luna   la  zorra ')).toBe('Luna la zorra');
    expect(() => normalizeAvatarName('  ')).toThrow(AvatarRuleViolationError);
  });

  it('bounds the description and the kind', () => {
    expect(() => normalizeAvatarDescription('ok')).toThrow(
      AvatarRuleViolationError,
    );
    expect(normalizeAvatarDescription(' Una zorra naranja ')).toBe(
      'Una zorra naranja',
    );
    expect(() => parseAvatarKind('robot')).toThrow(AvatarRuleViolationError);
  });
});
