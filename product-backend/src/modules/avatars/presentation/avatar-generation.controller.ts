import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Sse,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { AvatarGenerationService } from '../application/avatar-generation.service';
import { AvatarReviewService } from '../application/avatar-review.service';
import { AvatarSourcesService } from '../application/avatar-sources.service';
import { AvatarsService } from '../application/avatars.service';
import { AvatarsMigrationInterceptor } from './avatars-migration.interceptor';
import {
  AddShotDto,
  AnchorDto,
  CandidatesDto,
  EnhanceDescriptionDto,
  RegenerateDto,
  SetPlanDto,
} from './avatar-generation.dto';

const EVENTS_TICK_MS = 1_500;

const rawBody = (request: Request): Buffer =>
  Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);

/** Generating and reviewing an avatar's shots (PLAN-AVATARS phase 2). */
@ApiTags('avatars')
@Controller('avatars')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@UseInterceptors(AvatarsMigrationInterceptor)
@RequiresModule('studio')
export class AvatarGenerationController {
  constructor(
    private readonly avatars: AvatarsService,
    private readonly generation: AvatarGenerationService,
    private readonly review: AvatarReviewService,
    private readonly sources: AvatarSourcesService,
  ) {}

  @Post('enhance-description')
  @ApiOperation({
    summary: '«Mejorar con IA»: a richer description from the script model',
  })
  enhance(
    @CurrentUser('sub') userId: number,
    @Body() dto: EnhanceDescriptionDto,
  ) {
    return this.sources.enhanceDescription(userId, dto.kind, dto.description);
  }

  /** Declared before `:id` routes of the gallery controller. */
  @Get('estimate')
  @ApiOperation({
    summary: 'Cost of ?count images for the user before creating an avatar',
  })
  estimateNew(
    @CurrentUser('sub') userId: number,
    @Query('count') count?: string,
  ) {
    return this.review.estimateFor(userId, Number(count ?? 0) || 0);
  }

  @Get(':id/estimate')
  @ApiOperation({
    summary: 'Cost of generating ?count images with the cheapest route',
  })
  estimate(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('count') count?: string,
  ) {
    return this.review.estimate(userId, id, Number(count ?? 0) || 0);
  }

  @Post(':id/photos')
  @ApiOperation({
    summary: 'Add a source photo (raw image body, ?consent=true)',
  })
  addPhoto(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('consent') consent: string | undefined,
    @Req() request: Request,
  ) {
    return this.sources.addPhoto(userId, id, rawBody(request), consent);
  }

  @Delete(':id/photos/:index')
  removePhoto(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('index', ParseIntPipe) index: number,
  ) {
    return this.sources.removePhoto(userId, id, index);
  }

  @Put(':id/style-reference')
  @ApiOperation({
    summary:
      'Set the style reference image (raw body); its style is described by vision',
  })
  setStyle(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: Request,
  ) {
    return this.sources.setStyleReference(userId, id, rawBody(request));
  }

  @Delete(':id/style-reference')
  clearStyle(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sources.setStyleReference(userId, id, null);
  }

  @Post(':id/candidates')
  @ApiOperation({
    summary: 'Queue four anchor candidates (or the photos themselves)',
  })
  candidates(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CandidatesDto,
  ) {
    return this.generation.requestCandidates(
      userId,
      id,
      dto.fromPhotos === true,
    );
  }

  @Post(':id/anchor')
  anchor(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnchorDto,
  ) {
    return this.generation.chooseAnchor(userId, id, dto.shotId);
  }

  @Post(':id/set')
  @ApiOperation({ summary: 'Queue the set template shots that are missing' })
  planSet(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetPlanDto,
  ) {
    return this.generation.planSet(userId, id, dto);
  }

  @Post(':id/shots')
  @ApiOperation({
    summary: 'Queue one more shot: a catalog slot or a free direction',
  })
  addShot(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddShotDto,
  ) {
    return this.generation.addShot(userId, id, dto);
  }

  @Post(':id/shots/:shotId/regenerate')
  regenerate(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('shotId', ParseUUIDPipe) shotId: string,
    @Body() dto: RegenerateDto,
  ) {
    return this.review.regenerate(userId, id, shotId, dto.note);
  }

  @Post(':id/shots/:shotId/approve')
  approve(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('shotId', ParseUUIDPipe) shotId: string,
  ) {
    return this.review.approve(userId, id, shotId);
  }

  @Post(':id/shots/:shotId/reject')
  reject(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('shotId', ParseUUIDPipe) shotId: string,
  ) {
    return this.review.reject(userId, id, shotId);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel the shots still waiting in the queue' })
  cancel(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.review.cancel(userId, id);
  }

  /** Live avatar view while shots are generating; closes when nothing is left in the queue (AV-2.6). */
  @Sse(':id/events')
  async events(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Observable<{ data: unknown }>> {
    await this.avatars.require(userId, id);
    return new Observable<{ data: unknown }>(subscriber => {
      let timer: NodeJS.Timeout | null = null;
      const stop = () => {
        if (timer) clearInterval(timer);
        timer = null;
      };
      const tick = async (): Promise<void> => {
        try {
          const view = await this.avatars.get(userId, id);
          subscriber.next({ data: view });
          if (view.status !== 'generating') {
            stop();
            subscriber.complete();
          }
        } catch (error) {
          stop();
          subscriber.error(error);
        }
      };
      void tick();
      timer = setInterval(() => void tick(), EVENTS_TICK_MS);
      return stop;
    });
  }
}
