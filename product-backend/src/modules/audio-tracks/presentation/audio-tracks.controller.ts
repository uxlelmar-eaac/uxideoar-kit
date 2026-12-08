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
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { RateLimit } from 'nestjs-rate-limiter';
import { STUDIO_AI_RATE_LIMIT } from '../../../common/security/costly-rate-limits';
import { ModuleAccessGuard } from '../../access/presentation/module-access.guard';
import { RequiresModule } from '../../access/presentation/requires-module.decorator';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { AudioGeneratorService } from '../application/audio-generator.service';
import {
  AudioRunTickets,
  type RunPending,
} from '../application/audio-run-tickets';
import { AudioSoundService } from '../application/audio-sound.service';
import { AudioTracksService } from '../application/audio-tracks.service';
import { AudioVersionsService } from '../application/audio-versions.service';
import { captionsToSrt } from '../domain/captions';
import {
  AudioCueDto,
  CreateAudioTrackDto,
  LinkAudioTrackProjectDto,
  SaveAudioVersionDto,
  UpdateAudioTrackDto,
} from './audio-tracks.dto';

/** Under the ~30 s the web proxy waits; a longer run answers 202 and is polled. */
const RUN_WAIT_MS = 20_000;
const RUN_RETRY_MS = 2_000;

/** Voice and music workshop: tracks narrated block by block from a script, with music, effects and a mix. */
@ApiTags('audio-tracks')
@Controller('audio-tracks')
@UseGuards(JwtAuthGuard, ModuleAccessGuard)
@RequiresModule('studio')
export class AudioTracksController {
  constructor(
    private readonly tracks: AudioTracksService,
    private readonly generator: AudioGeneratorService,
    private readonly sound: AudioSoundService,
    private readonly versions: AudioVersionsService,
    private readonly runs: AudioRunTickets,
  ) {}

  @Get()
  list(@CurrentUser('sub') userId: number) {
    return this.tracks.list(userId);
  }

  @Post()
  @ApiOperation({
    summary:
      'Start a track, from a script or for a project (it takes the project script)',
  })
  create(@CurrentUser('sub') userId: number, @Body() dto: CreateAudioTrackDto) {
    return this.tracks.create(userId, dto);
  }

  @Get(':id')
  getOne(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.tracks.get(userId, id);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Edit title, engine, voice, voice settings, mix, music plan, music or block texts',
  })
  update(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: UpdateAudioTrackDto,
  ) {
    return this.tracks.update(userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
  ): Promise<void> {
    return this.tracks.remove(userId, id);
  }

  @Post(':id/sync-script')
  @ApiOperation({ summary: 'Bring the script edits into the track blocks' })
  syncScript(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.tracks.syncScript(userId, id);
  }

  @Post(':id/link')
  @ApiOperation({
    summary: 'Use this track as the voice and background of a project',
  })
  link(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: LinkAudioTrackProjectDto,
  ) {
    return this.tracks.linkProject(userId, id, dto.projectId);
  }

  @Post(':id/blocks/:blockId/takes')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary:
      'Record a new take of one block; it becomes the chosen one (202 with a ticket while it is still narrating)',
  })
  generateTake(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Param('blockId') blockId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const ticket = this.runs.start(userId, `take:${id}:${blockId}`, () =>
      this.generator.generateTake(userId, id, blockId),
    );
    return this.answer(userId, ticket, response);
  }

  @Post(':id/takes/:takeId/choose')
  chooseTake(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Param('takeId') takeId: string,
  ) {
    return this.generator.chooseTake(userId, id, takeId);
  }

  @Delete(':id/takes/:takeId')
  deleteTake(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Param('takeId') takeId: string,
  ) {
    return this.generator.deleteTake(userId, id, takeId);
  }

  @Post(':id/generate')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary:
      'Narrate every block without an up-to-date take, then mix (202 with a ticket while it runs)',
  })
  generateAll(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const ticket = this.runs.start(userId, `all:${id}`, () =>
      this.generator.generateAll(userId, id),
    );
    return this.answer(userId, ticket, response);
  }

  @Get(':id/runs/:ticket')
  @ApiOperation({
    summary: 'Ask again for a take or a full generation that was still running',
  })
  run(
    @CurrentUser('sub') userId: number,
    @Param('ticket', ParseUUIDPipe) ticket: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.answer(userId, ticket, response);
  }

  /** The track once the run ends within the wait, or 202 with the ticket to ask again. */
  private async answer(
    userId: number,
    ticket: string,
    response: Response,
  ): Promise<unknown> {
    const outcome = await this.runs.wait(
      userId,
      ticket,
      RUN_WAIT_MS,
      RUN_RETRY_MS,
    );
    if (outcome.done) return outcome.result;
    response.status(202);
    return outcome.pending satisfies RunPending;
  }

  @Post(':id/mix')
  @ApiOperation({
    summary:
      'Mix the chosen takes, music and effects into voice and background stems',
  })
  mix(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.generator.mixOnly(userId, id);
  }

  @Post(':id/music/propose')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary: 'Ask the model for a music plan that follows the blocks',
  })
  proposeMusic(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.sound.proposeMusic(userId, id);
  }

  @Post(':id/music/compose')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({
    summary:
      'Compose the music plan with ElevenLabs and use it as the track music',
  })
  composeMusic(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.sound.composeMusic(userId, id);
  }

  @Post(':id/effects/suggest')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  @ApiOperation({ summary: 'Ask the model where sound effects would help' })
  suggestEffects(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.sound.suggestEffects(userId, id);
  }

  @Post(':id/effects')
  addEffect(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: AudioCueDto,
  ) {
    return this.sound.addCue(userId, id, dto);
  }

  @Patch(':id/effects/:cueId')
  updateEffect(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Param('cueId') cueId: string,
    @Body() dto: AudioCueDto,
  ) {
    return this.sound.updateCue(userId, id, cueId, dto);
  }

  @Delete(':id/effects/:cueId')
  deleteEffect(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Param('cueId') cueId: string,
  ) {
    return this.sound.deleteCue(userId, id, cueId);
  }

  @Post(':id/effects/:cueId/generate')
  @RateLimit(STUDIO_AI_RATE_LIMIT)
  generateEffect(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Param('cueId') cueId: string,
  ) {
    return this.sound.generateCue(userId, id, cueId);
  }

  @Get(':id/captions')
  @ApiOperation({ summary: 'The track word timings as SubRip subtitles' })
  async captions(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    const track = await this.tracks.get(userId, id);
    return { srt: captionsToSrt(track.captions) };
  }

  @Get(':id/versions')
  listVersions(@CurrentUser('sub') userId: number, @Param('id') id: string) {
    return this.versions.list(userId, id);
  }

  @Post(':id/versions')
  saveVersion(
    @CurrentUser('sub') userId: number,
    @Param('id') id: string,
    @Body() dto: SaveAudioVersionDto,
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
