import { IsObject } from 'class-validator';

/**
 * Cuerpo de PUT /theme/me.
 * `overrides` es un mapa { "--color-ink": "#1a1a1a", ... }.
 * Las claves y valores se validan/sanean en el service contra la lista blanca
 * de primitivos y el regex de hex (no se confía en el cliente).
 */
export class UpdateThemeDto {
  @IsObject()
  overrides!: Record<string, string>;
}
