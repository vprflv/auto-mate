'use client';

import { useEffect, useId, useRef } from 'react';
import { Pencil, Trash2, X } from 'lucide-react';

import type { ServiceRecord } from '@/types';
import { PartInstallationBadge } from '@/features/garage/components/PartInstallationBadge';
import { useBodyScrollLock } from '@/features/garage/oil/hooks/useBodyScrollLock';
import ServicePhotoViewer from './ServicePhotoViewer';

type Props = {
    record: ServiceRecord;
    onClose: () => void;
    onEdit: () => void;
    onDelete: () => void;
};

export default function ServiceRecordDetailsDialog({ record, onClose, onEdit, onDelete }: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    useBodyScrollLock(true);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        dialog.showModal();
        return () => dialog.close();
    }, []);

    function dismiss(afterClose: () => void) {
        dialogRef.current?.close();
        afterClose();
    }

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            onCancel={event => {
                if (event.target !== event.currentTarget) return;
                event.preventDefault();
                dismiss(onClose);
            }}
            onClick={event => {
                if (event.target === event.currentTarget) dismiss(onClose);
            }}
            className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-xl rounded-3xl border border-[var(--border)] bg-[var(--card)] p-0 text-[var(--text)] shadow-xl backdrop:bg-black/60"
        >
            <div className="flex max-h-[85dvh] flex-col">
                <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border)]/30 px-4 py-3 sm:px-5">
                    <div className="min-w-0 pt-1">
                        <h3 id={titleId} className="wrap-anywhere text-lg font-semibold">{record.title}</h3>
                        <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-[var(--text-muted)]">
                            <time dateTime={record.date}>{new Date(record.date).toLocaleDateString('ru-RU')}</time>
                            {record.mileage != null && <span>{record.mileage.toLocaleString('ru-RU')} км</span>}
                        </p>
                    </div>
                    <button type="button" aria-label="Закрыть" onClick={() => dismiss(onClose)}
                        className="grid size-11 shrink-0 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]">
                        <X size={20} aria-hidden="true" />
                    </button>
                </header>

                <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
                    {record.cost != null && (
                        <p className="text-sm font-semibold">Стоимость {record.cost.toLocaleString('ru-RU')} ₽</p>
                    )}
                    {record.description && (
                        <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm text-[var(--text-muted)]">{record.description}</p>
                    )}
                    {Array.isArray(record.parts) && record.parts.length > 0 && (
                        <div className="mt-4">
                            <h4 className="mb-2 text-sm font-semibold">Запчасти и жидкости</h4>
                            <ul className="divide-y divide-[var(--border)]/30 rounded-xl bg-[var(--bg-elevated)] px-3">
                                {record.parts.map(part => (
                                    <li key={part.id} className="wrap-anywhere py-2.5 text-sm text-[var(--text-muted)]">
                                        {part.quantity}× {part.name}
                                        {part.brand ? ` (${part.brand})` : ''}
                                        {part.oemNumber ? ` • ${part.oemNumber}` : ''}
                                        {part.itemType === 'fluid' && part.spec ? ` • Спецификация: ${part.spec}` : ''}
                                        {part.itemType === 'fluid' && part.volume ? ` • ${part.volume}` : ''}
                                        {part.itemType === 'fluid' && part.fillCapacity ? ` • Заправочный объём: ${part.fillCapacity}` : ''}
                                        <PartInstallationBadge value={part} />
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    {Array.isArray(record.photos) && record.photos.length > 0 && <ServicePhotoViewer photos={record.photos} />}
                </div>

                <footer className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-t border-[var(--border)]/30 px-4 py-2 sm:px-5">
                    <button type="button" onClick={() => dismiss(onEdit)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-[var(--link)] hover:bg-[var(--bg-elevated)]">
                        <Pencil size={16} aria-hidden="true" />
                        Редактировать
                    </button>
                    <button type="button" onClick={() => dismiss(onDelete)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm text-[var(--danger)] hover:bg-[var(--bg-elevated)]">
                        <Trash2 size={16} aria-hidden="true" />
                        Удалить
                    </button>
                </footer>
            </div>
        </dialog>
    );
}
