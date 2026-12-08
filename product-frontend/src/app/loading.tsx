import { Skeleton } from '@/common/ui';
import styles from '@/common/styles/loading.module.css';

const CARDS = 6;

/** Route-level loading: a skeleton of the page layout (header, then a grid of cards). */
export default function Loading() {
  return (
    <div className={styles.skeletonPage} role="status" aria-label="Cargando">
      <Skeleton width="8rem" height="0.75rem" />
      <Skeleton width="min(24rem, 70%)" height="2.25rem" />
      <Skeleton width="min(36rem, 90%)" height="1rem" />
      <div className={styles.skeletonGrid}>
        {Array.from({ length: CARDS }, (_, index) => (
          <Skeleton key={index} variant="block" height="11rem" />
        ))}
      </div>
    </div>
  );
}
