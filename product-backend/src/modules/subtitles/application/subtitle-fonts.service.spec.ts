import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { SubtitleFontsService } from './subtitle-fonts.service';

describe('SubtitleFontsService', () => {
  const previous = process.env.SUBTITLE_FONTS_STORAGE_DIR;
  const storage = mkdtempSync(join(tmpdir(), 'subfonts-'));
  const inter = readFileSync(
    join(process.cwd(), 'assets', 'subtitle-fonts', 'inter', 'Inter-700.ttf'),
  );
  let rows: Record<string, unknown>[];
  let service: SubtitleFontsService;

  beforeAll(() => {
    process.env.SUBTITLE_FONTS_STORAGE_DIR = storage;
  });
  afterAll(() => {
    if (previous === undefined) delete process.env.SUBTITLE_FONTS_STORAGE_DIR;
    else process.env.SUBTITLE_FONTS_STORAGE_DIR = previous;
  });

  beforeEach(() => {
    rows = [];
    const subtitleFont = {
      findFirst: jest.fn(({ where }: { where: Record<string, unknown> }) =>
        Promise.resolve(
          rows.find(row =>
            Object.entries(where).every(([key, value]) => row[key] === value),
          ) ?? null,
        ),
      ),
      findMany: jest.fn(() => Promise.resolve(rows)),
      create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
        const row = {
          ...data,
          id: `f${rows.length + 1}`,
          createdAt: new Date(0),
        };
        rows.push(row);
        return Promise.resolve(row);
      }),
      delete: jest.fn(({ where }: { where: { id: string } }) => {
        rows = rows.filter(row => row.id !== where.id);
        return Promise.resolve();
      }),
    };
    service = new SubtitleFontsService({
      subtitleFont,
    } as unknown as PrismaService);
  });

  it('stores a valid font with what it reads from the file', async () => {
    const font = await service.upload(7, inter, true);
    expect(font).toMatchObject({ family: 'Inter', weight: 700, italic: false });
    const stored = join(storage, '7', rows[0].fileKey as string);
    expect(existsSync(stored)).toBe(true);
    await expect(service.upload(7, inter, true)).rejects.toMatchObject({
      status: 409,
    });
    await service.remove(7, font.id);
    expect(existsSync(stored)).toBe(false);
  });

  it('refuses without rights, too big, or not a font', async () => {
    await expect(service.upload(7, inter, false)).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      service.upload(7, Buffer.alloc(6 * 1024 * 1024), true),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      service.upload(7, Buffer.from('%PDF-1.7 nope'), true),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('lists the catalog with public URLs and serves only known catalog files', async () => {
    const list = await service.list(7);
    expect(list.catalog).toHaveLength(12);
    expect(list.catalog[0].faces[0].url).toMatch(
      /^\/subtitle-fonts\/catalog\/[a-z-]+\/[A-Za-z]+-\d{3}/,
    );
    expect(service.catalogFilePath('inter/Inter-700.ttf')).toContain(
      'Inter-700.ttf',
    );
    expect(() => service.catalogFilePath('../../etc/passwd')).toThrow();
  });
});
