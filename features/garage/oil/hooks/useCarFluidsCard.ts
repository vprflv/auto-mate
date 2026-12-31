'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import type {
    CarFluidItem,
    CarFluids,
    CarFluidSection,
} from '@/types/oil';
import type { CarSummaryInfo } from '@/features/garage/components/CarPartsCard';

import { FLUID_CATEGORY_OPTIONS } from '@/features/garage/lib/config/serviceItemCategories';
import { getFluidCategoriesFor } from '@/features/garage/lib/getFluidCategories';
import {
    buildSectionStats,
    getChildSections,
    getDescendantIds,
    getRootSection,
    normalizeSectionName,
    removeLegacyUnsortedSections,
    reorderRootSections,
    resolveItemSectionId,
    sectionNameKey,
} from '@/features/garage/lib/personalCatalogSections';
import { systemStore } from '@/features/admin/lib/systemStore';
import { createClientId } from '@/lib/createClientId';

import { useFluidCategoryPreferences } from './useFluidCategoryPreferences';

type Params = {
    carId?: string;
    carInfo?: CarSummaryInfo;
    fluids?: CarFluids;
    onUpdateFluids?: (fluids: CarFluids) => void;
};

export type FluidCategoryOption = {
    id: string;
    label: string;
    isCustom: boolean;
    count: number;
};

type Navigation = {
    carId: string;
    selectedSectionId: string | null;
    editItem: CarFluidItem | null;
    isCreating: boolean;
};

export const FLUID_SYSTEM_CATEGORIES = [
    ...FLUID_CATEGORY_OPTIONS.map(option => ({
        id: option.value,
        label: option.label,
    })),
    { id: 'otherFluid', label: 'Прочее' },
];

const isMarker = (item: CarFluidItem) =>
    item.name === 'Маркер категории';

export function createFluidSectionId(): string {
    return `fluid_section_${createClientId()}`;
}

export function getDefaultFluidSections(
    storedItems: readonly CarFluidItem[],
    preferences: { enabled: string[]; hidden: string[] },
): CarFluidSection[] {
    const usedCategories = new Set(storedItems.map(item => item.category));
    const sections: CarFluidSection[] = FLUID_SYSTEM_CATEGORIES.map(option => ({
        id: `system:${option.id}`,
        parentId: null,
        name: option.label,
        sourceKey: option.id,
    }));

    for (const option of getFluidCategoriesFor()) {
        if (!option.isCustom) continue;
        const visibleAsLegacy = usedCategories.has(option.id)
            || preferences.enabled.includes(option.id);
        if (!visibleAsLegacy) continue;
        if (sections.some(section => section.sourceKey === option.id)) continue;
        sections.push({
            id: option.id,
            parentId: null,
            name: option.label,
            sourceKey: option.id,
        });
    }

    for (const item of storedItems) {
        if (!item.category) continue;
        const alreadyMapped = sections.some(section =>
            section.parentId === null && section.sourceKey === item.category,
        );
        if (alreadyMapped) continue;
        sections.push({
            id: `legacy-fluid:${item.category}`,
            parentId: null,
            name: item.categoryLabel || item.category,
            sourceKey: item.category,
        });
    }

    return sections;
}

export function buildFluidSections(
    storedItems: readonly CarFluidItem[],
    storedSections: CarFluidSection[] | undefined,
    preferences: { enabled: string[]; hidden: string[] },
): CarFluidSection[] {
    const visibleItems = storedItems.filter(item => !isMarker(item));
    const fallbackSections = () => getDefaultFluidSections(storedItems, preferences);
    const sections = storedSections
        ? removeLegacyUnsortedSections(storedSections)
        : fallbackSections();

    return sections.length === 0 && visibleItems.length > 0
        ? fallbackSections()
        : sections;
}

function normalizeFluidSections(
    items: readonly CarFluidItem[],
    sections: readonly CarFluidSection[],
): CarFluidItem[] {
    return items.map(item => {
        const sectionId = resolveItemSectionId(item, sections);
        if (item.sectionId === sectionId || (!sectionId && !item.sectionId)) return item;
        return { ...item, sectionId: sectionId || undefined };
    });
}

export function useCarFluidsCard({
    carId,
    carInfo,
    fluids,
    onUpdateFluids,
}: Params) {
    const targetCarId = carId || carInfo?.id || '';
    const storedItems = fluids?.items ?? [];
    const items = storedItems.filter(item => !isMarker(item));
    const preferences = useFluidCategoryPreferences(targetCarId);
    const sections = buildFluidSections(
        storedItems,
        fluids?.sections,
        preferences,
    );

    const emptyNavigation: Navigation = {
        carId: targetCarId,
        selectedSectionId: null,
        editItem: null,
        isCreating: false,
    };

    const [navigation, setNavigation] = useState<Navigation>(emptyNavigation);
    const current = navigation.carId === targetCarId ? navigation : emptyNavigation;

    const updateNavigation = (patch: Partial<Omit<Navigation, 'carId'>>) => {
        setNavigation(previous => ({
            ...(previous.carId === targetCarId ? previous : emptyNavigation),
            ...patch,
        }));
    };

    const selectedSection = current.selectedSectionId
        ? sections.find(section => section.id === current.selectedSectionId) ?? null
        : null;
    const selectedSectionId = selectedSection?.id ?? null;
    const activeRoot = selectedSectionId
        ? getRootSection(sections, selectedSectionId)
        : undefined;
    const childSections = selectedSectionId
        ? getChildSections(sections, selectedSectionId)
        : [];
    const displayItems = selectedSectionId
        ? items.filter(item => resolveItemSectionId(item, sections) === selectedSectionId)
        : [];
    const sectionStats = buildSectionStats(sections, items);
    const categories: FluidCategoryOption[] = sections
        .filter(section => section.parentId === null)
        .map(section => ({
            id: section.id,
            label: section.name,
            isCustom: !section.id.startsWith('system:'),
            count: sectionStats.get(section.id)?.totalParts ?? 0,
        }));
    const suggestedCategories = categories.filter(option => !option.isCustom);

    const persist = (
        nextSections: CarFluidSection[],
        nextItems: CarFluidItem[] = items,
    ): boolean => {
        if (!onUpdateFluids) {
            toast.error('Сохранение жидкостей недоступно');
            return false;
        }

        try {
            onUpdateFluids({
                ...fluids,
                items: [
                    ...storedItems.filter(isMarker),
                    ...normalizeFluidSections(nextItems, nextSections),
                ],
                sections: nextSections,
            });
            return true;
        } catch {
            toast.error('Не удалось сохранить жидкости');
            return false;
        }
    };

    const openSection = (id: string): boolean => {
        if (!sections.some(section => section.id === id)) return false;
        updateNavigation({ selectedSectionId: id });
        return true;
    };

    const openCategory = (id: string): boolean => openSection(id);

    const saveCategoryOrder = (ids: string[]) => {
        persist(reorderRootSections(sections, ids));
    };

    const back = () => {
        if (!selectedSection) return;
        const parentId = selectedSection.parentId
            && sections.some(section => section.id === selectedSection.parentId)
            ? selectedSection.parentId
            : null;
        updateNavigation({ selectedSectionId: parentId });
    };

    const createStandaloneRootSection = (
        name: string,
        excludedIds: ReadonlySet<string> = new Set(),
    ): string | null => {
        const normalizedName = normalizeSectionName(name);
        if (!normalizedName) return null;

        const existing = sections.find(section =>
            section.parentId === null
            && sectionNameKey(section.name) === sectionNameKey(normalizedName),
        );
        if (existing && !excludedIds.has(existing.id)) return existing.id;

        const system = FLUID_SYSTEM_CATEGORIES.find(option =>
            sectionNameKey(option.label) === sectionNameKey(normalizedName),
        );
        const created: CarFluidSection = {
            id: createFluidSectionId(),
            parentId: null,
            name: normalizedName,
            sourceKey: system?.id,
            createdAt: new Date().toISOString(),
        };

        return persist([...sections, created]) ? created.id : null;
    };

    const createCategory = (name: string): string | null => {
        const createdId = createStandaloneRootSection(name);
        if (createdId) updateNavigation({ selectedSectionId: createdId });
        return createdId;
    };

    const createSubcategory = (name: string): string | null => {
        if (!selectedSection) return null;
        const normalizedName = normalizeSectionName(name);
        if (!normalizedName) return null;

        const existing = sections.find(section =>
            section.parentId === selectedSection.id
            && sectionNameKey(section.name) === sectionNameKey(normalizedName),
        );
        if (existing) {
            openSection(existing.id);
            return existing.id;
        }

        const created: CarFluidSection = {
            id: createFluidSectionId(),
            parentId: selectedSection.id,
            name: normalizedName,
            createdAt: new Date().toISOString(),
        };
        if (!persist([...sections, created])) return null;

        updateNavigation({ selectedSectionId: created.id });
        return created.id;
    };

    const openCreate = () => {
        const targetId = selectedSectionId || categories[0]?.id;
        if (!targetId) return;
        const target = sections.find(section => section.id === targetId);
        const root = getRootSection(sections, targetId);
        if (!target || !root) return;

        updateNavigation({
            selectedSectionId: targetId,
            isCreating: true,
            editItem: {
                id: createClientId(),
                sectionId: targetId,
                category: root.sourceKey || root.id,
                categoryLabel: root.name,
                name: '',
            },
        });
    };

    const closeEdit = () => {
        updateNavigation({
            editItem: null,
            isCreating: false,
        });
    };

    const openEdit = (item: CarFluidItem) => {
        updateNavigation({
            editItem: {
                ...item,
                sectionId: resolveItemSectionId(item, sections),
            },
            isCreating: false,
        });
    };

    const saveItem = (updated: CarFluidItem): boolean => {
        const previous = storedItems.find(item => item.id === updated.id);
        const targetSectionId = updated.sectionId
            && sections.some(section => section.id === updated.sectionId)
            ? updated.sectionId
            : selectedSectionId ?? resolveItemSectionId(updated, sections);
        const targetSection = sections.find(section => section.id === targetSectionId);
        const root = getRootSection(sections, targetSectionId);

        const saved: CarFluidItem & { photo?: string } = {
            ...previous,
            ...updated,
            sectionId: targetSectionId,
            category: root?.sourceKey || root?.id || 'otherFluid',
            categoryLabel: root?.name || targetSection?.name,
        };

        if ('photos' in updated) {
            delete saved.photo;
        }

        const nextItems = previous
            ? items.map(item => item.id === saved.id ? saved : item)
            : [...items, saved];

        if (!persist(sections, nextItems)) return false;

        updateNavigation({ selectedSectionId: targetSectionId });

        if (targetCarId && saved.name.trim() && !isMarker(saved)) {
            const extra = saved as CarFluidItem & {
                manufacturer?: string;
                article?: string;
                oemNumber?: string;
                isOem?: boolean;
                quantity?: number;
                price?: number;
            };

            try {
                systemStore.addUserPart({
                    carId: targetCarId,
                    carBrand: carInfo?.brand,
                    carModel: carInfo?.model,
                    carYear: carInfo?.year,
                    carVin: carInfo?.vin,
                    carSpecs: carInfo?.carSpecs,
                    engine: carInfo?.engine,
                    engineCode: carInfo?.engineCode,
                    drivetrain: carInfo?.drivetrain,
                    transmission: carInfo?.transmission,
                    partName: saved.name.trim(),
                    partBrand: extra.brand || extra.manufacturer || 'Не указан',
                    partArticle: extra.article || extra.oemNumber || extra.spec || '—',
                    isOem: Boolean(extra.isOem),
                    itemType: 'Техническая жидкость',
                    category: root?.name || saved.categoryLabel || 'Прочее',
                    quantity: extra.quantity || 1,
                    price: extra.price,
                    source: 'user_manual',
                    note: `Добавлено вручную в раздел «${targetSection?.name || root?.name || 'Прочее'}». Допуск: ${saved.spec || '—'}. Объём: ${saved.volume || '—'}`,
                });
            } catch {
                toast.warning('Жидкость сохранена, но отправить её в общий каталог не удалось');
            }
        }

        return true;
    };

    const deleteItem = (id: string): boolean => {
        if (!items.some(item => item.id === id)) return false;
        return persist(sections, items.filter(item => item.id !== id));
    };

    const getSectionDeleteSummary = (sectionId: string) => {
        const descendants = new Set(getDescendantIds(sections, sectionId));
        const target = sections.find(section => section.id === sectionId);
        const resolvedItems = items.map(item => resolveItemSectionId(item, sections));
        return {
            itemCount: resolvedItems.filter(id => descendants.has(id)).length,
            sectionCount: Math.max(0, descendants.size - 1),
            parentId: target?.parentId && !descendants.has(target.parentId)
                ? target.parentId
                : null,
        };
    };

    const deleteSection = (
        sectionId: string,
        mode: 'move' | 'cascade',
        destinationId?: string,
    ): boolean => {
        const target = sections.find(section => section.id === sectionId);
        if (!target) return false;

        const subtree = new Set(getDescendantIds(sections, sectionId));
        const fallbackSectionId = target.parentId && !subtree.has(target.parentId)
            ? target.parentId
            : null;
        let nextSections: CarFluidSection[];
        let nextItems: CarFluidItem[];

        if (mode === 'cascade') {
            nextSections = sections.filter(section => !subtree.has(section.id));
            nextItems = items.filter(item =>
                !subtree.has(resolveItemSectionId(item, sections)),
            );
        } else {
            nextSections = sections.filter(section => section.id !== sectionId);
            const targetDestinationId = destinationId
                && !subtree.has(destinationId)
                && nextSections.some(section => section.id === destinationId)
                ? destinationId
                : null;
            if (!targetDestinationId) return false;

            nextSections = nextSections.map(section =>
                section.parentId === sectionId
                    ? { ...section, parentId: targetDestinationId }
                    : section,
            );
            nextItems = items.map(item =>
                resolveItemSectionId(item, sections) === sectionId
                    ? { ...item, sectionId: targetDestinationId }
                    : item,
            );
        }

        if (!persist(nextSections, nextItems)) return false;

        if (selectedSectionId && subtree.has(selectedSectionId)) {
            updateNavigation({
                selectedSectionId: fallbackSectionId,
                editItem: null,
                isCreating: false,
            });
        }

        return true;
    };

    return {
        ...current,
        items,
        sections,
        sectionStats,
        categories,
        suggestedCategories,
        category: activeRoot?.id ?? null,
        selectedSection,
        childSections,
        displayItems,
        title: selectedSection?.name ?? 'Масла и техжидкости',

        openCategory,
        openSection,
        saveCategoryOrder,
        back,
        createCategory,
        createStandaloneRootSection,
        createSubcategory,
        handleCreateCategory: createCategory,
        openCreate,
        openEdit,
        closeEdit,
        saveItem,
        deleteItem,
        getSectionDeleteSummary,
        deleteSection,
    };
}
