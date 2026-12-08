import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { ScriptDraftService } from '../../render/application/script-draft.service';
import { parseStoredScenes } from '../../render/domain/stored-scenes';
import { creativeContext, guidanceLines } from '../domain/creative-guidance';
import {
  buildSceneRewritePrompt,
  cleanSceneReply,
} from '../domain/scene-rewrite';
import { findVideoTemplate } from '../domain/video-templates';

/**
 * Fine edit: a new text for one scene. Nothing is saved here; the scene editor
 * puts it in place and its autosave writes `scenes.json`, so the next render
 * only redoes what changed.
 */
@Injectable()
export class SceneRewriteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scripts: ScriptDraftService,
  ) {}

  async rewrite(
    userId: number,
    projectId: string,
    index: number,
    instruction?: string,
  ) {
    const project = await this.prisma.studioProject.findFirst({
      where: { id: projectId, ownerId: userId },
      include: { owner: { select: { vertical: true } } },
    });
    if (!project) throw new NotFoundException('Proyecto no encontrado.');
    const artifact = await this.prisma.projectArtifact.findFirst({
      where: { projectId, readyKey: 'scenes.json' },
    });
    const scenes =
      parseStoredScenes(artifact?.textContent)?.map(scene => scene.text) ?? [];
    if (index >= scenes.length)
      throw new BadRequestException('Esa escena no existe.');
    const guidance = guidanceLines(
      creativeContext({
        verticalId: project.vertical ?? project.owner.vertical,
        template: findVideoTemplate(project.templateId),
      }),
    );
    const prompt = buildSceneRewritePrompt({
      topic: project.brief?.trim() || project.title,
      scenes,
      index,
      instruction,
      guidance,
    });
    const { text } = await this.scripts.complete(prompt, { id: userId });
    const cleaned = cleanSceneReply(text);
    if (!cleaned)
      throw new BadGatewayException(
        'El modelo no devolvió texto para la escena.',
      );
    return { index, text: cleaned };
  }
}
