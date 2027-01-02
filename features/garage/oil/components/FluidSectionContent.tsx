'use client';

import { ArrowLeft, GitBranchPlus, Plus, Trash2 } from 'lucide-react';

import type { CarFluidItem, CarFluidSection } from '@/types/oil';
import type { SectionStats } from '@/features/garage/lib/personalCatalogSections';

import CarPartsSectionCard from '@/features/garage/parts/components/CarPartsSectionCard';
import FluidCard from './FluidCard';

type Props = {
    selectedSection: CarFluidSection | null;
    childSections: CarFluidSection[];
    sectionItems: CarFluidItem[];
    sectionStats: Map<string, SectionStats>;
    onBack: () => void;
    onOpenSection: (id: string) => void;
    onCreateChildSection: () => void;
    onAddFluid: () => void;
    onDeleteSection: (id: string) => void;
    onEditFluid: (item: CarFluidItem) => void;
    onDeleteFluid: (id: string) => void;
};

function getChildCountLabel(stats?: SectionStats): string {
    if (!stats || (stats.totalParts === 0 && stats.totalSections === 0)) return 'Пусто';
    const fluids = stats.totalParts > 0 ? `Жидкостей: ${stats.totalParts}` : '';
    const nested = stats.totalSections > 0 ? `разделов: ${stats.totalSections}` : '';
    return [fluids, nested].filter(Boolean).join(' · ');
}

export default function FluidSectionContent({
    selectedSection,
    childSections,
    sectionItems,
    sectionStats,
    onBack,
    onOpenSection,
    onCreateChildSection,
    onAddFluid,
    onDeleteSection,
    onEditFluid,
    onDeleteFluid,
}: Props) {
    if (!selectedSection) {
        return (
            <div className="flex min-h-[280px] items-center justify-center p-4 text-center text-sm text-[var(--text-muted)] md:p-5">
                Выберите или добавьте категорию жидкости
            </div>
        );
    }

    const currentStats = sectionStats.get(selectedSection.id);
    const isEmpty = childSections.length === 0 && sectionItems.length === 0;

    return (
        <div className="p-4 md:p-5">
            <div className="flex min-h-[280px] flex-col">
                <div className="mb-4 flex items-center gap-3">
                    <button
                        type="button"
                        onClick={onBack}
                        aria-label={selectedSection.parentId ? 'Назад к родительскому разделу' : 'Назад к списку разделов'}
                        title="Назад"
                        className="grid size-11 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--card)] text-[var(--text)] transition-colors hover:border-[var(--link)] hover:text-[var(--link)] active:scale-95"
                    >
                        <ArrowLeft size={22} aria-hidden="true" />
                    </button>

                    <div className="min-w-0 flex-1">
                        <h3 className="wrap-anywhere text-lg font-semibold text-[var(--text)]">
                            {selectedSection.name}
                        </h3>
                        <p className="mt-0.5 text-sm text-[var(--text-muted)]">
                            {currentStats?.totalParts
                                ? `Жидкостей: ${currentStats.totalParts}`
                                : 'Раздел личного каталога жидкостей'}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => onDeleteSection(selectedSection.id)}
                        aria-label={`Удалить раздел ${selectedSection.name}`}
                        title="Удалить раздел"
                        className="grid size-11 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--card)] text-[var(--danger)] transition hover:border-[var(--danger)]/50 hover:bg-[var(--danger)]/10 active:scale-95"
                    >
                        <Trash2 size={20} aria-hidden="true" />
                    </button>
                </div>

                <div className="mb-4 flex items-center justify-end gap-2 rounded-2xl bg-[var(--bg-elevated)]/40 p-2">
                    <button
                        type="button"
                        onClick={onCreateChildSection}
                        aria-label="Создать вложенный раздел"
                        title="Создать вложенный раздел"
                        className="inline-grid size-11 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--card)] text-[var(--text)] transition-colors hover:border-[var(--link)] hover:text-[var(--link)] active:scale-95"
                    >
                        <GitBranchPlus size={20} aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        onClick={onAddFluid}
                        aria-label="Добавить жидкость"
                        title="Добавить жидкость"
                        className="inline-grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--btn-primary)] text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)] active:scale-95"
                    >
                        <Plus size={20} aria-hidden="true" />
                    </button>
                </div>

                {childSections.length > 0 && (
                    <section aria-label="Вложенные разделы" className="mb-5">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))]">
                            {childSections.map(section => (
                                <CarPartsSectionCard
                                    key={section.id}
                                    name={section.name}
                                    subcategoryId={section.id}
                                    parentName={selectedSection.name}
                                    countLabel={getChildCountLabel(sectionStats.get(section.id))}
                                    onOpen={() => onOpenSection(section.id)}
                                    iconVariant="fluids"
                                />
                            ))}
                        </div>
                    </section>
                )}

                {sectionItems.length > 0 && (
                    <section aria-label="Жидкости в разделе">
                        {childSections.length > 0 && (
                            <h4 className="mb-2 text-sm font-semibold text-[var(--text)]">
                                Жидкости в этом разделе
                            </h4>
                        )}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))]">
                            {sectionItems.map(item => (
                                <FluidCard
                                    key={item.id}
                                    item={item}
                                    onClick={() => onEditFluid(item)}
                                    onDelete={onDeleteFluid}
                                />
                            ))}
                        </div>
                    </section>
                )}

                {isEmpty && (
                    <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg-elevated)]/30 px-4 py-10 text-center">
                        <div>
                            <p className="text-sm font-medium text-[var(--text)]">
                                В разделе пока пусто
                            </p>
                            <p className="mt-1 text-sm text-[var(--text-muted)]">
                                Создайте вложенный раздел или добавьте жидкость.
                            </p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
