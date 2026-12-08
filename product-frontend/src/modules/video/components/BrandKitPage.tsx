'use client';

import { useState } from 'react';
import { LibraryEmptyPlace, LibraryFolderBar } from '@/modules/library/components/LibraryFolderBar';
import { LibraryItemActions } from '@/modules/library/components/LibraryItemActions';
import { useLibraryView } from '@/modules/library/hooks/useLibrary';
import { StudioPageTitle } from '@/modules/studio/components/StudioPageTitle';
import { deleteBrandKit } from '../api/videos.api';
import { useBrandKits, videoKeys } from '../hooks/useVideo';
import { BrandKitList } from './VideoBrandView';
import styles from '../styles/VideoWorkspace.module.css';

const COPY = {
  title: 'Kit de marca',
  emptyPlace: 'No hay kits en esta carpeta.',
  noun: 'kit de marca',
};

/** `/app/marca`: the brand kits outside any one video, filed in folders. */
export default function BrandKitPage() {
  const [message, setMessage] = useState<string | null>(null);
  const kits = useBrandKits();
  const library = useLibraryView('brand-kits', kits.data ?? [], videoKeys.brandKits);
  const shown = new Set(library.visible.map((kit) => kit.id));
  return (
    <div className={styles.stack} style={{ maxWidth: 'var(--container-3xl)', margin: '0 auto', padding: 'var(--space-6) var(--space-4)' }}>
      <StudioPageTitle title={COPY.title} />
      {message && (
        <p className={styles.muted} role="status">
          {message}
        </p>
      )}
      <BrandKitList
        onDone={setMessage}
        onError={(error) => setMessage(error.message)}
        toolbar={
          library.total > 0 && (
            <>
              <LibraryFolderBar view={library} />
              <LibraryEmptyPlace view={library} text={COPY.emptyPlace} />
            </>
          )
        }
        visible={(all) => all.filter((kit) => shown.has(kit.id))}
        actionsFor={(kit) => (
          <LibraryItemActions view={library} item={{ id: kit.id, title: kit.name }} noun={COPY.noun} remove={deleteBrandKit} />
        )}
      />
    </div>
  );
}
