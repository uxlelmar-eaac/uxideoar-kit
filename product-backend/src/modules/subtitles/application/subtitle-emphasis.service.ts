import {
  BadGatewayException,
  Injectable,
  type OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { readFile } from 'node:fs/promises';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { cuesFromSrt } from '../../../shared/subtitle-style';
import { AiConnectionService } from '../../ai/application/ai-connection.service';
import { RenderJobService } from '../../render/application/render-job.service';
import { RenderVideoLayers } from '../../render/application/render-video-layers';
import { ScriptDraftService } from '../../render/application/script-draft.service';
import { RENDER_ARTIFACT_KIND } from '../../render/domain/render-job.type';
import { mainSubtitleStyle } from '../../render/domain/render-subtitles';
import {
  buildEmphasisPrompt,
  emphasisTextHash,
  marksFromJson,
  normalizeMarks,
  parseEmphasisReply,
  type EmphasisMarks,
} from '../domain/subtitle-emphasis';
import { isSubtitleSchemaMissing } from '../infrastructure/subtitle-migration';

export interface EmphasisState {
  readonly renderJobId: string;
  readonly marks: EmphasisMarks;
  readonly aiAvailable: boolean;
  /** Why the AI button is off, when it is. */
  readonly aiReason: string | null;
}

const NO_AI =
  'Conecta una IA de texto en Conexiones de IA para marcar palabras clave.';

/**
 * Key words of a render's subtitles (PLAN-SUBTITULOS phase 8): marked by the
 * user's connected text AI (the script slot chain: subscription first, then
 * an API key) or by hand. AI answers are cached by the hash of the cue text.
 */
@Injectable()
export class SubtitleEmphasisService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly renderJobs: RenderJobService,
    private readonly layers: RenderVideoLayers,
    private readonly scripts: ScriptDraftService,
    private readonly aiConnections: AiConnectionService,
  ) {}

  onModuleInit(): void {
    this.layers.setEmphasisSource(jobId => this.marksOf(jobId));
  }

  /** Marks the final pass draws; null before the migration or without marks. */
  async marksOf(renderJobId: string): Promise<EmphasisMarks | null> {
    try {
      const row = await this.prisma.subtitleEmphasis.findUnique({
        where: { renderJobId },
      });
      return row ? marksFromJson(row.marks) : null;
    } catch (error) {
      if (isSubtitleSchemaMissing(error)) return null;
      throw error;
    }
  }

  private async aiAvailable(ownerId: number): Promise<boolean> {
    const chain = await this.aiConnections
      .scriptCredentialChain(ownerId)
      .catch(() => []);
    return chain.length > 0;
  }

  private async cuesOf(ownerId: number, renderJobId: string) {
    const subs = await this.renderJobs.findArtifact(
      renderJobId,
      RENDER_ARTIFACT_KIND.SUBTITLES,
      { id: ownerId, role: 'CLIENT' },
    );
    return cuesFromSrt(await readFile(subs.absolutePath, 'utf8'));
  }

  async state(ownerId: number, renderJobId: string): Promise<EmphasisState> {
    await this.renderJobs.findById(renderJobId, {
      id: ownerId,
      role: 'CLIENT',
    });
    const available = await this.aiAvailable(ownerId);
    return {
      renderJobId,
      marks: (await this.marksOf(renderJobId)) ?? {},
      aiAvailable: available,
      aiReason: available ? null : NO_AI,
    };
  }

  /** Hand marks from the cue editor (replace the AI's). */
  async setMarks(
    ownerId: number,
    renderJobId: string,
    raw: unknown,
  ): Promise<EmphasisState> {
    const cues = await this.cuesOf(ownerId, renderJobId);
    const marks = normalizeMarks(raw, cues);
    await this.save(ownerId, renderJobId, {
      marks,
    });
    return this.state(ownerId, renderJobId);
  }

  /** «Marcar palabras clave»: asks the AI unless the same text was already marked. */
  async suggest(
    ownerId: number,
    renderJobId: string,
  ): Promise<EmphasisState & { cached: boolean }> {
    const job = await this.renderJobs.findById(renderJobId, {
      id: ownerId,
      role: 'CLIENT',
    });
    const cues = await this.cuesOf(ownerId, renderJobId);
    const hash = emphasisTextHash(cues);
    const row = await this.prisma.subtitleEmphasis.findUnique({
      where: { renderJobId },
    });
    if (row?.aiTextHash === hash && row.aiMarks) {
      await this.save(ownerId, renderJobId, {
        marks: row.aiMarks,
      });
      return { ...(await this.state(ownerId, renderJobId)), cached: true };
    }
    if (!(await this.aiAvailable(ownerId)))
      throw new ServiceUnavailableException({
        code: 'EMPHASIS_AI_UNAVAILABLE',
        message: NO_AI,
      });
    const subtitles = job.source.captionStyle;
    const maxPerCue = subtitles
      ? mainSubtitleStyle(subtitles).emphasis.maxPerCue
      : 2;
    const { text } = await this.scripts.complete(
      buildEmphasisPrompt(cues, maxPerCue),
      { id: ownerId },
    );
    const marks = parseEmphasisReply(text, cues, maxPerCue);
    if (Object.keys(marks).length === 0 && cues.length > 0)
      throw new BadGatewayException('La IA no devolvió palabras clave.');
    const json = marks as Prisma.InputJsonValue;
    await this.save(ownerId, renderJobId, {
      marks: json,
      aiMarks: json,
      aiTextHash: hash,
    });
    return { ...(await this.state(ownerId, renderJobId)), cached: false };
  }

  private async save(
    ownerId: number,
    renderJobId: string,
    data: {
      marks: Prisma.InputJsonValue;
      aiMarks?: Prisma.InputJsonValue;
      aiTextHash?: string;
    },
  ): Promise<void> {
    await this.prisma.subtitleEmphasis.upsert({
      where: { renderJobId },
      create: { renderJobId, ownerId, ...data },
      update: data,
    });
  }
}
