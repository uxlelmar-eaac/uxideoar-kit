import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RateLimit } from 'nestjs-rate-limiter';
import { STUDIO_AI_RATE_LIMIT } from '../../../common/security/costly-rate-limits';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { ScriptDrafterService } from '../application/script-drafter.service';
import { ScriptLinksService } from '../application/script-links.service';
import { ScriptVersionsService } from '../application/script-versions.service';
import { ScriptWriterService } from '../application/script-writer.service';
import { ScriptsService } from '../application/scripts.service';
import {
  ChatDto,
  CreateScriptDto,
  LinkScriptProjectDto,
  RewriteDto,
  SaveVersionDto,
  UpdateScriptDto,
} from './scripts.dto';

/** Script workshop: scripts that live on their own, grow from a research and narrate any project. */
@ApiTags('scripts')
@Controller('scripts')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@RequiresModule('studio')
export class ScriptsController {
  constructor(
    private readonly scripts: ScriptsService,
    private readonly writer: ScriptWriterService,
    private readonly drafter: ScriptDrafterService,
    private readonly scriptVersions: ScriptVersionsService,
    private readonly links: ScriptLinksService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'This user scripts, newest first' })
  list(@CurrentUser('sub') userId: number) {
    return this.scripts.list(userId);
  }

  @Post()
  @ApiOperation({
    summary: 'Start a script, optionally from a research or for a project',
  })
  create(@CurrentUser('sub') userId: number, @Body() dto: CreateScriptDto) {
    return this.scripts.create(userId, dto);
  }

  @Post('import/:projectId')
  @ApiOperation({ summary: 'Turn a project script.md into a workshop script' })
  importFromProject(
    @CurrentUser('sub') userId: number,
    @Param('projectId') projectId: string,
  ) {
    return this.links.importFromProject(userId, projectId);
  }

  @Get(':id')
  getOne(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.scripts.get(userId, id);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Edit the base (research, angle, facts, tone, length), the blocks or the publish copy',
  })
  update(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: UpdateScriptDto,
  ) {
    return this.scripts.update(userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
  ): Promise<void> {
    return this.scripts.remove(userId, id);
  }

  @Get(':id/markdown')
  @ApiOperation({
    summary: 'The script as markdown, with cited facts and publish copy',
  })
  async markdown(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return { markdown: await this.scripts.markdown(userId, id) };
  }

  @Post(':id/draft')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary: 'Write every block from the research and the chosen angle',
  })
  draft(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.drafter.draft(userId, id);
  }

  @Post(':id/rewrite')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary: 'Propose a new text for one block or a selection inside it',
  })
  rewrite(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: RewriteDto,
  ) {
    return this.writer.rewrite(userId, id, dto);
  }

  @Post(':id/extend')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary:
      'Propose new body blocks that bring the script up to its target duration',
  })
  extend(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.writer.extend(userId, id);
  }

  @Post(':id/fix')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary:
      'Rewrite the blocks flagged by the last review and save them as a new version',
  })
  fix(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.writer.fix(userId, id);
  }

  @Post(':id/review')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary: 'Ask the model for review notes on top of the local checks',
  })
  review(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.writer.review(userId, id);
  }

  @Post(':id/publish')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary: 'Write the title, description and hashtags of the video',
  })
  publish(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.writer.publish(userId, id);
  }

  @Get(':id/messages')
  messages(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.scripts.messages(userId, id);
  }

  @Post(':id/messages')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary: 'Ask for changes in plain words; answers carry block proposals',
  })
  chat(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: ChatDto,
  ) {
    return this.writer.chat(userId, id, dto.message);
  }

  @Get(':id/versions')
  versions(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.scriptVersions.list(userId, id);
  }

  @Post(':id/versions')
  saveVersion(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: SaveVersionDto,
  ) {
    return this.scriptVersions.save(userId, id, dto.label);
  }

  @Post(':id/versions/:versionId/restore')
  restore(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Param('versionId') versionId: string,
  ) {
    return this.scriptVersions.restore(userId, id, versionId);
  }

  @Post(':id/link')
  @ApiOperation({
    summary: 'Use this script in a project: writes its script.md',
  })
  link(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: LinkScriptProjectDto,
  ) {
    return this.links.linkProject(userId, id, dto.projectId);
  }
}
