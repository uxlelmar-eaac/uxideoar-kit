import { ForbiddenException } from '@nestjs/common';
import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { classicSubtitleStyle } from '../../../shared/subtitle-style';
import type { SubtitleLinkRepository } from '../infrastructure/subtitle-link.repository';
import { SubtitleStylesService } from './subtitle-styles.service';

type Row = {
  id: string;
  ownerId: number | null;
  name: string;
  style: unknown;
  systemKey: string | null;
  baseSystemKey: string | null;
  folderId: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

const row = (patch: Partial<Row>): Row => ({
  id: 'x',
  ownerId: 7,
  name: 'Estilo',
  style: classicSubtitleStyle(),
  systemKey: null,
  baseSystemKey: null,
  folderId: null,
  archivedAt: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  ...patch,
});

describe('SubtitleStylesService', () => {
  let rows: Row[];
  let links: {
    usageCounts: jest.Mock;
    relink: jest.Mock;
    setKitStyle: jest.Mock;
    kitStyleId: jest.Mock;
  };
  let service: SubtitleStylesService;

  beforeEach(() => {
    rows = [
      row({ id: 'sys', ownerId: null, name: 'Clásico', systemKey: 'clasico' }),
      row({ id: 'mine', name: 'Mío' }),
    ];
    let next = 0;
    const subtitleStyle = {
      findMany: jest.fn(() => Promise.resolve(rows)),
      findUnique: jest.fn(
        ({ where }: { where: { id?: string; systemKey?: string } }) =>
          Promise.resolve(
            rows.find(r =>
              where.id ? r.id === where.id : r.systemKey === where.systemKey,
            ) ?? null,
          ),
      ),
      create: jest.fn(({ data }: { data: Partial<Row> }) => {
        const created = row({ ...data, id: `new-${++next}` });
        rows.push(created);
        return Promise.resolve(created);
      }),
      upsert: jest.fn(({ create }: { create: Partial<Row> }) => {
        const created = row({ ...create, id: 'copy' });
        rows.push(created);
        return Promise.resolve(created);
      }),
      update: jest.fn(
        ({ where, data }: { where: { id: string }; data: Partial<Row> }) => {
          Object.assign(rows.find(r => r.id === where.id)!, data);
          return Promise.resolve(rows.find(r => r.id === where.id));
        },
      ),
      delete: jest.fn(({ where }: { where: { id: string } }) => {
        rows = rows.filter(r => r.id !== where.id);
        return Promise.resolve();
      }),
    };
    links = {
      usageCounts: jest.fn(() => Promise.resolve(new Map([['mine', 3]]))),
      relink: jest.fn(() => Promise.resolve()),
      setKitStyle: jest.fn(() => Promise.resolve()),
      kitStyleId: jest.fn(() => Promise.resolve(null)),
    };
    service = new SubtitleStylesService(
      { subtitleStyle } as unknown as PrismaService,
      links as unknown as SubtitleLinkRepository,
    );
  });

  it('lists system styles first, with usage', async () => {
    const list = await service.list(7);
    expect(list.map(view => [view.id, view.kind, view.usage])).toEqual([
      ['sys', 'system', 0],
      ['mine', 'custom', 3],
    ]);
  });

  it('turns an edit of a system style into a personal copy and moves its videos', async () => {
    const view = await service.update(7, 'sys', {
      style: { ...classicSubtitleStyle(), fill: { color: '#ff0000' } },
    });
    expect(view).toMatchObject({
      id: 'copy',
      kind: 'custom',
      baseSystemKey: 'clasico',
    });
    expect(view.style.fill.color).toBe('#ff0000');
    expect(links.relink).toHaveBeenCalledWith(7, 'sys', 'copy');
    expect((await service.list(7)).map(item => item.id)).not.toContain('sys');
  });

  it('resets a copy back to the system style', async () => {
    await service.update(7, 'sys', { name: 'Mi clásico' });
    const view = await service.reset(7, 'copy');
    expect(view.id).toBe('sys');
    expect(links.relink).toHaveBeenLastCalledWith(7, 'copy', 'sys');
    expect(rows.some(r => r.id === 'copy')).toBe(false);
  });

  it('rejects invalid styles and the deletion of system styles', async () => {
    await expect(
      service.create(7, { style: { fill: { color: 'rojo' } } }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(service.remove(7, 'sys')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(service.get(8, 'mine')).rejects.toMatchObject({ status: 404 });
  });

  it('duplicates any visible style as an own style', async () => {
    const copy = await service.duplicate(7, 'sys');
    expect(copy).toMatchObject({ name: 'Clásico (copia)', kind: 'custom' });
  });
});
