'use client';

import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { BrandCatalog } from '../types';
import { AlphabetFilter } from './AlphabetFilter';
import { BrandCard } from './BrandCard';
import { CatalogEmptyState } from './CatalogEmptyState';
import { CatalogSearch } from './CatalogSearch';

type CatalogPage = { brands: BrandCatalog[]; letters: string[]; total: number; page: number; pages: number };
const buttonClass = 'rounded-xl border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-50';

export function ServerCatalogList() {
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState({ query: '', letter: 'all', page: 1 });
    useEffect(() => {
        const timer = window.setTimeout(() => {
            setFilters(current => current.query === search.trim() ? current : { ...current, query: search.trim(), page: 1 });
        }, 250);
        return () => window.clearTimeout(timer);
    }, [search]);

    const result = useQuery({
        queryKey: ['admin-catalog-models', filters],
        placeholderData: keepPreviousData,
        retry: false,
        gcTime: 30_000,
        queryFn: async ({ signal }): Promise<CatalogPage> => {
            const params = new URLSearchParams({ q: filters.query, letter: filters.letter, page: String(filters.page) });
            const response = await fetch('/api/admin/catalog/models?' + params, { signal, cache: 'no-store' });
            if (!response.ok) throw new Error('Не удалось загрузить список моделей.');
            return response.json();
        },
    });
    const data = result.data;
    const busy = result.isFetching || search.trim() !== filters.query;
    return (
        <section className="space-y-5" aria-label="Список моделей">
            <CatalogSearch value={search} onChange={value => setSearch(value.slice(0, 120))} />
            <AlphabetFilter availableLetters={data?.letters ?? []} selectedLetter={filters.letter}
                onSelectLetter={letter => setFilters(current => ({ ...current, letter, page: 1 }))} />
            {result.isError && <p role="alert" className="text-sm text-[var(--danger)]">
                {result.error.message}{' '}
                <button className="underline" type="button" onClick={() => void result.refetch()}>Повторить</button>
            </p>}
            {result.isPending && <p role="status" className="text-sm text-[var(--text-muted)]">Загрузка моделей…</p>}
            {data && (
                <div className="space-y-6" aria-busy={busy}>
                    {data.brands.length ? data.brands.map(brand => <BrandCard key={brand.slug} catalog={brand} />) : <CatalogEmptyState />}
                    {data.total > 0 && <nav aria-label="Страницы каталога" className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm text-[var(--text-muted)]">Моделей: {data.total} · Страница {data.page} из {data.pages}</p>
                        {data.pages > 1 && <div className="flex gap-2">
                            <button type="button" className={buttonClass} disabled={busy || data.page === 1}
                                onClick={() => setFilters(current => ({ ...current, page: data.page - 1 }))}>Назад</button>
                            <button type="button" className={buttonClass} disabled={busy || data.page === data.pages}
                                onClick={() => setFilters(current => ({ ...current, page: data.page + 1 }))}>Далее</button>
                        </div>}
                    </nav>}
                </div>
            )}
        </section>
    );
}
