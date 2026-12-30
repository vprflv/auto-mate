'use client';

import { useState } from 'react';
import Image from 'next/image';
import { createPortal } from 'react-dom';
import type { CarPartItem, CarPartSection } from '@/types';

import { useEditPartModal } from '@/features/garage/parts/hooks/useEditPartModal';
import {PartInstallationFields} from "@/features/garage/components/PartInstallationFields";
import {
    getRootSection,
    getSectionOptionsWithinRoot,
    isRootSection,
} from '@/features/garage/lib/personalCatalogSections';
import SectionSelectDropdown from '@/features/garage/parts/components/SectionSelectDropdown';
import SubcategoryCreateModal from '@/features/garage/parts/components/SubcategoryCreateModal';

type Props = {
    sections: CarPartSection[];
    item: CarPartItem | null;
    open: boolean;
    isCreating: boolean;
    onClose: () => void;
    onSave: (item: CarPartItem) => void;
    onDelete?: (id: string) => void;
    onCreateSection: (name: string) => string | null;
};

export default function EditPartModal(props: Props) {
    if (!props.open || !props.item) return null;
    return <EditPartModalContent key={props.item.id} {...props} item={props.item} />;
}

function EditPartModalContent({
                                  sections,
                                  item,
                                  isCreating,
                                  onClose,
                                  onSave,
                                  onDelete,
                                  onCreateSection,
                              }: Omit<Props, 'open'> & { item: CarPartItem }) {
    const [createSectionOpen, setCreateSectionOpen] = useState(false);
    const {
        form,
        set,
        handleSave,
        handlePhotoChange,
        removePhoto,
    } = useEditPartModal({
        item,
        onSave,
        onClose,
    });

    if (!form) return null;

    const articleField = item?.analogNumber?.trim() ? 'analogNumber' : 'oemNumber';
    const rootOptions = sections
        .filter(isRootSection)
        .map(section => ({
            id: section.id,
            label: section.name,
            fullLabel: section.name,
        }));
    const selectedRoot = form.sectionId ? getRootSection(sections, form.sectionId) : undefined;
    const selectedRootId = selectedRoot?.id ?? rootOptions[0]?.id ?? '';
    const sectionOptions = getSectionOptionsWithinRoot(sections, selectedRootId);
    const selectedSectionId = sectionOptions.some(option => option.id === form.sectionId)
        ? form.sectionId ?? selectedRootId
        : selectedRootId;

    return createPortal(
        <div
            data-lock-page-scroll
            className="fixed inset-0 z-50 flex items-end justify-center pt-[calc(var(--app-header-height,0px)+0.75rem)] sm:items-center sm:pb-3"
        >
            <div
                className="absolute inset-0 bg-black/60"
                onClick={onClose}
            />

            <div className="relative max-h-full w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border border-[var(--border)]/30 bg-[var(--card)] p-5 space-y-4 shadow-[0_20px_60px_rgba(0,0,0,0.25)] sm:max-w-xl sm:rounded-3xl">
                <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold text-[var(--text)]">
                        {isCreating ? 'Добавить запчасть' : 'Редактировать'}
                    </h3>

                    <button
                        type="button"
                        onClick={onClose}
                        className="text-sm text-[var(--text-muted)] transition hover:text-[var(--text)]"
                    >
                        Закрыть
                    </button>
                </div>

                {/* Фото */}
                <div>
                    <label className="mb-2 block text-xs text-[var(--text-muted)]">
                        Фото
                    </label>

                    <div className="flex items-center gap-4">
                        <div className="relative size-20 shrink-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]">
                            <Image
                                src={form.photo || '/images/parts-photo-placeholder.webp'}
                                alt=""
                                fill
                                unoptimized
                                className={form.photo ? 'object-cover' : 'object-contain p-1'}
                            />
                        </div>

                        <div className="flex flex-col gap-2">
                            <label className="cursor-pointer text-sm text-[var(--link)] transition hover:text-[var(--btn-primary-hover)]">
                                {form.photo
                                    ? 'Заменить фото'
                                    : 'Добавить фото'}

                                <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                        const file =
                                            e.target.files?.[0];

                                        if (!file) return;

                                        handlePhotoChange(file);
                                    }}
                                />
                            </label>

                            {form.photo && (
                                <button
                                    type="button"
                                    onClick={removePhoto}
                                    className="text-left text-sm text-[var(--danger)] transition hover:opacity-80"
                                >
                                    Удалить фото
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <SectionSelectDropdown
                        id="edit-part-category"
                        label="Категория"
                        value={selectedRootId}
                        options={rootOptions}
                        onChange={rootId => set({ sectionId: rootId })}
                        onCreate={() => setCreateSectionOpen(true)}
                        multiline
                    />

                    <SectionSelectDropdown
                        id="edit-part-section"
                        label="Раздел"
                        value={selectedSectionId}
                        options={sectionOptions}
                        onChange={sectionId => set({ sectionId })}
                        searchable
                        searchPlaceholder="Поиск по разделам"
                        multiline
                    />
                </div>

                <PartInstallationFields
                    partName={form.name}
                    value={form}
                    onChange={patch => set(patch)}
                />

                {/* Название */}
                <div>
                    <label className="mb-1 block text-xs text-[var(--text-muted)]">
                        Название *
                    </label>

                    <input
                        value={form.name}
                        onChange={(e) =>
                            set({ name: e.target.value })
                        }
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text)] outline-none transition focus:border-[var(--btn-primary)]"
                    />
                </div>

                {/* Бренд / количество */}
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="mb-1 block text-xs text-[var(--text-muted)]">
                            Бренд
                        </label>

                        <input
                            value={form.brand || ''}
                            onChange={(e) =>
                                set({
                                    brand: e.target.value,
                                })
                            }
                            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text)] outline-none transition focus:border-[var(--btn-primary)]"
                        />
                    </div>

                    <div>
                        <label className="mb-1 block text-xs text-[var(--text-muted)]">
                            Кол-во
                        </label>

                        <input
                            type="number"
                            min={1}
                            value={form.quantity ?? 1}
                            onChange={(e) =>
                                set({
                                    quantity:
                                        Number(
                                            e.target.value
                                        ) || 1,
                                })
                            }
                            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text)] outline-none transition focus:border-[var(--btn-primary)]"
                        />
                    </div>
                </div>

                <label className="block">
                    <span className="mb-1 block text-xs text-[var(--text-muted)]">Артикул</span>
                    <input
                        value={form[articleField] ?? ''}
                        onChange={(event) => set({ [articleField]: event.target.value })}
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text)] outline-none transition focus:border-[var(--btn-primary)]"
                    />
                </label>

                {/* Заметка */}
                <div>
                    <label className="mb-1 block text-xs text-[var(--text-muted)]">
                        Заметка
                    </label>

                    <input
                        value={form.notes || ''}
                        onChange={(e) =>
                            set({
                                notes: e.target.value,
                            })
                        }
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text)] outline-none transition focus:border-[var(--btn-primary)]"
                    />
                </div>

                {/* Кнопки */}
                <div className="flex gap-3 pt-2">
                    {onDelete && (
                        <button
                            type="button"
                            onClick={() => {
                                onDelete(form.id);
                                onClose();
                            }}
                            className="rounded-2xl border border-[var(--danger)]/40 px-4 py-3 text-sm text-[var(--danger)] transition hover:bg-[var(--danger)]/10 active:scale-[0.98]"
                        >
                            Удалить
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] py-3 text-sm text-[var(--text-muted)] transition hover:text-[var(--text)] active:scale-[0.98]"
                    >
                        Отмена
                    </button>

                    <button
                        type="button"
                        onClick={handleSave}
                        className="flex-1 rounded-2xl bg-[var(--btn-primary)] py-3 text-sm text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)] active:scale-[0.98]"
                    >
                        {isCreating ? 'Добавить' : 'Сохранить'}
                    </button>
                </div>
            </div>

            <SubcategoryCreateModal
                open={createSectionOpen}
                elevated
                categoryName="Корневой раздел"
                suggestions={[]}
                existingNames={rootOptions.map(option => option.label)}
                onClose={() => setCreateSectionOpen(false)}
                onSubmit={name => {
                    const createdId = onCreateSection(name);
                    if (createdId) set({ sectionId: createdId });
                }}
            />
        </div>,
        document.body
    );
}
