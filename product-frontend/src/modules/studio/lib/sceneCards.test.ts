import { describe, expect, it, vi } from 'vitest';
import { cardFontSize, isClipAsset, paintSceneCard, wrapLines } from './sceneCards';

const measure = (text: string) => text.length * 10;

describe('wrapLines', () => {
  it('wraps on words and keeps paragraphs apart', () => {
    expect(wrapLines('uno dos tres cuatro\ncinco', 90, measure)).toEqual(['uno dos', 'tres', 'cuatro', 'cinco']);
  });

  it('keeps a very long word on its own line', () => {
    expect(wrapLines('a supercalifragilistico b', 50, measure)).toEqual(['a', 'supercalifragilistico', 'b']);
  });
});

describe('cardFontSize', () => {
  it('shrinks the text as the quote grows', () => {
    expect(cardFontSize(1080, 1920, 20)).toBeGreaterThan(cardFontSize(1080, 1920, 150));
  });
});

function fakeContext() {
  const gradient = { addColorStop: vi.fn() };
  return {
    gradient,
    ctx: {
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: (text: string) => ({ width: text.length * 20 }),
      createLinearGradient: vi.fn(() => gradient),
      font: '',
      fillStyle: '' as unknown,
      textAlign: '',
      textBaseline: '',
    },
  };
}

describe('paintSceneCard', () => {
  it('paints a diagonal gradient across the whole frame', () => {
    const { ctx, gradient } = fakeContext();
    paintSceneCard(ctx as never, { kind: 'color', background: { from: '#111111', to: '#ff0066', fill: 'diagonal' } }, 1080, 1920);
    expect(ctx.createLinearGradient).toHaveBeenCalledWith(0, 0, 1080, 1920);
    expect(gradient.addColorStop).toHaveBeenCalledWith(1, '#ff0066');
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 1080, 1920);
    expect(ctx.fillText).not.toHaveBeenCalled();
  });

  it('centres the quote and signs it with the author', () => {
    const { ctx } = fakeContext();
    paintSceneCard(
      ctx as never,
      {
        kind: 'text',
        text: 'La constancia vence',
        author: 'Anónimo',
        textColor: '#ffffff',
        background: { from: '#000000', to: '#000000', fill: 'solid' },
      },
      1920,
      1080,
    );
    const drawn = ctx.fillText.mock.calls.map(call => call[0]);
    expect(drawn.join(' ')).toContain('La constancia vence');
    expect(drawn.at(-1)).toBe('— Anónimo');
    expect(ctx.fillText.mock.calls.every(call => call[1] === 960)).toBe(true);
  });
});

describe('isClipAsset', () => {
  it('recognises clips by kind or mime type', () => {
    expect(isClipAsset({ kind: 'VIDEO' })).toBe(true);
    expect(isClipAsset({ mimeType: 'video/webm' })).toBe(true);
    expect(isClipAsset({ kind: 'IMAGE', mimeType: 'image/png' })).toBe(false);
  });
});
