import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import type { AssetService } from '../../assets/application/asset.service';
import type { AvatarImageRoute } from '../domain/avatar-image-route';
import {
  MatteUnavailableError,
  type MatteClient,
} from '../infrastructure/matte.client';
import type { AvatarRoutes } from './avatar-routes';
import type { AvatarsService } from './avatars.service';
import { PresenterPortraitService } from './presenter-portrait.service';

jest.mock('../infrastructure/avatar-storage', () => ({
  readAvatarFile: jest.fn(() => Promise.resolve(Buffer.from('shot-png'))),
}));

describe('PresenterPortraitService', () => {
  let routes: AvatarImageRoute[];
  let matte: jest.Mock;
  let store: jest.Mock;
  let shot: Record<string, unknown>;
  let service: PresenterPortraitService;

  beforeEach(() => {
    routes = [
      {
        id: 'openai',
        acceptsReferences: true,
        supportsSeed: false,
        estimatedCostUsd: 0.04,
        generate: jest.fn(() =>
          Promise.resolve({
            bytes: Buffer.from('raw'),
            routeId: 'openai' as const,
            costUsd: 0.04,
            seed: null,
          }),
        ),
      },
    ];
    matte = jest.fn(() => Promise.resolve({ png: Buffer.from('cut') }));
    store = jest.fn((_user: number, bytes: Buffer, name: string) =>
      Promise.resolve({ id: 9, name, bytes: bytes.toString() }),
    );
    shot = {
      id: 's1',
      slot: 'smile',
      status: 'approved',
      path: 'smile.v1.png',
      prompt: 'p',
    };
    service = new PresenterPortraitService(
      {
        avatarShot: { findFirst: jest.fn(() => Promise.resolve(shot)) },
      } as unknown as PrismaService,
      {
        require: jest.fn(() => Promise.resolve({ id: 'a1', name: 'Ana Lí' })),
      } as unknown as AvatarsService,
      {
        forUser: jest.fn(() => Promise.resolve(routes)),
      } as unknown as AvatarRoutes,
      { matte } as unknown as MatteClient,
      { store } as unknown as AssetService,
    );
  });

  it('generates a cut-out portrait on the cheapest route', async () => {
    const result = await service.generate(7, {
      description: 'Locutora de radio con lentes',
      stylePreset: 'flat-illustration',
    });

    expect(result).toMatchObject({
      routeId: 'openai',
      costUsd: 0.04,
      transparent: true,
    });
    expect(store).toHaveBeenCalledWith(
      7,
      Buffer.from('cut'),
      'presentador-Locutora-de-radio-con-lentes.png',
      expect.objectContaining({ origin: 'ai_image' }),
    );
  });

  it('keeps the backdrop when the cut-out engine is off', async () => {
    matte.mockRejectedValueOnce(new MatteUnavailableError());

    const result = await service.generate(7, { description: 'Chef sonriente' });

    expect(result.transparent).toBe(false);
    const [[, bytes]] = store.mock.calls as [[number, Buffer, string]];
    expect(bytes).toEqual(Buffer.from('raw'));
  });

  it('asks for an image key when there is no route', async () => {
    routes = [];
    await expect(
      service.generate(7, { description: 'Chef sonriente' }),
    ).rejects.toMatchObject({
      response: { code: 'NO_IMAGE_ROUTE' },
    });
  });

  it('copies an approved shot and refuses one still in review', async () => {
    await expect(service.fromShot(7, 'a1', 's1')).resolves.toMatchObject({
      name: 'Ana-Li-smile.png',
    });

    shot.status = 'review';
    await expect(service.fromShot(7, 'a1', 's1')).rejects.toMatchObject({
      response: { code: 'SHOT_NOT_APPROVED' },
    });
  });
});
