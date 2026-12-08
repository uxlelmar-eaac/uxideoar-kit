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
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { RateLimit } from 'nestjs-rate-limiter';
import {
  STUDIO_AI_RATE_LIMIT,
  UPLOAD_RATE_LIMIT,
} from '../../../common/security/costly-rate-limits';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { StructuredAuditLogger } from '../../audit/infrastructure/structured-audit-logger.service';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import {
  VoiceLibraryService,
  type VoiceEngineView,
  type VoiceProfileView,
} from '../application/voice-library.service';
import { VoicePreviewWaiter } from '../application/voice-preview.waiter';
import { VoiceRecordingService } from '../application/voice-recording.service';
import type { AssetView } from '../../assets/application/asset.service';
import {
  CloneLocalVoiceDto,
  CreateVoicePresetDto,
  PreviewVoiceDto,
  UpdateVoiceProfileDto,
} from './voice-library.dto';

/** Under the ~30 s the web proxy waits; a slower clone answers 202 and is polled. */
const PREVIEW_WAIT_MS = 20_000;
const PREVIEW_RETRY_MS = 2_000;

interface PreviewPending {
  readonly status: 'pending';
  readonly ticket: string;
  readonly retryAfterMs: number;
}

@ApiTags('voices')
@Controller('voices/library')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@RequiresModule('assets')
export class VoiceLibraryController {
  constructor(
    private readonly library: VoiceLibraryService,
    private readonly audit: StructuredAuditLogger,
    private readonly previews: VoicePreviewWaiter,
    private readonly recordings: VoiceRecordingService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Voices saved in the user library' })
  list(@CurrentUser('sub') userId: number): Promise<VoiceProfileView[]> {
    return this.library.list(userId);
  }

  @Get('engine')
  @ApiOperation({
    summary: 'Whether the local cloning engine is installed and running',
  })
  engine(): Promise<VoiceEngineView> {
    return this.library.engineStatus();
  }

  @Post()
  @ApiOperation({
    summary: 'Save a catalog or library voice with pitch, speed and timbre',
  })
  create(
    @CurrentUser('sub') userId: number,
    @Body() dto: CreateVoicePresetDto,
  ): Promise<VoiceProfileView> {
    return this.library.createPreset(userId, dto);
  }

  @Post('recordings')
  @RateLimit(UPLOAD_RATE_LIMIT)
  @ApiOperation({
    summary:
      'Save a microphone recording (WebM, Ogg, MP4, WAV or MP3) as an MP3 of the library',
  })
  record(
    @CurrentUser('sub') userId: number,
    @Body() body: Buffer,
  ): Promise<AssetView> {
    return this.recordings.store(userId, body);
  }

  @Post('clone')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary: 'Clone a voice locally from an audio of the library',
  })
  async clone(
    @CurrentUser('sub') userId: number,
    @Body() dto: CloneLocalVoiceDto,
  ): Promise<VoiceProfileView> {
    const voice = await this.library.createClone(userId, dto);
    // Proof of who confirmed the speaker's permission, and when.
    this.audit.emit({
      level: 'INFO',
      action: 'voice.local_clone',
      result: 'SUCCESS',
      message: 'Voice cloned locally with confirmed speaker consent',
      actorUserId: userId,
      module: 'assets',
      context: {
        voiceProfileId: voice.id,
        name: voice.name,
        sampleAssetId: dto.assetId,
        consentConfirmed: true,
      },
    });
    return voice;
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Rename a voice or change its pitch, speed and timbre',
  })
  update(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVoiceProfileDto,
  ): Promise<VoiceProfileView> {
    return this.library.update(userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a voice of the library and its files' })
  async remove(
    @CurrentUser('sub') userId: number,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.library.remove(userId, id);
    this.audit.emit({
      level: 'INFO',
      action: 'voice.delete',
      result: 'SUCCESS',
      message: 'Library voice deleted',
      actorUserId: userId,
      module: 'assets',
      context: { voiceProfileId: id },
    });
  }

  @Post('preview')
  @HttpCode(200)
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary:
      'Read a test phrase with a voice and unsaved settings: MP3, or 202 with a ticket while a clone is still speaking',
  })
  async preview(
    @CurrentUser('sub') userId: number,
    @Body() dto: PreviewVoiceDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile | PreviewPending> {
    const ticket = this.previews.ticketFor(userId, dto);
    this.previews.start(userId, ticket, () =>
      this.library.preview(userId, dto),
    );
    return this.answer(userId, ticket, response);
  }

  @Get('preview/:ticket')
  @ApiOperation({
    summary: 'Ask again for a test phrase that was still being generated',
  })
  previewResult(
    @CurrentUser('sub') userId: number,
    @Param('ticket') ticket: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile | PreviewPending> {
    return this.answer(userId, ticket, response);
  }

  private async answer(
    userId: number,
    ticket: string,
    response: Response,
  ): Promise<StreamableFile | PreviewPending> {
    const bytes = await this.previews.wait(userId, ticket, PREVIEW_WAIT_MS);
    if (!bytes) {
      response.status(202);
      return { status: 'pending', ticket, retryAfterMs: PREVIEW_RETRY_MS };
    }
    return new StreamableFile(bytes, {
      type: 'audio/mpeg',
      length: bytes.length,
    });
  }
}
