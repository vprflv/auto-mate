'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { GitBranchPlus, Plus } from 'lucide-react';

import { useModelCatalog } from '@/features/admin/catalog/hooks/useModelCatalog';
import { AddModificationModal } from '@/features/admin/catalog/components/AddModificationModal';
import { SavedCatalogModel } from '@/features/admin/catalog/components/SavedCatalogModel';
import { ModelCatalogHeader } from '@/features/admin/catalog/components/ModelCatalogHeader';
import { ModelPartsCatalogList } from '@/features/admin/catalog/components/ModelPartsCatalogList';
import { ModelModifications } from '@/features/admin/catalog/components/ModelModifications';
import { AddCatalogPartModal } from '@/features/admin/catalog/components/AddCatalogPartModal';
import { ClearModelPartsButton } from '@/features/admin/catalog/components/ClearModelPartsButton';
import { PartsImportPreview } from '@/features/admin/catalog/components/PartsImportPreview';
import { SyncCatalogButton } from '@/features/admin/catalog/components/SyncCatalogButton';
import type { CatalogBranch } from '@/types';
import { buildModelCatalogHref, buildModelModificationHref, type CatalogSearchParams } from '@/features/admin/catalog/lib/catalogFilters';
import { CatalogSectionLinks } from '@/features/catalog/components/CatalogSectionLinks';

type Props = {
    params: Promise<{ brand: string; model: string }>;
    searchParams: Promise<CatalogSearchParams>;
};

export default function ModelCatalogDashboard({ params, searchParams }: Props) {
    const { brand, model } = use(params);
    const query = use(searchParams);
    const brandSlug = decodeURIComponent(brand);
    const modelSlug = decodeURIComponent(model);
    const section = query.section === 'fluids' ? 'fluids' : 'parts';

    if (query.view === 'saved') return <SavedCatalogModel brand={brandSlug} model={modelSlug} section={section} />;
    return <ModelCatalogEditor key={JSON.stringify([brandSlug, modelSlug])} brand={brandSlug} model={modelSlug} query={query} />;
}

function ModelCatalogEditor({ brand, model, query }: { brand: string; model: string; query: CatalogSearchParams }) {
    const catalog = useModelCatalog(brand, model, query);
    const router = useRouter();
    const [addDialog, setAddDialog] = useState<'part' | 'modification' | null>(null);
    const { loaded, masterModel, modelPath, section, modification, currentQuery } = catalog;
    const importKey = JSON.stringify([modification?.id, section]);
    const [importDialog, setImportDialog] = useState<{ key: string; branch?: CatalogBranch }>();

    if (!loaded) return <p role="status" className="py-12 text-center text-sm text-[var(--text-muted)]">Загрузка каталога…</p>;
    if (!masterModel) return <SavedCatalogModel brand={brand} model={model} section={section} />;

    const chooserHref = buildModelCatalogHref(modelPath, '', section);
    const addPartLabel = section === 'fluids' ? 'Добавить жидкость' : 'Добавить запчасть';
    const editModification = typeof query.editModification === 'string'
        ? masterModel.modifications.find(item => item.id === query.editModification)
        : undefined;

    function openModification(id: string) {
        setAddDialog(null);
        setImportDialog(undefined);
        router.push(buildModelModificationHref(modelPath, id, section));
    }

    return (
        <div className="mx-auto max-w-6xl space-y-6 pb-32">
            <ModelCatalogHeader model={masterModel} />

            {modification ? (
                <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="min-w-0 wrap-anywhere font-semibold text-[var(--text)]">{modification.name}</p>
                        <Link href={chooserHref} className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--link)] hover:border-[var(--link)]">
                            Сменить модификацию
                        </Link>
                    </div>
                    <SyncCatalogButton key={modification.id} model={masterModel} modification={modification} />
                    <CatalogSectionLinks
                        section={section}
                        partsHref={buildModelCatalogHref(modelPath, currentQuery, 'parts')}
                        fluidsHref={buildModelCatalogHref(modelPath, currentQuery, 'fluids')}
                    />

                    <ModelPartsCatalogList key={section} model={masterModel} section={section} nodesByCategory={catalog.nodesByCategory}
                        modelPath={modelPath} currentQuery={currentQuery} onImportBranch={branch => setImportDialog({ key: importKey, branch })} />

                    {importDialog?.key === importKey && <PartsImportPreview key={importKey} section={section}
                        selection={{ model: masterModel, modification }} branch={importDialog.branch} onClose={() => setImportDialog(undefined)} />}

                    <button type="button" aria-label={addPartLabel} title={addPartLabel} aria-haspopup="dialog"
                        onClick={() => setAddDialog('part')}
                        className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full bg-[var(--btn-primary)] text-sm font-semibold text-[var(--btn-primary-text)] shadow-lg transition hover:bg-[var(--btn-primary-hover)] sm:right-6 2xl:px-4">
                        <Plus className="h-5 w-5" aria-hidden="true" />
                        <span className="hidden 2xl:inline">{addPartLabel}</span>
                    </button>

                    {addDialog === 'part' && <AddCatalogPartModal key={JSON.stringify([modification.id, section])}
                        model={masterModel} section={section} onClose={() => setAddDialog(null)} />}
                </>
            ) : (
                <>
                    {catalog.needsNewSelection && <p role="status" className="text-sm text-[var(--text-muted)]">Выберите одну из доступных модификаций модели.</p>}
                    <ModelModifications model={masterModel} onOpenCatalog={openModification} />
                    <div className="flex flex-wrap items-start gap-3">
                        <button type="button" onClick={() => setAddDialog('modification')} aria-haspopup="dialog"
                            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--link)] hover:border-[var(--link)]">
                            <GitBranchPlus className="size-4" aria-hidden="true" />
                            Добавить модификацию
                        </button>
                        <ClearModelPartsButton model={masterModel} />
                    </div>
                    {addDialog === 'modification' && <AddModificationModal model={masterModel} onClose={() => setAddDialog(null)} />}
                </>
            )}

            {editModification && <AddModificationModal key={editModification.id} model={masterModel} modification={editModification}
                onClose={() => router.replace(buildModelCatalogHref(modelPath, currentQuery, section))} />}
        </div>
    );
}
