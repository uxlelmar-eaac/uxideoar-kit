import {
  betterShot,
  likenessRetries,
  likenessThreshold,
  reviewWarning,
  shotPasses,
} from './avatar-likeness';

describe('avatar likeness gate', () => {
  it('reads env values within range', () => {
    expect(likenessThreshold('0.7')).toBe(0.7);
    expect(likenessThreshold('3')).toBe(0.62);
    expect(likenessThreshold(undefined)).toBe(0.62);
    expect(likenessRetries('1')).toBe(1);
    expect(likenessRetries('x')).toBe(2);
  });

  it('passes valid and alike shots only', () => {
    expect(
      shotPasses({ valid: true, reasons: [], similarity: 0.8 }, 0.62),
    ).toBe(true);
    expect(
      shotPasses({ valid: true, reasons: [], similarity: 0.4 }, 0.62),
    ).toBe(false);
    expect(
      shotPasses({ valid: false, reasons: ['border'], similarity: null }, 0.62),
    ).toBe(false);
    expect(
      shotPasses({ valid: true, reasons: [], similarity: null }, 0.62),
    ).toBe(true);
  });

  it('keeps the better attempt', () => {
    const invalid = { valid: false, reasons: ['border'], similarity: 0.9 };
    const valid = { valid: true, reasons: [], similarity: 0.5 };
    expect(betterShot(invalid, valid)).toBe(valid);
    expect(
      betterShot(valid, { valid: true, reasons: [], similarity: 0.7 })
        .similarity,
    ).toBe(0.7);
  });

  it('explains what to review', () => {
    expect(
      reviewWarning(
        { valid: false, reasons: ['frame_line'], similarity: 0.3 },
        0.62,
      ),
    ).toBe('Revisa: parece tener un marco, se parece poco al ancla.');
    expect(
      reviewWarning({ valid: true, reasons: [], similarity: 0.9 }, 0.62),
    ).toBeNull();
  });
});
