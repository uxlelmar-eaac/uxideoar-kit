import { videoStatusOf } from '../application/video.view';
import {
  assertFormats,
  assertPublish,
  parseCutsReply,
  parsePublishReply,
  youtubeDescription,
  type TimelineScene,
} from './video';
import { buildVideoTimeline, timelineDurationMs } from './video-timeline';

const scenes: TimelineScene[] = [
  { index: 0, text: 'Portada', backgroundId: null, startMs: 0, endMs: 2000 },
  {
    index: 1,
    text: 'Gancho',
    backgroundId: null,
    startMs: 2000,
    endMs: 12_000,
  },
  {
    index: 2,
    text: 'Desarrollo',
    backgroundId: null,
    startMs: 12_000,
    endMs: 30_000,
  },
  {
    index: 3,
    text: 'Cierre',
    backgroundId: null,
    startMs: 30_000,
    endMs: 40_000,
  },
];

describe('video formats', () => {
  it('keeps catalog order and drops duplicates', () => {
    expect(
      assertFormats(['vertical-reel', 'explainer-horizontal', 'vertical-reel']),
    ).toEqual(['explainer-horizontal', 'vertical-reel']);
  });

  it('rejects unknown templates', () => {
    expect(() => assertFormats(['cinema'])).toThrow('catálogo');
  });
});

describe('publish copy', () => {
  it('takes chapter times from the timeline and starts at zero', () => {
    const copy = parsePublishReply(
      '```json\n{"title":"T","description":"D","hashtags":["ciencia"],"chapters":[{"scene":2,"title":"Parte"},{"scene":1,"title":"Inicio"},{"scene":9,"title":"x"}]}\n```',
      'youtube',
      scenes,
    );
    expect(copy).toEqual({
      title: 'T',
      description: 'D',
      hashtags: ['#ciencia'],
      chapters: [
        { atMs: 0, title: 'Inicio' },
        { atMs: 12_000, title: 'Parte' },
      ],
    });
    expect(youtubeDescription(copy!)).toBe(
      'D\n\n0:00 Inicio\n0:12 Parte\n\n#ciencia',
    );
  });

  it('ignores chapters outside YouTube and empty replies', () => {
    expect(
      parsePublishReply(
        '{"title":"Hola","chapters":[{"scene":1,"title":"x"}]}',
        'tiktok',
        scenes,
      )?.chapters,
    ).toEqual([]);
    expect(parsePublishReply('{"hashtags":[]}', 'reels', scenes)).toBeNull();
  });

  it('validates stored copy per platform', () => {
    expect(() => assertPublish({ youtube: { hashtags: 'no' } })).toThrow(
      'publicación',
    );
  });
});

describe('cut proposals', () => {
  it('snaps cuts to scene boundaries and caps their length', () => {
    expect(
      parseCutsReply(
        '{"cuts":[{"from":1,"to":3,"title":"Todo","reason":"r"}]}',
        scenes,
      ),
    ).toEqual([{ title: 'Todo', startMs: 2000, endMs: 40_000, reason: 'r' }]);
  });

  it('drops unknown scenes, reversed ranges and duplicates', () => {
    const reply =
      '{"cuts":[{"from":7,"to":8},{"from":3,"to":1},{"from":2,"to":2},{"from":2,"to":2}]}';
    expect(parseCutsReply(reply, scenes)).toEqual([
      { title: 'Desarrollo', startMs: 12_000, endMs: 30_000, reason: '' },
    ]);
  });
});

describe('video timeline', () => {
  it('opens with the cover card and shares the narration across scenes', () => {
    const timeline = buildVideoTimeline({
      scriptText: '',
      scenes: [
        { text: 'Uno corto' },
        { text: 'Dos bastante más largo que el primero' },
      ],
      narrationMs: 10_000,
    });
    expect(timeline.map(scene => scene.index)).toEqual([0, 1, 2]);
    expect(timeline[0]).toMatchObject({ startMs: 0, endMs: 2000 });
    expect(timeline[1].startMs).toBe(2000);
    expect(timelineDurationMs(timeline)).toBe(12_000);
  });

  it('derives scenes from the script when there are none', () => {
    expect(
      buildVideoTimeline({
        scriptText: 'Primero.\n\nSegundo.',
        scenes: undefined,
        narrationMs: null,
      }),
    ).toHaveLength(3);
    expect(
      buildVideoTimeline({
        scriptText: '',
        scenes: undefined,
        narrationMs: null,
      }),
    ).toEqual([]);
  });
});

describe('video status', () => {
  it('follows the renders of the whole video', () => {
    expect(videoStatusOf([])).toBe('draft');
    expect(
      videoStatusOf([{ status: 'SUCCEEDED' }, { status: 'RUNNING' }]),
    ).toBe('rendering');
    expect(videoStatusOf([{ status: 'SUCCEEDED' }])).toBe('ready');
    expect(videoStatusOf([{ status: 'FAILED' }, { status: 'SUCCEEDED' }])).toBe(
      'failed',
    );
    expect(videoStatusOf([{ status: 'FAILED' }])).toBe('failed');
  });
});
