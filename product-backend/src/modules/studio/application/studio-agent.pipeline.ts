import { StyleCatalogService } from '../../styles/application/style-catalog.service';
import type { StyleCard } from '../../styles/domain/style-card';
import { ScriptDraftService } from '../../render/application/script-draft.service';
import { RenderJobService } from '../../render/application/render-job.service';
import { buildStoryboard } from '../../render/domain/render-storyboard';
import type { StudioProjectService } from './studio-project.service';
import type { StudioStoryboardService } from './studio-storyboard.service';
import { SCENE_IMAGE_NOTICES } from './studio-scene-images';
import { renderScenesOf } from '../../render/domain/stored-scenes';
import {
  buildResearchMarkdown,
  researchAsDraftTopic,
} from './url-research';
import { wantsEdgeTtsVoice } from './studio-voice-line';
import { useLinkedAudioTrack } from './linked-audio-track';

export const FORMAT_TO_TEMPLATE: Record<string, string> = {
  tiktok: 'vertical-reel',
  'youtube-shorts': 'vertical-reel',
  'instagram-reels': 'vertical-reel',
  youtube: 'explainer-horizontal',
  linkedin: 'explainer-horizontal',
  facebook: 'quote-card',
  'instagram-square': 'quote-card',
  'instagram-feed': 'feed-portrait',
  'facebook-feed': 'feed-portrait',
};

export type PipelineDeps = {
  projects: StudioProjectService;
  scripts: ScriptDraftService;
  renders: RenderJobService;
  /** Paints each scene with the user's image key; without it scenes keep the template background. */
  storyboards?: Pick<StudioStoryboardService, 'build'>;
  markWaiting: () => Promise<void>;
  readyAudioTrackId?: () => Promise<string | null>;
};


/** Runs up to 8 auto steps for the card stages. Returns logs + stop reason. */
export async function runStagesPipeline(input: {
  ownerId: number;
  projectId: string;
  topic: string;
  card: StyleCard;
  formatId: string;
  projectTitle: string;
  projectBrief: string | null;
  deps: PipelineDeps;
  toolsRun: string[];
  logs: string[];
  /** Override draft length (e.g. shorter follow-up). */
  durationSeconds?: number;
  /** Library bed track for enqueue_render. */
  musicAssetId?: number | null;
}): Promise<void> {
  const { ownerId, projectId, topic, card, deps, toolsRun, logs } = input;
  // Undefined lets the draft take the project's template length (else 60 s).
  const durationSeconds = input.durationSeconds;
  const musicAssetId = input.musicAssetId;

  for (let step = 0; step < 8; step += 1) {
    const progress = await deps.projects.stages(ownerId, projectId);
    if (progress.finished) {
      logs.push('Project ready: all stages are done.');
      break;
    }
    const current = progress.stages[progress.current];
    if (!current) break;

    if (current.readyKey === 'narration.wav' && (await useLinkedAudioTrack(deps, { ownerId, projectId, toolsRun, logs }))) continue;
    // Wait hints block auto-advance, but chat can still choose edge-tts here.
    if (progress.activeWait) {
      if (
        current.readyKey === 'narration.wav' &&
        wantsEdgeTtsVoice(topic)
      ) {
        await deps.projects.upsertArtifact(ownerId, projectId, {
          readyKey: 'narration.wav',
          kind: 'voice_pending',
          textContent: 'edge-tts',
        });
        toolsRun.push('synthesize_voice');
        logs.push('Voice: will be synthesized at render time (edge-tts).');
        continue;
      }
      logs.push(progress.activeWait);
      await deps.markWaiting();
      break;
    }

    // A queued/running render owns the current stage: do not re-enqueue.
    if (
      current.job &&
      (current.job.status === 'QUEUED' || current.job.status === 'RUNNING')
    ) {
      logs.push(
        `Render in progress: ${current.job.stage} (${current.job.progress}%).`,
      );
      break;
    }

    if (current.readyKey === 'research.md' || current.readyKey === 'brief.md') {
      const { markdown, urls } = await buildResearchMarkdown({
        topic,
        styleTitle: card.title,
        readyKey: current.readyKey,
      });
      await deps.projects.upsertArtifact(ownerId, projectId, {
        readyKey: current.readyKey,
        kind: 'markdown',
        textContent: markdown,
      });
      toolsRun.push(current.readyKey === 'research.md' ? 'research' : 'brief');
      logs.push(
        urls.length > 0
          ? `Done: ${current.name} (${urls.length} URL(s)).`
          : `Done: ${current.name}.`,
      );
      continue;
    }

    if (current.readyKey === 'plan.md') {
      const draft = await deps.scripts.draft(
        {
          topic: topic || input.projectBrief || input.projectTitle,
          tone: card.defaults.defaultTone,
          styleId: card.id,
          durationSeconds,
          projectId,
        },
        { id: ownerId },
      );
      await deps.projects.upsertArtifact(ownerId, projectId, {
        readyKey: 'plan.md',
        kind: 'markdown',
        textContent: draft.scriptText,
      });
      await deps.projects.upsertArtifact(ownerId, projectId, {
        readyKey: 'script.md',
        kind: 'markdown',
        textContent: draft.scriptText,
      });
      toolsRun.push('draft_plan');
      logs.push('Plan and base script ready.');
      continue;
    }

    if (current.readyKey === 'script.md') {
      const research =
        (await deps.projects.getArtifactText(ownerId, projectId, 'research.md')) ||
        (await deps.projects.getArtifactText(ownerId, projectId, 'brief.md')) ||
        topic;
      const draft = await deps.scripts.draft(
        {
          topic: researchAsDraftTopic(research, topic),
          tone: card.defaults.defaultTone,
          styleId: card.id,
          durationSeconds,
          projectId,
        },
        { id: ownerId },
      );
      await deps.projects.upsertArtifact(ownerId, projectId, {
        readyKey: 'script.md',
        kind: 'markdown',
        textContent: draft.scriptText,
      });
      toolsRun.push('draft_script');
      logs.push(`Script ready (~${draft.wordCount} words).`);
      continue;
    }

    if (current.readyKey === 'narration.wav') {
      // Explicit TTS from stage UI / chat, or auto for cards without waitHint (reel).
      const autoTts =
        !current.waitHint &&
        card.defaults.voiceRecommended !== false &&
        card.voice !== false;
      if (wantsEdgeTtsVoice(topic) || autoTts) {
        await deps.projects.upsertArtifact(ownerId, projectId, {
          readyKey: 'narration.wav',
          kind: 'voice_pending',
          textContent: 'edge-tts',
        });
        toolsRun.push('synthesize_voice');
        logs.push('Voice: will be synthesized at render time (edge-tts).');
        continue;
      }
      logs.push(
        current.waitHint ||
          'Upload your narration or recording, or ask for edge-tts.',
      );
      await deps.markWaiting();
      break;
    }

    if (current.readyKey === 'scenes.json') {
      const script =
        (await deps.projects.getArtifactText(ownerId, projectId, 'script.md')) ||
        (await deps.projects.getArtifactText(ownerId, projectId, 'plan.md'));
      if (!script) {
        logs.push('Script is required before scenes.');
        break;
      }
      if (deps.storyboards) {
        const result = await deps.storyboards.build(ownerId, projectId, {
          scriptText: script,
          visualStyleId: card.defaults.defaultVisualStyleId ?? null,
        });
        toolsRun.push('propose_scenes');
        logs.push(`${result.scenes.length} scenes proposed.`);
        if (result.generatedCount > 0) {
          toolsRun.push('scene_images');
          logs.push(`Images: ${result.generatedCount} scene(s) illustrated.`);
        }
        if (result.notice) logs.push(SCENE_IMAGE_NOTICES[result.notice]);
        continue;
      }
      const storyboard = buildStoryboard(script);
      await deps.projects.upsertArtifact(ownerId, projectId, {
        readyKey: 'scenes.json',
        kind: 'json',
        textContent: JSON.stringify(storyboard.scenes),
      });
      toolsRun.push('propose_scenes');
      logs.push(`${storyboard.scenes.length} scenes proposed.`);
      continue;
    }

    if (current.readyKey === 'out/final.mp4') {
      const script =
        (await deps.projects.getArtifactText(ownerId, projectId, 'script.md')) ||
        (await deps.projects.getArtifactText(ownerId, projectId, 'plan.md'));
      if (!script) {
        logs.push('No script available to render.');
        break;
      }
      const scenesRaw = await deps.projects.getArtifactText(
        ownerId,
        projectId,
        'scenes.json',
      );
      const scenes = renderScenesOf(scenesRaw);
      const templateId =
        card.defaults.templateHint ||
        FORMAT_TO_TEMPLATE[input.formatId] ||
        'explainer-horizontal';
      const narrationAssetId = await deps.projects.getArtifactAssetId(
        ownerId,
        projectId,
        'narration.wav',
      );
      const job = await deps.renders.create(
        {
          organizationId: null,
          templateId,
          scriptText: script,
          voiceEnabled:
            card.defaults.voiceRecommended || narrationAssetId != null,
          lookId:
            card.defaults.defaultLookId === 'plano'
              ? null
              : card.defaults.defaultLookId,
          visualStyleId: card.defaults.defaultVisualStyleId ?? null,
          styleId: card.id,
          studioProjectId: projectId,
          scenes,
          musicAssetId: musicAssetId ?? undefined,
          narrationAssetId: narrationAssetId ?? undefined,
          audioTrackId: (await deps.readyAudioTrackId?.()) ?? undefined,
        },
        { id: ownerId, role: 'CLIENT' },
      );
      await deps.projects.upsertArtifact(ownerId, projectId, {
        readyKey: 'out/final.mp4',
        kind: 'render_job',
        renderJobId: job.id,
        textContent: job.id,
      });
      toolsRun.push('enqueue_render');
      logs.push(`Render queued: ${job.id}.`);
      if (card.stages?.some((stage) => stage.readyKey === 'cover.png')) {
        await deps.projects.upsertArtifact(ownerId, projectId, {
          readyKey: 'cover.png',
          kind: 'cover_pending',
          renderJobId: job.id,
          textContent: job.id,
        });
        toolsRun.push('cover_pending');
      }
      // Video/Entrega stay incomplete until the job succeeds; stop auto-advance.
      logs.push('Waiting for render to finish before closing Video/Entrega.');
      break;
    }

    logs.push(`Cannot auto-advance stage ${current.name}.`);
    break;
  }

  const finalProgress = await deps.projects.stages(ownerId, projectId);
  if (!finalProgress.finished) {
    const next =
      finalProgress.activeWait ||
      (finalProgress.stages[finalProgress.current]
        ? `Missing: ${finalProgress.stages[finalProgress.current].name}`
        : null);
    if (next) logs.push(`Next: ${next}`);
  }
}

export async function createUserStyleFromTopic(
  styles: StyleCatalogService,
  ownerId: number,
  topic: string,
  toolsRun: string[],
  logs: string[],
): Promise<string> {
  const bases = ['noticiero', 'explicativo', 'reel', 'documental', 'cita', 'animado-3d'] as const;
  const lower = topic.toLowerCase();
  let base: (typeof bases)[number] = 'explicativo';
  if (lower.includes('noticia') || lower.includes('noticiero')) base = 'noticiero';
  else if (lower.includes('pixar') || lower.includes('animad'))
    base = 'animado-3d';
  else if (lower.includes('reel') || lower.includes('comedia')) base = 'reel';
  else if (lower.includes('documental')) base = 'documental';
  else if (lower.includes('cita') || lower.includes('frase')) base = 'cita';

  const idBase = topic
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const newId =
    idBase.length >= 2 ? idBase : `style-${Date.now().toString(36)}`;

  const card = await styles.cloneFrom(ownerId, base, newId, {
    title: topic.slice(0, 60) || `Style ${newId}`,
    description: `Custom style from ${base}: ${topic.slice(0, 160)}`,
  });
  toolsRun.push('clone_style', 'register_user_style');
  logs.push(
    `Created style "${card.title}" (${card.id}) from ${base}.`,
    'It appears in the strip as yours. Open it to make a video.',
    'Format: vertical or horizontal as chosen in the studio.',
  );
  return logs.join('\n');
}
