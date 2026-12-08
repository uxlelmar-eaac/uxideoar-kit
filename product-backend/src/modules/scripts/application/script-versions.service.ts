import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { parseScriptBlocks, toNarration } from '../domain/script-blocks';
import { saveScriptSnapshot } from './script-snapshot';
import { ScriptsService } from './scripts.service';
import {
  toVersionView,
  type ScriptDetailView,
  type ScriptVersionView,
} from './script.view';

/** Saved copies of a script's blocks: list, save by hand and restore. */
@Injectable()
export class ScriptVersionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scripts: ScriptsService,
  ) {}

  async list(ownerId: number, scriptId: string): Promise<ScriptVersionView[]> {
    await this.scripts.requireOwned(ownerId, scriptId);
    const rows = await this.prisma.scriptVersion.findMany({
      where: { scriptId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toVersionView);
  }

  async save(
    ownerId: number,
    scriptId: string,
    label?: string,
  ): Promise<ScriptVersionView[]> {
    const row = await this.scripts.requireOwned(ownerId, scriptId);
    const blocks = parseScriptBlocks(row.blocks);
    if (!toNarration(blocks))
      throw new BadRequestException('Write something before saving a version.');
    await saveScriptSnapshot(this.prisma, scriptId, blocks, {
      origin: 'manual',
      label: label?.trim() || 'Versión guardada',
    });
    return this.list(ownerId, scriptId);
  }

  /** The current text is kept as a version first, so a restore can be undone. */
  async restore(
    ownerId: number,
    scriptId: string,
    versionId: string,
  ): Promise<ScriptDetailView> {
    const row = await this.scripts.requireOwned(ownerId, scriptId);
    const version = await this.prisma.scriptVersion.findFirst({
      where: { id: versionId, scriptId },
    });
    if (!version) throw new NotFoundException('Version not found.');
    await saveScriptSnapshot(
      this.prisma,
      scriptId,
      parseScriptBlocks(row.blocks),
      {
        origin: 'restore',
        label: `Antes de restaurar «${version.label}»`,
      },
    );
    const blocks = parseScriptBlocks(version.blocks);
    await this.prisma.script.update({
      where: { id: scriptId },
      data: {
        blocks: blocks,
        status: toNarration(blocks) ? 'READY' : 'DRAFT',
      },
    });
    return this.scripts.get(ownerId, scriptId);
  }
}
