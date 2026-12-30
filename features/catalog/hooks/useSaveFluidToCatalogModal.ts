'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import type { CatalogArticle } from '@/types/catalog/catalog';
import type { CarFluidSection } from '@/types/oil';

import { flushGarageChanges, getGarageCars } from '@/features/garage/add/lib/storage';
import {
    FLUID_SYSTEM_CATEGORIES,
    buildFluidSections,
    createFluidSectionId,
} from '@/features/garage/oil/hooks/useCarFluidsCard';
import { useFluidCategoryPreferences } from '@/features/garage/oil/hooks/useFluidCategoryPreferences';
import {
    getRootSection,
    getSectionOptionsWithinRoot,
    isRootSection,
    normalizeSectionName,
    sectionNameKey,
} from '@/features/garage/lib/personalCatalogSections';
import {
    getFluidCategoryForArticle,
    saveFluidToPersonalCatalog,
} from '../lib/saveToPersonalCatalog';
import { getNodeFluidCategory } from '../lib/fluidFillCapacities';

type Props = {
    carId: string;
    article: CatalogArticle;
    catalogPath: string[];
    onSaved: () => void;
};

const normalize = (value: string) =>
    value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru');

function getInitialSectionId(
    article: CatalogArticle,
    catalogPath: string[],
    sections: CarFluidSection[],
): string {
    const roots = sections.filter(isRootSection);
    if (roots.length === 0) return '';

    const categoryFromPath = catalogPath
        .map(title => getNodeFluidCategory({ title }))
        .find(Boolean);
    const category = categoryFromPath ?? getFluidCategoryForArticle(article);
    let current = roots.find(section => section.sourceKey === category)
        ?? roots.find(section => section.sourceKey === 'otherFluid')
        ?? roots[0];

    for (const segment of catalogPath) {
        const normalized = normalize(segment);
        if (!normalized || normalize(current.name) === normalized) continue;
        const child = sections.find(section =>
            section.parentId === current.id
            && normalize(section.name) === normalized,
        );
        if (child) current = child;
    }

    return current.id;
}

export function useSaveFluidToCatalogModal({
    carId,
    article,
    catalogPath,
    onSaved,
}: Props) {
    const preferences = useFluidCategoryPreferences(carId);
    const [sections, setSections] = useState<CarFluidSection[]>(() => {
        const car = getGarageCars().find(item => item.id === carId);
        return buildFluidSections(
            car?.fluids?.items ?? [],
            car?.fluids?.sections,
            preferences,
        );
    });
    const [sectionId, setSectionId] = useState(() =>
        getInitialSectionId(article, catalogPath, sections),
    );
    const [error, setError] = useState('');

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
    const selectedSection = sectionOptions.find(option => option.id === sectionId);
    const path = selectedRoot && selectedSection
        ? [
            'Масла и жидкости',
            selectedRoot.name,
            sectionId === selectedRoot.id ? '' : selectedSection.label,
        ].filter(Boolean).join(' → ')
        : 'Выберите раздел';

    const changeCategory = (rootId: string) => {
        setSectionId(rootId);
        setError('');
    };

    const changeSection = (nextSectionId: string) => {
        setSectionId(nextSectionId);
        setError('');
    };

    const createRootSection = (name: string): string | null => {
        const normalizedName = normalizeSectionName(name);
        if (!normalizedName) return null;

        const existing = sections.find(section =>
            section.parentId === null
            && sectionNameKey(section.name) === sectionNameKey(normalizedName),
        );
        if (existing) return existing.id;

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
        setSections(previous => [...previous, created]);
        setError('');
        return created.id;
    };

    const save = async () => {
        setError('');
        if (!sectionId || !sections.some(section => section.id === sectionId)) {
            setError('Выберите категорию и раздел.');
            return;
        }

        try {
            const result = saveFluidToPersonalCatalog(carId, article, {
                sectionId,
                sections,
            });
            if (!result.success) {
                setError(result.message);
                return;
            }

            await flushGarageChanges();
            toast.success(`«${article.name}» добавлена в масла`);
            onSaved();
        } catch {
            setError('Не удалось сохранить жидкость.');
        }
    };

    return {
        sections,
        rootOptions,
        sectionOptions,
        selectedRootId,
        selectedSectionId: sectionId,
        path,
        error,
        changeCategory,
        changeSection,
        createRootSection,
        save,
    };
}
