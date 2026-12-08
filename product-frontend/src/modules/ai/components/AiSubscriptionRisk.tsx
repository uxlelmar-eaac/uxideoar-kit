'use client';

import { Banner, Checkbox } from '@/common/ui';
import { aiConnectionsCopy } from '../i18n/aiConnections.es';
import styles from '../styles/AiSubscription.module.css';

const copy = aiConnectionsCopy.subscriptionRisk;

interface AiSubscriptionRiskProps {
  providerId: string;
  isAcknowledged: boolean;
  onAcknowledgedChange: (isAcknowledged: boolean) => void;
}

/**
 * Signing in runs the vendor's agent on this server with the user's own
 * account. Some vendors forbid that and may suspend the account, so the risk
 * and the vendor-recommended alternative (an API key) are shown before the
 * first sign-in and must be acknowledged.
 */
export default function AiSubscriptionRisk({
  providerId,
  isAcknowledged,
  onAcknowledgedChange,
}: AiSubscriptionRiskProps) {
  const vendorRisk = copy.byProvider[providerId] ?? copy.fallback;
  return (
    <div className={styles.risk}>
      <Banner tone="warning">
        <strong>{copy.title}</strong> {vendorRisk} {copy.recommendation}
      </Banner>
      <Checkbox
        checked={isAcknowledged}
        label={copy.acknowledge}
        onChange={(event) => onAcknowledgedChange(event.target.checked)}
      />
    </div>
  );
}
