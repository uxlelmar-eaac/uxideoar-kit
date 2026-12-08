import { describe, expect, it } from 'vitest';
import { jitterOffset, placementStyle, planFrames, previewStageWidth, tidySegments } from './stopMotion';

const READY = new Set([
  'frontal',
  'mouth_A',
  'mouth_B',
  'mouth_C',
  'mouth_D',
  'mouth_E',
  'mouth_F',
]);

describe('stop motion preview plan', () => {
  it('has one frame per twelfth of a second and maps the mouths', () => {
    const frames = planFrames({
      duration: 0.75,
      visemes: ['A', 'B', 'C', 'D', 'G', 'H', 'X', 'F', 'E'],
      approved: READY,
      segments: [],
    });
    expect(frames).toEqual([
      'mouth_A',
      'mouth_B',
      'mouth_C',
      'mouth_D',
      'mouth_B',
      'mouth_C',
      'mouth_A',
      'mouth_F',
      'mouth_E',
    ]);
  });

  it('holds a pose in a shot segment', () => {
    const frames = planFrames({
      duration: 1,
      visemes: Array(12).fill('D'),
      approved: new Set([...READY, 'smile']),
      segments: [{ start: 0.5, end: 1, mode: 'shot', shotSlots: ['smile'] }],
    });
    expect(frames.slice(0, 6)).toEqual(Array(6).fill('mouth_D'));
    expect(frames.slice(6)).toEqual(Array(6).fill('smile'));
  });

  it('matches the backend wobble and placements', () => {
    expect(jitterOffset(3)).toEqual({
      dx: Math.round(Math.sin(3 * 91.7) * 1.4),
      dy: Math.round(Math.sin(3 * 47.3 + 1.3) * 1.4),
    });
    expect(placementStyle('corner-br', 1, 1080, 1920)).toMatchObject({
      height: 540 / 1920,
      right: 0.03,
      bottom: 0,
    });
    expect(placementStyle('full', 1, 1920, 1080).height).toBe(1);
  });

  it('tidies overlapping segments', () => {
    expect(
      tidySegments(
        [
          { start: 2, end: 6, mode: 'talk' },
          { start: 0, end: 3, mode: 'shot', shotSlots: ['smile'] },
        ],
        5,
      ),
    ).toEqual([
      { start: 0, end: 3, mode: 'shot', shotSlots: ['smile'] },
      { start: 3, end: 5, mode: 'talk' },
    ]);
  });
});

describe('previewStageWidth', () => {
  it('narrows a vertical stage to the video shape under the height cap', () => {
    expect(previewStageWidth(1080, 1920)).toBe('min(100%, calc(70vh * 1080 / 1920))');
    expect(previewStageWidth(1280, 720)).toBe('min(100%, calc(70vh * 1280 / 720))');
  });
});
