import {
  parseChangeIntent,
  readyKeysForIntent,
  toolNameForIntent,
} from './studio-change-intent';

describe('parseChangeIntent', () => {
  it('detects shorter phrases in ES and EN', () => {
    expect(parseChangeIntent('Más corto')).toBe('shorter');
    expect(parseChangeIntent('hazlo corto por favor')).toBe('shorter');
    expect(parseChangeIntent('make it shorter')).toBe('shorter');
  });

  it('detects music change phrases', () => {
    expect(parseChangeIntent('cambia la música')).toBe('change_music');
    expect(parseChangeIntent('otra musica')).toBe('change_music');
    expect(parseChangeIntent('change the music')).toBe('change_music');
  });

  it('detects another version phrases', () => {
    expect(parseChangeIntent('otra versión')).toBe('another_version');
    expect(parseChangeIntent('another version')).toBe('another_version');
    expect(parseChangeIntent('try again')).toBe('another_version');
  });

  it('detects more pace phrases', () => {
    expect(parseChangeIntent('Dale más ritmo')).toBe('more_pace');
    expect(parseChangeIntent('más rápido')).toBe('more_pace');
    expect(parseChangeIntent('pick up the pace')).toBe('more_pace');
  });

  it('detects change ending phrases', () => {
    expect(parseChangeIntent('Cambia el final')).toBe('change_ending');
    expect(parseChangeIntent('change the ending')).toBe('change_ending');
  });

  it('returns null for first-pass topic messages', () => {
    expect(parseChangeIntent('Noticias sobre el clima en CDMX')).toBeNull();
    expect(parseChangeIntent('https://example.com/article')).toBeNull();
    expect(parseChangeIntent('')).toBeNull();
  });

  it('maps ready keys and tool names per intent', () => {
    expect(readyKeysForIntent('shorter')).toContain('script.md');
    expect(readyKeysForIntent('change_music')).not.toContain('script.md');
    expect(readyKeysForIntent('more_pace')).toContain('scenes.json');
    expect(readyKeysForIntent('more_pace')).not.toContain('script.md');
    expect(readyKeysForIntent('change_ending')).toContain('script.md');
    expect(toolNameForIntent('shorter')).toBe('reconfigure_shorter');
    expect(toolNameForIntent('change_music')).toBe('reconfigure_music');
    expect(toolNameForIntent('more_pace')).toBe('reconfigure_pace');
    expect(toolNameForIntent('change_ending')).toBe('reconfigure_ending');
    expect(toolNameForIntent('another_version')).toBe('reconfigure_version');
  });
});
