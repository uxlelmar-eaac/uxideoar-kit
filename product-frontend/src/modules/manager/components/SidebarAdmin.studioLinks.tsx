import React from 'react';
import {
  HiChatBubbleBottomCenterText,
  HiDocumentText,
  HiFaceSmile,
  HiMagnifyingGlass,
  HiMusicalNote,
  HiOutlineVideoCamera,
  HiRectangleGroup,
  HiSwatch,
  HiUserCircle,
} from 'react-icons/hi2';
import { getStudioLibraryRoute } from '@/modules/studio/lib/studioLibrary';
import type { StudioSectionId } from '@/modules/studio/lib/studioSections';
import type { NavigationLink } from './SidebarAdmin.types';

interface StudioStep {
  readonly label: string;
  readonly href: string;
  readonly icon: React.ReactElement;
  readonly description: string;
  readonly isOptional: boolean;
}

const OPTIONAL_STEP_SUFFIX = ' (opcional)';

const librarySection = (
  sectionId: StudioSectionId,
  icon: React.ReactElement,
  description: string,
  isOptional: boolean,
): StudioStep => {
  const route = getStudioLibraryRoute(sectionId);
  return { label: route.label, href: route.href, icon, description, isOptional };
};

/**
 * Production order chosen by the user: brand first, the finished video last.
 * Each tool stays independent; the video only picks what it takes from the others.
 */
const STUDIO_STEPS: readonly StudioStep[] = [
  {
    label: 'Kit de marca',
    href: '/app/marca',
    icon: <HiSwatch size={20} />,
    description: 'Logo, colores, fuente y voz por defecto',
    isOptional: true,
  },
  librarySection('idea', <HiMagnifyingGlass size={20} />, 'Investigaciones y briefs', false),
  librarySection('script', <HiDocumentText size={20} />, 'Guiones de tus proyectos', false),
  librarySection('sound', <HiMusicalNote size={20} />, 'Narraciones y música', true),
  librarySection('scenes', <HiRectangleGroup size={20} />, 'Escenas con texto e imagen', true),
  {
    label: 'Avatares',
    href: '/app/avatares',
    icon: <HiFaceSmile size={20} />,
    description: 'Personajes en stop motion sobre tus videos',
    isOptional: true,
  },
  {
    label: 'Presentadores',
    href: '/app/presentadores',
    icon: <HiUserCircle size={20} />,
    description: 'Voz clonada y retrato que presentan tus videos',
    isOptional: true,
  },
  {
    label: 'Estilos de subtítulos',
    href: '/app/subtitulos',
    icon: <HiChatBubbleBottomCenterText size={20} />,
    description: 'Subtítulos animados: estilos, fuentes y palabras clave',
    isOptional: true,
  },
  librarySection('video', <HiOutlineVideoCamera size={20} />, 'Une todo lo anterior en el video final', false),
];

/** The studio as its own sidebar group: one numbered link per tool, in production order. */
export function buildStudioSectionLinks(): NavigationLink[] {
  return STUDIO_STEPS.map((step, index) => ({
    label: step.label,
    href: step.href,
    icon: step.icon,
    type: 'navigation',
    order: index,
    category: 'principal',
    description: `Paso ${index + 1}. ${step.description}${step.isOptional ? OPTIONAL_STEP_SUFFIX : ''}`,
    group: 'estudio',
  }));
}
