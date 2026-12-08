import { describe, expect, it } from 'vitest';
import { outputSizeOf } from '../components/VideoFormatsView';
import { captionLinesOf } from '../components/VideoMontageView';
import { composeDescription } from '../components/VideoPublishView';
import { chapterStamp, parseStamp, videoHref } from './videoLabels';

const template = (width: number, height: number) => ({
  id: 't',
  name: 't',
  description: '',
  voiceRecommended: true,
  frame: { width, height, background: '#000', textColor: '#fff', fontSize: 48, maxCharsPerLine: 30, maxLines: 3 },
});

describe('video labels', () => {
  it('writes and reads chapter stamps', () => {
    expect(chapterStamp(0)).toBe('0:00');
    expect(chapterStamp(65_400)).toBe('1:05');
    expect(chapterStamp(3_723_000)).toBe('1:02:03');
    expect(parseStamp('1:05')).toBe(65_000);
    expect(parseStamp('45,5')).toBe(45_500);
    expect(parseStamp('1:02:03')).toBe(3_723_000);
    expect(parseStamp('uno')).toBeNull();
    expect(parseStamp('')).toBeNull();
  });

  it('links a view of the workshop', () => {
    expect(videoHref('abc', 'render')).toBe('/app/studio/videos/abc?vista=render');
  });

  it('scales the short side to the chosen height, as the server does', () => {
    expect(outputSizeOf(template(1920, 1080), { height: 720, fps: 30, crf: 23 })).toBe('1280×720');
    expect(outputSizeOf(template(1080, 1920), { height: 720, fps: 30, crf: 23 })).toBe('720×1280');
    expect(outputSizeOf(template(1080, 1080), { height: null, fps: 30, crf: 23 })).toBe('1080×1080');
  });

  it('groups timed words into caption lines', () => {
    const words = Array.from({ length: 9 }, (_, index) => ({ text: `w${index}`, startMs: index * 300, endMs: index * 300 + 250 }));
    words.push({ text: 'late', startMs: 9_000, endMs: 9_300 });
    const lines = captionLinesOf(words);
    expect(lines.map((line) => line.words.length)).toEqual([7, 2, 1]);
  });

  it('lays out the YouTube description with chapters and hashtags', () => {
    const copy = { title: 'T', description: 'Hola', hashtags: ['#a', '#b'], chapters: [{ atMs: 0, title: 'Inicio' }] };
    expect(composeDescription('youtube', copy)).toBe('Hola\n\n0:00 Inicio\n\n#a #b');
    expect(composeDescription('tiktok', copy)).toBe('Hola\n\n#a #b');
  });
});
