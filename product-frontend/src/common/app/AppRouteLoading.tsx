import styles from '@/common/styles/loading.module.css';
import { HiCog6Tooth } from 'react-icons/hi2';

export default function AppRouteLoading() {
  return (
    <div className={styles.loadingContainer}>
      <div className={styles.loadingContent}>
        <div className={styles.iconWrapper}>
          <HiCog6Tooth className={styles.spinningIcon} />
        </div>
        <div className={styles.progressBar}>
          <div className={styles.progressFill}></div>
        </div>
        <p className={styles.loadingText}>Cargando...</p>
      </div>
    </div>
  );
}
