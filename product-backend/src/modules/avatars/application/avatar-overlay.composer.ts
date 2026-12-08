import { Injectable } from '@nestjs/common';
import type { AvatarOverlay } from '@prisma/client';
import { createHash } from 'node:crypto';
import {
  access,
  copyFile,
  readdir,
  readFile,
  stat,
  writeFile,
} from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  ORIGINAL_VIDEO_FILE,
  RenderVideoLayers,
} from '../../render/application/render-video-layers';
import { RenderJobService } from '../../render/application/render-job.service';
import { RENDER_ARTIFACT_KIND } from '../../render/domain/render-job.type';
import {
  parseSegments,
  planStopMotion,
  STOP_MOTION_FPS,
} from '../domain/stop-motion.plan';
import { resolveAvatarFile } from '../infrastructure/avatar-storage';
import { composeOverlay, copyShots } from '../infrastructure/avatar-compositor';
import { parsePlacement } from '../infrastructure/avatar-overlay.ffmpeg';
import {
  mouthTrackOf,
  probeVideo,
  type MouthTrack,
} from '../infrastructure/stop-motion.audio';

export const OVERLAY_VIDEO_FILE = 'video.avatar.mp4';
export const OVERLAY_SHOTS_DIR = 'avatar-shots';
const TRACK_FILE = 'avatar-track.json';

export interface OverlayFiles {
  readonly video: string;
  readonly original: string;
  readonly dir: string;
}

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  );

const seedOf = (jobId: string): number =>
  createHash('sha1').update(jobId).digest().readUInt32LE(0);

/** Does the work of one overlay: base copy, mouth track, plan and FFmpeg pass. */
@Injectable()
export class AvatarOverlayComposer {
  constructor(
    private readonly prisma: PrismaService,
    private readonly renderJobs: RenderJobService,
    private readonly layers: RenderVideoLayers,
  ) {}

  async filesOf(jobId: string, ownerId: number): Promise<OverlayFiles> {
    const video = await this.renderJobs.findArtifact(
      jobId,
      RENDER_ARTIFACT_KIND.VIDEO,
      { id: ownerId, role: '' },
    );
    const dir = dirname(video.absolutePath);
    return {
      video: video.absolutePath,
      original: join(dir, ORIGINAL_VIDEO_FILE),
      dir,
    };
  }

  /** The untouched base: the original when a layer is on, else the video. */
  async basePath(files: OverlayFiles): Promise<string> {
    return (await exists(files.original)) ? files.original : files.video;
  }

  /** Mouth track of the base, cached next to it until the base changes. */
  async trackOf(files: OverlayFiles): Promise<MouthTrack> {
    const base = await this.basePath(files);
    const { mtimeMs, size } = await stat(base);
    const key = `${mtimeMs}:${size}`;
    const cachePath = join(files.dir, TRACK_FILE);
    const cached = await readFile(cachePath, 'utf8')
      .then(text => JSON.parse(text) as { key: string; track: MouthTrack })
      .catch(() => null);
    if (cached?.key === key) return cached.track;
    const track = await mouthTrackOf(
      base,
      await probeVideo(base),
      STOP_MOTION_FPS,
    );
    await writeFile(cachePath, JSON.stringify({ key, track }));
    return track;
  }

  /** Approved shots of the avatar, slot to file on disk. */
  async approvedShots(avatarId: string): Promise<Map<string, string>> {
    const shots = await this.prisma.avatarShot.findMany({
      where: { avatarId, status: 'approved', path: { not: null } },
      select: { slot: true, path: true },
    });
    return new Map(
      shots.map(shot => [shot.slot, resolveAvatarFile(avatarId, shot.path!)]),
    );
  }

  /** Composes the layer onto `video.mp4`, keeping the base as the original. */
  async compose(row: AvatarOverlay): Promise<void> {
    const files = await this.filesOf(row.renderJobId, row.ownerId);
    if (!(await exists(files.original)))
      await copyFile(files.video, files.original);
    // New jobs compose over the clean base and get subtitles burned on top.
    const source = await this.layers.layerSourceOf(files.video);
    const probe = await probeVideo(source);
    const track = await this.trackOf(files);
    const shotsDir = join(files.dir, OVERLAY_SHOTS_DIR);
    // A deleted avatar leaves the layer with its own copy of the shots.
    const shots = row.avatarId ? await this.approvedShots(row.avatarId) : null;
    const approved = shots
      ? new Set(shots.keys())
      : await this.copiedSlots(shotsDir);
    const plan = planStopMotion({
      duration: probe.duration,
      visemes: track.visemes,
      approved,
      segments: parseSegments(row.segments, probe.duration),
      seed: seedOf(row.renderJobId),
    });
    if (shots) {
      await copyShots(
        plan,
        slot => shots.get(slot) ?? shots.get('frontal')!,
        shotsDir,
      );
    }
    const output = join(files.dir, OVERLAY_VIDEO_FILE);
    await composeOverlay({
      basePath: source,
      outputPath: output,
      shotsDir,
      plan,
      probe,
      placement: parsePlacement(row.placement),
      scale: row.scale,
      jitter: row.jitter,
    });
    await this.layers.finishLayered(row.renderJobId, output, files.video);
  }

  private async copiedSlots(shotsDir: string): Promise<Set<string>> {
    const names = await readdir(shotsDir).catch(() => [] as string[]);
    return new Set(
      names
        .filter(name => name.endsWith('.png'))
        .map(name => name.slice(0, -4)),
    );
  }
}
