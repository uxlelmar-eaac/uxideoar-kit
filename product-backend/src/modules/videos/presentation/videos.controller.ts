import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RateLimit } from 'nestjs-rate-limiter';
import {
  RENDER_RATE_LIMIT,
  STUDIO_AI_RATE_LIMIT,
} from '../../../common/security/costly-rate-limits';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { BrandKitsService } from '../application/brand-kits.service';
import { VideoRenderService } from '../application/video-render.service';
import { VideoSceneClipsService } from '../application/video-scene-clips.service';
import { VideoToolsService } from '../application/video-tools.service';
import { VideosService } from '../application/videos.service';
import {
  BrandKitDto,
  CreateVideoDto,
  GenerateCoverDto,
  GeneratePublishDto,
  ImportVideoDto,
  RenderVideoDto,
  UpdateVideoDto,
  VideoCutDto,
} from './videos.dto';

/** Video workshop: assemble scenes, script and track, then render, cut, brand and publish. */
@ApiTags('videos')
@Controller('videos')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@RequiresModule('studio')
export class VideosController {
  constructor(
    private readonly videos: VideosService,
    private readonly rendering: VideoRenderService,
    private readonly tools: VideoToolsService,
    private readonly sceneClipsService: VideoSceneClipsService,
  ) {}

  @Get()
  list(
    @CurrentUser('sub') userId: number,
    @Query('projectId') projectId?: string,
  ) {
    return this.videos.list(userId, projectId);
  }

  @Post()
  @ApiOperation({
    summary: 'Start a video from a project, a script or an audio track',
  })
  create(@CurrentUser('sub') userId: number, @Body() dto: CreateVideoDto) {
    return this.videos.create(userId, dto);
  }

  @Post('import')
  @ApiOperation({
    summary:
      'Make a video for a project rendered before the workshop; its renders become its history',
  })
  importProject(
    @CurrentUser('sub') userId: number,
    @Body() dto: ImportVideoDto,
  ) {
    return this.videos.importProject(userId, dto.projectId);
  }

  /** Declared before `:id` so the wildcard does not swallow it. */
  @Get('loose-renders')
  @ApiOperation({
    summary: 'Renders that no workshop video owns, newest first',
  })
  looseRenders(
    @CurrentUser('sub') userId: number,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    const parsed = limit === undefined ? undefined : Number(limit);
    return this.rendering.looseRenders(
      userId,
      cursor,
      Number.isFinite(parsed) ? parsed : undefined,
    );
  }

  @Get(':id')
  getOne(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.videos.get(userId, id);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Edit sources, formats, look, quality, captions, brand, cover or publish copy',
  })
  update(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: UpdateVideoDto,
  ) {
    return this.videos.update(userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
  ): Promise<void> {
    return this.videos.remove(userId, id);
  }

  @Get(':id/timeline')
  @ApiOperation({
    summary: 'Scenes on the video clock, spoken words and the preview audio',
  })
  timeline(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.videos.timeline(userId, id);
  }

  @Get(':id/scene-clips')
  @ApiOperation({
    summary: 'Per scene, its newest AI clip; plus the connected clip providers and the clip limit',
  })
  sceneClips(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.sceneClipsService.list(userId, id);
  }

  @Post(':id/scene-clips/prefetch')
  @RateLimit(RENDER_RATE_LIMIT)
  @ApiOperation({
    summary: 'Draw the scene clips of every format now, so the render only composes',
  })
  prefetchSceneClips(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.sceneClipsService.prefetch(userId, id);
  }

  @Post(':id/render')
  @RateLimit(RENDER_RATE_LIMIT)
  @ApiOperation({ summary: 'Queue one render per format' })
  render(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: RenderVideoDto,
  ) {
    return this.rendering.render(userId, id, dto.formats);
  }

  @Get(':id/renders')
  renders(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.rendering.history(userId, id);
  }

  @Post(':id/cuts')
  addCut(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: VideoCutDto,
  ) {
    return this.tools.addCut(userId, id, dto);
  }

  @Post(':id/cuts/propose')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary: 'Ask the model for stretches that work alone as shorts',
  })
  proposeCuts(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.tools.proposeCuts(userId, id);
  }

  @Patch(':id/cuts/:cutId')
  updateCut(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Param('cutId') cutId: string,
    @Body() dto: VideoCutDto,
  ) {
    return this.tools.updateCut(userId, id, cutId, dto);
  }

  @Delete(':id/cuts/:cutId')
  deleteCut(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Param('cutId') cutId: string,
  ) {
    return this.tools.deleteCut(userId, id, cutId);
  }

  @Post(':id/cuts/:cutId/render')
  @RateLimit(RENDER_RATE_LIMIT)
  renderCut(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Param('cutId') cutId: string,
  ) {
    return this.rendering.renderCut(userId, id, cutId);
  }

  @Post(':id/cover/generate')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({ summary: 'Paint a cover with the image key and use it' })
  generateCover(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: GenerateCoverDto,
  ) {
    return this.tools.generateCover(userId, id, dto.prompt);
  }

  @Post(':id/publish/generate')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary: 'Write title, description, hashtags and chapters for one platform',
  })
  generatePublish(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: GeneratePublishDto,
  ) {
    return this.tools.generatePublish(userId, id, dto.platform);
  }
}

@ApiTags('brand-kits')
@Controller('brand-kits')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@RequiresModule('studio')
export class BrandKitsController {
  constructor(private readonly kits: BrandKitsService) {}

  @Get()
  list(@CurrentUser('sub') userId: number) {
    return this.kits.list(userId);
  }

  @Post()
  create(@CurrentUser('sub') userId: number, @Body() dto: BrandKitDto) {
    return this.kits.create(userId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: BrandKitDto,
  ) {
    return this.kits.update(userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
  ): Promise<void> {
    return this.kits.remove(userId, id);
  }
}
