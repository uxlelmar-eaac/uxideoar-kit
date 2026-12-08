import { isClipAsset } from './sceneCards';

/** Enough of a library asset to paint a scene. */
export type SceneAsset = {
  id: number;
  name: string;
  kind?: string;
  mimeType?: string;
  url?: string;
  /** Where the library already uses it (a brand kit logo is not a backdrop). */
  usage?: readonly { kind: string }[];
  duplicateOf?: number | null;
};

export const isImageAsset = (asset: { kind?: string; mimeType?: string }): boolean =>
  asset.kind === 'IMAGE' || asset.mimeType?.startsWith('image/') === true;

/** Photos and short clips: audio in the same library must not become a background. */
export const sceneBackgroundAssets = <T extends SceneAsset>(assets: readonly T[]): T[] =>
  assets.filter(asset => isImageAsset(asset) || isClipAsset(asset));

export const findAsset = <T extends SceneAsset>(
  assets: readonly T[],
  assetId: number | null | undefined,
): T | undefined => (assetId == null ? undefined : assets.find(asset => asset.id === assetId));

/** Url for a CSS background; clips have none, they show as a label instead. */
export const stillUrlOf = (
  assets: readonly SceneAsset[],
  assetId: number | null | undefined,
): string | undefined => {
  const asset = findAsset(assets, assetId);
  return asset && !isClipAsset(asset) ? asset.url : undefined;
};

const LOGO_NAME = /(^|[^a-z])(logo|logotipo|isotipo|imagotipo|icon|icono|favicon)/i;

/**
 * Photos «Repartir fotos» may spread over the scenes: library images that are
 * not a brand kit logo, not named like a logo or icon, and not a duplicate.
 */
export const distributablePhotoIds = (assets: readonly SceneAsset[]): number[] =>
  assets
    .filter(isImageAsset)
    .filter(asset => !asset.usage?.some(use => use.kind === 'brand'))
    .filter(asset => !LOGO_NAME.test(asset.name))
    .filter(asset => asset.duplicateOf == null)
    .map(asset => asset.id);
