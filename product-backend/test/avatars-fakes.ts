/**
 * Loopback stand-ins for the avatars e2e: an OpenAI-shaped image provider and
 * the matte sidecar. Every image is the same transparent PNG with a solid
 * figure, made once with the real ffmpeg, so composition has alpha to keep.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

export interface FakeAvatarServices {
  readonly server: Server;
  readonly imagesBaseUrl: string;
  readonly matteUrl: string;
  readonly imageCalls: () => number;
}

/** 512x512 RGBA PNG: transparent backdrop, opaque square in the middle. */
export const figurePng = (dir: string): Buffer => {
  const file = join(dir, 'figure.png');
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'color=c=black@0.0:s=512x512,format=rgba,drawbox=x=128:y=96:w=256:h=320:color=0x3366ff@1:t=fill',
    '-frames:v',
    '1',
    file,
  ]);
  return readFileSync(file);
};

export const startFakeAvatarServices = async (
  png: Buffer,
): Promise<FakeAvatarServices> => {
  const b64 = png.toString('base64');
  let calls = 0;
  const server = createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      const url = req.url ?? '';
      res.setHeader('Content-Type', 'application/json');
      if (url === '/matte/health')
        return res.end(JSON.stringify({ ok: true, tasks: [] }));
      if (url.startsWith('/matte/v1/matte'))
        return res.end(
          JSON.stringify({
            pngBase64: b64,
            valid: true,
            reasons: [],
            model: 'e2e',
          }),
        );
      if (url === '/matte/v1/similarity')
        return res.end(JSON.stringify({ score: 0.95, method: 'e2e' }));
      if (url.endsWith('/models'))
        return res.end(JSON.stringify({ data: [{ id: 'e2e-image' }] }));
      if (/\/images\/(edits|generations)$/.test(url)) {
        calls += 1;
        return res.end(
          JSON.stringify({
            data: [{ b64_json: b64 }],
            usage: { output_tokens: 1056 },
          }),
        );
      }
      res.statusCode = 404;
      res.end('{}');
    });
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;
  return {
    server,
    imagesBaseUrl: `${base}/v1`,
    matteUrl: `${base}/matte`,
    imageCalls: () => calls,
  };
};
