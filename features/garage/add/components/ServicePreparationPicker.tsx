'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import type { ServicePreparationItem } from '@/types';
import { PreparedItemLabel } from '@/features/garage/components/ServicePreparation';

export default function ServicePreparationPicker({ items, onAdd, disabled, initiallyOpen = false }: {
    items: ServicePreparationItem[];
    onAdd: (items: readonly ServicePreparationItem[]) => void;
    disabled: boolean;
    initiallyOpen?: boolean;
}) {
    const id = useId();
    const [open, setOpen] = useState(initiallyOpen);
    const [excluded, setExcluded] = useState<string[]>([]);
    const pickerRef = useRef<HTMLFieldSetElement>(null);

    useEffect(() => {
        if (!initiallyOpen) return;
        const frame = requestAnimationFrame(() => {
            const picker = pickerRef.current;
            picker?.focus({ preventScroll: true });
            picker?.scrollIntoView({ block: 'center' });
        });
        return () => cancelAnimationFrame(frame);
    }, [initiallyOpen]);

    if (!items.length) return null;
    const selected = items.filter(item => !excluded.includes(item.id));

    return (
        <div className="mb-4 space-y-3">
            <button type="button" aria-expanded={open} aria-controls={open ? id : undefined} disabled={disabled}
                onClick={() => { setExcluded([]); setOpen(value => !value); }}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm font-medium text-[var(--link)] hover:border-[var(--link)] disabled:opacity-60">
                <ClipboardList size={17} aria-hidden="true" />
                Заполнить из списка · {items.length}
            </button>
            {open && (
                <fieldset id={id} ref={pickerRef} tabIndex={-1} disabled={disabled} className="space-y-3 rounded-xl border border-[var(--border)] p-3">
                    <legend className="px-1 text-sm font-semibold">Подготовка к ТО</legend>
                    <div className="max-h-72 space-y-1 overflow-y-auto">
                        {items.map(item => (
                            <label key={item.id} className="flex items-start gap-3 rounded-lg p-2 hover:bg-[var(--bg-elevated)]">
                                <input type="checkbox" checked={!excluded.includes(item.id)}
                                    onChange={event => {
                                        const checked = event.target.checked;
                                        setExcluded(previous => checked ? previous.filter(id => id !== item.id) : [...previous, item.id]);
                                    }}
                                    className="mt-0.5 size-4 shrink-0 accent-[var(--link)]" />
                                <PreparedItemLabel item={item} />
                            </label>
                        ))}
                    </div>
                    <button type="button" disabled={!selected.length} onClick={() => { onAdd(selected); setOpen(false); }}
                        className="rounded-xl bg-[var(--btn-primary)] px-3 py-2 text-sm font-semibold text-[var(--btn-primary-text)] disabled:opacity-50">
                        Добавить выбранное в ТО
                    </button>
                </fieldset>
            )}
        </div>
    );
}
