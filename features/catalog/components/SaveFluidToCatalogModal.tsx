'use client';

import { useId, useState } from 'react';
import { createPortal } from 'react-dom';

import type { CatalogArticle } from '@/types/catalog/catalog';
import { useSaveFluidToCatalogModal } from '../hooks/useSaveFluidToCatalogModal';
import SectionSelectDropdown from '@/features/garage/parts/components/SectionSelectDropdown';
import SubcategoryCreateModal from '@/features/garage/parts/components/SubcategoryCreateModal';

type Props = {
    carId: string;
    article: CatalogArticle;
    catalogPath: string[];
    onClose: () => void;
    onSaved: () => void;
};

export default function SaveFluidToCatalogModal({
    carId,
    article,
    catalogPath,
    onClose,
    onSaved,
}: Props) {
    const titleId = useId();
    const [createSectionParentId, setCreateSectionParentId] = useState<string | null | undefined>(undefined);
    const form = useSaveFluidToCatalogModal({
        carId,
        article,
        catalogPath,
        onSaved,
    });

    return createPortal(
        <div data-lock-page-scroll className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="relative z-10 flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--card)] text-[var(--text)] shadow-[0_20px_60px_rgba(0,0,0,0.25)]"
            >
                <div className="min-h-0 flex-1 overflow-y-auto">
            <form
                onSubmit={event => {
                    event.preventDefault();
                    void form.save();
                }}
                className="space-y-5 p-5 sm:p-6"
            >
                <div>
                    <h2 id={titleId} className="text-xl font-semibold">
                        Добавить жидкость в личный каталог
                    </h2>
                    <p className="mt-1 text-sm text-[var(--text-muted)]">
                        Выберите категорию и раздел, куда сохранить жидкость.
                    </p>
                </div>

                <div className="rounded-xl bg-[var(--bg-elevated)] p-3">
                    <p className="font-medium">{article.name}</p>
                    <p className="mt-1 text-sm text-[var(--text-muted)]">
                        {article.brand} · {article.oem}
                    </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <SectionSelectDropdown
                        id="save-fluid-category"
                        label="Категория"
                        value={form.selectedRootId}
                        options={form.rootOptions}
                        onChange={form.changeCategory}
                        onCreate={() => setCreateSectionParentId(null)}
                        multiline
                    />

                    <SectionSelectDropdown
                        id="save-fluid-section"
                        label="Раздел"
                        value={form.selectedSectionId}
                        options={form.sectionOptions}
                        onChange={form.changeSection}
                        searchable
                        searchPlaceholder="Поиск по разделам"
                        onCreate={() => setCreateSectionParentId(form.selectedSectionId || form.selectedRootId)}
                        createLabel="Создать вложенный раздел"
                        multiline
                    />
                </div>

                {catalogPath.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                            type="button"
                            onClick={form.applyCatalogPath}
                            className="text-sm font-medium text-[var(--link)] hover:underline"
                        >
                            Как в общем каталоге
                        </button>
                        <span className="text-xs text-[var(--text-muted)]">
                            Недостающие разделы будут созданы при сохранении.
                        </span>
                    </div>
                )}

                <div className="rounded-xl border border-[var(--border)] p-3 text-sm">
                    <p className="text-xs text-[var(--text-muted)]">
                        Место сохранения
                    </p>
                    <p className="mt-1">{form.path}</p>
                </div>

                {form.error && (
                    <p role="alert" className="text-sm text-[var(--danger)]">
                        {form.error}
                    </p>
                )}

                <div className="flex gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 rounded-xl border border-[var(--border)] px-4 py-3 text-sm"
                    >
                        Отмена
                    </button>

                    <button
                        type="submit"
                        className="flex-1 rounded-xl bg-[var(--btn-primary)] px-4 py-3 text-sm font-medium text-[var(--btn-primary-text)]"
                    >
                        Добавить
                    </button>
                </div>
            </form>
                </div>
            </div>

            <SubcategoryCreateModal
                open={createSectionParentId !== undefined}
                elevated
                categoryName={createSectionParentId === null
                    ? 'Корневой раздел'
                    : form.sections.find(section => section.id === createSectionParentId)?.name ?? 'Раздел'}
                suggestions={[]}
                existingNames={createSectionParentId === null
                    ? form.rootOptions.map(option => option.label)
                    : form.sections
                        .filter(section => section.parentId === createSectionParentId)
                        .map(section => section.name)}
                onClose={() => setCreateSectionParentId(undefined)}
                onSubmit={name => {
                    const createdId = createSectionParentId === null
                        ? form.createRootSection(name)
                        : createSectionParentId
                            ? form.createNestedSection(createSectionParentId, name)
                            : null;
                    if (createdId) form.changeSection(createdId);
                }}
            />
        </div>,
        document.body,
    );
}
