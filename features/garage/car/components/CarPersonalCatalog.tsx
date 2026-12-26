'use client';

import type { ReactNode } from 'react';

import Link from 'next/link';
import ScrollToTopButton from '@/components/ui/ScrollToTopButton';
import { useSearchParams } from 'next/navigation';
import { emptyPartPath, replaceCatalogRoot, updateCarDetailsQuery } from '@/features/garage/lib/carDetailsHistory';
import {
    ArrowUpRight,
    ClipboardList,
    createLucideIcon,
    Droplets,
    Search,
    Sparkles,
    X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import type { ServicePreparationItem } from '@/types';
import { ServicePreparationList, ServicePreparationProvider } from '@/features/garage/components/ServicePreparation';

type CatalogTab = 'parts' | 'fluids' | 'preparation';

type Props = {
    carId: string;
    preparation: ServicePreparationItem[];
    parts: (search: string) => ReactNode;
    fluids: (search: string) => ReactNode;
};

const BrakeDisc = createLucideIcon('BrakeDisc', [
    ['path', { d: 'M17.9 8.5a8.3 8.3 0 1 0 0 7', key: 'rotor' }],
    ['path', { d: 'M16 8.5h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3z', key: 'caliper' }],
    ['circle', { cx: '10.5', cy: '12', r: '2', key: 'hub' }],
    ['path', { d: 'M10.5 7.5h.01M6 12h.01M10.5 16.5h.01', key: 'holes' }],
]);

const TABS = [
    {
        id: 'parts',
        label: 'Запчасти',
        mobileLabel: 'Запчасти',
        icon: BrakeDisc,
    },
    {
        id: 'fluids',
        label: 'Масла и жидкости',
        mobileLabel: 'Жидкости',
        icon: Droplets,
    },
    {
        id: 'preparation',
        label: 'Подготовка к ТО',
        mobileLabel: 'ТО',
        icon: ClipboardList,
    },
] satisfies {
    id: CatalogTab;
    label: string;
    mobileLabel: string;
    icon: LucideIcon;
}[];

export default function CarPersonalCatalog({
                                               carId,
                                               preparation,
                                               parts,
                                               fluids,
                                           }: Props) {
    const searchParams = useSearchParams();
    const tabParam = searchParams.get('catalogTab');
    const tab = TABS.find(item => item.id === tabParam)?.id ?? 'parts';
    const openTab = (nextTab: CatalogTab) => {
        if (nextTab === tab) return;
        replaceCatalogRoot(() => updateCarDetailsQuery({
            ...emptyPartPath,
            catalogTab: nextTab === 'parts' ? null : nextTab,
        }, 'replace'));
    };
    const query = searchParams.get('partSearch') ?? '';
    const setQuery = (value: string) => {
        updateCarDetailsQuery({ partSearch: value || null }, 'replace');
    };
    const search = query.trim();
    const searchLabel = tab === 'parts' ? 'Поиск по названию, бренду или артикулу' : 'Поиск по названию, бренду или спецификации';

    return (
        <section className="space-y-5">
            <div>
                <h2 className="text-2xl font-semibold text-[var(--text)] sm:text-xl">
                    Мой каталог
                </h2>

                <p className="mt-1 text-base text-[var(--text-muted)] sm:text-sm">
                    Сохранённые запчасти, масла и жидкости
                    этого автомобиля.
                </p>
            </div>

            <div
                role="group"
                aria-label="Раздел личного каталога"
                className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap"
            >
                {TABS.map((item) => {
                    const active = tab === item.id;
                    const Icon = item.icon;
                    const count = item.id === 'preparation' && preparation.length > 0 ? ` · ${preparation.length}` : '';

                    return (
                        <button
                            key={item.id}
                            type="button"
                            aria-label={item.label + count}
                            aria-pressed={active}
                            onClick={() => openTab(item.id)}
                            className={[
                                'inline-flex min-h-20 min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-3 text-center text-base font-medium transition-colors max-sm:leading-tight sm:min-h-0 sm:flex-row sm:gap-2 sm:rounded-xl sm:px-4 sm:py-2.5 sm:text-sm',
                                active
                                    ? 'bg-[var(--btn-primary)] text-[var(--btn-primary-text)]'
                                    : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text)]',
                            ].join(' ')}
                        >
                            <Icon
                                size={20}
                                className="shrink-0 sm:size-[17px]"
                                aria-hidden="true"
                            />

                            <span className="sm:hidden">{item.mobileLabel}{count}</span>
                            <span className="hidden sm:inline">{item.label}{count}</span>
                        </button>
                    );
                })}
            </div>

            {tab !== 'preparation' && (
                <div className="relative max-w-xl" role="search">
                    <Search size={20} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] sm:left-3 sm:size-[17px]" />
                    <input
                        type="search"
                        value={query}
                        onChange={event => setQuery(event.target.value)}
                        aria-label={searchLabel}
                        placeholder="Поиск"
                        className="min-h-14 w-full rounded-2xl border border-[var(--border)] bg-[var(--card)] py-3 pl-12 pr-14 text-lg text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--link)] focus:outline-none sm:min-h-0 sm:rounded-xl sm:py-2.5 sm:pl-10 sm:pr-11 sm:text-sm [&::-webkit-search-cancel-button]:appearance-none"
                    />
                    {query && (
                        <button
                            type="button"
                            onClick={() => setQuery('')}
                            aria-label="Очистить поиск"
                            className="absolute right-1 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--link)] sm:size-8 sm:rounded-lg"
                        >
                            <X size={18} aria-hidden="true" className="sm:size-4" />
                        </button>
                    )}
                </div>
            )}

            <ServicePreparationProvider carId={carId} items={preparation}>
                {tab === 'preparation' ? <ServicePreparationList carId={carId} /> : tab === 'parts' ? parts(search) : fluids(search)}
            </ServicePreparationProvider>

            {tab !== 'preparation' && (
                <div className="flex flex-col items-start gap-1 border-t border-[var(--border)] pt-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
                    <p className="text-base text-[var(--text-muted)] sm:text-sm">
                        {tab === 'fluids' ? 'Нужно масло или жидкость?' : 'Нужна деталь, которой здесь ещё нет?'}
                    </p>
                    <Link
                        href={`/garage/${carId}/catalog${tab === 'fluids' ? '/fluids' : ''}`}
                        className="inline-flex min-h-11 max-w-full items-center gap-2 text-base font-medium text-[var(--link)] transition-opacity hover:opacity-80 sm:min-h-0 sm:text-sm"
                    >
                        <Sparkles
                            size={17}
                            className="shrink-0"
                            aria-hidden="true"
                        />
                        {tab === 'fluids' ? 'Открыть общий каталог жидкостей' : 'Открыть общий каталог'}
                        <ArrowUpRight
                            size={16}
                            className="shrink-0"
                            aria-hidden="true"
                        />
                    </Link>
                </div>
            )}
            <ScrollToTopButton />
        </section>
    );
}
