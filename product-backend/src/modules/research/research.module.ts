import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { RenderModule } from '../render/render.module';
import { StudioModule } from '../studio/studio.module';
import { ResearchRecovery } from './application/research-recovery';
import { ResearchSearchService } from './application/research-search.service';
import { ResearchSourcesService } from './application/research-sources.service';
import { ResearchSynthesisService } from './application/research-synthesis.service';
import { ResearchService } from './application/research.service';
import { ResearchController } from './presentation/research.controller';

@Module({
  imports: [AiModule, RenderModule, StudioModule],
  controllers: [ResearchController],
  providers: [
    ResearchRecovery,
    ResearchService,
    ResearchSourcesService,
    ResearchSearchService,
    ResearchSynthesisService,
  ],
  exports: [ResearchService],
})
export class ResearchModule {}
