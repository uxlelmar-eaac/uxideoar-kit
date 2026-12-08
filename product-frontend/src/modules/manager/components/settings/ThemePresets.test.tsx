import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { auditPalette, failingChecks } from '@/common/theme/theme-audit';
import { PRIMITIVE_KEYS } from '@/common/theme/primitives';
import { THEME_PRESETS, matchPreset } from '@/common/theme/theme-presets';
import { ThemePresets } from './ThemePresets';

describe('THEME_PRESETS', () => {
  it.each(THEME_PRESETS.map(preset => [preset.id, preset] as const))('%s fills all 20 primitives and passes the audit', (_id, preset) => {
    expect(Object.keys(preset.palette).sort()).toEqual([...PRIMITIVE_KEYS].sort());
    expect(failingChecks(auditPalette(preset.palette))).toEqual([]);
  });

  it('recognises a palette that equals a preset', () => {
    expect(matchPreset(THEME_PRESETS[2].palette)).toBe('forest');
    expect(matchPreset({ ...THEME_PRESETS[2].palette, '--color-ink': '#123456' })).toBeNull();
  });
});

describe('ThemePresets', () => {
  it('marks the active preset and applies another one', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<ThemePresets active="indigo" onApply={onApply} />);
    expect(screen.getByRole('button', { name: 'Índigo' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Bosque' }));
    expect(onApply).toHaveBeenCalledWith(THEME_PRESETS[2].palette);
  });
});
