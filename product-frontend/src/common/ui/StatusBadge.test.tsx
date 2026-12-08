import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from './StatusBadge';
import { isStatusInProgress, statusTone } from './status-tone';

describe('statusTone', () => {
  it.each([
    ['QUEUED', 'neutral'],
    ['RUNNING', 'info'],
    ['SUCCEEDED', 'success'],
    ['FAILED', 'danger'],
    ['CANCELLED', 'neutral'],
    ['waiting', 'warning'],
    ['done', 'success'],
    ['ACTIVE', 'info'],
    ['something-new', 'neutral'],
  ])('maps %s to %s', (status, tone) => {
    expect(statusTone(status)).toBe(tone);
  });

  it('flags only moving states as in progress', () => {
    expect(isStatusInProgress('RUNNING')).toBe(true);
    expect(isStatusInProgress('done')).toBe(false);
  });
});

describe('StatusBadge', () => {
  it('shows the translated label and exposes the tone', () => {
    render(<StatusBadge status="FAILED" label="Falló" />);
    const badge = screen.getByText('Falló');
    expect(badge).toHaveAttribute('data-tone', 'danger');
    expect(badge).toHaveAttribute('data-status', 'failed');
  });
});
