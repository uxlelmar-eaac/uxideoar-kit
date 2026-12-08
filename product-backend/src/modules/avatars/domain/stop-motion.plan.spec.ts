import {
  frameRuns,
  jitterOffset,
  parseSegments,
  planStopMotion,
  StopMotionPlanError,
  STOP_MOTION_FPS,
} from './stop-motion.plan';
import {
  cuesToVisemes,
  energyVisemes,
  parseWav,
  type Viseme,
} from './stop-motion.visemes';

const READY = [
  'frontal',
  'mouth_A',
  'mouth_B',
  'mouth_C',
  'mouth_D',
  'mouth_E',
  'mouth_F',
];

const wav = (samples: number[], sampleRate = 1200): Buffer => {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((value, index) =>
    data.writeInt16LE(Math.round(value * 32767), index * 2),
  );
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
};

describe('stop motion plan', () => {
  it('has exactly one frame per twelfth of a second of video', () => {
    const plan = planStopMotion({
      duration: 2.5,
      visemes: [],
      approved: new Set(READY),
      segments: [],
    });

    expect(plan.fps).toBe(STOP_MOTION_FPS);
    expect(plan.frames).toHaveLength(30);
    expect(
      frameRuns(plan.frames).reduce((sum, run) => sum + run.ticks, 0),
    ).toBe(30);
  });

  it('maps the six mouths and lends G, H and X the closest one', () => {
    const visemes: Viseme[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'X'];
    const plan = planStopMotion({
      duration: visemes.length / STOP_MOTION_FPS,
      visemes,
      approved: new Set(READY),
      segments: [],
      blinks: false,
    });

    expect(plan.frames).toEqual([
      'mouth_A',
      'mouth_B',
      'mouth_C',
      'mouth_D',
      'mouth_E',
      'mouth_F',
      'mouth_B',
      'mouth_C',
      'mouth_A',
    ]);
  });

  it('blinks on a closed mouth when the blink shots are approved', () => {
    const plan = planStopMotion({
      duration: 12,
      visemes: Array<Viseme>(144).fill('X'),
      approved: new Set([...READY, 'blink_half', 'blink_closed']),
      segments: [],
      seed: 3,
    });

    const closed = plan.frames.filter(slot => slot === 'blink_closed');
    expect(closed.length).toBeGreaterThanOrEqual(2);
    expect(closed.length).toBeLessThanOrEqual(6);
    const first = plan.frames.indexOf('blink_closed');
    expect(plan.frames.slice(first - 1, first + 2)).toEqual([
      'blink_half',
      'blink_closed',
      'blink_half',
    ]);
  });

  it('never blinks without the blink shots', () => {
    const plan = planStopMotion({
      duration: 10,
      visemes: [],
      approved: new Set(READY),
      segments: [],
    });

    expect(plan.frames.some(slot => slot.startsWith('blink'))).toBe(false);
  });

  it('holds a pose and steps through a sequence in shot segments', () => {
    const plan = planStopMotion({
      duration: 3,
      visemes: Array<Viseme>(36).fill('D'),
      approved: new Set([...READY, 'smile', 'waving']),
      segments: [
        { start: 0, end: 1, mode: 'shot', shotSlots: ['smile'] },
        {
          start: 1,
          end: 2,
          mode: 'shot',
          shotSlots: ['waving', 'smile'],
          secondsPerShot: 0.25,
        },
      ],
      blinks: false,
    });

    expect(new Set(plan.frames.slice(0, 12))).toEqual(new Set(['smile']));
    expect(plan.frames.slice(12, 24)).toEqual([
      ...Array<string>(3).fill('waving'),
      ...Array<string>(3).fill('smile'),
      ...Array<string>(3).fill('waving'),
      ...Array<string>(3).fill('smile'),
    ]);
    expect(new Set(plan.frames.slice(24))).toEqual(new Set(['mouth_D']));
  });

  it('talks from a 3/4 angle with its open mouth', () => {
    const plan = planStopMotion({
      duration: 2 / STOP_MOTION_FPS,
      visemes: ['D', 'A'],
      approved: new Set([
        ...READY,
        'three_quarter_left',
        'three_quarter_left_mouth_open',
      ]),
      segments: [
        {
          start: 0,
          end: 1,
          mode: 'talk',
          shotSlots: ['three_quarter_left'],
        },
      ],
    });

    expect(plan.frames).toEqual([
      'three_quarter_left_mouth_open',
      'three_quarter_left',
    ]);
  });

  it('refuses overlapping or empty segments', () => {
    expect(() =>
      parseSegments(
        [
          { start: 0, end: 2, mode: 'talk' },
          { start: 1, end: 3, mode: 'talk' },
        ],
        5,
      ),
    ).toThrow(StopMotionPlanError);
    expect(() =>
      parseSegments([{ start: 0, end: 1, mode: 'shot' }], 5),
    ).toThrow(StopMotionPlanError);
    expect(parseSegments([{ start: 4, end: 9, mode: 'talk' }], 5)).toEqual([
      { start: 4, end: 5, mode: 'talk', shotSlots: [] },
    ]);
  });

  it('wobbles at most one pixel and the same way every time', () => {
    const offsets = Array.from({ length: 48 }, (_, tick) => jitterOffset(tick));

    expect(
      offsets.every(({ dx, dy }) => Math.abs(dx) <= 1 && Math.abs(dy) <= 1),
    ).toBe(true);
    expect(offsets).toEqual(
      Array.from({ length: 48 }, (_, tick) => jitterOffset(tick)),
    );
  });
});

describe('mouth track', () => {
  it('reads a WAV and opens the mouth only while there is voice', () => {
    const rate = 1200;
    const silence = Array<number>(rate).fill(0);
    const voice = Array.from(
      { length: rate },
      (_, at) => Math.sin((at / rate) * 2 * Math.PI * 30) * 0.8,
    );
    const audio = parseWav(wav([...silence, ...voice], rate));

    expect(audio?.samples).toHaveLength(rate * 2);
    const track = energyVisemes(audio!, STOP_MOTION_FPS, 24);
    expect(new Set(track.slice(0, 12))).toEqual(new Set(['X']));
    expect(track.slice(13).some(shape => shape !== 'X')).toBe(true);
  });

  it('samples Rhubarb cues in the middle of each tick', () => {
    expect(
      cuesToVisemes(
        [
          { start: 0, end: 0.1, value: 'C' },
          { start: 0.1, end: 0.3, value: 'Z' },
        ],
        STOP_MOTION_FPS,
        3,
      ),
    ).toEqual(['C', 'X', 'X']);
  });
});
