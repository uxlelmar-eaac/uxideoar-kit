import { describe, expect, it } from 'vitest';
import { classicSubtitleStyle } from '@/shared/subtitle-style';
import { blockHeightShare, setStyleField, undoBack, undoPush, undoStart } from './styleEdit';

describe('styleEdit', () => {
  it('changes one field without touching the original', () => {
    const base = classicSubtitleStyle();
    const next = setStyleField(base, 'fill', 'color', '#ff0000');
    expect(next.fill.color).toBe('#ff0000');
    expect(base.fill.color).toBe('#ffffff');
    expect(next.outline).toBe(base.outline);
  });

  it('undoes in order and stops at the start', () => {
    let state = undoStart(1);
    state = undoPush(state, 2);
    state = undoPush(state, 3);
    state = undoBack(state);
    expect(state.present).toBe(2);
    state = undoBack(undoBack(state));
    expect(state.present).toBe(1);
  });

  it('warns about big blocks in vertical video', () => {
    const big = setStyleField(
      setStyleField(classicSubtitleStyle(), 'text', 'sizeScale', 3),
      'chunking',
      'maxLines',
      3,
    );
    const tall = setStyleField(big, 'text', 'lineSpacing', 2);
    expect(blockHeightShare(tall, { width: 1080, height: 1920 })).toBeGreaterThan(1 / 3);
    expect(blockHeightShare(classicSubtitleStyle(), { width: 1080, height: 1920 })).toBeLessThan(
      1 / 3,
    );
  });
});
