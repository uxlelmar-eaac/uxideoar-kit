import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { aiConnectionsCopy } from '../i18n/aiConnections.es';
import AiSubscriptionRisk from './AiSubscriptionRisk';

const copy = aiConnectionsCopy.subscriptionRisk;

describe('AiSubscriptionRisk', () => {
  it('shows the vendor risk and recommends an API key', () => {
    render(<AiSubscriptionRisk providerId="chatgpt-subscription" isAcknowledged={false} onAcknowledgedChange={vi.fn()} />);
    expect(screen.getByText(copy.byProvider['chatgpt-subscription'], { exact: false })).toBeInTheDocument();
    expect(screen.getByText(copy.recommendation, { exact: false })).toBeInTheDocument();
  });

  it('falls back to a generic risk for an unknown provider', () => {
    render(<AiSubscriptionRisk providerId="other" isAcknowledged={false} onAcknowledgedChange={vi.fn()} />);
    expect(screen.getByText(copy.fallback, { exact: false })).toBeInTheDocument();
  });

  it('reports the acknowledgement', () => {
    const onAcknowledgedChange = vi.fn();
    render(<AiSubscriptionRisk providerId="grok-subscription" isAcknowledged={false} onAcknowledgedChange={onAcknowledgedChange} />);
    fireEvent.click(screen.getByLabelText(copy.acknowledge));
    expect(onAcknowledgedChange).toHaveBeenCalledWith(true);
  });
});
