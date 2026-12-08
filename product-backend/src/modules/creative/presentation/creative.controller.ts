import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RateLimit } from 'nestjs-rate-limiter';
import { STUDIO_AI_RATE_LIMIT } from '../../../common/security/costly-rate-limits';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { CreativeProfileService } from '../application/creative-profile.service';
import { PresentersService } from '../application/presenters.service';
import { SceneRewriteService } from '../application/scene-rewrite.service';
import {
  CreativeProfileDto,
  PresenterDto,
  ProjectCreativeDto,
  RewriteSceneDto,
} from './creative.dto';

@ApiTags('creative')
@Controller('creative')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@RequiresModule('studio')
export class CreativeController {
  constructor(
    private readonly creative: CreativeProfileService,
    private readonly rewrite: SceneRewriteService,
  ) {}

  @Get('catalog')
  @ApiOperation({ summary: 'Verticals and per-format templates' })
  catalog() {
    return this.creative.catalog();
  }

  @Get('profile')
  profile(@CurrentUser('sub') userId: number) {
    return this.creative.profile(userId);
  }

  @Put('profile')
  @ApiOperation({ summary: 'Set the niche that drives script defaults' })
  setProfile(
    @CurrentUser('sub') userId: number,
    @Body() dto: CreativeProfileDto,
  ) {
    return this.creative.setProfile(userId, dto.vertical);
  }

  @Get('projects/:id')
  project(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.creative.project(userId, id);
  }

  @Patch('projects/:id')
  @ApiOperation({ summary: 'Niche, template and presenter of one project' })
  setProject(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: ProjectCreativeDto,
  ) {
    return this.creative.setProject(userId, id, dto);
  }

  @Post('projects/:id/sources-research')
  @ApiOperation({
    summary:
      'The research that holds the project own sources (created on first use)',
  })
  sourcesResearch(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.creative.sourcesResearch(userId, id);
  }

  @Post('projects/:id/scenes/rewrite')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary: 'Rewrite the text of one scene, keeping the others',
  })
  rewriteScene(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: RewriteSceneDto,
  ) {
    return this.rewrite.rewrite(userId, id, dto.index, dto.instruction);
  }
}

@ApiTags('creative')
@Controller('presenters')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@RequiresModule('studio')
export class PresentersController {
  constructor(private readonly presenters: PresentersService) {}

  @Get()
  list(@CurrentUser('sub') userId: number) {
    return this.presenters.list(userId);
  }

  /** Declared before `:id`. */
  @Get('capabilities')
  @ApiOperation({ summary: 'Whether the GPU talking head is available' })
  capabilities() {
    return this.presenters.capabilities();
  }

  @Post()
  create(@CurrentUser('sub') userId: number, @Body() dto: PresenterDto) {
    return this.presenters.create(userId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: PresenterDto,
  ) {
    return this.presenters.update(userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
  ): Promise<void> {
    return this.presenters.remove(userId, id);
  }
}
