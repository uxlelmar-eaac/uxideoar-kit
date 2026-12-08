import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { createReadStream } from 'node:fs';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { AvatarsService } from '../application/avatars.service';
import { AvatarsMigrationInterceptor } from './avatars-migration.interceptor';
import { avatarCatalog } from '../domain/avatar-catalog.view';
import { AvatarDto } from './avatars.dto';

@ApiTags('avatars')
@Controller('avatars')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@UseInterceptors(AvatarsMigrationInterceptor)
@RequiresModule('studio')
export class AvatarsController {
  constructor(private readonly avatars: AvatarsService) {}

  @Get()
  @ApiOperation({
    summary: 'The avatar gallery (active, or archived with ?archived=true)',
  })
  list(
    @CurrentUser('sub') userId: number,
    @Query('archived') archived?: string,
  ) {
    return this.avatars.list(userId, archived === 'true');
  }

  /** Declared before `:id`. */
  @Get('catalog')
  @ApiOperation({
    summary:
      'Kinds, framings, style presets, set templates and the shot catalog',
  })
  catalog() {
    return avatarCatalog();
  }

  @Get(':id')
  get(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.avatars.get(userId, id);
  }

  @Post()
  create(@CurrentUser('sub') userId: number, @Body() dto: AvatarDto) {
    return this.avatars.create(userId, dto);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Rename, edit, pin to a project, file or archive one avatar',
  })
  update(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AvatarDto,
  ) {
    return this.avatars.update(userId, id, dto);
  }

  @Post(':id/duplicate')
  duplicate(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.avatars.duplicate(userId, id);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete the avatar and its shots folder' })
  remove(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.avatars.remove(userId, id);
  }

  @Get(':id/shots/:shotId/image')
  @ApiOperation({ summary: 'One shot as a transparent PNG' })
  async shotImage(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('shotId', ParseUUIDPipe) shotId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const path = await this.avatars.shotImagePath(userId, id, shotId);
    response.set({
      'Content-Type': 'image/png',
      'Cache-Control': 'private, max-age=86400',
    });
    return new StreamableFile(createReadStream(path));
  }
}
