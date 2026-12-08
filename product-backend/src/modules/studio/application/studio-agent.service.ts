import { Inject, Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { StyleCatalogService } from '../../styles/application/style-catalog.service';
import { ScriptDraftService } from '../../render/application/script-draft.service';
import { RenderJobService } from '../../render/application/render-job.service';
import { readyAudioTrackId } from './linked-audio-track';
import {
  createUserStyleFromTopic,
  runStagesPipeline,
} from './studio-agent.pipeline';
import {
  parseChangeIntent,
  readyKeysForIntent,
  SHORTER_DURATION_SECONDS,
  toolNameForIntent,
  type StudioChangeIntent,
} from './studio-change-intent';
import { StudioProjectService } from './studio-project.service';
import { StudioStoryboardService } from './studio-storyboard.service';

export interface AgentMessageDto {
  id: string;
  role: string;
  content: string;
  createdAt: string;
}

@Injectable()
export class StudioAgentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: StudioProjectService,
    private readonly styles: StyleCatalogService,
    private readonly scripts: ScriptDraftService,
    private readonly renders: RenderJobService,
    @Optional()
    @Inject(StudioStoryboardService)
    private readonly storyboards: StudioStoryboardService | null = null,
  ) {}

  async listMessages(
    ownerId: number,
    projectId: string,
  ): Promise<AgentMessageDto[]> {
    const detail = await this.projects.get(ownerId, projectId);
    if (!detail.sessionId) return [];
    const rows = await this.prisma.studioMessage.findMany({
      where: { sessionId: detail.sessionId },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    return rows.map((row) => ({
      id: row.id,
      role: row.role,
      content: row.content,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  /**
   * Advances stages, or reconfigures + re-enqueues on typed NL change intents.
   */
  async chat(
    ownerId: number,
    projectId: string,
    content: string,
  ): Promise<{
    reply: string;
    messages: AgentMessageDto[];
    toolsRun: string[];
  }> {
    const detail = await this.projects.get(ownerId, projectId);
    let sessionId = detail.sessionId;
    if (!sessionId) {
      const session = await this.prisma.studioSession.create({
        data: { projectId },
      });
      sessionId = session.id;
    }

    await this.prisma.studioMessage.create({
      data: { sessionId, role: 'user', content },
    });
    await this.prisma.studioSession.update({
      where: { id: sessionId },
      data: { running: true, status: 'RUNNING' },
    });

    const toolsRun: string[] = [];
    const logs: string[] = [];
    const topic = content.trim();

    try {
      if (detail.card.id === 'nuevo-estilo') {
        const reply = await createUserStyleFromTopic(
          this.styles,
          ownerId,
          topic,
          toolsRun,
          logs,
        );
        await this.finishTurn(sessionId, reply, toolsRun);
        return {
          reply,
          messages: await this.listMessages(ownerId, projectId),
          toolsRun,
        };
      }

      const intent = parseChangeIntent(topic);
      let durationSeconds: number | undefined;
      let musicAssetId: number | null | undefined;

      if (intent) {
        const prepared = await this.prepareChangeIntent({
          ownerId,
          projectId,
          intent,
          toolsRun,
          logs,
        });
        if (!prepared.ok) {
          const reply = logs.join('\n') || 'Listo.';
          await this.finishTurn(sessionId, reply, toolsRun);
          return {
            reply,
            messages: await this.listMessages(ownerId, projectId),
            toolsRun,
          };
        }
        durationSeconds = prepared.durationSeconds;
        musicAssetId = prepared.musicAssetId;
      }

      await runStagesPipeline({
        ownerId,
        projectId,
        topic: intent
          ? detail.project.brief || detail.project.title
          : topic,
        card: detail.card,
        formatId: detail.project.formatId,
        projectTitle: detail.project.title,
        projectBrief: detail.project.brief,
        toolsRun,
        logs,
        deps: {
          projects: this.projects,
          scripts: this.scripts,
          renders: this.renders,
          storyboards: this.storyboards ?? undefined,
          readyAudioTrackId: () => readyAudioTrackId(this.prisma, ownerId, projectId),
          markWaiting: async () => {
            await this.prisma.studioSession.update({
              where: { id: sessionId },
              data: { status: 'WAITING', running: false },
            });
          },
        },
        durationSeconds,
        musicAssetId,
      });

      const reply = logs.join('\n') || 'Listo.';
      await this.finishTurn(sessionId, reply, toolsRun);
      return {
        reply,
        messages: await this.listMessages(ownerId, projectId),
        toolsRun,
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Error en el agente.';
      await this.prisma.studioSession.update({
        where: { id: sessionId },
        data: { running: false, status: 'FAILED' },
      });
      await this.prisma.studioMessage.create({
        data: { sessionId, role: 'assistant', content: message },
      });
      throw error;
    }
  }

  private async prepareChangeIntent(input: {
    ownerId: number;
    projectId: string;
    intent: StudioChangeIntent;
    toolsRun: string[];
    logs: string[];
  }): Promise<{
    ok: boolean;
    durationSeconds?: number;
    musicAssetId?: number | null;
  }> {
    const { ownerId, projectId, intent, toolsRun, logs } = input;
    const progress = await this.projects.stages(ownerId, projectId);
    if (progress.hasActiveJob) {
      logs.push('Render in progress; wait before requesting changes.');
      return { ok: false };
    }

    let musicAssetId: number | null | undefined;
    if (intent === 'change_music') {
      musicAssetId = await this.pickAlternateMusicAssetId(ownerId, projectId);
      if (musicAssetId == null) {
        logs.push(
          'No alternate music asset in your library. Upload another track first.',
        );
        return { ok: false };
      }
      logs.push(`Using music asset #${musicAssetId}.`);
    } else if (intent === 'another_version') {
      musicAssetId = await this.lastMusicAssetId(projectId);
    }

    const removed = await this.projects.invalidateArtifacts(
      ownerId,
      projectId,
      readyKeysForIntent(intent),
    );
    toolsRun.push(toolNameForIntent(intent));
    logs.push(
      removed > 0
        ? `Reconfigured (${intent}): cleared ${removed} artifact(s).`
        : `Reconfigured (${intent}): no prior delivery artifacts.`,
    );

    let durationSeconds: number | undefined;
    if (intent === 'shorter') {
      durationSeconds = SHORTER_DURATION_SECONDS;
      await this.projects.appendBriefNote(
        ownerId,
        projectId,
        'Follow-up: make the script shorter.',
      );
      logs.push(`Target duration ~${durationSeconds}s.`);
    } else if (intent === 'more_pace') {
      await this.projects.appendBriefNote(
        ownerId,
        projectId,
        'Follow-up: faster pace and tighter scene timing.',
      );
      logs.push('Pace: rebuild scenes with tighter timing.');
    } else if (intent === 'change_ending') {
      await this.projects.appendBriefNote(
        ownerId,
        projectId,
        'Follow-up: rewrite the ending / closing beat.',
      );
      logs.push('Ending: rebuild script from the close.');
    }

    return { ok: true, durationSeconds, musicAssetId };
  }

  private async lastMusicAssetId(projectId: string): Promise<number | null> {
    const last = await this.prisma.renderJob.findFirst({
      where: { studioProjectId: projectId },
      orderBy: { createdAt: 'desc' },
      select: { musicAssetId: true },
    });
    return last?.musicAssetId ?? null;
  }

  private async pickAlternateMusicAssetId(
    ownerId: number,
    projectId: string,
  ): Promise<number | null> {
    const current = await this.lastMusicAssetId(projectId);
    const audio = await this.prisma.userAsset.findMany({
      where: { userId: ownerId, kind: 'AUDIO' },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
      take: 40,
    });
    const alternate = audio.find((row) => row.id !== current);
    return alternate?.id ?? null;
  }

  private async finishTurn(
    sessionId: string,
    reply: string,
    toolsRun: string[],
  ): Promise<void> {
    await this.prisma.studioMessage.create({
      data: {
        sessionId,
        role: 'assistant',
        content: reply,
        toolCalls: toolsRun,
      },
    });
    await this.prisma.studioSession.update({
      where: { id: sessionId },
      data: { running: false, status: 'IDLE' },
    });
  }
}
