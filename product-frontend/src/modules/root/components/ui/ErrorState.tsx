'use client';

import { Button } from '@/common/ui';
import { describeApiError } from '@/common/api/ApiError';
import feedbackStyles from '@/modules/root/styles/UsersList.feedback.module.css';

interface ErrorStateProps {
  /**
   * Error tal y como lo lanzó la capa de red (o un texto ya formateado).
   * Se pinta con `describeApiError`, que añade el `requestId`: es el dato que
   * el usuario tiene que dar en soporte para localizar la petición.
   */
  error: unknown;
  onRetry?: () => void;
}

export function ErrorState({ error, onRetry }: ErrorStateProps) {
  return (
    <div className={feedbackStyles.error} role="alert">
      {describeApiError(error)}
      {onRetry && (
        <Button variant="primary" onClick={onRetry}>
          Reintentar
        </Button>
      )}
    </div>
  );
}
