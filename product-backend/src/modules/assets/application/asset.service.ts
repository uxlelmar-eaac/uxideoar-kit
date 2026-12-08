import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { AssetRuleViolationError, assertAssetUpload } from '../domain/asset';
import { isAssetOrigin, smartName, type AssetOrigin } from '../domain/asset-organize';
import { AssetRepository, type AssetRecord } from '../infrastructure/asset.repository';

export interface AssetView {
  id: number;
  kind: string;
  /** File name as stored (uploaded or generated). */
  name: string;
  /** What the library shows: the user's name, else a short automatic one. */
  title: string;
  /** True when the user named it. */
  customTitle: boolean;
  origin: string;
  favorite: boolean;
  tags: string[];
  folderId: string | null;
  mimeType: string;
  byteSize: number;
  createdAt: string;
  url: string;
}

/** Who made a file and from what, saved when it is created. */
export interface AssetOriginMeta {
  readonly origin?: AssetOrigin;
  readonly prompt?: string | null;
}

const MAX_PROMPT_CHARS = 4000;

export const automaticTitle = (record: Pick<AssetRecord, 'name' | 'origin' | 'prompt'>): string => {
  if (record.origin === 'upload') return record.name.replace(/\.[^.]+$/, '');
  return smartName(record.prompt ?? record.name) || record.name.replace(/\.[^.]+$/, '');
};

export const toAssetView = (record: AssetRecord): AssetView => ({
  id: record.id,
  kind: record.kind,
  name: record.name,
  title: record.title ?? automaticTitle(record),
  customTitle: record.title !== null,
  origin: record.origin,
  favorite: record.favorite,
  tags: record.tags,
  folderId: record.folderId,
  mimeType: record.mimeType,
  byteSize: record.byteSize,
  createdAt: record.createdAt.toISOString(),
  url: `/backend/assets/${record.id}/content`,
});

export const checksumOf = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex');

@Injectable()
export class AssetService {
  constructor(private readonly repository: AssetRepository) {}

  list(userId: number): Promise<AssetView[]> {
    return this.repository.listForUser(userId).then((rows) => rows.map(toAssetView));
  }

  async store(userId: number, bytes: Buffer, originalName: string, meta: AssetOriginMeta = {}): Promise<AssetView> {
    let validated;
    try {
      validated = assertAssetUpload(bytes, originalName);
    } catch (error) {
      if (error instanceof AssetRuleViolationError) {
        throw new BadRequestException({ code: error.code, message: error.message });
      }
      throw error;
    }
    const storedPath = await this.repository.writeFile(
      userId,
      validated.extension,
      bytes,
      validated.mimeType,
    );
    const prompt = meta.prompt?.trim().slice(0, MAX_PROMPT_CHARS) || null;
    const record = await this.repository.create({
      kind: validated.kind,
      userId,
      name: validated.name,
      mimeType: validated.mimeType,
      byteSize: bytes.length,
      storedPath,
      origin: meta.origin && isAssetOrigin(meta.origin) ? meta.origin : 'upload',
      prompt,
      checksum: checksumOf(bytes),
    });
    return toAssetView(record);
  }

  /** Reads the bytes for serving; a foreign asset reads as not found. */
  async content(userId: number, id: number): Promise<{ bytes: Buffer; record: AssetRecord }> {
    const record = await this.repository.findForUser(userId, id);
    if (!record) {
      throw new NotFoundException(`Asset ${id} not found`);
    }
    return { bytes: await this.repository.readFile(record.storedPath), record };
  }

  async remove(userId: number, id: number): Promise<void> {
    const record = await this.repository.findForUser(userId, id);
    if (!record) {
      throw new NotFoundException(`Asset ${id} not found`);
    }
    await this.repository.removeFile(record.storedPath);
    await this.repository.deleteForUser(userId, id);
  }
}
