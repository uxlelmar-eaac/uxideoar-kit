import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Res,
  StreamableFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import type { RenderActor } from '../../render/application/render-job.service';
import { AvatarOverlayService } from '../application/avatar-overlay.service';
import { ApplyOverlayDto } from './avatar-overlay.dto';
import { AvatarsMigrationInterceptor } from './avatars-migration.interceptor';

interface SessionUser {
  readonly sub: number;
  readonly role: string;
}

const actorOf = (user?: SessionUser): RenderActor => ({
  id: user?.sub ?? 0,
  role: user?.role ?? '',
});

/** The avatar layer over a finished video (PLAN-AVATARS phase 4). */
@ApiTags('avatars')
@Controller('render-jobs')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@UseInterceptors(AvatarsMigrationInterceptor)
@RequiresModule('studio')
export class AvatarOverlayController {
  constructor(private readonly overlays: AvatarOverlayService) {}

  @Get(':id/avatar-overlay')
  @ApiOperation({ summary: 'The avatar layer of the video, or null' })
  get(@Param('id') id: string, @CurrentUser() user: SessionUser) {
    return this.overlays.get(id, actorOf(user));
  }

  @Get(':id/avatar-overlay/track')
  @ApiOperation({ summary: 'Mouth track and waveform of the narration' })
  track(@Param('id') id: string, @CurrentUser() user: SessionUser) {
    return this.overlays.track(id, actorOf(user));
  }

  @Post(':id/avatar-overlay')
  @ApiOperation({
    summary: 'Apply or change the layer (composes in the background)',
  })
  apply(
    @Param('id') id: string,
    @Body() dto: ApplyOverlayDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.overlays.apply(id, actorOf(user), dto);
  }

  @Delete(':id/avatar-overlay')
  @ApiOperation({
    summary: 'Remove the layer: the original is the video again',
  })
  remove(@Param('id') id: string, @CurrentUser() user: SessionUser) {
    return this.overlays.remove(id, actorOf(user));
  }

  @Get(':id/avatar-overlay/original')
  @ApiOperation({ summary: 'Download the video without the avatar layer' })
  async original(
    @Param('id') id: string,
    @Res({ passthrough: true }) response: Response,
    @CurrentUser() user: SessionUser,
  ): Promise<StreamableFile> {
    const path = await this.overlays.originalPath(id, actorOf(user));
    const { size } = await stat(path);
    response.set({
      'Content-Type': 'video/mp4',
      'Content-Length': String(size),
      'Content-Disposition': 'attachment; filename="video-sin-avatar.mp4"',
    });
    return new StreamableFile(createReadStream(path));
  }
}
