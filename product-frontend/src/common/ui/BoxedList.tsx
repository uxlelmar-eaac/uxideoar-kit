'use client';

import React, { useId, useState } from 'react';
import { HiChevronDown } from 'react-icons/hi2';
import styles from './BoxedList.module.css';

export interface BoxedListProps {
  /** Group title shown above the box. */
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** Controls at the trailing edge of the group title. */
  headerSuffix?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/** A titled group of rows inside one rounded box (libadwaita `boxed-list`). */
export function BoxedList({ title, description, headerSuffix, children, className }: BoxedListProps) {
  return (
    <section className={[styles.group, className ?? ''].filter(Boolean).join(' ')}>
      {(title || headerSuffix) && (
        <div className={styles.groupHeader}>
          <div>
            {title && <h2 className={styles.groupTitle}>{title}</h2>}
            {description && <p className={styles.groupDescription}>{description}</p>}
          </div>
          {headerSuffix}
        </div>
      )}
      <ul className={styles.box}>{children}</ul>
    </section>
  );
}

export interface ActionRowProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  /** Makes the whole row a button (or a link when `href` is set). */
  onActivate?: () => void;
  href?: string;
  /** Renders `href` through a router link component (e.g. Next `Link`). */
  linkAs?: React.ElementType;
  selected?: boolean;
  className?: string;
}

/** One row of a boxed list: optional prefix, title over subtitle, trailing suffix. */
export function ActionRow({
  title,
  subtitle,
  prefix,
  suffix,
  onActivate,
  href,
  linkAs: LinkComponent = 'a',
  selected = false,
  className,
}: ActionRowProps) {
  const body = (
    <>
      {prefix && <span className={styles.prefix}>{prefix}</span>}
      <span className={styles.text}>
        <span className={styles.title}>{title}</span>
        {subtitle && <span className={styles.subtitle}>{subtitle}</span>}
      </span>
    </>
  );
  const rowClass = [styles.row, selected ? styles.selected : '', className ?? ''].filter(Boolean).join(' ');
  return (
    <li className={rowClass}>
      {href ? (
        <LinkComponent href={href} className={styles.activatable} aria-current={selected ? 'page' : undefined}>
          {body}
        </LinkComponent>
      ) : onActivate ? (
        <button type="button" className={styles.activatable} onClick={onActivate} aria-pressed={selected || undefined}>
          {body}
        </button>
      ) : (
        <div className={styles.static}>{body}</div>
      )}
      {suffix && <span className={styles.suffix}>{suffix}</span>}
    </li>
  );
}

export interface ExpanderRowProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  prefix?: React.ReactNode;
  defaultExpanded?: boolean;
  /** Called the first time the row opens, to load its content lazily. */
  onFirstExpand?: () => void;
  children: React.ReactNode;
}

/** A row that reveals nested rows; the chevron rotates when open. */
export function ExpanderRow({
  title,
  subtitle,
  prefix,
  defaultExpanded = false,
  onFirstExpand,
  children,
}: ExpanderRowProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [opened, setOpened] = useState(defaultExpanded);
  const contentId = useId();
  const toggle = () => {
    if (!opened) {
      setOpened(true);
      onFirstExpand?.();
    }
    setExpanded((value) => !value);
  };
  return (
    <li className={styles.expander}>
      <button
        type="button"
        className={[styles.row, styles.activatable].join(' ')}
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={toggle}
      >
        {prefix && <span className={styles.prefix}>{prefix}</span>}
        <span className={styles.text}>
          <span className={styles.title}>{title}</span>
          {subtitle && <span className={styles.subtitle}>{subtitle}</span>}
        </span>
        <HiChevronDown className={[styles.chevron, expanded ? styles.chevronOpen : ''].join(' ')} aria-hidden="true" />
      </button>
      <ul id={contentId} className={styles.nested} hidden={!expanded}>
        {children}
      </ul>
    </li>
  );
}
