import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  HEX_COLOR_REGEX,
  THEME_PRIMITIVE_KEYS,
} from '../domain/theme-primitives';
import {
  defaultSidebarPreferences,
  sanitizeSidebarPreferences,
  type SidebarPreferences,
} from '../domain/sidebar-preferences.policy';

export interface ThemeConfigResponse {
  overrides: Record<string, string>;
}

@Injectable()
export class ThemeService {
  constructor(private readonly prisma: PrismaService) {}

  /** Devuelve los overrides guardados del usuario (o {} si no tiene). */
  async getMyTheme(userId: number): Promise<ThemeConfigResponse> {
    const cfg = await this.prisma.userThemeConfig.findUnique({
      where: { userId },
    });
    return { overrides: this.asRecord(cfg?.overrides) };
  }

  /** Upsert de los overrides del usuario. Sanea contra lista blanca + regex hex. */
  async updateMyTheme(
    userId: number,
    overridesRaw: Record<string, unknown>,
  ): Promise<ThemeConfigResponse> {
    const clean = this.sanitize(overridesRaw);
    const saved = await this.prisma.userThemeConfig.upsert({
      where: { userId },
      create: { userId, overrides: clean },
      update: { overrides: clean },
    });
    return { overrides: this.asRecord(saved.overrides) };
  }

  /** Restaura al default del sistema (borra todos los overrides del usuario). */
  async resetMyTheme(userId: number): Promise<ThemeConfigResponse> {
    await this.prisma.userThemeConfig.upsert({
      where: { userId },
      create: { userId, overrides: {} },
      update: { overrides: {} },
    });
    return { overrides: {} };
  }

  /** Preferencias de sidebar del usuario (o defaults si nunca guardó). */
  async getMySidebar(userId: number): Promise<SidebarPreferences> {
    const cfg = await this.prisma.userSidebarConfig.findUnique({
      where: { userId },
    });
    if (!cfg) return defaultSidebarPreferences();
    return sanitizeSidebarPreferences({
      position: cfg.position,
      linkOrder: cfg.linkOrder,
      hidden: cfg.hidden,
      collapsedGroups: cfg.collapsedGroups,
    });
  }

  /** Upsert de las preferencias de sidebar (saneadas; lo raro se descarta). */
  async saveMySidebar(
    userId: number,
    prefsRaw: Record<string, unknown>,
  ): Promise<SidebarPreferences> {
    const clean = sanitizeSidebarPreferences(prefsRaw);
    const saved = await this.prisma.userSidebarConfig.upsert({
      where: { userId },
      create: {
        userId,
        position: clean.position,
        linkOrder: clean.linkOrder,
        hidden: clean.hidden,
        collapsedGroups: clean.collapsedGroups,
      },
      update: {
        position: clean.position,
        linkOrder: clean.linkOrder,
        hidden: clean.hidden,
        collapsedGroups: clean.collapsedGroups,
      },
    });
    return sanitizeSidebarPreferences({
      position: saved.position,
      linkOrder: saved.linkOrder,
      hidden: saved.hidden,
      collapsedGroups: saved.collapsedGroups,
    });
  }

  /**
   * Solo conserva claves que pertenecen a los 20 primitivos y cuyo valor es un hex válido.
   * Nunca confía en el cliente: cualquier clave/valor no reconocido se descarta.
   */
  private sanitize(raw: Record<string, unknown>): Record<string, string> {
    const out: Record<string, string> = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const key of THEME_PRIMITIVE_KEYS) {
      const value = raw[key];
      if (typeof value === 'string' && HEX_COLOR_REGEX.test(value.trim())) {
        out[key] = value.trim().toLowerCase();
      }
    }
    return out;
  }

  private asRecord(value: unknown): Record<string, string> {
    if (!value || typeof value !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (typeof v === 'string') out[k] = v;
    }
    return out;
  }
}
