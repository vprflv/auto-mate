'use client';

import * as React from 'react';
import Link from 'next/link';
import { systemStore } from '@/features/admin/lib/systemStore';
import { CatalogHeader } from './components/CatalogHeader';
import { ServerCatalogList } from './components/ServerCatalogList';
import {CatalogPartSearch} from "@/features/admin/catalog/components/CatalogPartSearch";
import {useRouter} from "next/navigation";
import {AddCatalogModelForm} from "@/features/admin/catalog/components/AddCatalogModelForm";
import { downloadCatalogSnapshot, hasCatalogResetBackup, resetReferenceCatalog, restoreCatalogResetBackup } from '@/features/admin/catalog/lib/catalogSnapshot';
import { ConfirmDeleteDialog } from '@/components/ui/ConfirmDeleteDialog';
import { CatalogFitmentReviewPanel } from '@/features/admin/catalog/components/CatalogFitmentReviewPanel';
import { PartsImportPreview } from '@/features/admin/catalog/components/PartsImportPreview';
import { useAccountCarReviews } from '@/features/admin/catalog-inbox/hooks/useAccountCarReviews';
import { VinTrainingImport } from '@/features/admin/catalog/components/VinTrainingImport';

export default function AdminCatalogIndexPage() {
    const router = useRouter();

    const [inboxCount, setInboxCount] = React.useState(0);
    const accountReviews = useAccountCarReviews();
    const [canReset, setCanReset] = React.useState(false);
    const [hasBackup, setHasBackup] = React.useState(false);
    const [catalogMessage, setCatalogMessage] = React.useState('');

    const [isAddModelOpen, setIsAddModelOpen] = React.useState(false);
    const [browserModels, setBrowserModels] = React.useState<{ name: string; href: string }[]>([]);

    const loadData = React.useCallback(() => {
        const state = systemStore.getState();
        setCanReset(Boolean(state.masterModels.length || state.catalogNodes.length || state.catalogBranches?.length));
        setHasBackup(hasCatalogResetBackup());
        setInboxCount(state.inbox.length);
    }, []);

    React.useEffect(() => {
        const initialRead = window.setTimeout(loadData, 0);

        const onLocalUpdate = () => loadData();
        window.addEventListener('system-store-updated', onLocalUpdate);

        const onStorageUpdate = (e: StorageEvent) => {
            if (e.key === 'bm_shared_system_state_v1') {
                loadData();
            }
        };
        window.addEventListener('storage', onStorageUpdate);

        return () => {
            window.clearTimeout(initialRead);
            window.removeEventListener('system-store-updated', onLocalUpdate);
            window.removeEventListener('storage', onStorageUpdate);
        };
    }, [loadData]);

    return (
        <div className="space-y-6">
            <CatalogHeader inboxCount={inboxCount + (accountReviews.data?.total ?? 0)} />

            {isAddModelOpen ? (
                <AddCatalogModelForm
                    onCancel={() => setIsAddModelOpen(false)}
                    onCreated={model => {
                        setIsAddModelOpen(false);
                        router.push(
                            `/wrkspacr/catalog/${encodeURIComponent(model.brandSlug)}/${encodeURIComponent(model.modelSlug)}`
                        );
                    }}
                />
            ) : (
                <button
                    type="button"
                    onClick={() => setIsAddModelOpen(true)}
                    className="rounded-xl bg-blue-500 px-4 py-2 text-sm font-semibold text-white"
                >
                    Добавить модель
                </button>
            )}

            <VinTrainingImport />
            <PartsImportPreview />
            <PartsImportPreview section="fluids" />
            <CatalogFitmentReviewPanel />
            <CatalogFitmentReviewPanel section="fluids" />

            <div className="flex flex-wrap items-center gap-3">
                <Link href="/wrkspacr/cars"
                    className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--text)] hover:border-[var(--link)]">
                    Опубликованные модификации
                </Link>
                <button
                    type="button"
                    onClick={() => downloadCatalogSnapshot()}
                    className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--link)] hover:text-[var(--link)]"
                >
                    Скачать базу каталога
                </button>
                {canReset && (
                    <ConfirmDeleteDialog
                        title="Очистить редактор в этом браузере?"
                        description="Будут удалены модели, модификации, VIN-правила, ветки, запчасти и жидкости эталонного каталога. Резервная копия сохранится в этом браузере."
                        confirmLabel="Очистить каталог"
                        onOpen={() => setCatalogMessage('')}
                        content={catalogMessage && <p role="alert" className="mt-3 text-sm text-red-500">{catalogMessage}</p>}
                        onConfirm={() => {
                            try {
                                resetReferenceCatalog();
                                setCatalogMessage('Редактор очищен. Резервная копия сохранена в этом браузере.');
                                return true;
                            } catch {
                                setCatalogMessage('Не удалось очистить каталог. Проверьте доступ к хранилищу браузера.');
                                return false;
                            }
                        }}
                    >
                        <button type="button" className="rounded-xl border border-red-500/30 px-4 py-2 text-sm font-semibold text-red-500">
                            Очистить редактор в этом браузере
                        </button>
                    </ConfirmDeleteDialog>
                )}
                {!canReset && hasBackup && (
                    <button
                        type="button"
                        className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--text)]"
                        onClick={() => {
                            try {
                                restoreCatalogResetBackup();
                                setCatalogMessage('Эталонный каталог восстановлен.');
                            } catch {
                                setCatalogMessage('Не удалось восстановить эталонный каталог.');
                            }
                        }}
                    >
                        Восстановить последний каталог
                    </button>
                )}
            </div>
            {catalogMessage && <p role="status" className="text-sm text-[var(--text-muted)]">{catalogMessage}</p>}

            <CatalogPartSearch />
            <ServerCatalogList />
            <details className="space-y-3" onToggle={event => {
                if (!event.currentTarget.open) return;
                setBrowserModels(systemStore.getState().masterModels.map(model => ({
                    name: model.brandName + ' ' + model.modelName,
                    href: '/wrkspacr/catalog/' + encodeURIComponent(model.brandSlug) + '/' + encodeURIComponent(model.modelSlug),
                })));
            }}>
                <summary className="cursor-pointer text-sm font-medium">Модели в редакторе этого браузера</summary>
                {browserModels.length ? <ul className="space-y-1 text-sm">
                    {browserModels.map(model => <li key={model.href}>
                        <Link className="text-[var(--link)]" href={model.href}>{model.name}</Link>
                    </li>)}
                </ul> : <p className="text-sm text-[var(--text-muted)]">В этом браузере нет сохранённых моделей.</p>}
            </details>
        </div>
    );
}
