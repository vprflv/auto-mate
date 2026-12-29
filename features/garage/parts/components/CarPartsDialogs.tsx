'use client';

import type { useCarPartsCard } from '@/features/garage/parts/hooks/useCarPartsCard';
import {
    getChildSections,
    getDescendantIds,
    getOrderedSectionOptions,
    sectionNameKey,
} from '@/features/garage/lib/personalCatalogSections';

import CategoryCreateModal from '@/features/garage/parts/components/CategoryCreateModal';
import ConfirmDeleteSectionModal from '@/features/garage/parts/components/ConfirmDeleteSectionModal';
import EditPartModal from '@/features/garage/parts/components/EditPartModal';
import SubcategoryCreateModal from '@/features/garage/parts/components/SubcategoryCreateModal';

type CardState = ReturnType<typeof useCarPartsCard>;

type Props = Pick<
    CardState,
    | 'items'
    | 'categories'
    | 'sections'
    | 'selectedSection'
    | 'editItem'
    | 'setEditItem'
    | 'saveItem'
    | 'deleteItem'
    | 'createCategory'
    | 'createStandaloneRootSection'
    | 'createSubcategory'
    | 'openSection'
    | 'getSectionDeleteSummary'
    | 'deleteSection'
> & {
    categoryModalOpen: boolean;
    onCloseCategoryModal: () => void;
    subcategoryModalOpen: boolean;
    onCloseSubcategoryModal: () => void;
    deleteSectionId: string | null;
    onCloseDeleteModal: () => void;
};

export default function CarPartsDialogs({
                                            items,
                                            categories,
                                            sections,
                                            selectedSection,
                                            editItem,
                                            setEditItem,
                                            saveItem,
                                            deleteItem,
                                            createCategory,
                                            createStandaloneRootSection,
                                            createSubcategory,
                                            openSection,
                                            getSectionDeleteSummary,
                                            deleteSection,
                                            categoryModalOpen,
                                            onCloseCategoryModal,
                                            subcategoryModalOpen,
                                            onCloseSubcategoryModal,
                                            deleteSectionId,
                                            onCloseDeleteModal,
                                        }: Props) {
    const isCreating = editItem !== null && !items.some(item => item.id === editItem.id);
    const siblingSections = selectedSection
        ? getChildSections(sections, selectedSection.id)
        : [];
    const sectionToDelete = deleteSectionId
        ? sections.find(section => section.id === deleteSectionId)
        : undefined;
    const deleteSummary = deleteSectionId
        ? getSectionDeleteSummary(deleteSectionId)
        : { itemCount: 0, sectionCount: 0, parentId: null };
    const parentSection = deleteSummary.parentId
        ? sections.find(section => section.id === deleteSummary.parentId)
        : undefined;
    const excludedDestinationIds = new Set(
        deleteSectionId ? getDescendantIds(sections, deleteSectionId) : [],
    );
    const destinationOptions = getOrderedSectionOptions(sections)
        .filter(option => !excludedDestinationIds.has(option.id));

    const handleSelectExistingCategory = (name: string) => {
        const existing = categories.find(
            category => sectionNameKey(category.label) === sectionNameKey(name),
        );
        if (existing) openSection(existing.id);
    };

    const handleSubmitChildSection = (name: string) => {
        if (!selectedSection) return;
        const existing = siblingSections.find(
            section => sectionNameKey(section.name) === sectionNameKey(name),
        );
        if (existing) {
            openSection(existing.id);
            return;
        }
        createSubcategory(name);
    };

    const closeAfterMove = (destinationId: string) => {
        if (!deleteSectionId) return;
        if (deleteSection(deleteSectionId, 'move', destinationId)) {
            onCloseDeleteModal();
        }
    };

    const closeAfterDeleteAll = () => {
        if (!deleteSectionId) return;
        if (deleteSection(deleteSectionId, 'cascade')) {
            onCloseDeleteModal();
        }
    };

    return (
        <>
            <EditPartModal
                sections={sections}
                open={Boolean(editItem)}
                item={editItem}
                isCreating={isCreating}
                onClose={() => setEditItem(null)}
                onSave={saveItem}
                onDelete={isCreating ? undefined : deleteItem}
                onCreateSection={name => createStandaloneRootSection(name)}
            />

            <CategoryCreateModal
                open={categoryModalOpen}
                existingCategories={categories.map(category => category.label)}
                onClose={onCloseCategoryModal}
                onCreate={createCategory}
                onSelectExisting={handleSelectExistingCategory}
            />

            <SubcategoryCreateModal
                open={subcategoryModalOpen && Boolean(selectedSection)}
                categoryName={selectedSection?.name ?? ''}
                suggestions={[]}
                existingNames={siblingSections.map(section => section.name)}
                onClose={onCloseSubcategoryModal}
                onSubmit={handleSubmitChildSection}
            />

            <ConfirmDeleteSectionModal
                open={Boolean(sectionToDelete)}
                name={sectionToDelete?.name ?? ''}
                itemCount={deleteSummary.itemCount}
                sectionCount={deleteSummary.sectionCount}
                destinationOptions={destinationOptions}
                defaultDestinationId={parentSection?.id ?? destinationOptions[0]?.id ?? null}
                onCreateSection={name => createStandaloneRootSection(
                    name,
                    excludedDestinationIds,
                )}
                onClose={onCloseDeleteModal}
                onMoveAndDelete={closeAfterMove}
                onDeleteAll={closeAfterDeleteAll}
            />
        </>
    );
}
