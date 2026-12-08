import type { Task } from '../payload.ts';
import type { Template } from '../render.ts';
import { avatar2dTemplate } from './avatar-2d.ts';
import { cartoonTemplate } from './cartoon.ts';
import { diagramTemplate } from './diagram.ts';
import { motionGraphicsTemplate } from './motion-graphics.ts';
import { whiteboardTemplate } from './whiteboard.ts';

export const TEMPLATES: Readonly<Record<Task, Template>> = {
  'motion-graphics': motionGraphicsTemplate,
  whiteboard: whiteboardTemplate,
  cartoon: cartoonTemplate,
  diagram: diagramTemplate,
  'avatar-2d': avatar2dTemplate,
};
