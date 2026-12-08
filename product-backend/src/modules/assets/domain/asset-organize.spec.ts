import { AssetRuleViolationError } from './asset';
import {
  assertAssetPatch,
  assertBulk,
  assertFolderName,
  autoTags,
  normalizeTag,
  originFromName,
  smartName,
} from './asset-organize';

describe('originFromName', () => {
  it('reads the generators name patterns', () => {
    expect(originFromName('Background illustration for Dios prue.png', 'IMAGE')).toBe('ai_image');
    expect(originFromName('Animate this image as a short animada.mp4', 'VIDEO')).toBe('ai_clip');
    expect(originFromName('toma-y-dios-dijo.mp3', 'AUDIO')).toBe('voice');
    expect(originFromName('musica-epica.mp3', 'AUDIO')).toBe('music');
    expect(originFromName('efecto-viento.mp3', 'AUDIO')).toBe('sfx');
    expect(originFromName('mezcla-final.mp3', 'AUDIO')).toBe('mix');
    expect(originFromName('mi foto.png', 'IMAGE')).toBe('upload');
  });
});

describe('smartName', () => {
  it('keeps the scene of a scene still', () => {
    expect(
      smartName(
        'Background illustration for Dios prueba a Abraham. Scene: Abraham sube al monte con Isaac al amanecer. No text, letters. Style: oil',
      ),
    ).toBe('Abraham sube al monte con Isaac');
  });

  it('drops the boilerplate of clips and audio slugs', () => {
    expect(smartName('Animate this image as a short cinematic shot: a ram in a thicket. Camera: slow')).toBe(
      'A ram in a thicket',
    );
    expect(smartName('musica-epica-de-cuerdas.mp3')).toBe('Epica de cuerdas');
    expect(smartName('Background illustration for Dios prue.png')).toBe('Dios prue');
  });

  it('drops the word a 40-character generated name cut in half', () => {
    expect(smartName('narracion-dios-prueba-a-abrham-pidiendole-sacrific.mp3')).toBe('Dios prueba a abrham pidiendole');
    expect(smartName('Dios prueba a Abrham pidiéndole sacrific.png')).toBe('Dios prueba a Abrham pidiéndole');
    expect(smartName('Background illustration for a short vide.jpg')).toBe('A short');
    expect(autoTags({ origin: 'voice', prompt: null, name: 'narracion-dios-prueba-a-abrham-pidiendole-sacrific.mp3' })).not.toContain(
      'sacrific',
    );
  });
});

describe('autoTags', () => {
  it('tags the origin and the telling words of the prompt', () => {
    const tags = autoTags({
      origin: 'ai_image',
      prompt: 'Background illustration for X. Scene: Abraham and Isaac climb the mountain at dawn. No text',
      name: 'x.png',
    });
    expect(tags[0]).toBe('ia');
    expect(tags).toEqual(expect.arrayContaining(['abraham', 'mountain', 'isaac']));
    expect(tags).not.toContain('the');
    expect(tags.length).toBeLessThanOrEqual(6);
  });

  it('leaves an upload with only its origin', () => {
    expect(autoTags({ origin: 'upload', prompt: null, name: 'IMG_2024.png' })).toEqual(['subido']);
  });
});

describe('library edits', () => {
  it('cleans a patch and lets an empty name go back to automatic', () => {
    expect(assertAssetPatch({ title: '  Mi   fondo ', favorite: true, tags: ['Cielo!', 'cielo', ''] })).toEqual({
      title: 'Mi fondo',
      favorite: true,
      tags: ['cielo'],
    });
    expect(assertAssetPatch({ title: '' })).toEqual({ title: null });
    expect(assertAssetPatch({ folderId: null })).toEqual({ folderId: null });
    expect(() => assertAssetPatch({ favorite: 'si' })).toThrow(AssetRuleViolationError);
    expect(() => assertAssetPatch({ tags: Array.from({ length: 13 }, (_, i) => `t${i}`) })).toThrow(AssetRuleViolationError);
  });

  it('checks bulk requests and folder names', () => {
    expect(assertBulk({ ids: [1, 1, 2, -3, 'x'], action: 'tag', tags: ['Monte'] })).toEqual({
      ids: [1, 2],
      action: 'tag',
      folderId: null,
      tags: ['monte'],
    });
    expect(() => assertBulk({ ids: [], action: 'delete' })).toThrow(AssetRuleViolationError);
    expect(() => assertBulk({ ids: [1], action: 'burn' })).toThrow(AssetRuleViolationError);
    expect(() => assertBulk({ ids: [1], action: 'untag', tags: [] })).toThrow(AssetRuleViolationError);
    expect(assertFolderName('  Génesis  22 ')).toBe('Génesis 22');
    expect(() => assertFolderName('   ')).toThrow(AssetRuleViolationError);
    expect(normalizeTag(' Árbol, Seco ')).toBe('árbol seco');
  });
});
