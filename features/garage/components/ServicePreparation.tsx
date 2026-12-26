'use client';

import Link from 'next/link';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { Check, ClipboardPlus } from 'lucide-react';
import { toast } from 'sonner';
import type { ServicePreparationItem } from '@/types';
import { flushGarageChanges } from '@/features/garage/add/lib/storage';
import { PartInstallationBadge } from '@/features/garage/components/PartInstallationBadge';
import {
    preparationMatches, prepareServiceItem, writeServicePreparation, type PreparationSource,
} from '@/features/garage/lib/servicePreparation';

const PreparationContext = createContext<{
    items: ServicePreparationItem[];
    saving: boolean;
    toggle: (source: PreparationSource) => void;
    remove: (id: string) => void;
} | null>(null);

export function ServicePreparationProvider({ carId, items, children }: {
    carId: string;
    items: ServicePreparationItem[];
    children: ReactNode;
}) {
    const pending = useRef(false);
    const [saving, setSaving] = useState(false);

    async function update(transform: (items: ServicePreparationItem[]) => ServicePreparationItem[]) {
        if (pending.current) return;
        pending.current = true;
        setSaving(true);
        try {
            writeServicePreparation(carId, transform);
            await flushGarageChanges();
        } catch {
            toast.error('Не удалось обновить список подготовки к ТО.');
        } finally {
            pending.current = false;
            setSaving(false);
        }
    }

    function toggle(source: PreparationSource) {
        void update(previous => previous.some(item => preparationMatches(item, source))
            ? previous.filter(item => !preparationMatches(item, source))
            : [...previous, prepareServiceItem(source)]);
    }

    function remove(id: string) {
        void update(previous => previous.filter(item => item.id !== id));
    }

    return <PreparationContext.Provider value={{ items, saving, toggle, remove }}>{children}</PreparationContext.Provider>;
}

export function PrepareForServiceButton({ source }: { source: PreparationSource }) {
    const preparation = useContext(PreparationContext);
    if (!preparation) return null;
    const added = preparation.items.some(item => preparationMatches(item, source));
    const Icon = added ? Check : ClipboardPlus;

    return (
        <button type="button" aria-pressed={added} disabled={preparation.saving}
            aria-label={`В ТО: ${source.item.name}`}
            onClick={() => preparation.toggle(source)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-medium hover:border-[var(--link)] disabled:opacity-60 max-sm:min-h-11 max-sm:px-4 max-sm:text-base ${added ? 'bg-[var(--link)]/10 text-[var(--link)]' : 'bg-[var(--bg-elevated)] text-[var(--text)]'}`}>
            <Icon className="size-[18px] sm:size-4" aria-hidden="true" />
            {added ? 'В списке ТО' : 'В ТО'}
        </button>
    );
}

export function PreparedItemLabel({ item }: { item: ServicePreparationItem }) {
    const amount = item.itemType === 'fluid' ? item.volume : `${item.quantity} шт.`;
    const details = [item.brand, item.oemNumber ?? item.spec, amount].filter(Boolean).join(' · ');
    return (
        <span className="min-w-0 space-y-1">
            <span className="block break-words text-sm font-semibold text-[var(--text)]">{item.name}</span>
            {details && <span className="block break-words text-xs text-[var(--text-muted)]">{details}</span>}
            <PartInstallationBadge value={item} />
        </span>
    );
}

export function ServicePreparationList({ carId }: { carId: string }) {
    const preparation = useContext(PreparationContext);
    if (!preparation) return null;
    if (!preparation.items.length) {
        return <p className="rounded-2xl border border-dashed border-[var(--border)] p-5 text-sm text-[var(--text-muted)]">
            Добавляйте запчасти, масла и жидкости кнопкой «В ТО» в личном каталоге.
        </p>;
    }

    return (
        <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
            <ul className="divide-y divide-[var(--border)]">
                {preparation.items.map(item => (
                    <li key={item.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <PreparedItemLabel item={item} />
                        <button type="button" onClick={() => preparation.remove(item.id)} disabled={preparation.saving}
                            aria-label={`Убрать из подготовки к ТО: ${item.name}`}
                            className="shrink-0 rounded-lg px-2 py-1 text-sm text-[var(--danger)] hover:bg-[var(--danger)]/10 disabled:opacity-60">
                            Убрать
                        </button>
                    </li>
                ))}
            </ul>
            <Link href={`/garage/${carId}/service/add?preparation=1`}
                className="inline-flex rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-text)]">
                Создать запись ТО
            </Link>
        </div>
    );
}
