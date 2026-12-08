import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma, ResearchSource } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  classifySourceInput,
  noteTitle,
  youtubeVideoId,
} from '../domain/source-input';
import { MAX_PDF_BYTES, pdfToText } from '../infrastructure/pdf-text';
import type { SearchHit } from '../infrastructure/search/search-engine';
import {
  fetchSource,
  WORKSHOP_PAGE_TEXT_BUDGET,
} from '../infrastructure/web-extract';
import { fetchYoutubeTranscript } from '../infrastructure/youtube-transcript.client';
import { shortSourceName } from '../domain/research-progress';
import { ResearchService } from './research.service';
import { toSourceView, type ResearchSourceView } from './research.view';
import type { RunProgress } from './run-progress';

export const MAX_SOURCES_PER_RESEARCH = 30;
const MAX_NOTE_CHARS = 60_000;
const MAX_TEXT_FILE_BYTES = 1024 * 1024;
/** Search hits whose engine already returned this much text are kept as is. */
const ENOUGH_HIT_TEXT_CHARS = 1_500;
const PARALLEL_FETCHES = 4;

export type UploadedResearchFile = {
  name: string;
  mimeType: string;
  bytes: Buffer;
};

const TEXT_FILE = /\.(txt|md|markdown)$/i;
const PDF_FILE = /\.pdf$/i;

type SourceDraft = Omit<
  Prisma.ResearchSourceUncheckedCreateInput,
  'researchId'
>;

/** Adds sources to a research and turns each one into readable text. */
@Injectable()
export class ResearchSourcesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly research: ResearchService,
  ) {}

  /** One paste box: a page, a YouTube video or a note. Pages and videos are read right away. */
  async addFromInput(
    ownerId: number,
    researchId: string,
    input: string,
  ): Promise<ResearchSourceView> {
    const classified = classifySourceInput(input);
    if (!classified)
      throw new BadRequestException('Paste a link or write a note.');
    if (classified.kind === 'NOTE') {
      const text = classified.text.slice(0, MAX_NOTE_CHARS);
      return this.addReady(ownerId, researchId, {
        kind: 'NOTE',
        title: noteTitle(text),
        text,
        status: 'READY',
      });
    }
    const [source] = await this.addMany(ownerId, researchId, [
      {
        kind: classified.kind,
        url: classified.url,
        title: classified.url,
        text: '',
        status: 'PENDING',
      },
    ]);
    return toSourceView(await this.resolve(source));
  }

  async addFile(
    ownerId: number,
    researchId: string,
    file: UploadedResearchFile,
  ): Promise<ResearchSourceView> {
    const name = file.name.trim().slice(0, 200) || 'archivo';
    let text: string;
    let meta: Prisma.InputJsonValue = {
      fileName: name,
      bytes: file.bytes.byteLength,
    };
    if (PDF_FILE.test(name) || file.mimeType === 'application/pdf') {
      if (file.bytes.byteLength > MAX_PDF_BYTES)
        throw new BadRequestException('The PDF is larger than 10 MB.');
      const pdf = await pdfToText(file.bytes).catch((error: Error) => {
        throw new BadRequestException(error.message);
      });
      text = pdf.text;
      meta = { ...meta, pages: pdf.pages };
    } else if (TEXT_FILE.test(name) || file.mimeType.startsWith('text/')) {
      if (file.bytes.byteLength > MAX_TEXT_FILE_BYTES)
        throw new BadRequestException('Text files go up to 1 MB.');
      text = file.bytes.toString('utf8').trim();
      if (!text) throw new BadRequestException('The file is empty.');
    } else {
      throw new BadRequestException('Upload a .pdf, .txt or .md file.');
    }
    return this.addReady(ownerId, researchId, {
      kind: 'FILE',
      title: name,
      text,
      status: 'READY',
      meta,
    });
  }

  /** Search hits chosen by the user; the ones without enough text are fetched. */
  async addSearchHits(
    ownerId: number,
    researchId: string,
    hits: readonly Pick<SearchHit, 'title' | 'url' | 'origin' | 'content'>[],
    progress?: RunProgress,
  ): Promise<ResearchSourceView[]> {
    const existing = await this.prisma.researchSource.findMany({
      where: { researchId, url: { in: hits.map(hit => hit.url) } },
      select: { url: true },
    });
    const known = new Set(existing.map(row => row.url));
    const fresh = hits.filter(hit => !known.has(hit.url));
    const drafts: SourceDraft[] = fresh.map(hit => {
      const ready = (hit.content?.length ?? 0) >= ENOUGH_HIT_TEXT_CHARS;
      return {
        kind: youtubeVideoId(hit.url) ? 'YOUTUBE' : 'SEARCH',
        url: hit.url,
        title: hit.title.slice(0, 300),
        text: ready ? (hit.content ?? '') : '',
        status: ready ? 'READY' : 'PENDING',
        meta: { engine: hit.origin },
      };
    });
    await this.addMany(ownerId, researchId, drafts);
    await this.fetchPending(researchId, progress);
    const rows = await this.prisma.researchSource.findMany({
      where: { researchId, url: { in: hits.map(hit => hit.url) } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toSourceView);
  }

  async setIncluded(
    ownerId: number,
    researchId: string,
    sourceId: string,
    included: boolean,
  ) {
    await this.requireSource(ownerId, researchId, sourceId);
    const row = await this.prisma.researchSource.update({
      where: { id: sourceId },
      data: { included },
    });
    await this.touch(researchId);
    return toSourceView(row);
  }

  async remove(
    ownerId: number,
    researchId: string,
    sourceId: string,
  ): Promise<void> {
    await this.requireSource(ownerId, researchId, sourceId);
    await this.prisma.researchSource.delete({ where: { id: sourceId } });
    await this.touch(researchId);
  }

  async refetch(
    ownerId: number,
    researchId: string,
    sourceId: string,
  ): Promise<ResearchSourceView> {
    const source = await this.requireSource(ownerId, researchId, sourceId);
    if (!source.url)
      throw new BadRequestException('Only links can be read again.');
    return toSourceView(await this.resolve(source));
  }

  async text(ownerId: number, researchId: string, sourceId: string) {
    const source = await this.requireSource(ownerId, researchId, sourceId);
    return { ...toSourceView(source), text: source.text };
  }

  /** Reads every pending link of a research, a few at a time. */
  async fetchPending(
    researchId: string,
    progress?: RunProgress,
  ): Promise<void> {
    const pending = await this.prisma.researchSource.findMany({
      where: { researchId, status: 'PENDING', url: { not: null } },
    });
    for (let index = 0; index < pending.length; index += PARALLEL_FETCHES) {
      await Promise.all(
        pending
          .slice(index, index + PARALLEL_FETCHES)
          .map(source => this.resolveWithProgress(source, progress)),
      );
    }
  }

  private async resolveWithProgress(
    source: ResearchSource,
    progress?: RunProgress,
  ): Promise<ResearchSource> {
    const reading = progress?.step(
      source.kind === 'YOUTUBE'
        ? `Transcribiendo el video ${shortSourceName(source.url, source.title)}`
        : `Leyendo ${shortSourceName(source.url, source.title)}`,
    );
    const row = await this.resolve(source);
    if (row.status === 'READY')
      reading?.done(
        `${row.title.slice(0, 80)} · ${row.text.length.toLocaleString('es')} caracteres`,
      );
    else reading?.fail(row.error ?? 'No se pudo leer.');
    return row;
  }

  private async resolve(source: ResearchSource): Promise<ResearchSource> {
    const url = source.url ?? '';
    const videoId = source.kind === 'YOUTUBE' ? youtubeVideoId(url) : null;
    let data: Prisma.ResearchSourceUpdateInput;
    try {
      if (videoId) {
        const transcript = await fetchYoutubeTranscript(videoId);
        data = {
          title: transcript.title.slice(0, 300),
          text: transcript.text,
          status: 'READY',
          error: null,
          meta: {
            ...((source.meta as Record<string, unknown>) ?? {}),
            language: transcript.languageCode,
            automaticCaptions: transcript.automatic,
          },
        };
      } else {
        const page = await fetchSource(url, WORKSHOP_PAGE_TEXT_BUDGET);
        data = page.error
          ? { status: 'FAILED', error: page.error.slice(0, 300) }
          : page.texto.trim()
            ? {
                title: page.title,
                url: page.url,
                text: page.texto,
                status: 'READY',
                error: null,
              }
            : { status: 'FAILED', error: 'The page has no readable text.' };
      }
    } catch (error) {
      data = {
        status: 'FAILED',
        error: (error instanceof Error ? error.message : 'Read failed').slice(
          0,
          300,
        ),
      };
    }
    return this.prisma.researchSource.update({
      where: { id: source.id },
      data,
    });
  }

  private async addReady(
    ownerId: number,
    researchId: string,
    draft: SourceDraft,
  ): Promise<ResearchSourceView> {
    const [row] = await this.addMany(ownerId, researchId, [draft]);
    return toSourceView(row);
  }

  private async addMany(
    ownerId: number,
    researchId: string,
    drafts: readonly SourceDraft[],
  ) {
    await this.research.requireOwned(ownerId, researchId);
    const count = await this.prisma.researchSource.count({
      where: { researchId },
    });
    if (count + drafts.length > MAX_SOURCES_PER_RESEARCH) {
      throw new BadRequestException(
        `A research holds up to ${MAX_SOURCES_PER_RESEARCH} sources.`,
      );
    }
    const rows = await this.prisma.$transaction(
      drafts.map(draft =>
        this.prisma.researchSource.create({ data: { ...draft, researchId } }),
      ),
    );
    await this.touch(researchId);
    return rows;
  }

  private async requireSource(
    ownerId: number,
    researchId: string,
    sourceId: string,
  ) {
    await this.research.requireOwned(ownerId, researchId);
    const source = await this.prisma.researchSource.findFirst({
      where: { id: sourceId, researchId },
    });
    if (!source) throw new NotFoundException('Source not found.');
    return source;
  }

  private async touch(researchId: string): Promise<void> {
    await this.prisma.research.update({
      where: { id: researchId },
      data: { updatedAt: new Date() },
    });
  }
}
