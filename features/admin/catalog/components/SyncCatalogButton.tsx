'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { ConfirmDeleteDialog } from '@/components/ui/ConfirmDeleteDialog';
import { createCatalogSnapshot, type CatalogSnapshot } from '../lib/catalogSnapshot';
import { belongsToCatalogModel } from '@/features/admin/lib/system-store/catalogBranches';
import type { CatalogModification, StoredMasterModel } from '@/features/admin/lib/system-store/types';

export function SyncCatalogButton({ model, modification }: { model: StoredMasterModel; modification: CatalogModification }) {
    const queryClient = useQueryClient();
    const [snapshot, setSnapshot] = useState<CatalogSnapshot | null>(null);
    const [pending, setPending] = useState(false);
    const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

    async function publish(catalog: CatalogSnapshot) {
        setPending(true);
        setNotice(null);
        try {
            const response = await fetch('/api/admin/catalog/sync', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ snapshot: catalog, modificationId: modification.id }),
            });
            const result = await response.json().catch(() => null);
            if (!response.ok || !result?.counts) {
                throw new Error(result?.message || 'Не удалось синхронизировать общий каталог.');
            }

            setNotice({ text: `Модификация обновлена в общем каталоге · позиций: ${result.counts.parts}` });
            void queryClient.invalidateQueries({ queryKey: ['admin-catalog-models'] });
            void queryClient.invalidateQueries({ queryKey: ['admin-catalog-model'] });
            void queryClient.invalidateQueries({ queryKey: ['vehicle-catalog'] });
        } catch (error) {
            setNotice({ text: error instanceof Error ? error.message : 'Не удалось синхронизировать общий каталог.', error: true });
        } finally {
            setPending(false);
        }
    }

    return (
        <div className="space-y-2">
            <ConfirmDeleteDialog title="Синхронизировать модификацию?"
                description={`${model.brandName} ${model.modelName} · ${modification.name}. В общий каталог будут перенесены разделы, позиции и порядок категорий этой модификации. Удалённые в редакторе позиции исчезнут из её публикации.`}
                confirmLabel="Синхронизировать"
                icon={<RefreshCw className="h-5 w-5" aria-hidden="true" />}
                onOpen={() => {
                    const catalog = createCatalogSnapshot();
                    setSnapshot({
                        ...catalog,
                        masterModels: catalog.masterModels.filter(candidate => belongsToCatalogModel(candidate, model)),
                        catalogNodes: catalog.catalogNodes.filter(candidate => belongsToCatalogModel(candidate, model)),
                        catalogBranches: undefined,
                    });
                }}
                onConfirm={() => {
                    if (pending || !snapshot?.masterModels.length) return false;
                    void publish(snapshot);
                    return true;
                }}>
                <button type="button" disabled={pending}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-sm font-medium hover:border-[var(--link)] disabled:opacity-50">
                    <RefreshCw className="size-4" aria-hidden="true" />
                    {pending ? 'Синхронизация…' : 'Синхронизировать модификацию'}
                </button>
            </ConfirmDeleteDialog>
            {notice && <p role={notice.error ? 'alert' : 'status'}
                className={notice.error ? 'text-sm text-[var(--danger)]' : 'text-sm text-[var(--text-muted)]'}>
                {notice.text}
            </p>}
        </div>
    );
}
