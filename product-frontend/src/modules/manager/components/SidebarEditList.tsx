'use client';

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Link from 'next/link';
import React from 'react';
import { HiOutlineBars3 } from 'react-icons/hi2';
import editStyles from '../styles/SidebarClient.edit.module.css';
import groupsStyles from '../styles/SidebarClient.groups.module.css';
import navStyles from '../styles/SidebarClient.nav.module.css';
import type {
  NavigationLink,
  SidebarLinkGroup,
} from './SidebarAdmin.types';

interface SidebarEditListProps {
  groups: SidebarLinkGroup[];
  isActive: (href: string, highlightActive?: boolean) => boolean;
  onNavigate: () => void;
  onReorder: (groupId: string, from: number, to: number) => void;
}

const SortableNavItem: React.FC<{
  link: NavigationLink;
  active: boolean;
  onNavigate: () => void;
}> = ({ link, active, onNavigate }) => {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } =
    useSortable({ id: link.href });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`${navStyles.linkItem} ${editStyles.linkItemEdit}${isDragging ? ` ${editStyles.dragging}` : ''}`}
    >
      <div className={editStyles.editRow}>
        <Link
          href={link.href}
          className={`${navStyles.linkButton}${active ? ` ${navStyles.active}` : ''}`}
          onClick={onNavigate}
          aria-label={link.description ? `${link.label}. ${link.description}` : link.label}
          title={link.description ?? link.label}
        >
          <span className={navStyles.linkIcon}>{link.icon}</span>
          <span className={navStyles.linkContent}>
            <span>{link.label}</span>
            {link.description ? (
              <small className={navStyles.linkDescription}>{link.description}</small>
            ) : null}
          </span>
        </Link>
        <button
          type="button"
          className={editStyles.dragHandle}
          {...attributes}
          {...listeners}
          aria-label={`Arrastrar para reordenar ${link.label}`}
          title="Arrastrar para reordenar"
        >
          <HiOutlineBars3 size={18} aria-hidden />
        </button>
      </div>
    </li>
  );
};

/**
 * Grupo reordenable: cada grupo tiene su propio `DndContext` para que solo se
 * pueda reordenar dentro de él (la pertenencia a un grupo la fija el modelo).
 */
const SortableGroup: React.FC<{
  group: SidebarLinkGroup;
  isActive: (href: string, highlightActive?: boolean) => boolean;
  onNavigate: () => void;
  onReorder: (from: number, to: number) => void;
}> = ({ group, isActive, onNavigate, onReorder }) => {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const links = group?.links ?? [];
  const ids = links.map(link => link.href);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = links.findIndex(link => link.href === active.id);
    const to = links.findIndex(link => link.href === over.id);
    if (from < 0 || to < 0) return;
    onReorder(from, to);
  };

  return (
    <section className={groupsStyles.navGroup}>
      <div className={groupsStyles.resultsLabel}>
        <span>{group?.label}</span>
        <span className={groupsStyles.groupCount}>{links.length}</span>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ul className={navStyles.linkList}>
            {links.map(link => (
              <SortableNavItem
                key={link.href}
                link={link}
                active={isActive(link.href, link.highlightActive)}
                onNavigate={onNavigate}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </section>
  );
};

/**
 * Lista reordenable del menú. Se carga con `next/dynamic` solo cuando el modo
 * edición está activo, para que `@dnd-kit` no entre en el bundle inicial.
 */
const SidebarEditList: React.FC<SidebarEditListProps> = ({
  groups = [],
  isActive,
  onNavigate,
  onReorder,
}) => (
  <>
    {groups.map(group => (
      <SortableGroup
        key={group.id}
        group={group}
        isActive={isActive}
        onNavigate={onNavigate}
        onReorder={(from, to) => onReorder(group.id, from, to)}
      />
    ))}
  </>
);

export default SidebarEditList;
