'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { storage } from '@/features/admin/lib/system-store/storage';
import { publishedModificationHref } from '../lib/publishedModificationHref';
import { catalogBranchLabel } from '@/features/admin/lib/system-store/catalogBranches';
import type { SavedCatalogModel as SavedModel } from '../lib/adminCatalogModels';

export function SavedCatalogModel({ brand, model }: { brand: string; model: string }) {
    const router = useRouter();
    const [editError, setEditError] = useState('');
    const result = useQuery({
        queryKey: ['admin-catalog-model', brand, model],
        retry: false,
        gcTime: 0,
        queryFn: async ({ signal }): Promise<SavedModel | null> => {
            const params = new URLSearchParams({ brand, model });
            const response = await fetch('/api/admin/catalog/models?' + params, { signal, cache: 'no-store' });
            if (response.status === 404) return null;
            if (!response.ok) throw new Error('Не удалось открыть карточку модели.');
            return response.json();
        },
    });
    if (result.isPending) return <p role="status">Загрузка модели…</p>;
    if (result.isError) return <p role="alert">{result.error.message}</p>;
    if (!result.data) return <div className="space-y-4">
        <p>Модель не найдена.</p>
        <Link className="text-[var(--link)]" href="/wrkspacr/catalog">Вернуться в каталог</Link>
    </div>;
    const { model: savedModel, nodes, source } = result.data;

    function startEditing() {
        try {
            const state = storage.getState();
            if (!state.masterModels.some(item => item.brandSlug === brand && item.modelSlug === model)) {
                storage.saveState({ ...state, masterModels: [...state.masterModels, savedModel],
                    catalogNodes: [...state.catalogNodes, ...nodes] });
            }
            router.push('/wrkspacr/catalog/' + encodeURIComponent(brand) + '/' + encodeURIComponent(model));
        } catch {
            setEditError('Не удалось открыть редактор. Проверьте доступ к хранилищу браузера.');
        }
    }

    return (
        <div className="mx-auto max-w-6xl space-y-5">
            <Link href="/wrkspacr/catalog" className="text-sm text-[var(--link)]">← Каталог деталей</Link>
            <header className="space-y-2">
                <h1 className="text-2xl font-bold">{savedModel.brandName} {savedModel.modelName}</h1>
                <p className="text-sm text-[var(--text-muted)]">{savedModel.years} · {source === 'archive' ? 'Файловый архив' : 'Рабочий каталог'}</p>
            </header>
            <button type="button" onClick={startEditing} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm">
                Открыть в редакторе
            </button>
            {editError && <p role="alert" className="text-sm text-[var(--danger)]">{editError}</p>}
            <section className="space-y-3">
                <h2 className="font-semibold">Модификации</h2>
                {savedModel.modifications.length ? <ul className="list-disc space-y-1 pl-5 text-sm">
                    {savedModel.modifications.map(mod => <li key={mod.id}>
                        {source === 'published' ? <Link className="text-[var(--link)]" href={publishedModificationHref({
                            brandSlug: brand, modelSlug: model, modificationId: mod.id,
                        }, true)}>{mod.name}</Link> : mod.name}
                    </li>)}
                </ul> : <p className="text-sm text-[var(--text-muted)]">У модели пока нет модификаций.</p>}
            </section>
            {nodes.filter(node => node.items.length).map(node => <details key={node.id} className="rounded-xl border border-[var(--border)] p-3">
                <summary className="cursor-pointer text-sm font-medium">{catalogBranchLabel(node)} · {node.items.length}</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                    {node.items.map(part => <li key={part.id}>{part.name} · {part.brand} {part.article}</li>)}
                </ul>
            </details>)}
        </div>
    );
}
