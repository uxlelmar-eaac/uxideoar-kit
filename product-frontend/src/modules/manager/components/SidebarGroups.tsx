'use client';

import React from 'react';
import { HiChevronDown } from 'react-icons/hi2';
import groupsStyles from '../styles/SidebarClient.groups.module.css';
import navStyles from '../styles/SidebarClient.nav.module.css';
import type { RenderLinkDeps } from './SidebarAdmin.links';
import { renderSidebarLink } from './SidebarAdmin.links';
import type { SidebarLinkGroup } from './SidebarAdmin.types';

interface SidebarGroupsProps {
  groups: SidebarLinkGroup[];
  collapsedGroups: Record<string, boolean>;
  onToggleGroup: (id: string) => void;
  linkDeps: RenderLinkDeps;
}

/** Navegación agrupada con secciones colapsables (port de uxideoar). */
export function SidebarGroups({
  groups,
  collapsedGroups,
  onToggleGroup,
  linkDeps,
}: SidebarGroupsProps) {
  return (
    <>
      {groups.map(group => {
        const collapsed = collapsedGroups[group.id] === true;
        return (
          <section key={group.id} className={groupsStyles.navGroup}>
            <button
              type="button"
              className={groupsStyles.groupHeader}
              onClick={() => onToggleGroup(group.id)}
              aria-expanded={!collapsed}
              aria-controls={collapsed ? undefined : `sidebar-group-${group.id}`}
            >
              <span className={groupsStyles.groupLabel}>{group.label}</span>
              <span className={groupsStyles.groupCount}>{group.links.length}</span>
              <HiChevronDown
                size={14}
                className={`${groupsStyles.groupChevron}${collapsed ? ` ${groupsStyles.groupChevronCollapsed}` : ''}`}
                aria-hidden
              />
            </button>
            {!collapsed ? (
              <ul
                id={`sidebar-group-${group.id}`}
                className={navStyles.linkList}
              >
                {group.links.map(link => renderSidebarLink(link, linkDeps))}
              </ul>
            ) : null}
          </section>
        );
      })}
    </>
  );
}
