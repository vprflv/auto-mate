'use client';

import { useState } from 'react';
import Link from 'next/link';
import { publishedModificationHref } from '@/features/admin/catalog/lib/publishedModificationHref';
import { useQuery } from '@tanstack/react-query';
import { CarFront, ChevronDown, RefreshCw, Search } from 'lucide-react';
import { useCatalogRegistrationCounts } from '@/features/admin/catalog/hooks/useCatalogRegistrationCounts';
import type { StoredMasterModel, CatalogModification } from '@/features/admin/lib/system-store/types';
import { normalizeCode } from '@/features/catalog/lib/carCatalogIdentity';
import { sortCatalogModifications } from '@/features/catalog/lib/sortCatalogModifications';

type VehicleGroup = {
    key: string;
    brand: string;
    model: string;
    name: string;
    modifications: CatalogModification[];
};

function groupByBody(models: StoredMasterModel[]): VehicleGroup[] {
    const groups = new Map<string, VehicleGroup>();
    for (const model of models) {
        for (const modification of model.modifications) {
            const body = normalizeCode(modification.attributes.bodyCode);
            const key = JSON.stringify([model.brandSlug, model.modelSlug, body]);
            const group = groups.get(key) ?? {
                key, brand: model.brandSlug, model: model.modelSlug,
                name: [model.brandName, model.modelName, body || '· кузов не указан'].join(' '),
                modifications: [],
            };
            group.modifications.push(modification);
            groups.set(key, group);
        }
    }
    return [...groups.values()].sort((first, second) => first.name.localeCompare(second.name, 'ru', { numeric: true }));
}

function ModificationCounts({ group }: { group: VehicleGroup }) {
    const statistics = useCatalogRegistrationCounts(group.brand, group.model);
    return (
        <div className="space-y-3 border-t border-[var(--border)] px-4 py-4">
            {statistics.status && <p role="status" className="text-sm text-[var(--text-muted)]">{statistics.status}</p>}
            <ul className="divide-y divide-[var(--border)]">
                {sortCatalogModifications(group.modifications).map(modification => {
                    const count = statistics.byModification?.get(modification.id);
                    return <li key={modification.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                        <Link className="break-words text-[var(--link)] hover:underline"
                            href={publishedModificationHref({ brandSlug: group.brand, modelSlug: group.model, modificationId: modification.id }, true)}>
                            {modification.name}
                        </Link>
                        {count !== undefined && <span className="shrink-0 text-[var(--text-muted)]">
                            <strong className="tabular-nums text-[var(--text)]">{count.toLocaleString('ru-RU')}</strong> польз.
                        </span>}
                    </li>;
                })}
            </ul>
            {statistics.refresh && (
                <button type="button" onClick={statistics.refresh} disabled={statistics.refreshing}
                    className="inline-flex items-center gap-2 text-sm text-[var(--link)] hover:underline disabled:opacity-60">
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Обновить статистику
                </button>
            )}
        </div>
    );
}

export default function AdminCarsPage() {
    const [search, setSearch] = useState('');
    const [expanded, setExpanded] = useState<string>();
    const index = useQuery({
        queryKey: ['published-vehicle-statistics-index'],
        retry: false,
        queryFn: async ({ signal }): Promise<VehicleGroup[]> => {
            const response = await fetch('/api/catalog/index', { signal });
            if (!response.ok) throw new Error('Не удалось загрузить список автомобилей.');
            const { models } = await response.json() as { models: StoredMasterModel[] };
            return groupByBody(models);
        },
    });
    const words = search.toLocaleLowerCase('ru').trim().split(/\s+/).filter(Boolean);
    const vehicles = index.data?.filter(group => words.every(word => group.name.toLocaleLowerCase('ru').includes(word)));

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold">Автомобили</h1>
                <p className="mt-1 text-sm text-[var(--text-muted)]">Сколько пользователей добавили каждую модификацию в гараж.</p>
            </div>
            <label className="relative block max-w-xl">
                <span className="sr-only">Поиск по марке, модели или кузову</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-dim)]" aria-hidden="true" />
                <input type="search" value={search} onChange={event => setSearch(event.target.value)}
                    placeholder="Марка, модель или кузов"
                    className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] pl-10 pr-3 text-sm focus:border-[var(--link)]"
                />
            </label>
            {index.isPending && <p role="status" className="text-sm text-[var(--text-muted)]">Загрузка автомобилей…</p>}
            {index.isError && <p role="alert" className="text-sm text-[var(--danger)]">{index.error.message}</p>}
            {vehicles?.length === 0 && <p className="text-sm text-[var(--text-muted)]">
                {words.length ? 'Автомобили не найдены.' : 'В опубликованном каталоге пока нет автомобилей.'}
            </p>}
            <ul className="space-y-3">
                {vehicles?.map(group => {
                    const open = expanded === group.key;
                    return <li key={group.key} className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)]">
                        <button type="button" aria-expanded={open} onClick={() => setExpanded(open ? undefined : group.key)}
                            className="flex w-full items-center gap-3 px-4 py-4 text-left hover:bg-[var(--bg-elevated)]">
                            <CarFront className="h-5 w-5 shrink-0 text-[var(--link)]" aria-hidden="true" />
                            <span className="min-w-0 flex-1 font-semibold">{group.name}</span>
                            <ChevronDown className={'h-4 w-4 shrink-0 text-[var(--text-muted)]' + (open ? ' rotate-180' : '')} aria-hidden="true" />
                        </button>
                        {open && <ModificationCounts group={group} />}
                    </li>;
                })}
            </ul>
        </div>
    );
}
