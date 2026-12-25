'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { replaceGarageQuery } from '@/features/garage/lib/replaceGarageQuery';
import type { ReactNode } from 'react';
import type { ServicePreparationItem } from '@/types';
import { ServicePreparationList, ServicePreparationProvider } from '@/features/garage/components/ServicePreparation';

import Link from 'next/link';
import {
    ArrowUpRight,
    ClipboardList,
    Component,
    Droplets,
    Search,
    Sparkles,
    X,
} from 'lucide-react';

type CatalogTab = 'parts' | 'fluids' | 'preparation';

type Props = {
    carId: string;
    preparation: ServicePreparationItem[];
    parts: (search: string) => ReactNode;
    fluids: (search: string) => ReactNode;
};

const TABS = [
    {
        id: 'parts',
        label: 'Запчасти',
        icon: Component,
    },
    {
        id: 'fluids',
        label: 'Масла и жидкости',
        icon: Droplets,
    },
    {
        id: 'preparation',
        label: 'Подготовка к ТО',
        icon: ClipboardList,
    },
] satisfies {
    id: CatalogTab;
    label: string;
    icon: typeof Component;
}[];

export default function CarPersonalCatalog({
                                               carId,
                                               preparation,
                                               parts,
                                               fluids,
                                           }: Props) {
    const requestedTab = useSearchParams().get('catalogTab');
    const tab: CatalogTab = requestedTab === 'fluids' || requestedTab === 'preparation' ? requestedTab : 'parts';
    const [query, setQuery] = useState('');
    const search = query.trim();
    const searchLabel = tab === 'parts' ? 'Поиск по названию, бренду или артикулу' : 'Поиск по названию, бренду или спецификации';

    return (
        <section className="space-y-5">
            <div>
                <h2 className="text-xl font-semibold text-[var(--text)]">
                    Мой каталог
                </h2>

                <p className="mt-1 text-sm text-[var(--text-muted)]">
                    Сохранённые запчасти, масла и жидкости
                    этого автомобиля.
                </p>
            </div>

            <div
                role="group"
                aria-label="Раздел личного каталога"
                className="flex flex-wrap gap-2"
            >
                {TABS.map((item) => {
                    const active = tab === item.id;
                    const Icon = item.icon;

                    return (
                        <button
                            key={item.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => replaceGarageQuery({ catalogTab: item.id === 'parts' ? null : item.id })}
                            className={[
                                'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors',
                                active
                                    ? 'bg-[var(--btn-primary)] text-[var(--btn-primary-text)]'
                                    : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text)]',
                            ].join(' ')}
                        >
                            <Icon
                                size={17}
                                aria-hidden="true"
                            />

                            {item.label}
                            {item.id === 'preparation' && preparation.length > 0 && ` · ${preparation.length}`}
                        </button>
                    );
                })}
            </div>

            {tab !== 'preparation' && <div className="relative max-w-xl" role="search">
                <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                    type="search"
                    value={query}
                    onChange={event => setQuery(event.target.value)}
                    aria-label={searchLabel}
                    placeholder={searchLabel}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] py-2.5 pl-10 pr-11 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--link)] focus:outline-none [&::-webkit-search-cancel-button]:appearance-none"
                />
                {query && (
                    <button
                        type="button"
                        onClick={() => setQuery('')}
                        aria-label="Очистить поиск"
                        className="absolute right-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--link)]"
                    >
                        <X size={16} aria-hidden="true" />
                    </button>
                )}
            </div>}

            <ServicePreparationProvider carId={carId} items={preparation}>
                {tab === 'preparation' ? <ServicePreparationList carId={carId} /> : tab === 'parts' ? parts(search) : fluids(search)}
            </ServicePreparationProvider>

            {tab !== 'preparation' && <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border)] pt-5">
                <p className="text-sm text-[var(--text-muted)]">
                    {tab === 'fluids' ? 'Нужно масло или жидкость?' : 'Нужна деталь, которой здесь ещё нет?'}
                </p>

                <Link
                    href={`/garage/${carId}/catalog${tab === 'fluids' ? '/fluids' : ''}`}
                    className="inline-flex items-center gap-2 text-sm font-medium text-[var(--link)] transition-opacity hover:opacity-80"
                >
                    <Sparkles
                        size={17}
                        aria-hidden="true"
                    />

                    {tab === 'fluids' ? 'Открыть общий каталог жидкостей' : 'Открыть общий каталог'}

                    <ArrowUpRight
                        size={16}
                        aria-hidden="true"
                    />
                </Link>
            </div>}
        </section>
    );
}
