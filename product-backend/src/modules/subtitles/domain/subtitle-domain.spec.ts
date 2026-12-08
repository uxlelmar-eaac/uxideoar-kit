import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as fontkit from 'fontkit';
import {
  buildEmphasisPrompt,
  emphasisTextHash,
  marksFromJson,
  normalizeMarks,
  parseEmphasisReply,
} from './subtitle-emphasis';
import {
  faceInfoOf,
  fontExtensionOf,
  missingGlyphs,
} from './subtitle-font.rules';

const cues = [{ text: 'Ahorra dinero cada mes' }, { text: 'sin apps raras' }];
const fontFile = (path: string) =>
  readFileSync(join(process.cwd(), 'assets', 'subtitle-fonts', path));

describe('subtitle emphasis rules', () => {
  it('hashes the cue text, not its spacing', () => {
    expect(emphasisTextHash(cues)).toBe(
      emphasisTextHash([
        { text: ' Ahorra  dinero cada mes' },
        { text: 'sin apps raras' },
      ]),
    );
    expect(emphasisTextHash(cues)).not.toBe(
      emphasisTextHash([{ text: 'Otra cosa' }]),
    );
  });

  it('numbers lines and words for the model', () => {
    const prompt = buildEmphasisPrompt(cues, 2);
    expect(prompt.user).toContain('0: 0=Ahorra 1=dinero');
    expect(prompt.system).toContain('como mucho 2');
  });

  it('reads the JSON in a chatty reply and drops what does not exist', () => {
    const reply =
      'Claro:\n```json\n{"0": [1, 1, 9, 3], "1": [2], "7": [0], "x": [1]}\n```';
    expect(parseEmphasisReply(reply, cues, 2)).toEqual({ 0: [1, 3], 1: [2] });
    expect(parseEmphasisReply('no sé', cues, 2)).toEqual({});
  });

  it('checks hand marks against the cues and stored marks by shape', () => {
    expect(normalizeMarks({ 1: [0, 5] }, cues)).toEqual({ 1: [0] });
    expect(marksFromJson({ 3: [1, -1, 'a'] })).toEqual({ 3: [1] });
    expect(marksFromJson(null)).toEqual({});
  });
});

describe('subtitle font rules', () => {
  it('knows TrueType and OpenType by their tag', () => {
    expect(fontExtensionOf(fontFile('inter/Inter-400.ttf'))).toBe('ttf');
    expect(fontExtensionOf(Buffer.from('OTTO0000'))).toBe('otf');
    expect(fontExtensionOf(Buffer.from('%PDF-1.7'))).toBeNull();
  });

  it('reads family, weight and italic from the file', () => {
    const regular = fontkit.create(
      fontFile('dejavu/DejaVuSans-400.ttf'),
    ) as fontkit.Font;
    expect(faceInfoOf(regular)).toEqual({
      family: 'DejaVu Sans',
      weight: 400,
      italic: false,
    });
    const italic = fontkit.create(
      fontFile('lora/Lora-400-italic.ttf'),
    ) as fontkit.Font;
    expect(faceInfoOf(italic)).toMatchObject({ family: 'Lora', italic: true });
  });

  it('asks for the Spanish letters', () => {
    const font = fontkit.create(
      fontFile('inter/Inter-400.ttf'),
    ) as fontkit.Font;
    expect(
      missingGlyphs(codePoint => font.hasGlyphForCodePoint(codePoint)),
    ).toEqual([]);
    expect(missingGlyphs(codePoint => codePoint < 128)).toContain('ñ');
  });
});
