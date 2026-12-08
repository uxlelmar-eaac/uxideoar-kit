import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  classicSubtitleStyle,
  findSystemStyle,
} from '../../../shared/subtitle-style';
import { SubtitleLinkRepository } from '../infrastructure/subtitle-link.repository';
import { SubtitleResolver } from './subtitle-resolver.service';

const missing = () =>
  new Prisma.PrismaClientKnownRequestError(
    'The table `subtitle_styles` does not exist',
    { code: 'P2021', clientVersion: 'x' },
  );

const styleRows: Record<
  string,
  { id: string; ownerId: number | null; style: unknown }
> = {
  redes: { id: 'redes', ownerId: null, style: findSystemStyle('redes')!.style },
  pill: { id: 'pill', ownerId: 7, style: findSystemStyle('pill')!.style },
  other: { id: 'other', ownerId: 9, style: findSystemStyle('mono')!.style },
};

const build = (opts: {
  pending?: boolean;
  videoStyle?: string | null;
  kitStyle?: string | null;
  ranges?: unknown[];
  burn?: boolean | null;
}) => {
  const query = jest.fn((strings: TemplateStringsArray) => {
    if (opts.pending) return Promise.reject(missing());
    const sql = strings.join('?');
    if (sql.includes('FROM "videos"'))
      return Promise.resolve([
        {
          styleId: opts.videoStyle ?? null,
          ranges: opts.ranges ?? [],
          burn: opts.burn ?? null,
        },
      ]);
    return Promise.resolve([{ styleId: opts.kitStyle ?? null }]);
  });
  const prisma = {
    $queryRaw: query,
    subtitleStyle: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        opts.pending
          ? Promise.reject(missing())
          : Promise.resolve(styleRows[where.id] ?? null),
      ),
    },
    subtitleFont: {
      findMany: jest.fn(() =>
        opts.pending ? Promise.reject(missing()) : Promise.resolve([]),
      ),
    },
  } as unknown as PrismaService;
  return new SubtitleResolver(prisma, new SubtitleLinkRepository(prisma));
};

const kit = { id: 'kit', fontFamily: 'Montserrat', accentColor: '#22c55e' };
const legacy = {
  font: 'serif',
  sizeScale: 1,
  position: 'bottom',
  color: '#ffffff',
  highlightColor: '#facc15',
  highlight: false,
  box: true,
  uppercase: false,
  burn: true,
};

describe('SubtitleResolver', () => {
  it('takes the video style, with the ranges whose style exists', async () => {
    const subs = await build({
      videoStyle: 'redes',
      kitStyle: 'pill',
      ranges: [
        { fromCue: 2, toCue: 4, styleId: 'pill' },
        { fromCue: 5, toCue: 6, styleId: 'other' },
      ],
    }).forVideo(7, { id: 'v', captionStyle: legacy }, kit);
    expect(subs.styles.main).toEqual(findSystemStyle('redes')!.style);
    expect(subs.ranges).toEqual([{ fromCue: 2, toCue: 4, styleId: 'pill' }]);
    expect(subs.kitFontFamily).toBe('Montserrat');
  });

  it('falls back to the kit style, then the first-version style, then Clásico in the kit font', async () => {
    expect(
      (
        await build({ kitStyle: 'pill' }).forVideo(
          7,
          { id: 'v', captionStyle: legacy },
          kit,
        )
      ).styles.main,
    ).toEqual(findSystemStyle('pill')!.style);
    const fromLegacy = await build({}).forVideo(
      7,
      { id: 'v', captionStyle: legacy },
      kit,
    );
    expect(fromLegacy.styles.main.text.font).toEqual({
      source: 'catalog',
      id: 'lora',
    });
    const fromKit = await build({}).forVideo(
      7,
      { id: 'v', captionStyle: null },
      kit,
    );
    expect(fromKit.styles.main.text.font.source).toBe('kit');
    expect(fromKit.styles.main.active.color).toBe('#22c55e');
    expect(
      (await build({}).forVideo(7, { id: 'v', captionStyle: null }, null))
        .styles.main,
    ).toEqual(classicSubtitleStyle());
  });

  it('works before the migration: first-version style or Clásico', async () => {
    const subs = await build({ pending: true }).forVideo(
      7,
      { id: 'v', captionStyle: legacy },
      null,
    );
    expect(subs.styles.main.box.mode).toBe('line');
    expect(subs.userFonts).toEqual([]);
    expect(
      (await build({ pending: true }).forKit(7, null)).styles.main,
    ).toEqual(classicSubtitleStyle());
  });

  it('applies the burn switch of the video to every style', async () => {
    const subs = await build({ videoStyle: 'redes', burn: false }).forVideo(
      7,
      { id: 'v', captionStyle: null },
      null,
    );
    expect(Object.values(subs.styles).every(style => !style.burn)).toBe(true);
  });
});
