import Link from 'next/link';
import type { LegalDocument } from '../i18n/legal.es';
import styles from '../styles/legal-page.module.css';

export default function LegalPage({ document }: { document: LegalDocument }) {
  return (
    <main className={styles.page}>
      <Link href="/login">← Volver</Link>
      <h1>{document.title}</h1>
      <p className={styles.updated}>Actualizado el {document.updatedAt}</p>
      <p>{document.intro}</p>
      {document.sections.map((section) => (
        <section className={styles.section} key={section.heading}>
          <h2>{section.heading}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </section>
      ))}
    </main>
  );
}
