/**
 * Curated subtitle fonts (OFL or Apache, files under
 * uxideoar-backend/assets/subtitle-fonts/<id>/ with their licence) and the
 * rule that turns a font reference and a weight into the face libass loads.
 */
import type { FontRef } from './schema';

export interface CatalogFontFace {
  readonly weight: number;
  readonly italic: boolean;
  /** Path inside the catalog folder. */
  readonly file: string;
  /** Family name libass matches for this face. */
  readonly family: string;
}

export type FontCategory = 'sans' | 'serif' | 'display' | 'mono' | 'casual';

export interface CatalogFont {
  readonly id: string;
  readonly label: string;
  readonly category: FontCategory;
  readonly license: 'OFL-1.1' | 'Apache-2.0' | 'Bitstream-Vera';
  readonly faces: readonly CatalogFontFace[];
}

const face = (
  id: string,
  family: string,
  weight: number,
  italic = false,
  familyOverride?: string,
): CatalogFontFace => ({
  weight,
  italic,
  file: `${id}/${family.replace(/ /g, '')}-${weight}${italic ? '-italic' : ''}.ttf`,
  family: familyOverride ?? family,
});

export const FALLBACK_FONT_ID = 'dejavu';

export const SUBTITLE_FONT_CATALOG: readonly CatalogFont[] = [
  {
    id: 'inter',
    label: 'Inter',
    category: 'sans',
    license: 'OFL-1.1',
    faces: [
      face('inter', 'Inter', 400),
      face('inter', 'Inter', 700),
      face('inter', 'Inter', 900, false, 'Inter Black'),
    ],
  },
  {
    id: 'montserrat',
    label: 'Montserrat',
    category: 'sans',
    license: 'OFL-1.1',
    faces: [
      face('montserrat', 'Montserrat', 400),
      face('montserrat', 'Montserrat', 700),
      face('montserrat', 'Montserrat', 900, false, 'Montserrat Black'),
    ],
  },
  {
    id: 'poppins',
    label: 'Poppins',
    category: 'sans',
    license: 'OFL-1.1',
    faces: [
      face('poppins', 'Poppins', 400),
      face('poppins', 'Poppins', 700),
      face('poppins', 'Poppins', 900, false, 'Poppins Black'),
    ],
  },
  {
    id: 'bebas-neue',
    label: 'Bebas Neue',
    category: 'display',
    license: 'OFL-1.1',
    faces: [face('bebas-neue', 'Bebas Neue', 400)],
  },
  {
    id: 'anton',
    label: 'Anton',
    category: 'display',
    license: 'OFL-1.1',
    faces: [face('anton', 'Anton', 400)],
  },
  {
    id: 'oswald',
    label: 'Oswald',
    category: 'display',
    license: 'OFL-1.1',
    faces: [face('oswald', 'Oswald', 400), face('oswald', 'Oswald', 700)],
  },
  {
    id: 'roboto-slab',
    label: 'Roboto Slab',
    category: 'serif',
    license: 'Apache-2.0',
    faces: [face('roboto-slab', 'Roboto Slab', 400), face('roboto-slab', 'Roboto Slab', 700)],
  },
  {
    id: 'lora',
    label: 'Lora',
    category: 'serif',
    license: 'OFL-1.1',
    faces: [face('lora', 'Lora', 400), face('lora', 'Lora', 400, true), face('lora', 'Lora', 700)],
  },
  {
    id: 'playfair-display',
    label: 'Playfair Display',
    category: 'serif',
    license: 'OFL-1.1',
    faces: [
      face('playfair-display', 'Playfair Display', 400),
      face('playfair-display', 'Playfair Display', 400, true),
      face('playfair-display', 'Playfair Display', 700),
      face('playfair-display', 'Playfair Display', 900, false, 'Playfair Display Black'),
    ],
  },
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    category: 'mono',
    license: 'OFL-1.1',
    faces: [
      face('jetbrains-mono', 'JetBrains Mono', 400),
      face('jetbrains-mono', 'JetBrains Mono', 700),
    ],
  },
  {
    id: 'comic-neue',
    label: 'Comic Neue',
    category: 'casual',
    license: 'OFL-1.1',
    faces: [face('comic-neue', 'Comic Neue', 400), face('comic-neue', 'Comic Neue', 700)],
  },
  {
    id: FALLBACK_FONT_ID,
    label: 'DejaVu Sans',
    category: 'sans',
    license: 'Bitstream-Vera',
    faces: [face(FALLBACK_FONT_ID, 'DejaVu Sans', 400), face(FALLBACK_FONT_ID, 'DejaVu Sans', 700)],
  },
];

export const findCatalogFont = (id: string): CatalogFont | null =>
  SUBTITLE_FONT_CATALOG.find(font => font.id === id) ?? null;

/** A font the user uploaded: one row per face. */
export interface UserFontFace {
  readonly id: string;
  readonly family: string;
  readonly weight: number;
  readonly italic: boolean;
}

/** What the .ass names and what must be loaded to draw it. */
export interface ResolvedFace {
  readonly family: string;
  /** ASS Bold flag: true only when the face file is bold, never faux bold. */
  readonly bold: boolean;
  /** CSS weight of the chosen file, what the .ass asks libass for. */
  readonly weight: number;
  /** ASS Italic flag; libass slants a face that has no italic file. */
  readonly italic: boolean;
  readonly source: 'catalog' | 'user';
  /** Catalog file path, or the user font id. */
  readonly file: string;
  /** Set when the requested font was missing and DejaVu Sans stands in. */
  readonly fellBack: boolean;
}

interface Candidate {
  readonly weight: number;
  readonly italic: boolean;
  readonly family: string;
  readonly file: string;
}

const pickFace = <T extends Candidate>(faces: readonly T[], weight: number, italic: boolean): T => {
  const sameSlant = faces.filter(candidate => candidate.italic === italic);
  const pool = sameSlant.length > 0 ? sameSlant : faces;
  return [...pool].sort(
    (a, b) => Math.abs(a.weight - weight) - Math.abs(b.weight - weight) || b.weight - a.weight,
  )[0];
};

const resolveFrom = (
  faces: readonly Candidate[],
  weight: number,
  italic: boolean,
  source: 'catalog' | 'user',
  fellBack: boolean,
): ResolvedFace => {
  const chosen = pickFace(faces, weight, italic);
  const sharesFamily = faces.filter(candidate => candidate.family === chosen.family);
  const lightest = Math.min(...sharesFamily.map(candidate => candidate.weight));
  return {
    family: chosen.family,
    // Bold asks libass for the bold face of a shared family name.
    bold: chosen.weight >= 600 && chosen.weight > lightest,
    weight: chosen.weight,
    italic,
    source,
    file: chosen.file,
    fellBack,
  };
};

/**
 * ASS `Bold` / `\b` value: the file's own weight (0 = 400, 1 = 700). A plain 0
 * made libass ask for 400 and take an installed face of the same family (a
 * system Quicksand Regular instead of the uploaded Bold); the exact weight
 * picks the file and never fakes bold.
 */
export const assWeight = (face: Pick<ResolvedFace, 'weight'>): number =>
  face.weight === 400 ? 0 : face.weight === 700 ? 1 : face.weight;

export interface FontContext {
  readonly userFonts?: readonly UserFontFace[];
  /** Brand kit font family (free text); matched to the catalog or the user fonts. */
  readonly kitFontFamily?: string | null;
}

export type FontResolver = (font: FontRef, weight: number, italic: boolean) => ResolvedFace;

const fallbackFace = (weight: number, italic: boolean): ResolvedFace =>
  resolveFrom(findCatalogFont(FALLBACK_FONT_ID)!.faces, weight, italic, 'catalog', true);

const normalized = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');

export const createFontResolver = (context: FontContext = {}): FontResolver => {
  const userFonts = context.userFonts ?? [];
  const byCatalog = (id: string, weight: number, italic: boolean): ResolvedFace | null => {
    const font = findCatalogFont(id);
    return font ? resolveFrom(font.faces, weight, italic, 'catalog', false) : null;
  };
  const byUser = (family: string, weight: number, italic: boolean): ResolvedFace | null => {
    const faces = userFonts
      .filter(candidate => normalized(candidate.family) === normalized(family))
      .map(candidate => ({ ...candidate, file: candidate.id }));
    return faces.length > 0 ? resolveFrom(faces, weight, italic, 'user', false) : null;
  };
  const byKit = (weight: number, italic: boolean): ResolvedFace | null => {
    const family = context.kitFontFamily?.trim();
    if (!family) return null;
    const catalog = SUBTITLE_FONT_CATALOG.find(
      font =>
        normalized(font.id) === normalized(family) || normalized(font.label) === normalized(family),
    );
    return catalog ? byCatalog(catalog.id, weight, italic) : byUser(family, weight, italic);
  };
  return (font, weight, italic) => {
    const resolved =
      font.source === 'catalog'
        ? byCatalog(font.id, weight, italic)
        : font.source === 'user'
          ? byUser(font.id, weight, italic)
          : byKit(weight, italic);
    return resolved ?? fallbackFace(weight, italic);
  };
};
