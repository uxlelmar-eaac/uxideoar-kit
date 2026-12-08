'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  HiCpuChip,
  HiHome,
  HiOutlineVideoCamera,
  HiPhoto,
  HiRectangleStack,
  HiUserCircle,
} from 'react-icons/hi2';
import { Logo } from '@/common/ui';
import { siteConfig } from '@/site.config';
import styles from '../styles/MobileBottomNav.module.css';
import { isSidebarNavActive } from './SidebarAdmin.types';

const ITEMS = [
  { href: '/app', label: 'Inicio', icon: HiHome, exact: true },
  { href: '/app/studio', label: 'Estudio', icon: HiOutlineVideoCamera, exact: false },
  { href: '/app/studio/videos', label: 'Videos', icon: HiRectangleStack, exact: false },
  { href: '/app/assets', label: 'Biblioteca', icon: HiPhoto, exact: false },
  { href: '/app/ai', label: 'IA', icon: HiCpuChip, exact: false },
] as const;

function isActive(pathname: string, href: string, exact: boolean): boolean {
  return exact ? pathname === href : isSidebarNavActive(pathname, href);
}

/** Only the most specific tab lights up: Videos lives under Estudio. */
function activeHref(pathname: string): string | null {
  const matches = ITEMS.filter(({ href, exact }) => isActive(pathname, href, exact));
  return matches.reduce<string | null>((best, { href }) => (best && best.length >= href.length ? best : href), null);
}

/**
 * Phone navigation for the end-user panel: a top bar with the brand and the profile
 * link, and five labelled tabs at the bottom. CSS shows it only below the md breakpoint.
 */
export default function MobileBottomNav() {
  const pathname = usePathname() ?? '';
  const current = activeHref(pathname);
  return (
    <>
      <header className={styles.topBar}>
        <Link className={styles.brand} href="/app" aria-label={siteConfig.name}>
          <Logo size={28} title={siteConfig.name} />
        </Link>
        <Link
          className={styles.profileLink}
          href="/app/profile"
          aria-current={pathname.startsWith('/app/profile') ? 'page' : undefined}
        >
          <HiUserCircle aria-hidden size={22} />
          <span>Perfil</span>
        </Link>
      </header>
      <nav className={styles.bottomNav} aria-label="Navegación principal móvil">
        <ul className={styles.list}>
          {ITEMS.map(({ href, label, icon: Icon }) => {
            const active = href === current;
            return (
              <li key={href}>
                <Link
                  className={styles.item}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon aria-hidden size={22} />
                  <span className={styles.label}>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
