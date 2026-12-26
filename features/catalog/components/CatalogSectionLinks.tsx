'use client';

import Link from 'next/link';
import { Disc3, Droplets } from 'lucide-react';
import type { CatalogSection } from '@/types/catalog/catalog';
import styles from './CatalogPageView.module.css';

type Props = {
    section: CatalogSection;
    partsHref: string;
    fluidsHref: string;
    onSectionChange?: (section: CatalogSection) => void;
};

export function CatalogSectionLinks({ section, partsHref, fluidsHref, onSectionChange }: Props) {
    const links = [
        { section: 'parts', label: 'Запчасти', mobileLabel: 'Запчасти', icon: Disc3, href: partsHref },
        { section: 'fluids', label: 'Масла и жидкости', mobileLabel: 'Жидкости', icon: Droplets, href: fluidsHref },
    ] as const;

    return (
        <nav aria-label="Разделы общего каталога" className={`${styles.tabs} ${onSectionChange ? styles.mobileTabs : ''} flex flex-wrap items-center gap-2`}>
            {links.map(link => (
                <Link
                    key={link.section}
                    href={link.href}
                    replace
                    onNavigate={event => {
                        if (!onSectionChange) return;
                        event.preventDefault();
                        onSectionChange(link.section);
                    }}
                    aria-label={link.label}
                    aria-current={section === link.section ? 'page' : undefined}
                    className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--text)] transition-colors hover:bg-[var(--bg-elevated)] aria-[current=page]:border-[var(--link)] aria-[current=page]:text-[var(--link)]"
                >
                    {onSectionChange && <link.icon size={17} aria-hidden="true" className="md:hidden" />}
                    <span className={onSectionChange ? 'hidden md:inline' : undefined}>{link.label}</span>
                    {onSectionChange && <span className="md:hidden" aria-hidden="true">{link.mobileLabel}</span>}
                </Link>
            ))}
        </nav>
    );
}
