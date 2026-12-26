'use client';

import type { useCarPartsCard } from '@/features/garage/parts/hooks/useCarPartsCard';

import { Trash2 } from 'lucide-react';

import { useEnabledPartSubcategories } from '@/features/garage/parts/hooks/useEnabledPartSubcategories';
import { getPartSubcategorySuggestions } from '@/features/garage/lib/config/partSubcategorySuggestions';

import CarPartsSubcategoryView from '@/features/garage/parts/components/CarPartsSubcategoryView';
import CarPartsItemsView from '@/features/garage/parts/components/CarPartsItemsView';

type CardState = ReturnType<typeof useCarPartsCard>;

type Props = Pick<
    CardState,
    | 'category'
    | 'sub'
    | 'categories'
    | 'subs'
    | 'inCategory'
    | 'inSub'
    | 'assemblies'
    | 'createAssembly'
    | 'deleteAssembly'
    | 'openSubcategory'
    | 'selectedNode'
    | 'openNode'
    | 'setEditItem'
    | 'deleteItem'
    | 'addItemToSection'
    | 'back'
> & {
    carId: string;
    onCreateSubcategory: () => void;
    onDeleteCategory: (id: string) => void;
};

export default function CarPartsContent({
                                            carId,
                                            category,
                                            sub,
                                            categories,
                                            subs,
                                            inCategory,
                                            inSub,
                                            assemblies,
                                            createAssembly,
                                            deleteAssembly,
                                            openSubcategory,
                                            selectedNode,
                                            openNode,
                                            setEditItem,
                                            deleteItem,
                                            addItemToSection,
                                            back,
                                            onCreateSubcategory,
                                            onDeleteCategory,
                                        }: Props) {
    const categoryAssemblies = assemblies.filter(node => node.category === category);
    const selectedCategory = categories.find(
        (item) => item.id === category
    );

    const selectedSubcategory = subs.find(
        (item) => item.id === sub
    );

    const enabledSubcategoryIds =
        useEnabledPartSubcategories(carId, category);

    const suggestedSubcategoryNames = category
        ? getPartSubcategorySuggestions(
            category,
            selectedCategory?.label ?? ''
        )
        : [];

    return (
        <div className="min-w-0 flex-1 p-4 md:p-5">
            {!category ? (
                <div className="flex min-h-[300px] items-center justify-center">
                    <div className="max-w-sm text-center">
                        <p className="text-sm font-medium text-[var(--text)]">
                            Выберите категорию
                        </p>

                        <p className="mt-1 text-sm text-[var(--text-muted)]">
                            Выберите категорию слева, чтобы
                            увидеть подкатегории и запчасти.
                        </p>
                    </div>
                </div>
            ) : !sub ? (
                <div>
                    <div className="mb-5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <h3 className="text-base font-semibold text-[var(--text)]">
                                {selectedCategory?.label}
                            </h3>

                            <p className="mt-0.5 text-sm text-[var(--text-muted)]">
                                Выберите подкатегорию
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() => onDeleteCategory(category)}
                            aria-label={`Удалить категорию ${selectedCategory?.label ?? ''}`.trim()}
                            title="Удалить категорию"
                            className="grid size-11 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--card)] text-[var(--danger)] transition hover:border-[var(--danger)]/50 hover:bg-[var(--danger)]/10 active:scale-95 md:hidden"
                        >
                            <Trash2 size={20} aria-hidden="true" />
                        </button>
                    </div>

                    <CarPartsSubcategoryView
                        key={`${carId}:${category}`}
                        carId={carId}
                        categoryId={category}
                        subs={subs}
                        inCategory={inCategory}
                        assemblies={categoryAssemblies}
                        enabledSubcategoryIds={enabledSubcategoryIds}
                        suggestedNames={suggestedSubcategoryNames}
                        onOpenSub={openSubcategory}
                        onCreateSub={onCreateSubcategory}
                    />
                </div>
            ) : (
                <CarPartsItemsView
                    key={JSON.stringify([carId, category, sub])}
                    items={inSub}
                    assemblies={categoryAssemblies.filter(node => node.subcategory === sub)}
                    onCreateAssembly={createAssembly}
                    onDeleteAssembly={deleteAssembly}
                    onEdit={setEditItem}
                      onDelete={deleteItem}
                    onAdd={addItemToSection}
                    onBack={back}
                    selectedNode={selectedNode}
                    onOpenNode={openNode}
                    title={
                        selectedSubcategory?.label ??
                        'Запчасти'
                    }
                />
            )}
        </div>
    );
}
