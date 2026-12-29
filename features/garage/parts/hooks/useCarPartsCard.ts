'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import type { CarPartItem, CarPartSection, CarParts, PartCategory } from '@/types';
import type { CarSummaryInfo } from '@/features/garage/components/CarPartsCard';

import { systemStore } from '@/features/admin/lib/systemStore';
import { emptyPartPath, replaceCatalogRoot, updateCarDetailsQuery } from '@/features/garage/lib/carDetailsHistory';
import { getCategoriesFor } from '@/features/garage/lib/getCategories';
import { PART_CATEGORY_LABELS, PART_CATEGORY_ORDER } from '@/features/garage/lib/config/partCategories';
import {
    buildSectionStats,
    getChildSections,
    getDescendantIds,
    getRootSection,
    isLegacyUnsortedSection,
    normalizeSectionName,
    removeLegacyUnsortedSections,
    reorderRootSections,
    resolveItemSectionId,
    sectionNameKey,
} from '@/features/garage/lib/personalCatalogSections';
import { createClientId } from '@/lib/createClientId';

type Params = {
    carId?: string;
    carInfo?: CarSummaryInfo;
    parts?: CarParts;
    onUpdateParts?: (parts: CarParts) => void;
};

function createSectionId(): string {
    return `section_${createClientId()}`;
}

function getDefaultSections(carId: string): CarPartSection[] {
    return getCategoriesFor(carId)
        .filter(category => !category.isCustom)
        .map(category => ({
            id: `system:${category.id}`,
            parentId: null,
            name: category.label,
            sourceKey: category.id,
        }));
}

function buildDefaultSections(
    carId: string,
    items: readonly CarPartItem[],
    storedSections?: CarPartSection[],
): CarPartSection[] {
    const sections: CarPartSection[] = storedSections
        ? removeLegacyUnsortedSections(storedSections)
        : getDefaultSections(carId);

    return sections.length === 0 && items.length > 0
        ? getDefaultSections(carId)
        : sections;
}

function normalizeItemSections(
    items: readonly CarPartItem[],
    sections: readonly CarPartSection[],
): CarPartItem[] {
    return items.map(item => {
        const sectionId = resolveItemSectionId(item, sections);
        if (item.sectionId === sectionId || (!sectionId && !item.sectionId)) return item;
        return { ...item, sectionId: sectionId || undefined };
    });
}

function getSectionCategory(sections: readonly CarPartSection[], sectionId: string): PartCategory {
    const root = getRootSection(sections, sectionId);
    const sourceKey = root?.sourceKey;
    return sourceKey && PART_CATEGORY_ORDER.includes(sourceKey as PartCategory)
        ? sourceKey as PartCategory
        : 'other';
}

export function useCarPartsCard({
                                    carId,
                                    carInfo,
                                    parts,
                                    onUpdateParts,
                                }: Params) {
    const items = useMemo(() => parts?.items ?? [], [parts?.items]);
    const targetCarId = carId || carInfo?.id || '';
    const sections = useMemo(
        () => buildDefaultSections(targetCarId, items, parts?.sections),
        [items, parts?.sections, targetCarId],
    );
    const legacyUnsortedSignature = (parts?.sections ?? [])
        .filter(isLegacyUnsortedSection)
        .map(section => section.id)
        .sort()
        .join('|');
    const migratedLegacySignature = useRef<string | null>(null);

    const query = useSearchParams();
    const editorParam = query.get('partEditor');
    const [editItemState, setEditItemState] = useState<CarPartItem | null>(null);
    const editItem = editorParam && editItemState?.id === editorParam ? editItemState : null;

    useEffect(() => {
        const closeEditor = () => setEditItemState(null);
        window.addEventListener('popstate', closeEditor);
        return () => window.removeEventListener('popstate', closeEditor);
    }, []);

    const setEditItem = (item: CarPartItem | null) => {
        const normalized = item
            ? { ...item, sectionId: resolveItemSectionId(item, sections) }
            : null;
        setEditItemState(normalized);

        if (normalized) {
            if (editorParam !== normalized.id) {
                updateCarDetailsQuery({ partEditor: normalized.id }, 'catalog-level');
            }
        } else if (editorParam) {
            updateCarDetailsQuery({ partEditor: null }, 'up');
        }
    };

    const requestedSection = query.get('partSection');
    const legacyCategory = query.get('partCategory');
    const legacySelectedId = legacyCategory
        ? sections.find(section => section.parentId === null && section.sourceKey === legacyCategory)?.id
        : undefined;
    const selectedSection = sections.find(section => section.id === requestedSection)
        ?? sections.find(section => section.id === legacySelectedId)
        ?? null;
    const selectedSectionId = selectedSection?.id ?? null;
    const activeRoot = selectedSectionId
        ? getRootSection(sections, selectedSectionId)
        : undefined;

    const childSections = selectedSectionId
        ? getChildSections(sections, selectedSectionId)
        : [];
    const sectionItems = selectedSectionId
        ? items.filter(item => resolveItemSectionId(item, sections) === selectedSectionId)
        : [];
    const sectionStats = buildSectionStats(sections, items);
    const categories = sections
        .filter(section => section.parentId === null)
        .map(section => ({
            id: section.id,
            label: section.name,
            isCustom: !section.sourceKey,
        }));

    const persist = (nextSections: CarPartSection[], nextItems: CarPartItem[] = items) => {
        const normalizedItems = normalizeItemSections(nextItems, nextSections);
        onUpdateParts?.({
            ...parts,
            items: normalizedItems,
            assemblies: parts?.assemblies,
            sections: nextSections,
        });
    };

    useEffect(() => {
        if (!legacyUnsortedSignature) {
            migratedLegacySignature.current = null;
            return;
        }
        if (!onUpdateParts || migratedLegacySignature.current === legacyUnsortedSignature) return;

        migratedLegacySignature.current = legacyUnsortedSignature;
        onUpdateParts({
            ...parts,
            items: normalizeItemSections(items, sections),
            assemblies: parts?.assemblies,
            sections,
        });
    }, [items, legacyUnsortedSignature, onUpdateParts, parts, sections]);

    const openSection = (id: string) => {
        if (!sections.some(section => section.id === id) || id === selectedSectionId) return;
        updateCarDetailsQuery(
            { ...emptyPartPath, partSection: id },
            'catalog-level',
        );
    };

    const back = () => {
        if (!selectedSection) return;
        const parentId = selectedSection.parentId
            && sections.some(section => section.id === selectedSection.parentId)
            ? selectedSection.parentId
            : null;
        updateCarDetailsQuery(
            { ...emptyPartPath, partSection: parentId },
            'up',
        );
    };

    const createStandaloneRootSection = (
        name: string,
        excludedIds: ReadonlySet<string> = new Set(),
    ): string | null => {
        const normalizedName = normalizeSectionName(name);
        if (!normalizedName) return null;

        const existing = sections.find(
            section => section.parentId === null
                && sectionNameKey(section.name) === sectionNameKey(normalizedName),
        );
        if (existing && !excludedIds.has(existing.id)) return existing.id;

        const created: CarPartSection = {
            id: createSectionId(),
            parentId: null,
            name: normalizedName,
            sourceKey: PART_CATEGORY_ORDER.find(
                id => sectionNameKey(PART_CATEGORY_LABELS[id]) === sectionNameKey(normalizedName),
            ),
            createdAt: new Date().toISOString(),
        };
        persist([...sections, created]);
        return created.id;
    };

    const createRootSection = (name: string) => {
        const createdId = createStandaloneRootSection(name);
        if (!createdId) return;
        updateCarDetailsQuery(
            { ...emptyPartPath, partSection: createdId },
            'catalog-level',
        );
    };

    const createChildSection = (name: string) => {
        if (!selectedSection) return;
        const normalizedName = normalizeSectionName(name);
        if (!normalizedName) return;

        const existing = sections.find(
            section => section.parentId === selectedSection.id
                && sectionNameKey(section.name) === sectionNameKey(normalizedName),
        );
        if (existing) {
            openSection(existing.id);
            return;
        }

        const created: CarPartSection = {
            id: createSectionId(),
            parentId: selectedSection.id,
            name: normalizedName,
            createdAt: new Date().toISOString(),
        };
        persist([...sections, created]);
        updateCarDetailsQuery(
            { ...emptyPartPath, partSection: created.id },
            'catalog-level',
        );
    };

    const saveCategoryOrder = (ids: string[]) => {
        persist(reorderRootSections(sections, ids));
    };

    const saveItem = (updated: CarPartItem) => {
        const targetSectionId = updated.sectionId && sections.some(section => section.id === updated.sectionId)
            ? updated.sectionId
            : selectedSectionId ?? resolveItemSectionId(updated, sections);
        const targetSection = sections.find(section => section.id === targetSectionId);
        const saved: CarPartItem = {
            ...updated,
            sectionId: targetSectionId,
            category: getSectionCategory(sections, targetSectionId),
            subcategory: 'other',
            assembly: targetSection?.name,
        };
        const exists = items.some(item => item.id === saved.id);
        const nextItems = exists
            ? items.map(item => item.id === saved.id ? saved : item)
            : [...items, saved];

        persist(sections, nextItems);

        const currentCarId = carId || carInfo?.id;
        if (currentCarId && saved.name.trim()) {
            const legacy = saved as CarPartItem & {
                article?: string;
                isOem?: boolean;
                price?: number;
            };
            const article = saved.oemNumber || legacy.article || '—';
            const brand = saved.brand || (legacy.isOem ? 'Оригинал' : 'Не указан');

            systemStore.addUserPart({
                carId: currentCarId,
                carBrand: carInfo?.brand,
                carModel: carInfo?.model,
                carYear: carInfo?.year,
                axle: saved.axle,
                side: saved.side,
                carSpecs: carInfo?.carSpecs,
                carVin: carInfo?.vin,
                engine: carInfo?.engine,
                engineCode: carInfo?.engineCode,
                drivetrain: carInfo?.drivetrain,
                transmission: carInfo?.transmission,
                partName: saved.name.trim(),
                partBrand: brand,
                partArticle: article,
                isOem: Boolean(legacy.isOem || (saved.oemNumber && !saved.brand)),
                itemType: 'Запчасть / Расходник',
                category: saved.category,
                subcategory: saved.subcategory,
                quantity: saved.quantity || 1,
                price: legacy.price,
                source: 'user_manual',
                note: 'Добавлено пользователем вручную в каталог автомобиля',
            });
        }
    };

    const deleteItem = (id: string) => {
        if (!onUpdateParts) return false;
        persist(sections, items.filter(item => item.id !== id));
        return true;
    };

    const getSectionDeleteSummary = (sectionId: string) => {
        const descendants = new Set(getDescendantIds(sections, sectionId));
        const target = sections.find(section => section.id === sectionId);
        const resolvedItems = items.map(item => resolveItemSectionId(item, sections));
        return {
            itemCount: resolvedItems.filter(id => descendants.has(id)).length,
            sectionCount: Math.max(0, descendants.size - 1),
            parentId: target?.parentId && !descendants.has(target.parentId) ? target.parentId : null,
        };
    };

    const deleteSection = (
        sectionId: string,
        mode: 'move' | 'cascade',
        destinationId?: string,
    ) => {
        const target = sections.find(section => section.id === sectionId);
        if (!target || !onUpdateParts) return false;

        const subtree = new Set(getDescendantIds(sections, sectionId));
        const fallbackSectionId = target.parentId && !subtree.has(target.parentId)
            ? target.parentId
            : null;
        let nextSections: CarPartSection[];
        let nextItems: CarPartItem[];

        if (mode === 'cascade') {
            nextSections = sections.filter(section => !subtree.has(section.id));
            nextItems = items.filter(item => !subtree.has(resolveItemSectionId(item, sections)));
        } else {
            nextSections = sections.filter(section => section.id !== sectionId);

            const targetDestinationId = destinationId
                && !subtree.has(destinationId)
                && nextSections.some(section => section.id === destinationId)
                ? destinationId
                : null;
            if (!targetDestinationId) return false;

            nextSections = nextSections.map(section => section.parentId === sectionId
                ? { ...section, parentId: targetDestinationId }
                : section);

            nextItems = items.map(item =>
                resolveItemSectionId(item, sections) === sectionId
                    ? { ...item, sectionId: targetDestinationId }
                    : item,
            );
        }

        persist(nextSections, nextItems);

        if (selectedSectionId && subtree.has(selectedSectionId)) {
            replaceCatalogRoot(() => updateCarDetailsQuery(
                { ...emptyPartPath, partSection: fallbackSectionId },
                'replace',
            ));
            setEditItemState(null);
        }

        return true;
    };

    const addItemToSection = () => {
        if (!selectedSection) return;
        setEditItem({
            id: createClientId(),
            sectionId: selectedSection.id,
            category: getSectionCategory(sections, selectedSection.id),
            subcategory: 'other',
            assembly: selectedSection.name,
            name: '',
            quantity: 1,
        });
    };

    return {
        items,
        sections,
        sectionStats,
        categories,
        category: activeRoot?.id ?? null,
        selectedSection,
        childSections,
        sectionItems,

        editItem,
        setEditItem,

        openSection,
        back,
        createCategory: createRootSection,
        createStandaloneRootSection,
        createSubcategory: createChildSection,
        saveCategoryOrder,
        saveItem,
        deleteItem,
        getSectionDeleteSummary,
        deleteSection,
        addItemToSection,
    };
}
