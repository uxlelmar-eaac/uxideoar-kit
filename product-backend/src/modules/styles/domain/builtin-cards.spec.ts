import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { BUILTIN_STYLE_CARDS, getBuiltinCard } from './builtin-cards';
import { isStudioCard } from './style-card';
import { assertSkillMentionsFormato } from './style-card.validation';
import { loadSkillMarkdown } from '../infrastructure/skill-loader';

describe('BUILTIN_STYLE_CARDS', () => {
  it('includes the six video styles plus Nuevo estilo', () => {
    const ids = BUILTIN_STYLE_CARDS.map((c) => c.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'noticiero',
        'explicativo',
        'reel',
        'documental',
        'cita',
        'animado-3d',
        'nuevo-estilo',
      ]),
    );
  });

  it('marks video styles as studio cards and the meta-card as not', () => {
    expect(isStudioCard(getBuiltinCard('noticiero')!)).toBe(true);
    expect(isStudioCard(getBuiltinCard('nuevo-estilo')!)).toBe(false);
  });

  it('gives the 3D animated card its own visual style and scene kinds', () => {
    const card = getBuiltinCard('animado-3d')!;
    expect(isStudioCard(card)).toBe(true);
    expect(card.defaults.defaultVisualStyleId).toBe('animated-3d');
    expect(card.defaults.defaultSceneKinds).toContain('ai-video');
    expect(card.defaults.defaultSceneKinds).not.toContain('cartoon');
  });

  it('ships a SKILL.md for every skill folder', () => {
    for (const card of BUILTIN_STYLE_CARDS) {
      const md = loadSkillMarkdown(card.skill);
      expect(md).toBeTruthy();
      if (card.id !== 'nuevo-estilo') {
        expect(() => assertSkillMentionsFormato(md!)).not.toThrow();
      }
    }
  });

  it('keeps skill folders on disk', () => {
    const root = join(__dirname, '..', 'skills');
    for (const card of BUILTIN_STYLE_CARDS) {
      expect(existsSync(join(root, card.skill, 'SKILL.md'))).toBe(true);
    }
  });
});
