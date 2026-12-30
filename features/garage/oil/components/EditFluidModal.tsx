'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { useEditFluidModal } from '../hooks/useEditFluidModal';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { CarFluidItem, CarFluidSection } from '@/types/oil';
import {
    getRootSection,
    getSectionOptionsWithinRoot,
    isRootSection,
} from '@/features/garage/lib/personalCatalogSections';
import SectionSelectDropdown from '@/features/garage/parts/components/SectionSelectDropdown';
import SubcategoryCreateModal from '@/features/garage/parts/components/SubcategoryCreateModal';
import EditFluidField from './EditFluidField';
import EditFluidModalActions from './EditFluidModalActions';
import EditFluidPhotoGallery from "@/features/garage/oil/components/EditFluidPhotoGallery";

type EditFluidModalProps = {
    open: boolean;
    item: CarFluidItem | null;
    onClose: () => void;
    sections: CarFluidSection[];
    onCreateRootSection: (name: string) => string | null;
    isCreating?: boolean;

    onSave: (item: CarFluidItem) => boolean | void;
    onDelete?: (id: string) => boolean | void;
};

export default function EditFluidModal(props: EditFluidModalProps) {
    if (!props.open || !props.item) return null;
    return <EditFluidModalContent key={props.item.id} {...props} item={props.item} />;
}

function EditFluidModalContent({
                                           isCreating = false,
                                           item,
                                           onClose,
                                           onSave,
                                           onDelete,
                                           sections,
                                           onCreateRootSection,
                                       }: Omit<EditFluidModalProps, 'open'> & { item: CarFluidItem }) {
    const [createSectionOpen, setCreateSectionOpen] = useState(false);
    const {
        name,
        setName,
        brand,
        setBrand,
        oemNumber,
        setOemNumber,
        spec,
        setSpec,
        volume,
        setVolume,
        sectionId,
        setSectionId,
        handlePhotoChange,
        removePhoto,
        isProcessingPhoto,
        handleSubmit,
        photos,
        activePhotoIndex,
        selectPhoto,
    } = useEditFluidModal({
        item,
        onClose,
        onSave,

    });

    useBodyScrollLock(true);

    const rootOptions = sections
        .filter(isRootSection)
        .map(section => ({
            id: section.id,
            label: section.name,
            fullLabel: section.name,
        }));
    const selectedRoot = sectionId ? getRootSection(sections, sectionId) : undefined;
    const selectedRootId = selectedRoot?.id ?? rootOptions[0]?.id ?? '';
    const sectionOptions = getSectionOptionsWithinRoot(sections, selectedRootId);
    const selectedSectionId = sectionOptions.some(option => option.id === sectionId)
        ? sectionId || selectedRootId
        : selectedRootId;

    const handleDelete = () => {
        if (!item?.id || !onDelete) return;

        if (onDelete(item.id) === false) return;

        onClose();
    };

    return (
        <div data-lock-page-scroll className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6">
            {/* Overlay */}
            <div
                className="absolute inset-0 z-0 bg-black/50 backdrop-blur-[2px]"
                onClick={onClose}
            />

            {/* Modal */}
            <div
                className="relative z-10 flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[var(--border)]/30 bg-[var(--card)] shadow-[0_20px_60px_rgba(0,0,0,0.25)]"
                onClick={(event) => event.stopPropagation()}
            >
                {/* Header */}
                <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)]/20 px-5 py-4">
                    <h3 className="text-lg font-semibold text-[var(--text)]">
                        {isCreating
                            ? 'Новая жидкость'
                            : 'Редактирование жидкости'}
                    </h3>

                    <button
                        type="button"
                        onClick={(event) => {
                            event.stopPropagation();
                            onClose();
                        }}
                        className="relative z-20 rounded-lg p-2 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text)] active:scale-95"
                        aria-label="Закрыть"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Scrollable content */}
                <div className="min-h-0 flex-1 overflow-y-auto p-5">
                    <form
                        id="edit-fluid-form"
                        onSubmit={handleSubmit}
                        className="space-y-4"
                    >
                        {item && (
                            <EditFluidPhotoGallery
                                name={name}
                                photos={photos}
                                activePhotoIndex={activePhotoIndex}
                                isProcessingPhoto={isProcessingPhoto}
                                onSelectPhoto={selectPhoto}
                                onPhotoChange={handlePhotoChange}
                                onRemovePhoto={removePhoto}
                            />
                        )}

                        <EditFluidField
                            id="fluid-name"
                            label="Название"
                            value={name}
                            onChange={(event) =>
                                setName(event.target.value)
                            }
                            placeholder="Например: Моторное масло"
                        />

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <SectionSelectDropdown
                                id="edit-fluid-category"
                                label="Категория"
                                value={selectedRootId}
                                options={rootOptions}
                                onChange={rootId => setSectionId(rootId)}
                                onCreate={() => setCreateSectionOpen(true)}
                                multiline
                            />

                            <SectionSelectDropdown
                                id="edit-fluid-section"
                                label="Раздел"
                                value={selectedSectionId}
                                options={sectionOptions}
                                onChange={setSectionId}
                                searchable
                                searchPlaceholder="Поиск по разделам"
                                multiline
                            />
                        </div>

                        <EditFluidField
                            id="fluid-brand"
                            label="Бренд"
                            value={brand}
                            onChange={(event) =>
                                setBrand(event.target.value)
                            }
                            placeholder="Например: Motul"
                        />

                        <EditFluidField
                            id="fluid-article"
                            label="Артикул"
                            value={oemNumber}
                            onChange={event => setOemNumber(event.target.value)}
                        />

                        <EditFluidField
                            id="fluid-spec"
                            label="Спецификация"
                            value={spec}
                            onChange={(event) =>
                                setSpec(event.target.value)
                            }
                            placeholder="Например: 5W-30, API SP"
                        />

                        <EditFluidField
                            id="fluid-volume"
                            label="Объём"
                            value={volume}
                            onChange={(event) =>
                                setVolume(event.target.value)
                            }
                            placeholder="Например: 4.5 л"
                        />
                    </form>
                </div>

                {/* Footer */}
                <div className="flex shrink-0 gap-3 border-t border-[var(--border)]/20 bg-[var(--card)] px-5 py-4">
                    <EditFluidModalActions
                        isEditing={!isCreating && Boolean(item)}
                        canDelete={!isCreating && Boolean(onDelete)}
                        isProcessingPhoto={isProcessingPhoto}
                        onDelete={handleDelete}
                        onClose={onClose}
                    />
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
                    const createdId = onCreateRootSection(name);
                    if (createdId) setSectionId(createdId);
                }}
            />
        </div>
    );
}
