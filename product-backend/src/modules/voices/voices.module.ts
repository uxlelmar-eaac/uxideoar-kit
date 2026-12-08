import { Module } from '@nestjs/common';
import { AssetsModule } from '../assets/assets.module';
import { AuditModule } from '../audit/audit.module';
import { RenderModule } from '../render/render.module';
import { VoiceLibraryService } from './application/voice-library.service';
import { VoicePreviewWaiter } from './application/voice-preview.waiter';
import { VoiceRecordingService } from './application/voice-recording.service';
import { VoiceLibraryController } from './presentation/voice-library.controller';

/** Voice library: catalog presets and local clones, read through the render voice engine. */
@Module({
  imports: [AssetsModule, AuditModule, RenderModule],
  controllers: [VoiceLibraryController],
  providers: [VoiceLibraryService, VoicePreviewWaiter, VoiceRecordingService],
})
export class VoicesModule {}
