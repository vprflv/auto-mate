'use client';

import { useState } from 'react';
import { ArrowLeft, GitBranchPlus, PackagePlus, Trash2 } from 'lucide-react';
import { ConfirmDeleteDialog } from '@/components/ui/ConfirmDeleteDialog';
import { getPartAssemblies, partAssemblyKey } from '../utils/personalPartAssemblies';
import type { CarPartAssembly, CarPartItem } from '@/types';
import CarPartItemCard from './CarPartItemCard';
import CarPartsSectionCard from './CarPartsSectionCard';
import NamePromptModal from './NamePromptModal';

type Props = {
    items: CarPartItem[];
    assemblies: CarPartAssembly[];
    onCreateAssembly: (name: string) => void;
    onDeleteAssembly: (key: string) => boolean;
    onEdit: (item: CarPartItem) => void;
    onDelete: (id: string) => boolean;
    onAdd: (assembly?: string) => void;
    onBack: () => void;
    selectedNode: string;
    onOpenNode: (node: string) => void;
    title: string;
};

export default function CarPartsItemsView({
                                              items,
                                              assemblies,
                                              onCreateAssembly,
                                              onDeleteAssembly,
                                              onEdit,
                                              onDelete,
                                              onAdd,
                                              onBack,
                                              selectedNode,
                                              onOpenNode,
                                              title,
                                          }: Props) {
    const [createOpen, setCreateOpen] = useState(false);
    const nodes = getPartAssemblies(items, assemblies);
    const activeNode = nodes.get(selectedNode);
    const itemsByNode = new Map<string, CarPartItem[]>();
    for (const item of items) {
        const key = partAssemblyKey(item.assembly);
        const group = itemsByNode.get(key);
        if (group) group.push(item);
        else itemsByNode.set(key, [item]);
    }

    const visibleItems = itemsByNode.get(activeNode ? selectedNode : '') ?? [];
    const count = activeNode ? visibleItems.length : items.length;
    const addPart = () => onAdd(activeNode);

    const deleteButton = (key: string, name: string) => {
        const partCount = itemsByNode.get(key)?.length ?? 0;
        return (
            <ConfirmDeleteDialog
                title={`Удалить узел «${name}»?`}
                description={partCount
                    ? `В этом узле есть запчасти: ${partCount}. После удаления узла они останутся в подкатегории «${title}».`
                    : 'Этот узел пуст. После удаления он исчезнет из подкатегории.'}
                confirmLabel="Удалить узел"
                onConfirm={() => {
                    const deleted = onDeleteAssembly(key);
                    if (deleted && selectedNode === key) onBack();
                    return deleted;
                }}
            >
                <button
                    type="button"
                    aria-label={`Удалить узел ${name}`}
                    className="mr-1 mt-1 flex size-10 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--danger)]/10 hover:text-[var(--danger)]"
                >
                    <Trash2 size={16} aria-hidden="true" />
                </button>
            </ConfirmDeleteDialog>
        );
    };

    return (
        <div className="flex min-h-[280px] flex-col">
            <div className="mb-4 space-y-3">
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={onBack}
                        aria-label={activeNode ? `Назад к подкатегории «${title}»` : 'Назад к подкатегориям'}
                        title="Назад"
                        className="grid size-11 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--card)] text-[var(--text)] transition-colors hover:border-[var(--link)] hover:text-[var(--link)] active:scale-95"
                    >
                        <ArrowLeft size={22} aria-hidden="true" />
                    </button>

                    <div className="min-w-0 flex-1">
                        <h3 className="truncate text-lg font-semibold text-[var(--text)]">
                            {activeNode ?? title}
                        </h3>

                        <p className="mt-0.5 text-sm text-[var(--text-muted)]">
                            {count === 0
                                ? 'Пока ничего не добавлено'
                                : count === 1
                                    ? '1 позиция'
                                    : count < 5
                                        ? `${count} позиции`
                                        : `${count} позиций`}
                        </p>
                    </div>
                </div>

                <div className="flex items-center justify-end gap-2 rounded-2xl bg-[var(--bg-elevated)]/40 p-2">
                    {!activeNode && (
                        <button
                            type="button"
                            onClick={() => setCreateOpen(true)}
                            aria-label="Создать узел"
                            title="Создать узел"
                            className="inline-grid size-11 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--card)] text-[var(--text)] transition-colors hover:border-[var(--link)] hover:text-[var(--link)] active:scale-95"
                        >
                            <GitBranchPlus size={20} aria-hidden="true" />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={addPart}
                        aria-label="Добавить запчасть"
                        title="Добавить запчасть"
                        className="inline-grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--btn-primary)] text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)] active:scale-95"
                    >
                        <PackagePlus size={20} aria-hidden="true" />
                    </button>
                </div>
            </div>

            {!activeNode && nodes.size > 0 && (
                <section aria-label="Узлы" className="mb-5">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
                        {[...nodes].sort((a, b) => a[1].localeCompare(b[1], 'ru')).map(([key, name]) => {
                            const partCount = itemsByNode.get(key)?.length ?? 0;
                            return (
                                <CarPartsSectionCard
                                    key={key}
                                    name={name}
                                    subcategoryId={itemsByNode.get(key)?.[0]?.subcategory ?? ''}
                                    parentName={title}
                                    countLabel={partCount ? `Запчастей: ${partCount}` : 'Пусто'}
                                    onOpen={() => onOpenNode(key)}
                                    action={deleteButton(key, name)}
                                />
                            );
                        })}
                    </div>
                </section>
            )}

            {!activeNode && nodes.size > 0 && visibleItems.length > 0 && (
                <h4 className="mb-2 text-sm font-semibold text-[var(--text)]">Запчасти без узла</h4>
            )}

            {visibleItems.length > 0 ? (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-3 max-sm:grid-cols-1 md:grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))]">
                    {visibleItems.map((item) => (
                        <CarPartItemCard
                            key={item.id}
                            item={item}
                            onEdit={onEdit}
                            onDelete={onDelete}
                        />
                    ))}
                </div>
            ) : (activeNode || nodes.size === 0) ? (
                <div className="flex min-h-[220px] items-center justify-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg-elevated)]/30">
                    <div className="text-center">
                        <p className="text-sm font-medium text-[var(--text)]">
                            В этом разделе пока пусто
                        </p>

                        <p className="mt-1 text-sm text-[var(--text-muted)]">
                            Добавьте первую запчасть
                        </p>
                    </div>
                </div>
            ) : null}

            <NamePromptModal
                open={createOpen}
                title="Создать узел"
                placeholder="Например, ГБЦ"
                onClose={() => setCreateOpen(false)}
                onSubmit={onCreateAssembly}
            />
        </div>
    );
}
