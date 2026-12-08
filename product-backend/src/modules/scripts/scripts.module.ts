import { Module } from '@nestjs/common';
import { RenderModule } from '../render/render.module';
import { ResearchModule } from '../research/research.module';
import { StudioModule } from '../studio/studio.module';
import { StylesModule } from '../styles/styles.module';
import { ScriptDrafterService } from './application/script-drafter.service';
import { ScriptLinksService } from './application/script-links.service';
import { ScriptVersionsService } from './application/script-versions.service';
import { ScriptWriterService } from './application/script-writer.service';
import { ScriptsService } from './application/scripts.service';
import { ScriptsController } from './presentation/scripts.controller';

@Module({
  imports: [RenderModule, ResearchModule, StudioModule, StylesModule],
  controllers: [ScriptsController],
  providers: [
    ScriptsService,
    ScriptWriterService,
    ScriptDrafterService,
    ScriptVersionsService,
    ScriptLinksService,
  ],
  exports: [ScriptsService, ScriptLinksService],
})
export class ScriptsModule {}
