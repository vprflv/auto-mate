'use client';

import { useId, useState } from 'react';
import { Dialog } from 'radix-ui';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { getCatalogCategoryKeys, getCatalogCategoryLabel, getCatalogBranchTitles, sortCatalogCategoryKeys } from '@/features/admin/lib/system-store/categoryLabels';
import { moveCatalogBranchParts, moveCatalogCategoryParts } from '@/features/admin/lib/system-store/actions/moveCatalogPart';
import { checkCatalogSectionDeletion, deleteCatalogSection, getCatalogSectionContents } from '@/features/admin/lib/system-store/actions/deleteCatalogSection';
import { catalogBranchAtPath, catalogBranchKey, catalogBranchLabel, getCatalogAssemblyNames, getCatalogBranches, getModelCatalogBranches, matchesCatalogSection } from '@/features/admin/lib/system-store/catalogBranches';
import { storage } from '@/features/admin/lib/system-store/storage';
import { getCatalogSection } from '@/features/catalog/lib/catalogSections';
import type { StoredMasterModel, SystemState } from '@/features/admin/lib/system-store/types';

const NEW_CATEGORY = '__NEW_CATEGORY__';
const fieldClass = 'w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2';
const buttonClass = 'rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] disabled:opacity-50';

interface Props {
    model: StoredMasterModel;
    category: string;
    categoryLabel: string;
    branchPath: string[];
}

type PublishedBranchContents = {
    branchCount: number;
    itemCount: number;
    hasFillCapacities: boolean;
    revision: string | null;
};

export function DeleteCatalogCategoryDialog({ model, category: source, categoryLabel, branchPath }: Props) {
    const target = {
        brandSlug: model.brandSlug, modelSlug: model.modelSlug,
        category: source, path: branchPath,
    };
    const label = branchPath.length ? catalogBranchLabel(catalogBranchAtPath(source, branchPath)) : categoryLabel;
    const targetKind = ['категорию', 'подкатегорию', 'узел'][branchPath.length] ?? 'подраздел';
    const moveAllFluids = getCatalogSection(source) === 'fluids';
    const [state, setState] = useState<SystemState | null>(null);
    const [destination, setDestination] = useState('');
    const [newCategory, setNewCategory] = useState('');
    const [title, setTitle] = useState('');
    const [assembly, setAssembly] = useState('');
    const [existingDestination, setExistingDestination] = useState('');
    const [selected, setSelected] = useState<Set<string>>(() => new Set());
    const [error, setError] = useState('');
    const [published, setPublished] = useState<PublishedBranchContents | null>(null);
    const [pending, setPending] = useState(false);
    const optionsId = useId();
    const assemblyOptionsId = useId();

    const contents = getCatalogSectionContents(state, target);
    const modelBranches = getModelCatalogBranches(state, model);
    const branches = [...getCatalogBranches(state), ...modelBranches];
    const existingOptions = modelBranches.filter(branch =>
        getCatalogSection(branch.category) === getCatalogSection(source) && !matchesCatalogSection(branch, target));
    const labels = state?.catalogCategoryLabels;
    const categories = sortCatalogCategoryKeys(
        getCatalogCategoryKeys(branches, state?.hiddenCatalogCategories),
        state?.catalogCategoryOrder,
        labels
    );
    const sourceNodes = contents.nodes;
    const confirmContents = published !== null;
    const rows = sourceNodes.flatMap(node =>
        node.items.map(part => ({
            key: JSON.stringify([node.id, part.id]),
            nodeId: node.id,
            part,
            section: catalogBranchLabel(node),
        }))
    );
    const selectedRows = moveAllFluids ? rows : rows.filter(row => selected.has(row.key));
    const category = destination === NEW_CATEGORY ? newCategory : destination;
    const targetBranch = existingOptions.find(branch => catalogBranchKey(branch) === existingDestination) ?? { category, assembly, title };
    const assemblyOptions = getCatalogAssemblyNames(branches, targetBranch).filter(option =>
        !matchesCatalogSection({ ...targetBranch, assembly: option }, target)
    );
    const options = getCatalogBranchTitles(branches, category);
    const destinationCategories = categories.filter(key =>
        getCatalogSection(key) === getCatalogSection(source) && (branchPath.length > 0 || key !== source));
    const sameBranch = matchesCatalogSection(targetBranch, target);

    function selectDestination(value: string) {
        setDestination(value);
        setNewCategory('');
        setTitle('');
        setAssembly('');
        setExistingDestination('');
        setError('');
    }

    function changeOpen(open: boolean) {
        setState(open ? storage.getState() : null);
        setSelected(new Set());
        setPublished(null);
        selectDestination(moveAllFluids ? source : '');
    }

    async function requestDeletion(confirmFirst = false) {
        if (pending) return;
        setPending(true);
        setError('');
        try {
            const localRevision = contents.revision;
            checkCatalogSectionDeletion(target, localRevision);
            let current = published;
            if (!current) {
                const response = await fetch('/api/admin/catalog/parts/import', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'branch-preview', target }),
                });
                const result = await response.json().catch(() => null);
                if (!response.ok || !result) throw new Error(result?.message || 'Не удалось проверить ветку в общем каталоге.');
                current = result as PublishedBranchContents;
                if (confirmFirst || current.itemCount || current.hasFillCapacities || contents.hasFillCapacities) {
                    setPublished(current);
                    return;
                }
            }

            checkCatalogSectionDeletion(target, localRevision);
            const response = await fetch('/api/admin/catalog/parts/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'branch-delete', target, revision: current.revision }),
            });
            const result = await response.json().catch(() => null);
            if (!response.ok || !result?.target) throw new Error(result?.message || 'Не удалось удалить ветку из общего каталога.');

            try {
                deleteCatalogSection(target, localRevision);
            } catch (failure) {
                if (result.scope === 'published') {
                    throw new Error('Ветка удалена из общего каталога. Не удалось обновить редактор в этом браузере.');
                }
                throw failure;
            }

            changeOpen(false);
            toast.success(result.scope === 'published' ? 'Ветка удалена из общего каталога' : 'Ветка удалена из редактора');
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Не удалось удалить ветку.');
            setState(storage.getState());
            setPublished(null);
        } finally {
            setPending(false);
        }
    }

    function save() {
        if (confirmContents || !rows.length) {
            void requestDeletion();
            return;
        }
        setError('');
        try {
            const parts = selectedRows.map(row => ({ nodeId: row.nodeId, partId: row.part.id }));
            if (branchPath.length || moveAllFluids) moveCatalogBranchParts(target, parts, targetBranch);
            else moveCatalogCategoryParts(target, parts, targetBranch);
            setSelected(new Set());
            setState(storage.getState());
        } catch (failure: unknown) {
            setError(failure instanceof Error ? failure.message : 'Не удалось сохранить изменения.');
            setState(storage.getState());
            setPublished(null);
        }
    }

    return (
        <Dialog.Root open={state !== null} onOpenChange={open => { if (!pending) changeOpen(open); }}>
            <Dialog.Trigger asChild>
                <button
                    type="button"
                    title={`Удалить ${targetKind}`}
                    aria-label={`Удалить ${targetKind} «${label}»`}
                    className="shrink-0 rounded-lg p-2 text-red-500 hover:bg-red-500/10"
                >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
            </Dialog.Trigger>
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-[300] bg-black/60" />
                <Dialog.Content className="fixed left-1/2 top-1/2 z-[301] flex max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-[var(--border)] bg-[var(--card)] text-[var(--text)]">
                    <header className="space-y-1 px-5 pb-3 pt-5">
                        <Dialog.Title className="text-lg font-bold">Удалить {targetKind} «{label}»</Dialog.Title>
                        <Dialog.Description className="text-sm text-[var(--text-muted)]">
                            {model.brandName} {model.modelName} · общее дерево всех модификаций этой модели
                        </Dialog.Description>
                    </header>
                    <div className="min-h-0 space-y-4 overflow-y-auto px-5 pb-4 text-sm">
                        {!rows.length && !confirmContents && <p>В редакторе в этой ветке нет позиций.</p>}
                        {published && (
                            <div role="status" className="space-y-1 rounded-xl border border-red-500/30 bg-red-500/10 p-3 font-medium text-[var(--danger)]">
                                <p>Из редактора будут удалены разделы ({contents.branchCount}) и их позиции ({contents.itemCount}).</p>
                                {published.branchCount > 0 && <p>Из общего каталога будут удалены разделы ({published.branchCount}) и их позиции ({published.itemCount}).</p>}
                            </div>
                        )}
                        {(contents.hasFillCapacities || published?.hasFillCapacities) && (
                            <p className="text-[var(--text-muted)]">При удалении этой ветки её справочные объёмы исчезнут из каталога.</p>
                        )}
                        {rows.length > 0 && !confirmContents && (
                            <>
                                <fieldset className="space-y-2">
                                    <legend className="mb-2 font-medium">{moveAllFluids ? 'Жидкости для переноса' : 'Запчасти для переноса'}</legend>
                                    {!moveAllFluids && <label className="flex items-center gap-2">
                                        <input type="checkbox" checked={selectedRows.length === rows.length}
                                            onChange={event => setSelected(event.target.checked ? new Set(rows.map(row => row.key)) : new Set())}
                                        />
                                        Выбрать все ({selectedRows.length} из {rows.length})
                                    </label>}
                                    <ul className="max-h-56 overflow-y-auto divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                                        {rows.map(row => (
                                            <li key={row.key}>
                                                <label className="flex cursor-pointer items-start gap-3 px-3 py-2">
                                                    <input type="checkbox" className="mt-1" disabled={moveAllFluids} checked={moveAllFluids || selected.has(row.key)}
                                                        onChange={event => {
                                                            const next = new Set(selected);
                                                            if (event.target.checked) next.add(row.key);
                                                            else next.delete(row.key);
                                                            setSelected(next);
                                                            setError('');
                                                        }}
                                                    />
                                                    <span className="min-w-0 break-words">
                                                        <span className="block font-medium">{row.part.name}</span>
                                                        <span className="block text-xs text-[var(--text-muted)]">
                                                            {row.part.brand} {row.part.article} · {row.section}
                                                        </span>
                                                    </span>
                                                </label>
                                            </li>
                                        ))}
                                    </ul>
                                </fieldset>
                                {existingOptions.length > 0 && <label className="block space-y-1">
                                    <span>Раздел этой модели</span>
                                    <select className={fieldClass} value={existingDestination}
                                        onChange={event => setExistingDestination(event.currentTarget.value)}>
                                        <option value="">Указать другое место</option>
                                        {existingOptions.map(option => <option key={catalogBranchKey(option)} value={catalogBranchKey(option)}>
                                            {[getCatalogCategoryLabel(option.category, labels), catalogBranchLabel(option)].filter(Boolean).join(' → ')}
                                        </option>)}
                                    </select>
                                </label>}
                                {!existingDestination && (
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <label className="space-y-1">
                                            <span>Категория назначения</span>
                                            <select className={fieldClass} value={destination} onChange={event => selectDestination(event.target.value)}>
                                                <option value="">Выберите категорию</option>
                                                {destinationCategories.map(key => (
                                                    <option key={key} value={key}>{getCatalogCategoryLabel(key, labels)}</option>
                                                ))}
                                                {!moveAllFluids && <option value={NEW_CATEGORY}>Создать категорию</option>}
                                            </select>
                                        </label>
                                        {destination === NEW_CATEGORY && (
                                            <label className="space-y-1">
                                                <span>Название новой категории</span>
                                                <input className={fieldClass} value={newCategory} onChange={event => setNewCategory(event.target.value)} />
                                            </label>
                                        )}
                                        {destination && (
                                            <label className="space-y-1">
                                                <span>Подкатегория назначения</span>
                                                <input className={fieldClass} list={optionsId} value={title}
                                                    onChange={event => { setTitle(event.target.value); setAssembly(''); }}
                                                    placeholder="Выберите или введите название"
                                                />
                                                <datalist id={optionsId}>
                                                    {options.map(option => <option key={option} value={option} />)}
                                                </datalist>
                                            </label>
                                        )}
                                        {destination && (
                                            <label className="space-y-1">
                                                <span>Узел назначения (необязательно)</span>
                                                <input className={fieldClass} list={assemblyOptionsId} value={assembly}
                                                    onChange={event => setAssembly(event.target.value)} />
                                                <datalist id={assemblyOptionsId}>
                                                    {assemblyOptions.map(option => <option key={option} value={option} />)}
                                                </datalist>
                                            </label>
                                        )}
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                    <footer className="space-y-2 border-t border-[var(--border)] p-4">
                        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
                        <div className="flex flex-wrap justify-end gap-2">
                            <Dialog.Close asChild>
                                <button type="button" disabled={pending} className={buttonClass}>Закрыть</button>
                            </Dialog.Close>
                            {(rows.length > 0 || confirmContents) && (
                                <button type="button" disabled={pending} className={buttonClass + (confirmContents ? '' : ' text-red-500')}
                                    onClick={() => {
                                        if (confirmContents) {
                                            setPublished(null);
                                            setError('');
                                        } else {
                                            void requestDeletion(true);
                                        }
                                    }}>
                                    {confirmContents ? 'Назад' : 'Удалить вместе с содержимым'}
                                </button>
                            )}
                            <button type="button" onClick={save}
                                disabled={pending || (!confirmContents && rows.length > 0 && (!selectedRows.length || !targetBranch.category.trim() || !targetBranch.title.trim() || sameBranch))}
                                className={buttonClass + (confirmContents || !rows.length ? ' text-red-500' : '')}
                            >
                                {pending ? 'Обновляем каталог…' : confirmContents ? 'Подтвердить удаление' : rows.length
                                    ? (moveAllFluids ? 'Перенести все жидкости' : 'Перенести выбранные')
                                    : `Удалить ${targetKind}`}
                            </button>
                        </div>
                    </footer>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
