'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Pencil } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { toast } from 'sonner';
import type { StoredCatalogNode, StoredMasterModel } from '@/features/admin/lib/system-store/types';
import type { CatalogSection } from '@/types/catalog/catalog';
import { catalogBranchLabel, catalogBranchPath } from '@/features/admin/lib/system-store/catalogBranches';
import type { CatalogBranch } from '@/types';
import { getCatalogCategoryLabel } from '@/features/admin/lib/system-store/categoryLabels';
import { addModelCatalogSection, renameModelCatalogSection } from '@/features/admin/lib/system-store/actions/editModelCatalogTree';
import { getOemCrosses, getRelatedParts, uniqueRelatedProducts } from '@/features/admin/lib/system-store/oemCrosses';
import { normalizeArticle } from '@/features/admin/lib/system-store/normalizeArticle';
import { storage } from '@/features/admin/lib/system-store/storage';
import CatalogTree from '@/features/catalog/components/CatalogTree';
import { useCatalogTreeView } from '@/features/catalog/hooks/useCatalogTreeView';
import { findCatalogNodePath } from '@/features/catalog/lib/findNodeName';
import CatalogArticlesHeader from '@/features/catalog/components/CatalogArticlesHeader';
import { CatalogPartCard } from './CatalogPartCard';
import { DeleteCatalogCategoryDialog } from './DeleteCatalogCategoryDialog';
import { PartDetailsModal } from './part-details/PartDetailsModal';
import { buildModelCatalogTree, modelTreeId } from '../lib/buildModelCatalogTree';

const actionClass = 'min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm text-[var(--link)] hover:border-[var(--link)]';

function AddCatalogSectionDialog({ label, onClose, onAdd, defaultName }: {
    label: string;
    onClose: () => void;
    onAdd: (name: string) => void;
    defaultName?: string;
}) {
    const [name, setName] = useState(defaultName ?? '');
    const [error, setError] = useState('');
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        try {
            onAdd(name);
            onClose();
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Не удалось добавить раздел.');
        }
    }

    return <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
        <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-[300] bg-black/60" />
            <Dialog.Content className="fixed left-1/2 top-1/2 z-[301] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 text-[var(--text)]">
                <Dialog.Title className="mb-4 text-lg font-bold">{label}</Dialog.Title>
                <Dialog.Description className="sr-only">Новый раздел будет доступен во всех модификациях этой модели.</Dialog.Description>
                <form onSubmit={submit} className="space-y-4">
                    <label className="block space-y-1 text-sm">
                        <span>Название раздела</span>
                        <input required value={name} onChange={event => setName(event.currentTarget.value)}
                            readOnly={Boolean(defaultName)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2" />
                    </label>
                    {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
                    <div className="flex justify-end gap-2">
                        <Dialog.Close asChild><button type="button" className={actionClass}>Отмена</button></Dialog.Close>
                        <button type="submit" className={actionClass}>Добавить</button>
                    </div>
                </form>
            </Dialog.Content>
        </Dialog.Portal>
    </Dialog.Root>;
}

export function ModelPartsCatalogList({ model, section, nodesByCategory, modelPath, currentQuery, onImportBranch }: {
    model: StoredMasterModel;
    section: CatalogSection;
    nodesByCategory: Record<string, StoredCatalogNode[]>;
    modelPath: string;
    currentQuery: string;
    onImportBranch: (branch?: CatalogBranch) => void;
}) {
    const viewKey = `carr:admin-catalog-tree:${modelPath}?:${section}`;
    const [treeView, setTreeView] = useCatalogTreeView(viewKey);
    const { selectedId, expansions } = treeView;
    const [search, setSearch] = useState('');
    const [hideEmpty, setHideEmpty] = useState(false);
    const [adding, setAdding] = useState<{ parent?: CatalogBranch; label: string }>();
    const [opened, setOpened] = useState<{ nodeId: string; partId: string } | null>(null);
    const { catalogCategoryLabels: labels, catalogCategoryOrder, catalogNodes } = storage.getState();
    const { tree, selections, legacyIds } = buildModelCatalogTree(nodesByCategory, hideEmpty, catalogCategoryOrder, labels);
    const allNodes = Object.values(nodesByCategory).flat();
    const currentId = selectedId && (legacyIds.get(selectedId) ?? selectedId);
    const selectedTreeId = currentId && selections.has(currentId) ? currentId : (tree[0]?.children[0] ?? tree[0])?.id ?? null;
    const selectedPathIds = new Set(findCatalogNodePath(tree, selectedTreeId).map(node => node.id));
    const selection = selectedTreeId ? selections.get(selectedTreeId) : undefined;
    const query = search.trim().toLocaleLowerCase('ru');
    const articleQuery = normalizeArticle(query);
    const rows = (query ? allNodes : selection?.entry ? [selection.entry] : []).flatMap(node =>
        node.items.filter(part => !query ||
            [part.name, part.brand, catalogBranchLabel(node), getCatalogCategoryLabel(node.category, labels)]
                .some(value => value.toLocaleLowerCase('ru').includes(query)) ||
            (articleQuery !== '' && [part.article, ...getOemCrosses(part)]
                .some(number => normalizeArticle(number).includes(articleQuery)))
        ).map(part => ({ node, part }))
    );
    const modelParts = allNodes.flatMap(node => node.items);
    const openedNode = catalogNodes.find(node => node.id === opened?.nodeId);
    const openedPart = openedNode?.items.find(part => part.id === opened?.partId);
    const entry = selection?.entry;
    const isFluids = section === 'fluids';
    const addLabel = (branch?: CatalogBranch) => {
        const depth = branch ? catalogBranchPath(branch).length + 1 : 0;
        return ['Добавить категорию', 'Добавить подкатегорию', 'Добавить узел'][depth] ?? 'Добавить подраздел';
    };

    function select(id: string) {
        setTreeView(previous => ({ ...previous, selectedId: id }));
        setSearch('');
    }

    function rename(branch: CatalogBranch, name: string) {
        const nextName = window.prompt('Новое название раздела', name);
        if (nextName === null) return;
        try {
            select(modelTreeId(renameModelCatalogSection(model, branch, nextName)));
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Не удалось переименовать раздел.');
        }
    }

    return (
        <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg)]">
            <div className="flex flex-wrap items-center gap-3 border-b border-[var(--border)] p-4">
                <input type="search" value={search} onChange={event => setSearch(event.target.value)}
                    aria-label="Поиск по каталогу" placeholder="Поиск по названию, артикулу или разделу"
                    className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm" />
                <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={hideEmpty} onChange={event => setHideEmpty(event.currentTarget.checked)} />
                    Скрыть пустые разделы
                </label>
            </div>

            <div className="flex flex-col md:flex-row">
                <aside aria-label="Разделы каталога" className="max-h-[40vh] overflow-y-auto border-b border-[var(--border)] p-4 md:max-h-none md:w-64 md:shrink-0 md:border-b-0 md:border-r lg:w-72">
                    <p className="mb-3 text-xs uppercase tracking-wider text-[var(--text-dim)]">Разделы</p>
                    <CatalogTree nodes={tree} selectedNodeId={query ? null : selectedTreeId}
                        selectedPathIds={query ? undefined : selectedPathIds}
                        expansionControl={{
                            values: expansions,
                            onChange: (id, value) => setTreeView(previous => ({
                                ...previous,
                                expansions: { ...previous.expansions, [id]: value },
                            })),
                        }}
                        onSelect={id => { if (id) select(id); }} />
                </aside>

                <div className="min-w-0 flex-1 p-4 md:p-6">
                    <CatalogArticlesHeader title={query ? 'Результаты поиска' : selection?.name ?? (isFluids ? 'Масла и жидкости' : 'Каталог запчастей')}
                        count={rows.length} />

                    {!query && selection && (
                        <div className="mb-4 flex flex-wrap items-center gap-2">
                            {(!isFluids || selection.branch.path?.length !== 0) && <button type="button" aria-label="Переименовать раздел" title="Переименовать раздел"
                                onClick={() => rename(selection.branch, selection.name)} className="rounded-lg p-2 text-[var(--link)] hover:bg-[var(--bg-elevated)]">
                                <Pencil className="h-4 w-4" />
                            </button>}
                            <DeleteCatalogCategoryDialog key={selectedTreeId} model={model} category={selection.branch.category}
                                categoryLabel={getCatalogCategoryLabel(selection.branch.category, labels)}
                                branchPath={catalogBranchPath(selection.branch)} />
                            {isFluids && entry && (
                                <Link href={`${modelPath}/${encodeURIComponent(entry.id)}${currentQuery ? `?${currentQuery}` : ''}`}
                                    className="text-sm text-[var(--link)] hover:underline">Настройки ветки</Link>
                            )}
                            <button type="button" className={actionClass} onClick={() => setAdding({ parent: selection.branch, label: addLabel(selection.branch) })}>
                                {addLabel(selection.branch)}
                            </button>
                            <button type="button" className={actionClass} onClick={() => onImportBranch(selection.branch)}>Импорт JSON в раздел</button>
                        </div>
                    )}

                    {!query && Boolean(selection?.children.length) && <ul aria-label="Дочерние разделы" className="mb-4 flex flex-wrap gap-2">
                        {selection?.children.map(child => <li key={child.id}>
                            <button type="button" className={actionClass} onClick={() => select(child.id)}>{child.name}</button>
                        </li>)}
                    </ul>}

                    {rows.length ? (
                        <ul className="space-y-2">
                            {rows.map(({ node, part }) => (
                                <li key={JSON.stringify([node.id, part.id])}>
                                    {query && (
                                        <p className="mb-1 px-1 text-xs text-[var(--text-muted)]">
                                            {getCatalogCategoryLabel(node.category, labels)} → {catalogBranchLabel(node)}
                                        </p>
                                    )}
                                    <CatalogPartCard part={part}
                                        analogsCount={part.isOem ? uniqueRelatedProducts(part,
                                            getRelatedParts(part, modelParts).filter(item => !item.isOem)).length : 0}
                                        onOpen={() => setOpened({ nodeId: node.id, partId: part.id })} />
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-sm text-[var(--text-muted)]">
                            {query ? 'По этому запросу ничего не найдено.' : 'В этом разделе пока нет подходящих позиций.'}
                        </p>
                    )}
                </div>
            </div>

            <footer className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] p-4">
                {(!isFluids || !Object.keys(nodesByCategory).length) &&
                    <button type="button" className={actionClass} onClick={() => setAdding({ label: addLabel() })}>{addLabel()}</button>}
                <button type="button" className={actionClass} onClick={() => onImportBranch()}>Импорт JSON по шаблону</button>
            </footer>

            {adding && <AddCatalogSectionDialog label={adding.label} onClose={() => setAdding(undefined)} onAdd={name => {
                const branch = addModelCatalogSection(model, section, name, adding.parent);
                setHideEmpty(false);
                select(modelTreeId(branch));
            }} defaultName={isFluids && !adding.parent ? 'Масла и жидкости' : undefined} />}

            <PartDetailsModal isOpen={Boolean(openedPart)} onClose={() => setOpened(null)}
                node={openedNode ?? null} part={openedPart ?? null} />
        </section>
    );
}
