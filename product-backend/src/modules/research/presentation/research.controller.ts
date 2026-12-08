import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RateLimit } from 'nestjs-rate-limiter';
import {
  STUDIO_AI_RATE_LIMIT,
  UPLOAD_RATE_LIMIT,
} from '../../../common/security/costly-rate-limits';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { ResearchSearchService } from '../application/research-search.service';
import { ResearchSourcesService } from '../application/research-sources.service';
import { ResearchSynthesisService } from '../application/research-synthesis.service';
import { ResearchService } from '../application/research.service';
import {
  AddHitsDto,
  AddSourceDto,
  AskDto,
  CreateResearchDto,
  LinkProjectDto,
  SearchDto,
  UpdateResearchDto,
  UpdateSourceDto,
} from './research.dto';

/** Research workshop: research that lives on its own and feeds any project's script. */
@ApiTags('research')
@Controller('research')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@RequiresModule('studio')
export class ResearchController {
  constructor(
    private readonly research: ResearchService,
    private readonly sources: ResearchSourcesService,
    private readonly search: ResearchSearchService,
    private readonly synthesis: ResearchSynthesisService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'This user research, newest first' })
  list(@CurrentUser('sub') userId: number) {
    return this.research.list(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Start a research from a question' })
  create(@CurrentUser('sub') userId: number, @Body() dto: CreateResearchDto) {
    return this.research.create(userId, dto);
  }

  @Get('engines')
  @ApiOperation({
    summary: 'Search engines this user can use (local is always there)',
  })
  engines(@CurrentUser('sub') userId: number) {
    return this.search.engines(userId);
  }

  @Post('import/:projectId')
  @ApiOperation({
    summary: 'Turn a project research.md into a workshop research',
  })
  importFromProject(
    @CurrentUser('sub') userId: number,
    @Param('projectId') projectId: string,
  ) {
    return this.research.importFromProject(userId, projectId);
  }

  @Get(':id')
  getOne(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.research.get(userId, id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Rename, change the question, edit the brief or choose an angle',
  })
  update(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: UpdateResearchDto,
  ) {
    return this.research.update(userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
  ): Promise<void> {
    return this.research.remove(userId, id);
  }

  @Get(':id/markdown')
  @ApiOperation({ summary: 'The brief as markdown (export and script draft)' })
  async markdown(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return { markdown: await this.research.markdown(userId, id) };
  }

  @Post(':id/sources')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({ summary: 'Add a link, a YouTube video or a note' })
  addSource(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: AddSourceDto,
  ) {
    return this.sources.addFromInput(userId, id, dto.input);
  }

  /** Raw body (`express.raw` is wired for this path): PDF, text or markdown. */
  @Post(':id/sources/file')
  @RateLimit(UPLOAD_RATE_LIMIT)
  @ApiOperation({ summary: 'Upload a .pdf, .txt or .md file as a source' })
  addFile(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Headers('x-source-name') encodedName: string | undefined,
    @Headers('content-type') mimeType: string | undefined,
    @Body() body: Buffer,
  ) {
    const bytes = Buffer.isBuffer(body) ? body : Buffer.alloc(0);
    const name = decodeURIComponent(encodedName ?? 'archivo');
    return this.sources.addFile(userId, id, {
      name,
      mimeType: mimeType ?? '',
      bytes,
    });
  }

  @Post(':id/sources/hits')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({ summary: 'Add chosen search results as sources' })
  addHits(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: AddHitsDto,
  ) {
    return this.sources.addSearchHits(userId, id, dto.hits);
  }

  @Get(':id/sources/:sourceId')
  @ApiOperation({ summary: 'One source with its full text' })
  sourceText(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Param('sourceId') sourceId: string,
  ) {
    return this.sources.text(userId, id, sourceId);
  }

  @Patch(':id/sources/:sourceId')
  setIncluded(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Param('sourceId') sourceId: string,
    @Body() dto: UpdateSourceDto,
  ) {
    return this.sources.setIncluded(userId, id, sourceId, dto.included);
  }

  @Delete(':id/sources/:sourceId')
  @HttpCode(204)
  removeSource(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Param('sourceId') sourceId: string,
  ): Promise<void> {
    return this.sources.remove(userId, id, sourceId);
  }

  @Post(':id/sources/:sourceId/refetch')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  refetch(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Param('sourceId') sourceId: string,
  ) {
    return this.sources.refetch(userId, id, sourceId);
  }

  @Post(':id/search')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({ summary: 'Search the web with the chosen engine' })
  async searchWeb(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: SearchDto,
  ) {
    await this.research.requireOwned(userId, id);
    return this.search.search(userId, dto);
  }

  @Post(':id/run')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({ summary: 'Read pending sources and write the brief' })
  run(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.synthesis.run(userId, id);
  }

  @Post(':id/factcheck')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary: 'Check every fact of the brief against the sources',
  })
  factCheck(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.synthesis.factCheck(userId, id);
  }

  @Get(':id/messages')
  messages(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.research.messages(userId, id);
  }

  @Post(':id/ask')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({ summary: 'Ask the sources a question' })
  ask(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: AskDto,
  ) {
    return this.synthesis.ask(userId, id, dto.question);
  }

  @Post(':id/link')
  @ApiOperation({
    summary: 'Use this research in a project: writes its research.md',
  })
  link(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: LinkProjectDto,
  ) {
    return this.research.linkProject(userId, id, dto.projectId);
  }
}
