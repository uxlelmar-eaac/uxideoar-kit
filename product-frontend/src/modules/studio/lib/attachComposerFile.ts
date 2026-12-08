import { uploadAsset, type Asset } from '@/modules/assets/api/assets.api';
import { upsertProjectArtifact } from '../api/studio-projects.api';

/** Align with backend `MAX_ASSET_BYTES`. */
export const MAX_ATTACH_BYTES = 6 * 1024 * 1024;

const ACCEPT =
  'text/plain,.txt,application/pdf,.pdf,audio/mpeg,audio/wav,audio/mp3,.mp3,.wav';

export const COMPOSER_ATTACH_ACCEPT = ACCEPT;

export type AttachComposerResult =
  | { kind: 'text'; text: string; fileName: string }
  | { kind: 'pdf'; textContent: string; fileName: string }
  | { kind: 'audio'; asset: Asset };

function assertSize(file: File): void {
  if (file.size > MAX_ATTACH_BYTES) {
    throw new Error('El archivo no puede pasar de 6 MB.');
  }
}

function isAudio(file: File): boolean {
  return file.type.startsWith('audio/') || /\.(mp3|wav)$/i.test(file.name);
}

function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

function isText(file: File): boolean {
  return file.type === 'text/plain' || /\.txt$/i.test(file.name);
}

async function fileToBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Reads an attach from the composer: text → topic snippet, PDF → base64
 * artifact payload, audio → asset library upload.
 */
export async function attachComposerFile(
  file: File,
  projectId: string | null,
): Promise<AttachComposerResult> {
  assertSize(file);

  if (isAudio(file)) {
    const asset = await uploadAsset(file);
    if (projectId) {
      await upsertProjectArtifact(projectId, {
        readyKey: `attach/${file.name}`,
        kind: 'AUDIO',
        assetId: asset.id,
      });
    }
    return { kind: 'audio', asset };
  }

  if (isPdf(file)) {
    const textContent = `data:application/pdf;base64,${await fileToBase64(file)}`;
    if (projectId) {
      await upsertProjectArtifact(projectId, {
        readyKey: `attach/${file.name}`,
        kind: 'DOCUMENT',
        textContent,
      });
    }
    return { kind: 'pdf', textContent, fileName: file.name };
  }

  if (isText(file)) {
    const text = await file.text();
    if (projectId) {
      await upsertProjectArtifact(projectId, {
        readyKey: `attach/${file.name}`,
        kind: 'DOCUMENT',
        textContent: text,
      });
    }
    return { kind: 'text', text, fileName: file.name };
  }

  throw new Error('Solo texto, PDF o audio (máx. 6 MB).');
}
