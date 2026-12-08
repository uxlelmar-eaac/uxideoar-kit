import { classifySourceInput, noteTitle, youtubeVideoId } from './source-input';

describe('source input', () => {
  it.each([
    ['https://youtu.be/dQw4w9WgXcQ?t=3', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x', 'dQw4w9WgXcQ'],
    ['https://m.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/channel/abc', null],
    ['https://example.com/watch?v=dQw4w9WgXcQ', null],
    ['no es url', null],
  ])('reads the video id of %s', (url, id) => {
    expect(youtubeVideoId(url)).toBe(id);
  });

  it('classifies a paste as video, page or note', () => {
    expect(classifySourceInput(' https://youtu.be/dQw4w9WgXcQ ')).toEqual({
      kind: 'YOUTUBE',
      url: 'https://youtu.be/dQw4w9WgXcQ',
      videoId: 'dQw4w9WgXcQ',
    });
    expect(classifySourceInput('https://example.com/a')).toEqual({
      kind: 'URL',
      url: 'https://example.com/a',
    });
    expect(classifySourceInput('Mira https://example.com/a')).toEqual({
      kind: 'NOTE',
      text: 'Mira https://example.com/a',
    });
    expect(classifySourceInput('   ')).toBeNull();
  });

  it('titles a note with its first line', () => {
    expect(noteTitle('Primera línea\nSegunda')).toBe('Primera línea');
    expect(noteTitle('x'.repeat(100), 10)).toBe(`${'x'.repeat(9)}…`);
  });
});
