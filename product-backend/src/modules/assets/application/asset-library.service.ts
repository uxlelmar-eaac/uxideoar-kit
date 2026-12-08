import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AssetRuleViolationError } from '../domain/asset';
import {
  assertAssetPatch,
  assertBulk,
  assertFolderName,
  autoTags,
  isAssetOrigin,
  MAX_TAGS,
  originFromName,
  type AssetOrigin,
} from '../domain/asset-organize';
import { AssetFolderRepository, type AssetFolderRecord } from '../infrastructure/asset-folder.repository';
import { AssetRepository, type AssetRecord } from '../infrastructure/asset.repository';
import { AssetService, checksumOf, toAssetView, type AssetView } from './asset.service';
import { AssetUsageReader, type AssetUsage } from './asset-usage.reader';

/** A file as the library page sees it: its use, automatic tags and repeats. */
export interface LibraryAssetView extends AssetView {
  prompt: string | null;
  autoTags: string[];
  usage: AssetUsage[];
  /** The oldest file with the same content, when this one repeats it. */
  duplicateOf: number | null;
}

export interface AssetFolderView {
  id: string;
  name: string;
  count: number;
  createdAt: string;
}

/** Files without a checksum (older than the library organiser) hashed per listing. */
const CHECKSUM_BACKFILL = 40;

const logger = new Logger('AssetLibrary');

const ruleError = (error: unknown): never => {
  if (error instanceof AssetRuleViolationError) {
    throw new BadRequestException({ code: error.code, message: error.message });
  }
  throw error;
};

const checked = <T>(run: () => T): T => {
  try {
    return run();
  } catch (error) {
    return ruleError(error);
  }
};

/** Usage reveals what an old file was when its name did not. */
const effectiveOrigin = (record: AssetRecord, usage: readonly AssetUsage[]): AssetOrigin => {
  if (record.origin !== 'upload' && isAssetOrigin(record.origin)) return record.origin;
  const byName = originFromName(record.name, record.kind);
  if (byName !== 'upload') return byName;
  if (usage.some((use) => use.detail.startsWith('Clip de'))) return 'ai_clip';
  if (usage.some((use) => use.detail === 'Toma de voz' || use.detail === 'Voz')) return 'voice';
  if (usage.some((use) => use.detail === 'Efecto')) return 'sfx';
  return 'upload';
};

const SCENE_NUMBER_DIGITS = 2;
const sceneNumberOf = (use: AssetUsage): number | null =>
  use.sceneNumber ?? (Number(/(\d+)$/.exec(use.detail)?.[1]) || null);

/**
 * Naming convention for generated stills and clips: «<storyboard> · Escena 03»,
 * plus «· Variante» or «· Clip», so files sort and read by storyboard and scene.
 */
const sceneTitle = (usage: readonly AssetUsage[]): string | null => {
  const boardUses = usage.filter((use) => use.kind === 'storyboard');
  const scene = boardUses.find((use) => !use.variant) ?? boardUses[0];
  const sceneNumber = scene ? sceneNumberOf(scene) : null;
  if (!scene || sceneNumber === null) return null;
  const suffix = scene.variant ? ' · Variante' : scene.detail.startsWith('Clip') ? ' · Clip' : '';
  return `${scene.title} · Escena ${String(sceneNumber).padStart(SCENE_NUMBER_DIGITS, '0')}${suffix}`;
};

/** Older generated stills kept no prompt; the project they illustrate says more than their cut name. */
const sceneSubject = (origin: AssetOrigin, usage: readonly AssetUsage[]): string | null => {
  if (origin !== 'ai_image' && origin !== 'ai_clip') return null;
  const scene = usage.find((use) => use.kind === 'storyboard' && !use.variant);
  return scene ? (scene.projectTitle ?? scene.title) : null;
};

const folderView = (row: AssetFolderRecord): AssetFolderView => ({
  id: row.id,
  name: row.name,
  count: row.count,
  createdAt: row.createdAt.toISOString(),
});

/**
 * The organised library: every file with where it is used, a short name,
 * free automatic tags and repeats; plus the user's own names, favourites,
 * tags and folders, one by one or in bulk.
 */
@Injectable()
export class AssetLibraryService {
  constructor(
    private readonly repository: AssetRepository,
    private readonly folders: AssetFolderRepository,
    private readonly usageReader: AssetUsageReader,
    private readonly assets: AssetService,
  ) {}

  async list(userId: number): Promise<LibraryAssetView[]> {
    const [rows, usage] = await Promise.all([this.repository.listForUser(userId), this.usageReader.forOwner(userId)]);
    await this.backfillChecksums(rows);
    const firstWith = new Map<string, number>();
    for (const row of [...rows].reverse()) {
      if (row.checksum && !firstWith.has(row.checksum)) firstWith.set(row.checksum, row.id);
    }
    return rows.map((row) => {
      const uses = usage.get(row.id) ?? [];
      const origin = effectiveOrigin(row, uses);
      const base = toAssetView({ ...row, origin });
      const original = row.checksum ? firstWith.get(row.checksum) : undefined;
      return {
        ...base,
        title: row.title ?? (origin === 'ai_image' || origin === 'ai_clip' ? sceneTitle(uses) : null) ?? base.title,
        prompt: row.prompt,
        autoTags: autoTags({ origin, prompt: row.prompt ?? sceneSubject(origin, uses), name: row.name }),
        usage: uses,
        duplicateOf: original !== undefined && original !== row.id ? original : null,
      };
    });
  }

  async update(userId: number, id: number, body: Record<string, unknown>): Promise<AssetView> {
    const patch = checked(() => assertAssetPatch(body));
    if (!(await this.repository.findForUser(userId, id))) throw new NotFoundException(`Asset ${id} not found`);
    if (patch.folderId) await this.assertFolder(userId, patch.folderId);
    return toAssetView(await this.repository.update(userId, id, patch));
  }

  async bulk(userId: number, body: Record<string, unknown>): Promise<{ affected: number }> {
    const request = checked(() => assertBulk(body));
    const rows = await this.repository.findManyForUser(userId, request.ids);
    const ids = rows.map((row) => row.id);
    switch (request.action) {
      case 'move':
        if (request.folderId) await this.assertFolder(userId, request.folderId);
        return { affected: await this.repository.updateMany(userId, ids, { folderId: request.folderId }) };
      case 'favorite':
      case 'unfavorite':
        return { affected: await this.repository.updateMany(userId, ids, { favorite: request.action === 'favorite' }) };
      case 'tag':
      case 'untag':
        for (const row of rows) {
          const tags =
            request.action === 'tag'
              ? [...new Set([...row.tags, ...request.tags])]
              : row.tags.filter((tag) => !request.tags.includes(tag));
          await this.repository.update(userId, row.id, { tags: tags.slice(0, MAX_TAGS) });
        }
        return { affected: rows.length };
      case 'delete':
        for (const id of ids) await this.assets.remove(userId, id);
        return { affected: ids.length };
    }
  }

  async listFolders(userId: number): Promise<AssetFolderView[]> {
    return (await this.folders.listForOwner(userId)).map(folderView);
  }

  async createFolder(userId: number, rawName: unknown): Promise<AssetFolderView> {
    const name = checked(() => assertFolderName(rawName));
    if (await this.folders.findByName(userId, name)) throw new ConflictException('Ya tienes una carpeta con ese nombre.');
    return folderView(await this.folders.create(userId, name));
  }

  async renameFolder(userId: number, id: string, rawName: unknown): Promise<AssetFolderView> {
    const name = checked(() => assertFolderName(rawName));
    const same = await this.folders.findByName(userId, name);
    if (same && same.id !== id) throw new ConflictException('Ya tienes una carpeta con ese nombre.');
    if (!(await this.folders.rename(userId, id, name))) throw new NotFoundException(`Folder ${id} not found`);
    const folder = (await this.folders.listForOwner(userId)).find((row) => row.id === id)!;
    return folderView(folder);
  }

  async removeFolder(userId: number, id: string): Promise<void> {
    if (!(await this.folders.remove(userId, id))) throw new NotFoundException(`Folder ${id} not found`);
  }

  private async assertFolder(userId: number, folderId: string): Promise<void> {
    if (!(await this.folders.findForOwner(userId, folderId))) throw new NotFoundException(`Folder ${folderId} not found`);
  }

  private async backfillChecksums(rows: AssetRecord[]): Promise<void> {
    for (const row of rows.filter((candidate) => candidate.checksum === null).slice(0, CHECKSUM_BACKFILL)) {
      try {
        row.checksum = checksumOf(await this.repository.readFile(row.storedPath));
        await this.repository.setChecksum(row.id, row.checksum);
      } catch (error) {
        logger.warn(`Asset ${row.id}: checksum skipped (${error instanceof Error ? error.message : String(error)})`);
      }
    }
  }
}
