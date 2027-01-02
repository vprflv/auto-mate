'use client';

import { useState } from 'react';
import { ChevronRight, Droplets, FolderPlus } from 'lucide-react';

import type { CarFluids } from '@/types/oil';
import type { CarSummaryInfo } from '@/features/garage/components/CarPartsCard';

import {
    getDescendantIds,
    getOrderedSectionOptions,
} from '@/features/garage/lib/personalCatalogSections';
import ConfirmDeleteSectionModal from '@/features/garage/parts/components/ConfirmDeleteSectionModal';
import CategoryOrderHistoryDialog from '@/features/garage/parts/components/CategoryOrderHistoryDialog';
import SubcategoryCreateModal from '@/features/garage/parts/components/SubcategoryCreateModal';
import { useHorizontalScrollIndicator } from '@/features/garage/parts/hooks/useHorizontalScrollIndicator';
import { useCarFluidsCard } from '../hooks/useCarFluidsCard';

import {
    FluidCategoryCreateModal,
    FluidDeleteModal,
} from './FluidCategoryModals';
import EditFluidModal from './EditFluidModal';
import FluidCard from './FluidCard';
import FluidSectionContent from './FluidSectionContent';
import PersonalCatalogSearchResults from '@/features/garage/components/PersonalCatalogSearchResults';
import { createPersonalCatalogMatcher } from '@/features/garage/lib/personalCatalogSearch';

type Props = {
    carId: string;
    carInfo?: CarSummaryInfo;
    fluids?: CarFluids;
    search?: string;
    onUpdateFluids?: (fluids: CarFluids) => void;
};

export default function CarFluidsCard(props: Props) {
    const card = useCarFluidsCard(props);
    const search = props.search ?? '';
    const categoryScrollKey = card.categories.map(category => category.id).join('|');
    const {
        viewportRef,
        horizontalScrolling,
        scrollbar,
        canScrollRight,
        scrollHintDismissed,
        handleHorizontalScroll,
        scrollRight,
    } = useHorizontalScrollIndicator<HTMLDivElement>(categoryScrollKey);

    const [createForCar, setCreateForCar] = useState<string | null>(null);
    const [subcategoryModalOpen, setSubcategoryModalOpen] = useState(false);
    const [deleteSectionId, setDeleteSectionId] = useState<string | null>(null);
    const [deleteFluidTarget, setDeleteFluidTarget] = useState<{
        carId: string;
        id: string;
    } | null>(null);

    const fluidToDelete = deleteFluidTarget?.carId === props.carId
        ? card.items.find(item => item.id === deleteFluidTarget.id)
        : undefined;
    const sectionToDelete = deleteSectionId
        ? card.sections.find(section => section.id === deleteSectionId)
        : undefined;
    const deleteSummary = deleteSectionId
        ? card.getSectionDeleteSummary(deleteSectionId)
        : { itemCount: 0, sectionCount: 0, parentId: null };
    const parentSection = deleteSummary.parentId
        ? card.sections.find(section => section.id === deleteSummary.parentId)
        : undefined;
    const excludedDestinationIds = new Set(
        deleteSectionId ? getDescendantIds(card.sections, deleteSectionId) : [],
    );
    const destinationOptions = getOrderedSectionOptions(card.sections)
        .filter(option => !excludedDestinationIds.has(option.id));

    const matchesSearch = createPersonalCatalogMatcher(search);
    const results = search ? card.items.filter(item => matchesSearch(
        [item.name, item.brand, item.spec],
        [item.oemNumber, item.spec],
    )) : [];

    function renderFluid(item: (typeof card.items)[number]) {
        return (
            <FluidCard
                key={item.id}
                item={item}
                onClick={() => card.openEdit(item)}
                onDelete={id => setDeleteFluidTarget({ carId: props.carId, id })}
            />
        );
    }

    function renderCategory(option: (typeof card.categories)[number]) {
        const active = option.id === card.category;

        return (
            <div
                key={option.id}
                className={[
                    'flex shrink-0 items-center rounded-xl transition-colors md:w-full',
                    active
                        ? 'bg-[var(--btn-primary)] text-[var(--btn-primary-text)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] md:bg-transparent md:hover:bg-[var(--bg-elevated)] md:hover:text-[var(--text)]',
                ].join(' ')}
            >
                <button
                    type="button"
                    onClick={() => card.openSection(option.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 px-3 py-3 text-left text-sm font-medium"
                >
                    <span>
                        {option.isCustom && '★ '}
                        {option.label}
                    </span>
                </button>
            </div>
        );
    }

    function renderCreateCategoryButton(className = '') {
        return (
            <button
                type="button"
                onClick={() => setCreateForCar(props.carId)}
                className={`flex shrink-0 items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] px-3 py-3 text-sm text-[var(--text-muted)] transition-colors hover:border-[var(--link)] hover:text-[var(--text)] ${className}`}
            >
                <FolderPlus size={17} aria-hidden="true" />
                Создать категорию
            </button>
        );
    }

    return (
        <section className="transition-colors duration-200">
            <div className="flex items-center gap-3 rounded-t-3xl border border-[var(--border)] bg-[var(--card)] px-5 py-4">
                <Droplets
                    size={24}
                    className="text-[var(--link)]"
                    aria-hidden="true"
                />

                <div className="min-w-0">
                    <h2 className="text-lg font-semibold text-[var(--text)]">
                        Масла и техжидкости
                    </h2>

                    <p className="text-sm text-[var(--text-muted)]">
                        Спецификации и жидкости автомобиля
                    </p>
                </div>

                <div className="ml-auto flex shrink-0 items-center gap-2">
                    <button
                        type="button"
                        aria-label="Создать категорию"
                        title="Создать категорию"
                        onClick={() => setCreateForCar(props.carId)}
                        className="inline-grid size-11 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--bg-elevated)] md:hidden"
                    >
                        <FolderPlus size={20} aria-hidden="true" />
                    </button>
                    <CategoryOrderHistoryDialog
                        key={props.carId}
                        compactOnMobile
                        getCategories={() => card.categories}
                        onSave={card.saveCategoryOrder}
                    />
                </div>
            </div>

            {search && (
                <div className="rounded-b-3xl border border-t-0 border-[var(--border)] bg-[var(--card)]">
                    <PersonalCatalogSearchResults>
                        {results.map(renderFluid)}
                    </PersonalCatalogSearchResults>
                </div>
            )}

            <div className={search ? 'hidden' : ''}>
                <div className="border-x border-b border-[var(--border)] bg-[var(--card)] p-3 md:hidden">
                    <div className="relative">
                        <div
                            ref={viewportRef}
                            role="group"
                            aria-label="Категории жидкостей"
                            className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                            onScroll={handleHorizontalScroll}
                        >
                            {card.categories.map(renderCategory)}
                        </div>

                        {canScrollRight && !scrollHintDismissed && (
                            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-4">
                                <button
                                    type="button"
                                    onClick={scrollRight}
                                    aria-label="Показать следующие категории"
                                    title="Показать следующие категории"
                                    className="pointer-events-auto grid size-11 shrink-0 place-items-center text-[var(--btn-primary)] transition-transform active:scale-95"
                                >
                                    <ChevronRight
                                        size={32}
                                        strokeWidth={3.5}
                                        aria-hidden="true"
                                        className="motion-safe:animate-pulse"
                                    />
                                </button>
                            </div>
                        )}

                        <div
                            aria-hidden="true"
                            data-visible={horizontalScrolling}
                            className={`pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden rounded-full transition-opacity duration-300 ${horizontalScrolling ? 'opacity-100' : 'opacity-0'}`}
                        >
                            <span
                                className="absolute inset-y-0 rounded-full bg-[var(--btn-primary)]"
                                style={{ width: `${scrollbar.width}%`, left: `${scrollbar.left}%` }}
                            />
                        </div>
                    </div>
                </div>

                <div className="flex min-h-[320px]">
                    <nav
                        aria-label="Категории жидкостей"
                        className="hidden md:sticky md:top-[calc(var(--app-header-height,0px)+1rem)] md:block md:max-h-[calc(100dvh-var(--app-header-height,0px)-2rem)] md:w-56 md:shrink-0 md:self-start md:overflow-y-auto md:overscroll-contain md:rounded-bl-3xl md:border-l md:border-b md:border-[var(--border)] md:bg-[var(--bg-elevated)]/30 md:p-3"
                    >
                        <div className="flex flex-col gap-2">
                            {card.categories.map(renderCategory)}
                            {renderCreateCategoryButton('md:w-full')}
                        </div>
                    </nav>

                    <div className="min-w-0 flex-1 rounded-b-3xl border-x border-b border-[var(--border)] bg-[var(--card)]">
                        <FluidSectionContent
                            selectedSection={card.selectedSection}
                            childSections={card.childSections}
                            sectionItems={card.displayItems}
                            sectionStats={card.sectionStats}
                            onBack={card.back}
                            onOpenSection={card.openSection}
                            onCreateChildSection={() => setSubcategoryModalOpen(true)}
                            onAddFluid={card.openCreate}
                            onDeleteSection={setDeleteSectionId}
                            onEditFluid={card.openEdit}
                            onDeleteFluid={id => setDeleteFluidTarget({ carId: props.carId, id })}
                        />
                    </div>
                </div>
            </div>

            <EditFluidModal
                open={Boolean(card.editItem)}
                item={card.editItem}
                isCreating={card.isCreating}
                sections={card.sections}
                onCreateRootSection={name => card.createStandaloneRootSection(name)}
                onClose={card.closeEdit}
                onSave={card.saveItem}
                onDelete={card.isCreating ? undefined : card.deleteItem}
            />

            <FluidCategoryCreateModal
                open={createForCar === props.carId}
                options={card.suggestedCategories}
                activeIds={card.categories.map(option => option.id)}
                onClose={() => setCreateForCar(null)}
                onSelect={card.openSection}
                onCreate={card.createCategory}
            />

            <SubcategoryCreateModal
                open={subcategoryModalOpen && Boolean(card.selectedSection)}
                categoryName={card.selectedSection?.name ?? ''}
                suggestions={[]}
                existingNames={card.childSections.map(section => section.name)}
                onClose={() => setSubcategoryModalOpen(false)}
                onSubmit={name => card.createSubcategory(name)}
            />

            <ConfirmDeleteSectionModal
                open={Boolean(sectionToDelete)}
                name={sectionToDelete?.name ?? ''}
                itemCount={deleteSummary.itemCount}
                sectionCount={deleteSummary.sectionCount}
                itemLabel="Жидкостей"
                destinationOptions={destinationOptions}
                defaultDestinationId={parentSection?.id ?? destinationOptions[0]?.id ?? null}
                onCreateSection={name => card.createStandaloneRootSection(
                    name,
                    excludedDestinationIds,
                )}
                onClose={() => setDeleteSectionId(null)}
                onMoveAndDelete={destinationId => {
                    if (deleteSectionId && card.deleteSection(deleteSectionId, 'move', destinationId)) {
                        setDeleteSectionId(null);
                    }
                }}
                onDeleteAll={() => {
                    if (deleteSectionId && card.deleteSection(deleteSectionId, 'cascade')) {
                        setDeleteSectionId(null);
                    }
                }}
            />

            <FluidDeleteModal
                target={fluidToDelete}
                onClose={() => setDeleteFluidTarget(null)}
                onConfirm={() => fluidToDelete ? card.deleteItem(fluidToDelete.id) : false}
            />
        </section>
    );
}
