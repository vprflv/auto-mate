'use client';

import { useRef } from 'react';
import { Gauge } from 'lucide-react';
import { AlertDialog } from 'radix-ui';

const mileageFormat = new Intl.NumberFormat('ru-RU');

export type MileageConfirmation = { mileage: number | undefined; previousMileage?: number };

export default function MileageConfirmationDialog({ confirmation, onConfirm, onCancel, onReturnToMileage }: {
    confirmation: MileageConfirmation | null;
    onConfirm: () => void | Promise<void>;
    onCancel: () => void;
    onReturnToMileage: () => void;
}) {
    const cancelled = useRef(false);
    const mileage = confirmation?.mileage;
    const previousMileage = confirmation?.previousMileage;
    const title = previousMileage !== undefined ? 'Пробег ниже сохранённого'
        : mileage === undefined ? 'Пробег не указан' : 'Оставить текущий пробег?';
    const action = previousMileage !== undefined ? 'Сохранить меньший пробег'
        : mileage === undefined ? 'Сохранить без пробега' : 'Оставить и сохранить';

    return (
        <AlertDialog.Root open={confirmation !== null} onOpenChange={open => {
            if (open) return;
            cancelled.current = true;
            onCancel();
        }}>
            <AlertDialog.Portal>
                <AlertDialog.Overlay className="fixed inset-0 z-[300] bg-black/60 backdrop-blur-sm" />
                <AlertDialog.Content
                    onCloseAutoFocus={event => {
                        event.preventDefault();
                        if (cancelled.current) onReturnToMileage();
                        cancelled.current = false;
                    }}
                    className="fixed left-1/2 top-1/2 z-[301] max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-y-auto rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 text-[var(--text)] shadow-2xl"
                >
                    <div className="flex items-center gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--link)]/10 text-[var(--link)]">
                            <Gauge size={21} aria-hidden="true" />
                        </span>
                        <AlertDialog.Title className="text-lg font-semibold">{title}</AlertDialog.Title>
                    </div>
                    <AlertDialog.Description className="text-sm leading-relaxed text-[var(--text-muted)]">
                        {mileage === undefined ? 'Можно указать пробег или сохранить запись ТО без него.'
                            : previousMileage !== undefined ? (
                                <>Введённый пробег <strong className="text-[var(--text)]">{mileageFormat.format(mileage)} км</strong> ниже сохранённого <strong className="text-[var(--text)]">{mileageFormat.format(previousMileage)} км</strong>. Проверьте значение перед сохранением.</>
                            ) : (
                                <>Запись ТО будет сохранена с пробегом <strong className="text-[var(--text)]">{mileageFormat.format(mileage)} км</strong>.</>
                            )}
                    </AlertDialog.Description>
                    <div className="flex flex-wrap justify-end gap-2">
                        <AlertDialog.Cancel type="button" className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium hover:border-[var(--link)]">
                            Изменить пробег
                        </AlertDialog.Cancel>
                        <AlertDialog.Action type="button" onClick={event => {
                            event.preventDefault();
                            void onConfirm();
                        }} className="rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]">
                            {action}
                        </AlertDialog.Action>
                    </div>
                </AlertDialog.Content>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    );
}
