import { Module } from '@nestjs/common';
import { SubtitleResolver } from './application/subtitle-resolver.service';
import { SubtitleLinkRepository } from './infrastructure/subtitle-link.repository';

/** What render and videos need to resolve a render's subtitles; no controllers, no render imports. */
@Module({
  providers: [SubtitleLinkRepository, SubtitleResolver],
  exports: [SubtitleLinkRepository, SubtitleResolver],
})
export class SubtitlesCoreModule {}
