import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { Observable } from 'rxjs';
import { SceneImagesDto, StoryboardDto } from './studio-storyboard.dto';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { StudioAgentService } from '../application/studio-agent.service';
import { StudioProjectService } from '../application/studio-project.service';
import { StudioProjectManagementService } from '../application/studio-project-management.service';
import { StudioStoryboardService } from '../application/studio-storyboard.service';
import { StudioUrlBatchService } from '../application/studio-url-batch.service';
import { UrlResearchService } from '../application/url-research.service';
import { RateLimit } from 'nestjs-rate-limiter';
import { STUDIO_AI_RATE_LIMIT } from '../../../common/security/costly-rate-limits';

class CreateProjectDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  styleId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  formatId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  brief?: string;
}

class UpdateProjectDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsIn(['ACTIVE', 'ARCHIVED'])
  status?: 'ACTIVE' | 'ARCHIVED';
}

class UpsertArtifactDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  readyKey!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  kind!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100_000)
  textContent?: string;

  @IsOptional()
  @IsString()
  storedPath?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  assetId?: number;

  @IsOptional()
  @IsString()
  renderJobId?: string;
}

class ChatDto {
  @IsString()
  @MinLength(1)
  @MaxLength(8000)
  content!: string;
}

class ResearchDto {
  @IsString()
  @MinLength(1)
  @MaxLength(8000)
  content!: string;
}

class UrlBatchDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  styleId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(8000)
  content!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  formatId?: string;
}

@ApiTags('studio')
@Controller('studio')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
export class StudioController {
  constructor(
    private readonly projects: StudioProjectService,
    private readonly agent: StudioAgentService,
    private readonly research: UrlResearchService,
    private readonly urlBatch: StudioUrlBatchService,
    private readonly storyboards: StudioStoryboardService,
    private readonly management: StudioProjectManagementService,
  ) {}

  /** Splits the script into scenes and paints the ones without a still. Saves `scenes.json`. */
  @Post('projects/:id/storyboard')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @RequiresModule('studio')
  @ApiOperation({ summary: 'Build the scene storyboard and generate scene images' })
  storyboard(
    @Param('id') id: string,
    @Body() dto: StoryboardDto,
    @CurrentUser('sub') userId: number,
  ) {
    return this.storyboards.build(userId, id, dto);
  }

  /** One to four image variants for a single scene, in the project's orientation. */
  @Post('projects/:id/scene-images')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @RequiresModule('studio')
  @ApiOperation({ summary: 'Generate image variants for one scene' })
  sceneImages(
    @Param('id') id: string,
    @Body() dto: SceneImagesDto,
    @CurrentUser('sub') userId: number,
  ) {
    return this.storyboards.sceneImages(userId, id, dto);
  }

  @Post('projects')
  @RequiresModule('studio')
  @ApiOperation({ summary: 'Create a studio project for a style card' })
  create(
    @Body() dto: CreateProjectDto,
    @CurrentUser('sub') userId: number,
  ) {
    return this.projects.create(userId, dto);
  }

  /** One project + agent kick per URL (mín. 2 enlaces). */
  @Post('projects/batch-urls')
  @RequiresModule('studio')
  @ApiOperation({ summary: 'Create one studio project per URL and start agent' })
  batchUrls(
    @Body() dto: UrlBatchDto,
    @CurrentUser('sub') userId: number,
  ) {
    return this.urlBatch.createAndKick({
      ownerId: userId,
      styleId: dto.styleId,
      formatId: dto.formatId,
      content: dto.content,
    });
  }

  @Get('projects')
  @RequiresModule('studio')
  @ApiOperation({ summary: 'List studio projects (archived=true lists only the archived ones)' })
  list(@CurrentUser('sub') userId: number, @Query('archived') archived?: string) {
    return this.projects.list(userId, { archived: archived === 'true' });
  }

  @Patch('projects/:id')
  @RequiresModule('studio')
  @ApiOperation({ summary: 'Rename, archive or restore a studio project' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProjectDto,
    @CurrentUser('sub') userId: number,
  ) {
    return this.management.update(userId, id, dto);
  }

  @Delete('projects/:id')
  @RequiresModule('studio')
  @ApiOperation({ summary: 'Delete a studio project; its workshop items stay' })
  remove(@Param('id') id: string, @CurrentUser('sub') userId: number) {
    return this.management.remove(userId, id);
  }

  @Get('projects/:id')
  @RequiresModule('studio')
  getOne(
    @Param('id') id: string,
    @CurrentUser('sub') userId: number,
  ) {
    return this.projects.get(userId, id);
  }

  @Get('projects/:id/stages')
  @RequiresModule('studio')
  stages(
    @Param('id') id: string,
    @CurrentUser('sub') userId: number,
  ) {
    return this.projects.stages(userId, id);
  }

  /**
   * Live stage checklist for a studio project. Closes when every stage is done
   * and no linked render job is still queued or running.
   */
  @Sse('projects/:id/stages/events')
  @RequiresModule('studio')
  @ApiOperation({ summary: 'SSE: studio stage progress' })
  async stageEvents(
    @Param('id') id: string,
    @CurrentUser('sub') userId: number,
  ): Promise<Observable<{ data: unknown }>> {
    await this.projects.stages(userId, id);

    return new Observable<{ data: unknown }>((subscriber) => {
      let timer: NodeJS.Timeout | null = null;
      const tick = async (): Promise<void> => {
        try {
          const progress = await this.projects.stages(userId, id);
          subscriber.next({ data: progress });
          if (progress.finished && !progress.hasActiveJob) {
            if (timer) clearInterval(timer);
            subscriber.complete();
          }
        } catch (error) {
          if (timer) clearInterval(timer);
          subscriber.error(error);
        }
      };
      void tick();
      timer = setInterval(() => void tick(), 1_000);
      return () => {
        if (timer) clearInterval(timer);
      };
    });
  }

  /** @deprecated Prefer `/stages` (R-22 English routes). */
  @Get('projects/:id/etapas')
  @RequiresModule('studio')
  etapasAlias(
    @Param('id') id: string,
    @CurrentUser('sub') userId: number,
  ) {
    return this.projects.stages(userId, id);
  }

  @Post('projects/:id/artifacts')
  @RequiresModule('studio')
  artifact(
    @Param('id') id: string,
    @Body() dto: UpsertArtifactDto,
    @CurrentUser('sub') userId: number,
  ) {
    return this.projects.upsertArtifact(userId, id, dto);
  }

  @Get('projects/:id/artifacts/:readyKey')
  @RequiresModule('studio')
  @ApiOperation({ summary: 'Read a project artifact text by readyKey' })
  async getArtifact(
    @Param('id') id: string,
    @Param('readyKey') readyKey: string,
    @CurrentUser('sub') userId: number,
    @Query('optional') optional?: string,
  ) {
    const textContent = await this.projects.getArtifactText(
      userId,
      id,
      readyKey,
    );
    // Probes for a stage that may not exist yet get a null instead of a 404.
    if (textContent === null && optional === '1') {
      return { readyKey, textContent: null };
    }
    if (textContent === null) {
      throw new NotFoundException('Artifact not found.');
    }
    return { readyKey, textContent };
  }

  @Post('projects/:id/research')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @RequiresModule('studio')
  @ApiOperation({
    summary: 'Fetch URL sources / topic material into research or brief',
  })
  runResearch(
    @Param('id') id: string,
    @Body() dto: ResearchDto,
    @CurrentUser('sub') userId: number,
  ) {
    return this.research.researchProject(userId, id, dto.content);
  }

  @Get('projects/:id/messages')
  @RequiresModule('studio')
  messages(
    @Param('id') id: string,
    @CurrentUser('sub') userId: number,
  ) {
    return this.agent.listMessages(userId, id);
  }

  @Post('projects/:id/chat')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @RequiresModule('studio')
  @ApiOperation({ summary: 'Send a message to the studio agent' })
  chat(
    @Param('id') id: string,
    @Body() dto: ChatDto,
    @CurrentUser('sub') userId: number,
  ) {
    return this.agent.chat(userId, id, dto.content);
  }
}
