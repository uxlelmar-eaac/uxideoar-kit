import type { AssetFolder, LibraryAsset } from '../api/assets.api';

export type KindFilter = 'all' | 'image' | 'audio' | 'video';
/** Where the sidebar points: a smart view, an origin, or one of the user's folders. */
export type LibraryPlace =
  | { type: 'all' }
  | { type: 'favorites' }
  | { type: 'unused' }
  | { type: 'duplicates' }
  | { type: 'unfiled' }
  | { type: 'origin'; origin: string }
  | { type: 'folder'; folderId: string };
export type SortKey = 'newest' | 'oldest' | 'name' | 'size';
export type GroupKey = 'none' | 'project' | 'origin' | 'folder' | 'month';

export const KIND_LABEL: Record<KindFilter, string> = { all: 'Todo', image: 'Imágenes', audio: 'Audio', video: 'Clips' };

export const ORIGIN_LABEL: Record<string, string> = {
  upload: 'Subidos por ti',
  ai_image: 'Imágenes con IA',
  ai_clip: 'Clips con IA',
  anim_clip: 'Escenas animadas',
  voice: 'Voces',
  music: 'Música',
  sfx: 'Efectos',
  mix: 'Mezclas',
};
export const ORIGIN_ORDER = ['ai_image', 'ai_clip', 'anim_clip', 'voice', 'music', 'sfx', 'mix', 'upload'];

export const SORT_LABEL: Record<SortKey, string> = {
  newest: 'Más recientes',
  oldest: 'Más antiguos',
  name: 'Nombre',
  size: 'Tamaño',
};

export const GROUP_LABEL: Record<GroupKey, string> = {
  none: 'Sin agrupar',
  project: 'Proyecto o escenas',
  origin: 'Origen',
  folder: 'Carpeta',
  month: 'Mes',
};

export const isMusic = (asset: LibraryAsset): boolean => asset.kind === 'AUDIO' || asset.mimeType.startsWith('audio/');
export const isClip = (asset: LibraryAsset): boolean => asset.kind === 'VIDEO' || asset.mimeType.startsWith('video/');
export const kindOf = (asset: LibraryAsset): KindFilter => (isMusic(asset) ? 'audio' : isClip(asset) ? 'video' : 'image');

export const isUnused = (asset: LibraryAsset): boolean => asset.usage.length === 0;

const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Everything a search can match: names, tags, prompt and where it is used. */
const haystackOf = (asset: LibraryAsset): string =>
  fold(
    [
      asset.title,
      asset.name,
      asset.prompt ?? '',
      ...asset.tags,
      ...asset.autoTags,
      ...asset.usage.flatMap(use => [use.title, use.projectTitle ?? '', use.detail]),
    ].join(' '),
  );

export const inPlace = (asset: LibraryAsset, place: LibraryPlace): boolean => {
  switch (place.type) {
    case 'all':
      return true;
    case 'favorites':
      return asset.favorite;
    case 'unused':
      return isUnused(asset);
    case 'duplicates':
      return asset.duplicateOf !== null;
    case 'unfiled':
      return asset.folderId === null;
    case 'origin':
      return asset.origin === place.origin;
    case 'folder':
      return asset.folderId === place.folderId;
  }
};

export const filterAssets = (
  assets: readonly LibraryAsset[],
  params: { place: LibraryPlace; kind: KindFilter; query: string; tag: string | null },
): LibraryAsset[] => {
  const words = fold(params.query).split(/\s+/).filter(Boolean);
  return assets.filter(asset => {
    if (!inPlace(asset, params.place)) return false;
    if (params.kind !== 'all' && kindOf(asset) !== params.kind) return false;
    if (params.tag && !asset.tags.includes(params.tag) && !asset.autoTags.includes(params.tag)) return false;
    if (words.length === 0) return true;
    const haystack = haystackOf(asset);
    return words.every(word => haystack.includes(word));
  });
};

/** Favourites first, then the chosen order. */
export const sortAssets = (assets: readonly LibraryAsset[], sort: SortKey): LibraryAsset[] => {
  const compare = (a: LibraryAsset, b: LibraryAsset): number => {
    switch (sort) {
      case 'oldest':
        return a.createdAt.localeCompare(b.createdAt);
      case 'name':
        return a.title.localeCompare(b.title, 'es', { numeric: true, sensitivity: 'base' });
      case 'size':
        return b.byteSize - a.byteSize;
      default:
        return b.createdAt.localeCompare(a.createdAt);
    }
  };
  return [...assets].sort((a, b) => Number(b.favorite) - Number(a.favorite) || compare(a, b));
};

export interface AssetSection {
  key: string;
  label: string;
  items: LibraryAsset[];
}

const MONTH = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' });

/** The group a file falls in; files used in several places go under the first. */
const groupOf = (asset: LibraryAsset, group: GroupKey, folders: readonly AssetFolder[]): { key: string; label: string } => {
  switch (group) {
    case 'project': {
      const use = asset.usage.find(candidate => !candidate.variant) ?? asset.usage[0];
      if (!use) return { key: '~unused', label: 'Sin usar' };
      const label = use.projectTitle ?? use.title;
      return { key: `${use.projectId ?? use.id}`, label };
    }
    case 'origin':
      return { key: asset.origin, label: ORIGIN_LABEL[asset.origin] ?? asset.origin };
    case 'folder': {
      const folder = folders.find(candidate => candidate.id === asset.folderId);
      return folder ? { key: folder.id, label: folder.name } : { key: '~none', label: 'Sin carpeta' };
    }
    case 'month': {
      const date = new Date(asset.createdAt);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const label = MONTH.format(date);
      return { key, label: label[0].toUpperCase() + label.slice(1) };
    }
    default:
      return { key: 'all', label: '' };
  }
};

/** Sections in a stable order; the catch-all buckets («Sin usar», «Sin carpeta») go last. */
export const groupAssets = (
  assets: readonly LibraryAsset[],
  group: GroupKey,
  folders: readonly AssetFolder[] = [],
): AssetSection[] => {
  const sections = new Map<string, AssetSection>();
  for (const asset of assets) {
    const { key, label } = groupOf(asset, group, folders);
    const section = sections.get(key) ?? { key, label, items: [] };
    section.items.push(asset);
    sections.set(key, section);
  }
  const list = [...sections.values()];
  if (group === 'origin') {
    return list.sort((a, b) => ORIGIN_ORDER.indexOf(a.key) - ORIGIN_ORDER.indexOf(b.key));
  }
  if (group === 'month') return list.sort((a, b) => b.key.localeCompare(a.key));
  return list.sort(
    (a, b) => Number(a.key.startsWith('~')) - Number(b.key.startsWith('~')) || a.label.localeCompare(b.label, 'es'),
  );
};

/** Tags across the library, most used first, for the quick tag filter. */
export const topTags = (assets: readonly LibraryAsset[], limit = 12): string[] => {
  const counts = new Map<string, number>();
  for (const asset of assets) {
    for (const tag of new Set([...asset.tags, ...asset.autoTags])) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, count]) => count > 1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
    .slice(0, limit)
    .map(([tag]) => tag);
};

export const formatSize = (bytes: number): string =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export const parseTags = (text: string): string[] =>
  [
    ...new Set(
      text
        .split(',')
        .map(tag => tag.toLowerCase().replace(/\s+/g, ' ').trim())
        .filter(Boolean),
    ),
  ].slice(0, 12);
