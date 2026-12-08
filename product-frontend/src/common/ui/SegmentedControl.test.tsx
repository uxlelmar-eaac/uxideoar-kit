import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { SegmentedControl } from './SegmentedControl';

type Format = 'vertical' | 'horizontal' | 'square';

function FormatPicker() {
  const [format, setFormat] = useState<Format>('vertical');
  return (
    <>
      <SegmentedControl<Format>
        label="Formato"
        value={format}
        onChange={setFormat}
        options={[
          { value: 'vertical', label: 'Vertical' },
          { value: 'horizontal', label: 'Horizontal' },
          { value: 'square', label: 'Cuadrado', disabled: true },
        ]}
      />
      <output>{format}</output>
    </>
  );
}

describe('SegmentedControl', () => {
  it('exposes a named radio group with the current value checked', () => {
    render(<FormatPicker />);
    expect(screen.getByRole('group', { name: 'Formato' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Vertical' })).toBeChecked();
  });

  it('changes the value on click and with the arrow keys', async () => {
    const user = userEvent.setup();
    render(<FormatPicker />);
    await user.click(screen.getByRole('radio', { name: 'Horizontal' }));
    expect(screen.getByText('horizontal', { selector: 'output' })).toBeInTheDocument();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('radio', { name: 'Vertical' })).toBeChecked();
  });

  it('does not select disabled options', async () => {
    const user = userEvent.setup();
    render(<FormatPicker />);
    await user.click(screen.getByRole('radio', { name: 'Cuadrado' }));
    expect(screen.getByRole('radio', { name: 'Vertical' })).toBeChecked();
  });
});
