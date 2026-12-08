import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { RenderModule } from '../render/render.module';
import { StylesModule } from '../styles/styles.module';
import { StudioAgentService } from './application/studio-agent.service';
import { StudioProjectManagementService } from './application/studio-project-management.service';
import { StudioProjectService } from './application/studio-project.service';
import { StudioStoryboardService } from './application/studio-storyboard.service';
import { StudioUrlBatchService } from './application/studio-url-batch.service';
import { UrlResearchService } from './application/url-research.service';
import { StudioController } from './presentation/studio.controller';

@Module({
  imports: [StylesModule, RenderModule, AiModule],
  controllers: [StudioController],
  providers: [
    StudioProjectService,
    StudioAgentService,
    UrlResearchService,
    StudioUrlBatchService,
    StudioStoryboardService,
    StudioProjectManagementService,
  ],
  exports: [StudioProjectService, StudioAgentService, UrlResearchService],
})
export class StudioModule {}
