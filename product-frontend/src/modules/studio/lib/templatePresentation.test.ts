import { describe, expect, it } from 'vitest';
import {
  formatFromFrame,
  formatFromTemplateId,
  formatLabel,
  templateIdForFormat,
} from './templatePresentation';

describe('templatePresentation (formato)', () => {
  it('clasifica el marco por proporción', () => {
    const base = {
      background: '0x000000',
      textColor: 'white',
      fontSize: 40,
      maxCharsPerLine: 20,
      maxLines: 10,
    };
    expect(formatFromFrame({ ...base, width: 1280, height: 720 })).toBe('horizontal');
    expect(formatFromFrame({ ...base, width: 1080, height: 1920 })).toBe('vertical');
    expect(formatFromFrame({ ...base, width: 1080, height: 1080 })).toBe('square');
  });

  it('mapea formato ↔ plantilla ffmpeg', () => {
    expect(formatLabel('vertical')).toBe('Vertical');
    expect(templateIdForFormat('vertical')).toBe('vertical-reel');
    expect(templateIdForFormat('horizontal')).toBe('explainer-horizontal');
    expect(templateIdForFormat('square')).toBe('quote-card');
    expect(formatFromTemplateId('quote-card')).toBe('square');
  });
});
