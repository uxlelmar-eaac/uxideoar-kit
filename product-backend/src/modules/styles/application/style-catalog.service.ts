import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BUILTIN_STYLE_CARDS,
  DEFAULT_STYLE_CARD_ID,
  getBuiltinCard,
} from '../domain/builtin-cards';
import type { StyleCard } from '../domain/style-card';
import {
  assertSkillMentionsFormato,
  assertStyleCardShape,
  StyleCardValidationError,
} from '../domain/style-card.validation';
import { loadSkillMarkdown } from '../infrastructure/skill-loader';
import { UserStyleRepository } from '../infrastructure/user-style.repository';

@Injectable()
export class StyleCatalogService {
  constructor(private readonly userStyles: UserStyleRepository) {}

  /**
   * Built-ins first; user cards appended. Duplicate ids with a built-in are dropped.
   */
  async listCards(ownerId?: number): Promise<StyleCard[]> {
    const builtin = [...BUILTIN_STYLE_CARDS];
    if (!ownerId) return builtin;
    const mine = await this.userStyles.listActive(ownerId);
    const taken = new Set(builtin.map((card) => card.id));
    const extras = mine.filter((card) => !taken.has(card.id));
    return [...builtin, ...extras];
  }

  async getCard(styleId: string, ownerId?: number): Promise<StyleCard> {
    const builtin = getBuiltinCard(styleId);
    if (builtin) return builtin;
    if (ownerId) {
      const found = await this.userStyles.findActive(ownerId, styleId);
      if (found) return found.card;
    }
    throw new NotFoundException(`Estilo no encontrado: ${styleId}`);
  }

  async getSkillMarkdown(
    styleId: string,
    ownerId?: number,
  ): Promise<{ id: string; markdown: string }> {
    const builtin = getBuiltinCard(styleId);
    if (builtin) {
      const markdown = loadSkillMarkdown(builtin.skill);
      if (!markdown) {
        throw new NotFoundException(`Skill no embebida: ${builtin.skill}`);
      }
      return { id: styleId, markdown };
    }
    if (ownerId) {
      const found = await this.userStyles.findActive(ownerId, styleId);
      if (found) {
        return { id: styleId, markdown: found.skillMarkdown };
      }
    }
    throw new NotFoundException(`Skill no encontrada: ${styleId}`);
  }

  /** Script system prompt fragment for a style (falls back to explicativo). */
  async scriptExtraFor(
    styleId: string | undefined,
    ownerId?: number,
  ): Promise<string> {
    const id = styleId?.trim() || DEFAULT_STYLE_CARD_ID;
    try {
      const card = await this.getCard(id, ownerId);
      return card.scriptSystemExtra;
    } catch {
      return getBuiltinCard(DEFAULT_STYLE_CARD_ID)!.scriptSystemExtra;
    }
  }

  async createUserStyle(
    ownerId: number,
    input: { card: unknown; skillMarkdown: string },
  ): Promise<StyleCard> {
    try {
      const card = assertStyleCardShape(input.card);
      assertSkillMentionsFormato(input.skillMarkdown);
      if (getBuiltinCard(card.id)) {
        throw new StyleCardValidationError(
          'id_builtin',
          'Ese id es un estilo del sistema; elige otro.',
        );
      }
      return this.userStyles.upsert({
        ownerId,
        styleId: card.id,
        card,
        skillMarkdown: input.skillMarkdown,
      });
    } catch (error) {
      if (error instanceof StyleCardValidationError) {
        throw new BadRequestException({ code: error.code, message: error.message });
      }
      throw error;
    }
  }

  async cloneFrom(
    ownerId: number,
    baseId: string,
    newId: string,
    overrides?: { title?: string; description?: string },
  ): Promise<StyleCard> {
    const base = await this.getCard(baseId, ownerId);
    if (!base.stages?.length && base.id === 'nuevo-estilo') {
      throw new BadRequestException('No se puede clonar la meta-card Nuevo estilo.');
    }
    const skill = await this.getSkillMarkdown(baseId, ownerId);
    const cloned: StyleCard = {
      ...base,
      id: newId,
      skill: newId,
      title: overrides?.title?.trim() || `${base.title} (copia)`,
      description: overrides?.description?.trim() || base.description,
      owned: true,
    };
    const markdown = skill.markdown
      .replace(new RegExp(`name:\\s*${base.skill}`, 'g'), `name: ${newId}`)
      .replace(
        new RegExp(`#\\s*${base.title}`, 'g'),
        `# ${cloned.title}`,
      );
    return this.createUserStyle(ownerId, {
      card: cloned,
      skillMarkdown: markdown,
    });
  }

  async deleteUserStyle(ownerId: number, styleId: string): Promise<void> {
    if (getBuiltinCard(styleId)) {
      throw new BadRequestException('No se pueden borrar los estilos del sistema.');
    }
    const ok = await this.userStyles.archive(ownerId, styleId);
    if (!ok) {
      throw new NotFoundException(`Estilo no encontrado: ${styleId}`);
    }
  }
}
