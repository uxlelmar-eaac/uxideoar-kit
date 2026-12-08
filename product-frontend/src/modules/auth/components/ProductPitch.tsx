import Link from 'next/link';
import { HiCheckCircle } from 'react-icons/hi2';
import { productPitchCopy as COPY } from '../i18n/productPitch.es';
import styles from '../styles/product-pitch.module.css';

/** What the app does, shown next to the login so `/` explains itself. */
export default function ProductPitch() {
  return (
    <section className={styles.pitch} aria-labelledby="product-pitch-title">
      <h1 className={styles.title} id="product-pitch-title">
        {COPY.title}
      </h1>
      <p className={styles.tagline}>{COPY.tagline}</p>
      <ul className={styles.points}>
        {COPY.points.map(point => (
          <li key={point}>
            <HiCheckCircle className={styles.pointIcon} aria-hidden />
            <span>{point}</span>
          </li>
        ))}
      </ul>
      <p className={styles.invitation}>{COPY.invitation}</p>
      <nav className={styles.links} aria-label="Legal">
        <Link href="/terminos">{COPY.terms}</Link>
        <Link href="/privacidad">{COPY.privacy}</Link>
      </nav>
    </section>
  );
}
