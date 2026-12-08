import { SidecarJobError, type SidecarJobClient } from '../../../common/infrastructure/sidecar/sidecar-job.client';
import { OpenGpuVideoAdapter } from './open-gpu-video.adapter';
import { VideoGenerationRequestError } from './video-provider.adapters';

const request = { prompt: 'slow push in', image: Buffer.from('png'), mimeType: 'image/png', seconds: 5, aspectRatio: '16:9' };
const credentials = { apiKey: 'token', baseUrl: 'http://gpu:4300/' };

describe('OpenGpuVideoAdapter', () => {
  it('sends the still as a media object to the worker and keeps its frame rate', async () => {
    const run = jest.fn(async () => ({ bytes: Buffer.from('mp4'), seconds: 5, framesPerSecond: 30 }));
    const adapter = new OpenGpuVideoAdapter({ run } as unknown as SidecarJobClient);

    const clip = await adapter.generate(credentials as never, request as never);

    expect(clip).toEqual({ bytes: Buffer.from('mp4'), seconds: 5, framesPerSecond: 30 });
    expect(run).toHaveBeenCalledWith(
      { baseUrl: 'http://gpu:4300', token: 'token' },
      'image-to-video',
      expect.objectContaining({
        prompt: 'slow push in',
        image: { data: Buffer.from('png').toString('base64'), mimeType: 'image/png' },
        aspectRatio: '16:9',
      }),
      expect.any(Number),
      undefined,
    );
  });

  it('reports a worker failure as a provider request error', async () => {
    const adapter = new OpenGpuVideoAdapter({
      run: async () => {
        throw new SidecarJobError('out of memory');
      },
    } as unknown as SidecarJobClient);
    await expect(adapter.generate(credentials as never, request as never)).rejects.toBeInstanceOf(VideoGenerationRequestError);
  });
});
