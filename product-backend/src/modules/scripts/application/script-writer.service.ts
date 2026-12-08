import {
  BadGatewayException,
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { ScriptDraftService } from '../../render/application/script-draft.service';
import type { ScriptDraftNotice } from '../../render/domain/script-draft';
import { StyleCatalogService } from '../../styles/application/style-catalog.service';
import {
  MAX_BLOCKS,
  estimateSeconds,
  parseScriptBlocks,
  toNarration,
  type ScriptBlock,
} from '../domain/script-blocks';
import { buildFixPrompt, collectFixProblems } from '../domain/script-fix';
import { reviewScript } from '../domain/script-review';
import {
  MIN_EXTEND_SECONDS,
  buildExtendPrompt,
  mergeExtension,
} from '../domain/script-extend';
import {
  applyRewrite,
  buildChatPrompt,
  buildPublishPrompt,
  buildReviewPrompt,
  buildRewritePrompt,
  parseChatAnswer,
  parseModelBlocks,
  parsePublish,
  parseReviewNotes,
  type RewriteOp,
} from '../domain/script-prompts';
import { ScriptsService } from './scripts.service';
import { saveScriptSnapshot } from './script-snapshot';
import {
  factIdsOf,
  parseAiNotes,
  toMessageView,
  toneOf,
  type ScriptDetailView,
  type ScriptMessageView,
} from './script.view';
import { loadResearch, selectedFacts, styleExtraFor } from './script-writing';

export interface RewriteProposal {
  blockId: string;
  before: string;
  after: string;
  notice: ScriptDraftNotice | null;
}

export interface ExtensionProposal {
  /** The whole script with the new blocks in place; the editor saves it. */
  blocks: ScriptBlock[];
  addedBlockIds: string[];
  notice: ScriptDraftNotice | null;
}

/** Short AI jobs of the workshop: rewrites, reviews, publish copy and chat (drafts: `ScriptDrafterService`). */
@Injectable()
export class ScriptWriterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scripts: ScriptsService,
    private readonly engine: ScriptDraftService,
    private readonly styles: StyleCatalogService,
  ) {}

  /** A proposal only: the editor shows before and after and saves it if accepted. */
  async rewrite(
    ownerId: number,
    scriptId: string,
    input: {
      blockId: string;
      op: RewriteOp;
      tone?: string;
      selection?: string;
    },
  ): Promise<RewriteProposal> {
    const row = await this.scripts.requireOwned(ownerId, scriptId);
    const blocks = parseScriptBlocks(row.blocks);
    const block = blocks.find(item => item.id === input.blockId);
    if (!block)
      throw new BadRequestException('That block is not in the script.');
    if (!block.text.trim())
      throw new BadRequestException('Write something in the block first.');
    const { brief } = await loadResearch(this.scripts, ownerId, row);
    const { text, notice } = await this.engine.complete(
      buildRewritePrompt({
        op: input.op,
        tone: toneOf(input.tone ?? row.tone),
        block,
        selection: input.selection,
        blocks,
        facts: selectedFacts(
          brief,
          block.factIds.length ? block.factIds : factIdsOf(row.factIds),
        ),
        styleSystemExtra: await styleExtraFor(this.styles, row, ownerId),
      }),
      { id: ownerId },
    );
    const after = applyRewrite(block, text, input.selection);
    if (!after.trim())
      throw new BadGatewayException('El motor devolvió un texto vacío.');
    return { blockId: block.id, before: block.text, after, notice };
  }

  /** AI notes on top of the local checks, stored so they survive a reload. */
  async review(ownerId: number, scriptId: string): Promise<ScriptDetailView> {
    const row = await this.scripts.requireOwned(ownerId, scriptId);
    const blocks = parseScriptBlocks(row.blocks);
    if (!toNarration(blocks))
      throw new BadRequestException('Write the script before reviewing it.');
    const { brief } = await loadResearch(this.scripts, ownerId, row);
    const { text } = await this.engine.complete(
      buildReviewPrompt({
        blocks,
        facts: selectedFacts(brief, factIdsOf(row.factIds)),
      }),
      { id: ownerId },
    );
    const notes = parseReviewNotes(
      text,
      blocks.map(block => block.id),
    );
    await this.prisma.script.update({
      where: { id: scriptId },
      data: {
        review: {
          notes,
          generatedAt: new Date().toISOString(),
        } as unknown as Prisma.InputJsonValue,
      },
    });
    return this.scripts.get(ownerId, scriptId);
  }

  /** A proposal only: new body blocks for the missing time, placed before the closing. */
  async extend(ownerId: number, scriptId: string): Promise<ExtensionProposal> {
    const row = await this.scripts.requireOwned(ownerId, scriptId);
    const blocks = parseScriptBlocks(row.blocks);
    const narration = toNarration(blocks);
    if (!narration)
      throw new BadRequestException('Escribe el guion antes de seguir con él.');
    const currentSeconds = estimateSeconds(narration);
    if (row.durationSeconds - currentSeconds < MIN_EXTEND_SECONDS)
      throw new BadRequestException(
        'El guion ya llega a la duración objetivo.',
      );
    if (blocks.length >= MAX_BLOCKS)
      throw new BadRequestException(`El guion ya tiene ${MAX_BLOCKS} bloques.`);
    const { brief } = await loadResearch(this.scripts, ownerId, row);
    const facts = selectedFacts(brief, factIdsOf(row.factIds));
    const { text, notice } = await this.engine.complete(
      buildExtendPrompt({
        title: row.title,
        tone: toneOf(row.tone),
        blocks,
        facts,
        currentSeconds,
        targetSeconds: row.durationSeconds,
        styleSystemExtra: await styleExtraFor(this.styles, row, ownerId),
      }),
      { id: ownerId },
    );
    const added = parseModelBlocks(
      text,
      facts.map(fact => fact.id),
    );
    const merged = mergeExtension(blocks, added);
    const existingIds = new Set(blocks.map(block => block.id));
    const addedBlockIds = merged
      .filter(block => !existingIds.has(block.id))
      .map(block => block.id);
    if (addedBlockIds.length === 0)
      throw new BadGatewayException('El motor no devolvió texto nuevo.');
    return { blocks: merged, addedBlockIds, notice };
  }

  /** Rewrites the blocks the last review flagged, keeping the old text as a version. */
  async fix(
    ownerId: number,
    scriptId: string,
  ): Promise<
    ScriptDetailView & {
      changedBlockIds: string[];
      notice: ScriptDraftNotice | null;
    }
  > {
    const row = await this.scripts.requireOwned(ownerId, scriptId);
    const blocks = parseScriptBlocks(row.blocks);
    if (!toNarration(blocks))
      throw new BadRequestException('Escribe el guion antes de arreglarlo.');
    const { brief } = await loadResearch(this.scripts, ownerId, row);
    const { issues } = reviewScript(blocks, {
      durationSeconds: row.durationSeconds,
      facts: brief?.facts ?? [],
    });
    const problems = collectFixProblems(
      blocks,
      parseAiNotes(row.review)?.notes ?? [],
      issues,
    );
    if (problems.length === 0)
      throw new BadRequestException('La revisión no tiene notas que arreglar.');
    const { text, notice } = await this.engine.complete(
      buildFixPrompt({
        blocks,
        facts: selectedFacts(brief, factIdsOf(row.factIds)),
        problems,
        styleSystemExtra: await styleExtraFor(this.styles, row, ownerId),
      }),
      { id: ownerId },
    );
    const changes = parseChatAnswer(
      text,
      blocks.map(block => block.id),
    ).changes.filter(change => change.text.trim());
    if (changes.length === 0)
      throw new BadGatewayException('El motor no propuso cambios.');
    const textById = new Map(
      changes.map(change => [change.blockId, change.text]),
    );
    await saveScriptSnapshot(this.prisma, scriptId, blocks, {
      origin: 'rewrite',
      label: 'Antes de arreglar con IA',
    });
    await this.prisma.script.update({
      where: { id: scriptId },
      // The model notes describe the old text, so they go away with it.
      data: {
        blocks: blocks.map(block => ({
          ...block,
          text: textById.get(block.id) ?? block.text,
        })),
        review: Prisma.DbNull,
      },
    });
    return {
      ...(await this.scripts.get(ownerId, scriptId)),
      changedBlockIds: [...textById.keys()],
      notice,
    };
  }

  async publish(ownerId: number, scriptId: string): Promise<ScriptDetailView> {
    const row = await this.scripts.requireOwned(ownerId, scriptId);
    const blocks = parseScriptBlocks(row.blocks);
    if (!toNarration(blocks))
      throw new BadRequestException(
        'Write the script before the publish copy.',
      );
    const { text } = await this.engine.complete(
      buildPublishPrompt({ title: row.title, blocks }),
      { id: ownerId },
    );
    const publish = parsePublish(text);
    if (!publish)
      throw new BadGatewayException(
        'El motor no devolvió título ni descripción.',
      );
    await this.prisma.script.update({
      where: { id: scriptId },
      data: { publish: publish as unknown as Prisma.InputJsonValue },
    });
    return this.scripts.get(ownerId, scriptId);
  }

  /** Stores both turns; proposed block texts wait for the user to apply them. */
  async chat(
    ownerId: number,
    scriptId: string,
    message: string,
  ): Promise<{ question: ScriptMessageView; answer: ScriptMessageView }> {
    const asked = message.trim();
    if (!asked) throw new BadRequestException('Write what you want to change.');
    const row = await this.scripts.requireOwned(ownerId, scriptId);
    const blocks = parseScriptBlocks(row.blocks);
    const { brief } = await loadResearch(this.scripts, ownerId, row);
    const history = await this.prisma.scriptMessage.findMany({
      where: { scriptId },
      orderBy: { createdAt: 'desc' },
      take: 8,
    });
    const { text } = await this.engine.complete(
      buildChatPrompt({
        blocks,
        facts: selectedFacts(brief, factIdsOf(row.factIds)),
        tone: toneOf(row.tone),
        history: history.reverse(),
        message: asked,
      }),
      { id: ownerId },
    );
    const { reply, changes } = parseChatAnswer(
      text,
      blocks.map(block => block.id),
    );
    const proposal = changes.map(change => ({
      ...change,
      before: blocks.find(block => block.id === change.blockId)?.text ?? '',
    }));
    const question = await this.prisma.scriptMessage.create({
      data: { scriptId, role: 'user', content: asked },
    });
    const answer = await this.prisma.scriptMessage.create({
      data: {
        scriptId,
        role: 'assistant',
        content: reply || 'Sin respuesta.',
        proposal: proposal.length
          ? (proposal as unknown as Prisma.InputJsonValue)
          : undefined,
      },
    });
    return { question: toMessageView(question), answer: toMessageView(answer) };
  }
}
