'use client';

import { useState } from 'react';
import { Dialog } from 'radix-ui';
import { ArrowDown, ArrowUp, GripVertical, ListOrdered } from 'lucide-react';
type Category = { id: string; label: string };

type Props = {
    getCategories: () => Category[];
    onSave: (ids: string[]) => void;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    compactOnMobile?: boolean;
};

export function CategoryOrderDialog({ getCategories, onSave, open: controlledOpen, onOpenChange, compactOnMobile }: Props) {
    const [internalOpen, setInternalOpen] = useState(false);
    const open = controlledOpen ?? internalOpen;
    const [order, setOrder] = useState<string[]>([]);
    const [labels, setLabels] = useState(new Map<string, string>());
    const [dragged, setDragged] = useState<string | null>(null);
    const [error, setError] = useState('');
    const responsiveText = (base: string, mobile: string) => compactOnMobile ? `${base} ${mobile}` : base;

    function changeOpen(value: boolean) {
        if (value) {
            const categories = getCategories();
            setOrder(categories.map(category => category.id));
            setLabels(new Map(categories.map(category => [category.id, category.label])));
            setError('');
        }
        setDragged(null);
        if (controlledOpen === undefined) setInternalOpen(value);
        onOpenChange?.(value);
    }

    function move(key: string, targetIndex: number) {
        setOrder(current => {
            const from = current.indexOf(key);
            if (from < 0 || from === targetIndex || targetIndex < 0 || targetIndex >= current.length) return current;
            const next = current.filter(category => category !== key);
            next.splice(targetIndex, 0, key);
            return next;
        });
    }

    function save() {
        try {
            const keys = getCategories().map(category => category.id);
            const savedOrder = [...order.filter(key => keys.includes(key)), ...keys.filter(key => !order.includes(key))];
            onSave(savedOrder);
            changeOpen(false);
        } catch (error: unknown) {
            setError(error instanceof Error ? error.message : 'Не удалось сохранить порядок.');
        }
    }

    return (
        <Dialog.Root open={open} onOpenChange={changeOpen}>
            <Dialog.Trigger asChild>
                <button
                    type="button"
                    aria-label="Порядок категорий"
                    title="Порядок категорий"
                    className={`rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] max-md:min-h-11 ${compactOnMobile ? 'max-md:inline-grid max-md:size-11 max-md:place-items-center max-md:p-0' : ''}`}
                >
                    {compactOnMobile && <ListOrdered size={20} className="md:hidden" aria-hidden="true" />}
                    <span className={compactOnMobile ? 'hidden md:inline' : undefined}>Порядок категорий</span>
                </button>
            </Dialog.Trigger>
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-[300] bg-black/60" />
                <Dialog.Content className="fixed left-1/2 top-1/2 z-[301] flex max-h-[85vh] w-[calc(100%_-_2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 text-[var(--text)]">
                    <Dialog.Title className={responsiveText('text-lg font-bold', 'max-md:text-2xl')}>Порядок категорий</Dialog.Title>
                    <Dialog.Description className={responsiveText('text-sm text-[var(--text-muted)]', 'max-md:text-lg')}>
                        Перетащите категорию или переместите её стрелками.
                    </Dialog.Description>
                    <ul className="min-h-0 space-y-1 overflow-y-auto">
                        {order.map((key, index) => {
                            const label = labels.get(key) ?? key;
                            return (
                                <li key={key}
                                    className={responsiveText('flex items-center gap-2 rounded-lg border border-[var(--border)] px-2 py-1.5 text-sm', 'max-md:px-3 max-md:py-2.5 max-md:text-lg')}
                                    onDragOver={event => {
                                        if (dragged && dragged !== key) event.preventDefault();
                                    }}
                                    onDrop={event => {
                                        event.preventDefault();
                                        if (dragged) move(dragged, index);
                                        setDragged(null);
                                    }}
                                >
                                    <span draggable aria-hidden="true" className="cursor-grab p-1.5"
                                        onDragStart={event => {
                                            event.dataTransfer.effectAllowed = 'move';
                                            event.dataTransfer.setData('text/plain', key);
                                            setDragged(key);
                                        }}
                                        onDragEnd={() => setDragged(null)}
                                    >
                                        <GripVertical size={16} />
                                    </span>
                                    <span className="min-w-0 flex-1 break-words">{label}</span>
                                    <button type="button" aria-label={`Выше: ${label}`} disabled={index === 0}
                                        onClick={() => move(key, index - 1)} className="rounded p-2 hover:bg-[var(--bg-elevated)] disabled:opacity-30">
                                        <ArrowUp size={16} aria-hidden="true" />
                                    </button>
                                    <button type="button" aria-label={`Ниже: ${label}`} disabled={index === order.length - 1}
                                        onClick={() => move(key, index + 1)} className="rounded p-2 hover:bg-[var(--bg-elevated)] disabled:opacity-30">
                                        <ArrowDown size={16} aria-hidden="true" />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                    {error && <p role="alert" className={responsiveText('text-sm text-[var(--danger)]', 'max-md:text-base')}>{error}</p>}
                    <div className="flex justify-end gap-2">
                        <Dialog.Close asChild>
                            <button type="button" className={responsiveText('rounded-xl border border-[var(--border)] px-4 py-2 text-sm', 'max-md:py-2.5 max-md:text-lg')}>Отмена</button>
                        </Dialog.Close>
                        <button type="button" onClick={save} className={responsiveText('rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-text)]', 'max-md:py-2.5 max-md:text-lg')}>Сохранить</button>
                    </div>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
