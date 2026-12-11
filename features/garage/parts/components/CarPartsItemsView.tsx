'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ConfirmDeleteDialog } from '@/components/ui/ConfirmDeleteDialog';
import { getPartAssemblies, partAssemblyKey } from '../utils/personalPartAssemblies';
import type { CarPartAssembly, CarPartItem } from '@/types';
import CarPartItemCard from './CarPartItemCard';
import NamePromptModal from './NamePromptModal';

type Props = {
    carId: string;
    items: CarPartItem[];
    assemblies: CarPartAssembly[];
    onCreateAssembly: (name: string) => void;
    onDeleteAssembly: (key: string) => boolean;
    onEdit: (item: CarPartItem) => void;
    onAdd: (assembly?: string) => void;
    onBack: () => void;
    title: string;
};

export default function CarPartsItemsView({
                                              carId,
                                              items,
                                              assemblies,
                                              onCreateAssembly,
                                              onDeleteAssembly,
                                              onEdit,
                                              onAdd,
                                              onBack,
                                              title,
                                          }: Props) {
    const [selectedNode, setSelectedNode] = useState('');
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

    const deleteButton = (key: string, name: string, showLabel = false) => {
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
                    if (deleted && selectedNode === key) setSelectedNode('');
                    return deleted;
                }}
            >
                <button
                    type="button"
                    aria-label={`Удалить узел ${name}`}
                    className={showLabel
                        ? 'inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-medium text-[var(--danger)] transition-colors hover:bg-[var(--danger)]/10'
                        : 'mr-1 mt-1 flex size-10 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--danger)]/10 hover:text-[var(--danger)]'}
                >
                    <Trash2 size={16} aria-hidden="true" />
                    {showLabel && 'Удалить узел'}
                </button>
            </ConfirmDeleteDialog>
        );
    };

    return (
        <div className="flex min-h-[280px] flex-col">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                    <button
                        type="button"
                        onClick={() => activeNode ? setSelectedNode('') : onBack()}
                        className="mb-1 text-sm text-[var(--text-muted)] transition hover:text-[var(--text)]"
                    >
                        {activeNode ? '← ' + title : '← Назад'}
                    </button>

                    <h3 className="truncate text-base font-semibold text-[var(--text)]">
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

                <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">
                    {activeNode ? deleteButton(selectedNode, activeNode, true) : (
                        <button
                            type="button"
                            onClick={() => setCreateOpen(true)}
                            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm font-medium text-[var(--text)] transition-colors hover:border-[var(--link)] hover:text-[var(--link)]"
                        >
                            <Plus size={17} aria-hidden="true" />
                            Создать узел
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={addPart}
                        className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-3 py-2 text-sm font-semibold text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)]"
                    >
                        <Plus size={17} aria-hidden="true" />
                        Добавить запчасть
                    </button>
                </div>
            </div>

            {!activeNode && nodes.size > 0 && (
                <section aria-label="Узлы" className="mb-5">
                    <h4 className="mb-2 text-sm font-semibold text-[var(--text)]">Узлы</h4>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {[...nodes].sort((a, b) => a[1].localeCompare(b[1], 'ru')).map(([key, name]) => {
                            const partCount = itemsByNode.get(key)?.length ?? 0;
                            return (
                                <div
                                    key={key}
                                    className="flex items-start rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] transition-colors hover:border-[var(--link)]"
                                >
                                    <button
                                        type="button"
                                        onClick={() => setSelectedNode(key)}
                                        className="min-w-0 flex-1 rounded-2xl p-4 text-left"
                                    >
                                        <span className="block break-words text-sm font-semibold text-[var(--text)]">{name}</span>
                                        <span className="mt-1 block text-xs text-[var(--text-muted)]">
                                            {partCount ? `Запчастей: ${partCount}` : 'Пусто'}
                                        </span>
                                    </button>
                                    {deleteButton(key, name)}
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {!activeNode && nodes.size > 0 && visibleItems.length > 0 && (
                <h4 className="mb-2 text-sm font-semibold text-[var(--text)]">Запчасти без узла</h4>
            )}

            {visibleItems.length > 0 ? (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-3">
                    {visibleItems.map((item) => (
                        <CarPartItemCard
                            key={item.id}
                            carId={carId}
                            item={item}
                            onEdit={onEdit}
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

                        <button
                            type="button"
                            onClick={addPart}
                            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)]"
                        >
                            <Plus size={17} />
                            Добавить запчасть
                        </button>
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