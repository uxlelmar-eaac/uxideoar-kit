import { describe, expect, it } from 'vitest';
import { toggleMark } from './EmphasisEditor';

describe('toggleMark', () => {
  it('marks, keeps order and drops empty cues', () => {
    let marks = toggleMark({}, 2, 3);
    marks = toggleMark(marks, 2, 1);
    expect(marks).toEqual({ 2: [1, 3] });
    marks = toggleMark(toggleMark(marks, 2, 1), 2, 3);
    expect(marks).toEqual({});
  });
});
