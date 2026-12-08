import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { createValidationPipe } from '../../../common/infrastructure/http/validation-pipe';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { LibraryDuplicateService } from '../application/library-duplicate.service';
import { LibraryFoldersService } from '../application/library-folders.service';
import { LibraryController } from './library.controller';

const FOLDER_ID = '0b9f1c2e-7d1a-4c55-9a51-3f1f2b7c9e10';

describe('LibraryController (HTTP)', () => {
  let app: INestApplication<Server>;
  const folders = {
    list: jest.fn().mockResolvedValue({ folders: [], placements: {} }),
    create: jest.fn().mockResolvedValue({
      id: FOLDER_ID,
      name: 'Ideas',
      parentId: null,
      itemCount: 0,
    }),
    update: jest.fn().mockResolvedValue({}),
    remove: jest.fn().mockResolvedValue(undefined),
    updateItem: jest.fn().mockResolvedValue({ id: 'r-1', folderId: null }),
  };
  const duplicates = { duplicate: jest.fn().mockResolvedValue({ id: 'r-2' }) };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [LibraryController],
      providers: [
        { provide: LibraryFoldersService, useValue: folders },
        { provide: LibraryDuplicateService, useValue: duplicates },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (ctx: {
          switchToHttp: () => { getRequest: () => { user?: unknown } };
        }) => {
          ctx.switchToHttp().getRequest().user = { sub: 7 };
          return true;
        },
      })
      .overrideGuard(ModuleAccessGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(createValidationPipe());
    await app.init();
  });

  afterAll(() => app.close());

  /** Typed server: `getHttpServer()` is `any`. */
  const api = () => request(app.getHttpServer());

  it('lists, creates, renames and deletes folders as the signed-in user', async () => {
    await api().get('/library/folders/research').expect(200);
    expect(folders.list).toHaveBeenCalledWith(7, 'research');

    await api()
      .post('/library/folders/scripts')
      .send({ name: 'Ideas' })
      .expect(201);
    expect(folders.create).toHaveBeenCalledWith(7, 'scripts', 'Ideas', null);

    await api()
      .patch(`/library/folders/scripts/${FOLDER_ID}`)
      .send({ name: 'Ideas 2', parentId: null })
      .expect(200);
    expect(folders.update).toHaveBeenCalledWith(7, 'scripts', FOLDER_ID, {
      name: 'Ideas 2',
      parentId: null,
    });

    await api().delete(`/library/folders/scripts/${FOLDER_ID}`).expect(204);
  });

  it('moves, unfiles and duplicates an item', async () => {
    await api()
      .patch('/library/items/videos/v-1')
      .send({ folderId: FOLDER_ID })
      .expect(200);
    await api()
      .patch('/library/items/videos/v-1')
      .send({ folderId: null })
      .expect(200);
    expect(folders.updateItem).toHaveBeenLastCalledWith(7, 'videos', 'v-1', {
      folderId: null,
    });
    await api().post('/library/items/presenters/p-1/duplicate').expect(201);
    expect(duplicates.duplicate).toHaveBeenCalledWith(7, 'presenters', 'p-1');
  });

  it('rejects invalid bodies before reaching the service', async () => {
    folders.create.mockClear();
    await api()
      .post('/library/folders/research')
      .send({ name: '' })
      .expect(400);
    await api()
      .post('/library/folders/research')
      .send({ name: 'x', parentId: 'nope' })
      .expect(400);
    await api()
      .patch('/library/items/research/r-1')
      .send({ folderId: 'nope' })
      .expect(400);
    expect(folders.create).not.toHaveBeenCalled();
  });
});
