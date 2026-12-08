import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';

export type AssetUsageKind = 'storyboard' | 'audio' | 'video' | 'brand';

/** One place that uses a file, with the project it belongs to when there is one. */
export interface AssetUsage {
  readonly kind: AssetUsageKind;
  readonly id: string;
  readonly title: string;
  /** What the file is there: «Escena 3», «Variante escena 3», «Voz», «Portada»… */
  readonly detail: string;
  /** A variant kept in a scene's history but not on screen. */
  readonly variant?: boolean;
  /** 1-based scene of a storyboard use, so names and groups need not parse `detail`. */
  readonly sceneNumber?: number;
  readonly projectId: string | null;
  readonly projectTitle: string | null;
}

interface StoredScene {
  backgroundId?: unknown;
  history?: unknown;
}

const asScenes = (value: unknown): StoredScene[] =>
  Array.isArray(value) ? value.filter((scene): scene is StoredScene => typeof scene === 'object' && scene !== null) : [];

const assetIdOf = (value: unknown): number | null => (Number.isInteger(value) && (value as number) > 0 ? (value as number) : null);

/**
 * Where each of a user's files is used: storyboard scenes (and their kept
 * variants), audio tracks (voice, bed, mix, music, takes, effects), video
 * covers and brand kits. An AI clip inherits the scenes of its still.
 * Owner-scoped: it never reads another user's rows.
 */
@Injectable()
export class AssetUsageReader {
  constructor(private readonly prisma: PrismaService) {}

  async forOwner(ownerId: number): Promise<Map<number, AssetUsage[]>> {
    const [projects, storyboards, tracks, videos, kits, clips] = await Promise.all([
      this.prisma.studioProject.findMany({
        where: { ownerId },
        select: { id: true, title: true, storyboardId: true, audioTrackId: true, scriptId: true },
      }),
      this.prisma.storyboard.findMany({
        where: { ownerId },
        select: { id: true, title: true, scenes: true, scriptId: true, audioTrackId: true },
      }),
      this.prisma.audioTrack.findMany({
        where: { ownerId },
        select: {
          id: true,
          title: true,
          scriptId: true,
          musicAssetId: true,
          voiceAssetId: true,
          bedAssetId: true,
          previewAssetId: true,
          takes: { select: { assetId: true } },
          cues: { select: { assetId: true } },
        },
      }),
      this.prisma.video.findMany({ where: { ownerId }, select: { id: true, title: true, cover: true, projectId: true } }),
      this.prisma.brandKit.findMany({
        where: { ownerId },
        select: { id: true, name: true, logoAssetId: true, introAssetId: true, outroAssetId: true },
      }),
      this.prisma.sceneClip.findMany({
        where: { ownerId, status: 'ready', clipAssetId: { not: null } },
        select: { sourceAssetId: true, clipAssetId: true },
      }),
    ]);

    const usage = new Map<number, AssetUsage[]>();
    const add = (assetId: unknown, entry: AssetUsage) => {
      const id = assetIdOf(assetId);
      if (id === null) return;
      const list = usage.get(id) ?? [];
      if (!list.some((known) => known.kind === entry.kind && known.id === entry.id && known.detail === entry.detail)) {
        list.push(entry);
      }
      usage.set(id, list);
    };
    type Project = (typeof projects)[number];
    /** The first rule that finds a project wins; older projects only share the script. */
    const projectBy = (...matches: ((project: Project) => boolean)[]) => {
      const project = matches.reduce<Project | undefined>((found, match) => found ?? projects.find(match), undefined);
      return { projectId: project?.id ?? null, projectTitle: project?.title ?? null };
    };
    const sameScript = (scriptId: string | null) => (project: Project) =>
      scriptId !== null && project.scriptId === scriptId;

    for (const board of storyboards) {
      const project = projectBy(
        (candidate) => candidate.storyboardId === board.id,
        sameScript(board.scriptId),
      );
      asScenes(board.scenes).forEach((scene, index) => {
        const base = { kind: 'storyboard' as const, id: board.id, title: board.title, sceneNumber: index + 1, ...project };
        add(scene.backgroundId, { ...base, detail: `Escena ${index + 1}` });
        for (const kept of Array.isArray(scene.history) ? scene.history : []) {
          if (kept !== scene.backgroundId) {
            add(kept, { ...base, detail: `Variante escena ${index + 1}`, variant: true });
          }
        }
      });
    }

    for (const track of tracks) {
      const boardIds = new Set(storyboards.filter((board) => board.audioTrackId === track.id).map((board) => board.id));
      const project = projectBy(
        (candidate) => candidate.audioTrackId === track.id,
        (candidate) => candidate.storyboardId !== null && boardIds.has(candidate.storyboardId),
        sameScript(track.scriptId),
      );
      const base = { kind: 'audio' as const, id: track.id, title: track.title, ...project };
      add(track.voiceAssetId, { ...base, detail: 'Voz' });
      add(track.bedAssetId, { ...base, detail: 'Fondo' });
      add(track.previewAssetId, { ...base, detail: 'Mezcla' });
      add(track.musicAssetId, { ...base, detail: 'Música' });
      for (const take of track.takes) add(take.assetId, { ...base, detail: 'Toma de voz' });
      for (const cue of track.cues) add(cue.assetId, { ...base, detail: 'Efecto' });
    }

    for (const video of videos) {
      const cover = typeof video.cover === 'object' && video.cover !== null ? (video.cover as { assetId?: unknown }) : {};
      const project = projects.find((candidate) => candidate.id === video.projectId);
      add(cover.assetId, {
        kind: 'video',
        id: video.id,
        title: video.title,
        detail: 'Portada',
        projectId: project?.id ?? null,
        projectTitle: project?.title ?? null,
      });
    }

    for (const kit of kits) {
      const base = { kind: 'brand' as const, id: kit.id, title: kit.name, projectId: null, projectTitle: null };
      add(kit.logoAssetId, { ...base, detail: 'Logo' });
      add(kit.introAssetId, { ...base, detail: 'Entrada' });
      add(kit.outroAssetId, { ...base, detail: 'Cierre' });
    }

    for (const clip of clips) {
      for (const scene of usage.get(clip.sourceAssetId) ?? []) {
        if (scene.kind === 'storyboard' && !scene.variant) {
          add(clip.clipAssetId, { ...scene, detail: `Clip de ${scene.detail.toLocaleLowerCase('es')}` });
        }
      }
    }
    return usage;
  }
}
