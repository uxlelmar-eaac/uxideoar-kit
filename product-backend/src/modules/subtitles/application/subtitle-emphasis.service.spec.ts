import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import type { AiConnectionService } from '../../ai/application/ai-connection.service';
import type { RenderJobService } from '../../render/application/render-job.service';
import type { RenderVideoLayers } from '../../render/application/render-video-layers';
import type { ScriptDraftService } from '../../render/application/script-draft.service';
import { classicSubtitles } from '../../render/domain/render-subtitles';
import { SubtitleEmphasisService } from './subtitle-emphasis.service';

describe('SubtitleEmphasisService (fake AI)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'emphasis-'));
  const srt = join(dir, 'subtitles.srt');
  let stored: Record<string, unknown> | null;
  let complete: jest.Mock;
  let chain: unknown[];
  let service: SubtitleEmphasisService;

  beforeEach(() => {
    writeFileSync(
      srt,
      '1\n00:00:00,000 --> 00:00:02,000\nAhorra dinero cada mes\n',
    );
    stored = null;
    chain = [{ model: 'barato' }];
    complete = jest.fn(() =>
      Promise.resolve({ text: '{"0":[0,1]}', notice: null }),
    );
    const prisma = {
      subtitleEmphasis: {
        findUnique: jest.fn(() => Promise.resolve(stored)),
        upsert: jest.fn(
          ({
            create,
            update,
          }: {
            create: Record<string, unknown>;
            update: Record<string, unknown>;
          }) => {
            stored = { ...(stored ?? create), ...update };
            return Promise.resolve(stored);
          },
        ),
      },
    } as unknown as PrismaService;
    const renderJobs = {
      findById: jest.fn(() =>
        Promise.resolve({
          id: 'job',
          source: { captionStyle: classicSubtitles() },
        }),
      ),
      findArtifact: jest.fn(() => Promise.resolve({ absolutePath: srt })),
    } as unknown as RenderJobService;
    service = new SubtitleEmphasisService(
      prisma,
      renderJobs,
      { setEmphasisSource: jest.fn() } as unknown as RenderVideoLayers,
      { complete } as unknown as ScriptDraftService,
      {
        scriptCredentialChain: jest.fn(() => Promise.resolve(chain)),
      } as unknown as AiConnectionService,
    );
  });

  it('asks the AI once per text and reuses the stored answer', async () => {
    const first = await service.suggest(7, 'job');
    expect(first).toMatchObject({
      marks: { 0: [0, 1] },
      cached: false,
      aiAvailable: true,
    });
    const second = await service.suggest(7, 'job');
    expect(second.cached).toBe(true);
    expect(complete).toHaveBeenCalledTimes(1);
    writeFileSync(
      srt,
      '1\n00:00:00,000 --> 00:00:02,000\nOtro texto distinto\n',
    );
    await service.suggest(7, 'job');
    expect(complete).toHaveBeenCalledTimes(2);
  });

  it('keeps hand marking when no AI is connected', async () => {
    chain = [];
    await expect(service.suggest(7, 'job')).rejects.toMatchObject({
      status: 503,
    });
    const state = await service.setMarks(7, 'job', { 0: [3, 9] });
    expect(state).toMatchObject({ marks: { 0: [3] }, aiAvailable: false });
    expect(state.aiReason).toContain('Conecta');
  });
});
