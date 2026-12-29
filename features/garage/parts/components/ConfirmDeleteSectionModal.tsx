'use client';

import { useState } from 'react';
import { FolderInput, Trash2, X } from 'lucide-react';
import SectionSelectDropdown from '@/features/garage/parts/components/SectionSelectDropdown';
import SubcategoryCreateModal from '@/features/garage/parts/components/SubcategoryCreateModal';

export const NEW_UNSORTED_DESTINATION = '__new_unsorted__';

type DestinationOption = {
    id: string;
    label: string;
};

type PendingAction =
    | { kind: 'move'; destinationId: string | null; destinationLabel: string }
    | { kind: 'cascade' }
    | { kind: 'empty' };

type Props = {
    open: boolean;
    name: string;
    itemCount: number;
    sectionCount: number;
    destinationOptions: DestinationOption[];
    defaultDestinationId: string | null;
    onCreateSection: (name: string) => string | null;
    onClose: () => void;
    onMoveAndDelete: (destinationId: string | null) => void;
    onDeleteAll: () => void;
};

export default function ConfirmDeleteSectionModal({ open, ...props }: Props) {
    if (!open) return null;
    return <ConfirmDeleteSectionModalContent key={props.name} {...props} />;
}

function ConfirmDeleteSectionModalContent({
                                               name,
                                               itemCount,
                                               sectionCount,
                                               destinationOptions,
                                               defaultDestinationId,
                                               onCreateSection,
                                               onClose,
                                               onMoveAndDelete,
                                               onDeleteAll,
                                           }: Omit<Props, 'open'>) {
    const initialDestination = defaultDestinationId
        && destinationOptions.some(option => option.id === defaultDestinationId)
        ? defaultDestinationId
        : destinationOptions[0]?.id ?? NEW_UNSORTED_DESTINATION;
    const [destinationId, setDestinationId] = useState(initialDestination);
    const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
    const [createSectionOpen, setCreateSectionOpen] = useState(false);

    const hasContents = itemCount > 0 || sectionCount > 0;
    const allDestinationOptions = destinationOptions.some(
        option => option.id === NEW_UNSORTED_DESTINATION,
    )
        ? destinationOptions
        : [
            ...destinationOptions,
            {
                id: NEW_UNSORTED_DESTINATION,
                label: 'Новый корневой раздел «Без раздела»',
            },
        ];
    const selectedDestination = allDestinationOptions.find(option => option.id === destinationId);

    const askToMove = () => {
        const destinationLabel = destinationId === NEW_UNSORTED_DESTINATION
            ? 'новый корневой раздел «Без раздела»'
            : `раздел «${selectedDestination?.label ?? ''}»`;
        setPendingAction({
            kind: 'move',
            destinationId: destinationId === NEW_UNSORTED_DESTINATION ? null : destinationId,
            destinationLabel,
        });
    };

    const confirmPendingAction = () => {
        if (!pendingAction) return;
        if (pendingAction.kind === 'move') onMoveAndDelete(pendingAction.destinationId);
        else if (pendingAction.kind === 'cascade') onDeleteAll();
        else onMoveAndDelete(null);
    };

    return (
        <div
            data-lock-page-scroll
            className="fixed inset-0 z-[120] flex items-center justify-center p-4"
        >
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="delete-section-title"
                className="relative max-h-full w-full max-w-md overflow-y-auto overscroll-contain rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 text-[var(--text)] shadow-2xl"
            >
                <div className="mb-4 flex items-start gap-3">
                    <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--danger)]/10 text-[var(--danger)]">
                        <Trash2 size={20} aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h3 id="delete-section-title" className="text-lg font-semibold leading-snug">
                            Удалить раздел «{name}»?
                        </h3>
                        <p className="mt-1.5 text-sm leading-5 text-[var(--text-muted)]">
                            {hasContents
                                ? 'Содержимое можно перенести в другой раздел или удалить вместе с этим.'
                                : 'Пустой раздел будет удалён из личного каталога.'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Закрыть"
                        className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text)]"
                    >
                        <X size={18} aria-hidden="true" />
                    </button>
                </div>

                {hasContents && (
                    <>
                        <div className="mb-4 rounded-2xl bg-[var(--bg-elevated)] px-4 py-3 text-sm text-[var(--text-muted)]">
                            {sectionCount > 0 && (
                                <div>
                                    Вложенных разделов:{' '}
                                    <span className="font-semibold text-[var(--text)]">{sectionCount}</span>
                                </div>
                            )}
                            {itemCount > 0 && (
                                <div>
                                    Запчастей внутри: <span className="font-semibold text-[var(--text)]">{itemCount}</span>
                                </div>
                            )}
                        </div>

                        <SectionSelectDropdown
                            id="delete-section-destination"
                            label="Куда перенести содержимое"
                            value={destinationId}
                            options={allDestinationOptions}
                            onChange={setDestinationId}
                            onCreate={() => setCreateSectionOpen(true)}
                            className="mb-4"
                        />
                    </>
                )}

                <div className="flex flex-col gap-2">
                    {hasContents && (
                        <button
                            type="button"
                            onClick={askToMove}
                            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--btn-primary)] px-4 py-3 text-sm font-semibold text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)] active:scale-[0.98]"
                        >
                            <FolderInput size={18} aria-hidden="true" />
                            Перенести и удалить
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => setPendingAction(hasContents ? { kind: 'cascade' } : { kind: 'empty' })}
                        className="min-h-12 w-full rounded-xl bg-[var(--danger)] px-4 py-3 text-sm font-semibold text-white transition hover:brightness-110 active:scale-[0.98]"
                    >
                        {hasContents ? 'Удалить всё вместе с разделом' : 'Удалить раздел'}
                    </button>

                    <button
                        type="button"
                        onClick={onClose}
                        className="min-h-11 w-full rounded-xl px-4 py-2.5 text-sm font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text)]"
                    >
                        Отмена
                    </button>
                </div>
            </div>

            {pendingAction && (
                <div className="fixed inset-0 z-[140] flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
                        onClick={() => setPendingAction(null)}
                    />

                    <div
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="confirm-delete-section-title"
                        className="relative w-full max-w-sm rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 text-[var(--text)] shadow-2xl"
                    >
                        <div className="mb-4 grid size-11 place-items-center rounded-xl bg-[var(--danger)]/10 text-[var(--danger)]">
                            <Trash2 size={20} aria-hidden="true" />
                        </div>

                        <h3 id="confirm-delete-section-title" className="text-xl font-semibold leading-snug">
                            Точно удалить «{name}»?
                        </h3>
                        <p className="mt-2 text-sm leading-5 text-[var(--text-muted)]">
                            {pendingAction.kind === 'move'
                                ? `Содержимое будет перенесено в ${pendingAction.destinationLabel}, после чего раздел «${name}» будет удалён.`
                                : pendingAction.kind === 'cascade'
                                    ? 'Раздел и всё его содержимое будут удалены. Это действие нельзя отменить.'
                                    : 'Пустой раздел будет удалён из личного каталога.'}
                        </p>

                        <div className="mt-5 flex gap-2">
                            <button
                                type="button"
                                onClick={() => setPendingAction(null)}
                                className="min-h-12 flex-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:opacity-80 active:scale-[0.98]"
                            >
                                Назад
                            </button>
                            <button
                                type="button"
                                onClick={confirmPendingAction}
                                className="min-h-12 flex-1 rounded-xl bg-[var(--danger)] px-3 py-2.5 text-sm font-bold text-white transition hover:brightness-110 active:scale-[0.98]"
                            >
                                Да, удалить
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <SubcategoryCreateModal
                open={createSectionOpen}
                elevated
                categoryName="Корневой раздел"
                suggestions={[]}
                existingNames={destinationOptions
                    .filter(option => !option.label.includes(' / '))
                    .map(option => option.label)}
                onClose={() => setCreateSectionOpen(false)}
                onSubmit={name => {
                    const createdId = onCreateSection(name);
                    if (createdId) setDestinationId(createdId);
                }}
            />
        </div>
    );
}
