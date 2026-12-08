import Link from 'next/link';
import { Button, Card } from '@/common/ui';
import type { SceneImagesNotice } from '../api/studio-projects.api';
import { studioNoticeCopy as COPY } from '../i18n/studioNotice.es';
import styles from '../styles/StudioLayout.module.css';

export type StudioComposerNotice =
  | { kind: 'connect_ai' }
  | { kind: 'scene_images'; code: SceneImagesNotice }
  | { kind: 'script_fallback'; images?: SceneImagesNotice };

/** Link to the AI panel that brings the user back to this project. */
export function aiConnectionsHref(projectId: string | null): string {
  const back = projectId
    ? `/app/studio/${encodeURIComponent(projectId)}`
    : '/app/studio';
  return `/app/ai?return=${encodeURIComponent(back)}`;
}

/** Guided step under the composer: what is missing and where to fix it. */
export default function StudioNotice({
  notice,
  projectId,
}: {
  notice: StudioComposerNotice;
  projectId: string | null;
}) {
  const href = aiConnectionsHref(projectId);
  if (notice.kind === 'connect_ai') {
    return (
      <Card
        className={styles.connectCard}
        description={COPY.connectAiBody}
        role="status"
        title={COPY.connectAiTitle}
        variant="raised"
      >
        <Button asChild variant="accent">
          <Link href={href}>{COPY.connectAiAction}</Link>
        </Button>
      </Card>
    );
  }
  const images = notice.kind === 'scene_images' ? notice.code : notice.images;
  return (
    <p className={styles.hint} role="status">
      {notice.kind === 'script_fallback' && <>{COPY.scriptFallback} </>}
      {images === 'no_image_provider' && <>{COPY.noImageProvider} </>}
      {images === 'some_images_failed' && <>{COPY.someImagesFailed} </>}
      {images === 'no_image_provider' && <Link href={href}>{COPY.imagesAction}</Link>}
    </p>
  );
}
