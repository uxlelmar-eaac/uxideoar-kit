/** The part of fontkit 2 (MIT) the font upload reads. */
declare module 'fontkit' {
  export interface Font {
    readonly familyName: string;
    readonly subfamilyName: string;
    readonly italicAngle: number;
    readonly 'OS/2'?: {
      readonly usWeightClass?: number;
      readonly fsSelection?: { readonly italic?: boolean };
    };
    readonly numGlyphs: number;
    hasGlyphForCodePoint(codePoint: number): boolean;
    getName?(key: string, lang?: string): string | null;
  }
  export function create(
    buffer: Buffer,
    postscriptName?: string,
  ): Font | { fonts: Font[] };
}
