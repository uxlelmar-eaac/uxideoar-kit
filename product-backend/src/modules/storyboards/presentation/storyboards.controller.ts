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
import { SceneImagesDto } from '../../studio/presentation/studio-storyboard.dto';
import { StoryboardImagesService } from '../application/storyboard-images.service';
import { StoryboardVersionsService } from '../application/storyboard-versions.service';
import { StoryboardVideoService } from '../application/storyboard-video.service';
import { StoryboardsService } from '../application/storyboards.service';
import {
  CreateStoryboardDto,
  IllustrateStoryboardDto,
  LinkStoryboardProjectDto,
  SaveStoryboardVersionDto,
  UpdateStoryboardDto,
} from './storyboards.dto';

/** Scenes workshop: storyboards split from a script, illustrated scene by scene and used by videos. */
@ApiTags('storyboards')
@Controller('storyboards')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@RequiresModule('studio')
export class StoryboardsController {
  constructor(
    private readonly storyboards: StoryboardsService,
    private readonly images: StoryboardImagesService,
    private readonly versions: StoryboardVersionsService,
    private readonly video: StoryboardVideoService,
  ) {}

  @Get()
  list(@CurrentUser('sub') userId: number) {
    return this.storyboards.list(userId);
  }

  @Post()
  @ApiOperation({
    summary:
      'Start a storyboard from a script, an audio track or a project (it keeps its scenes)',
  })
  create(@CurrentUser('sub') userId: number, @Body() dto: CreateStoryboardDto) {
    return this.storyboards.create(userId, dto);
  }

  @Get(':id')
  getOne(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.storyboards.get(userId, id);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Edit title, format, visual style, look, narration track or scenes',
  })
  update(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: UpdateStoryboardDto,
  ) {
    return this.storyboards.update(userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
  ): Promise<void> {
    return this.storyboards.remove(userId, id);
  }

  @Post(':id/sync-script')
  @ApiOperation({
    summary:
      'Bring the script text in; scenes keep their images and settings by position',
  })
  async syncScript(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
  ) {
    await this.storyboards.requireOwned(userId, id);
    await this.versions.snapshot(id, {
      origin: 'sync',
      label: 'Antes de traer el guion',
    });
    await this.storyboards.syncScript(userId, id);
    return this.storyboards.get(userId, id);
  }

  @Post(':id/link')
  @ApiOperation({ summary: 'Use this storyboard as the scenes of a project' })
  link(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: LinkStoryboardProjectDto,
  ) {
    return this.storyboards.linkProject(userId, id, dto.projectId);
  }

  @Post(':id/video')
  @ApiOperation({
    summary:
      'Create a video whose project takes this storyboard, its script and its track',
  })
  createVideo(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
  ) {
    return this.video.createVideo(userId, id);
  }

  @Post(':id/illustrate')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary: 'Paint the scenes without an image (missing) or every scene (all)',
  })
  illustrate(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: IllustrateStoryboardDto,
  ) {
    return this.images.illustrate(userId, id, dto.mode ?? 'missing');
  }

  @Post(':id/scene-images')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary: 'One to four image variants for a scene; the editor picks one',
  })
  sceneImages(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: SceneImagesDto,
  ) {
    return this.images.sceneImages(userId, id, dto);
  }

  @Get(':id/versions')
  listVersions(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.versions.list(userId, id);
  }

  @Post(':id/versions')
  saveVersion(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: SaveStoryboardVersionDto,
  ) {
    return this.versions.save(userId, id, dto.label);
  }

  @Post(':id/versions/:versionId/restore')
  restoreVersion(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Param('versionId') versionId: string,
  ) {
    return this.versions.restore(userId, id, versionId);
  }
}
