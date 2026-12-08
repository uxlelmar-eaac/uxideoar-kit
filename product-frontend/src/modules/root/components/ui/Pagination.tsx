'use client';

import { Button } from '@/common/ui';
import feedbackStyles from '@/modules/root/styles/UsersList.feedback.module.css';

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
}

export function Pagination({ page, totalPages, total, onPrev, onNext }: PaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <div className={feedbackStyles.pagination}>
      <Button
        variant="secondary"
        onClick={onPrev}
        disabled={page === 1}
        aria-label="Página anterior"
      >
        Anterior
      </Button>
      <span className={feedbackStyles.pageInfo}>
        Página {page} de {totalPages} ({total} usuarios)
      </span>
      <Button
        variant="secondary"
        onClick={onNext}
        disabled={page === totalPages}
        aria-label="Página siguiente"
      >
        Siguiente
      </Button>
    </div>
  );
}
