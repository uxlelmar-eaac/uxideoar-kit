import OwnSourcesPanel from '@/modules/creative/components/OwnSourcesPanel';
import ScriptCitations from '@/modules/creative/components/ScriptCitations';
import SocialExportPanel from '@/modules/creative/components/SocialExportPanel';
import type { ResearchSource } from '../../lib/researchSource';
import type { StudioSectionId } from '../../lib/studioSections';
import ResearchArtifactPanel from '../ResearchArtifactPanel';
import LinkedResearchCard from './LinkedResearchCard';
import ResearchSourcePicker from './ResearchSourcePicker';
import ScenesSection from './ScenesSection';
import ScriptSection from './ScriptSection';
import SoundSection from './SoundSection';
import type { StudioSectionProps } from './studioSectionTypes';
import VideoSection from './VideoSection';

export type StudioSectionBodyProps = StudioSectionProps & {
  sectionId: StudioSectionId;
  researchSource: ResearchSource;
  onResearchSourceChange: (source: ResearchSource) => void;
  onOpenSection: (id: StudioSectionId) => void;
};

/** Center column: the one section the user has open. */
export default function StudioSectionBody({
  sectionId,
  researchSource,
  onResearchSourceChange,
  onOpenSection,
  ...props
}: StudioSectionBodyProps) {
  switch (sectionId) {
    case 'idea':
      return (
        <>
          {props.topicComposer}
          <LinkedResearchCard projectId={props.projectId} />
          <ResearchSourcePicker
            onChange={onResearchSourceChange}
            projectId={props.projectId}
            value={researchSource}
          />
          <OwnSourcesPanel projectId={props.projectId} />
          <ResearchArtifactPanel progress={props.progress} projectId={props.projectId} />
        </>
      );
    case 'script':
      return (
        <>
          <ScriptSection {...props} />
          <ScriptCitations projectId={props.projectId} scriptText={props.scriptText} />
        </>
      );
    case 'sound':
      return <SoundSection {...props} />;
    case 'scenes':
      return <ScenesSection {...props} />;
    case 'video':
      return (
        <>
          <VideoSection {...props} onOpenSection={onOpenSection} researchSource={researchSource} />
          <SocialExportPanel projectId={props.projectId} />
        </>
      );
  }
}
