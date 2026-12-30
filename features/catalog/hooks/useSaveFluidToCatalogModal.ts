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

const GENERIC_FLUID_PATH_NAMES = new Set([
    normalize('Масла и техжидкости'),
    normalize('Масла и жидкости'),
    normalize('Жидкости'),
]);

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

function buildCatalogDestination(
    currentSections: CarFluidSection[],
    article: CatalogArticle,
    catalogPath: string[],
): { sections: CarFluidSection[]; sectionId: string } {
    const nextSections = [...currentSections];
    const path = catalogPath
        .map(value => value.trim())
        .filter(value => value && !GENERIC_FLUID_PATH_NAMES.has(normalize(value)));
    if (path.length === 0) {
        return {
            sections: nextSections,
            sectionId: getInitialSectionId(article, catalogPath, nextSections),
        };
    }

    const mappedRootIndex = path.findIndex(segment =>
        Boolean(getNodeFluidCategory({ title: segment })),
    );
    const rootIndex = mappedRootIndex >= 0 ? mappedRootIndex : 0;
    const rootName = path[rootIndex];
    const mappedRootCategory = mappedRootIndex >= 0
        ? getNodeFluidCategory({ title: rootName })
        : null;
    const systemRoot = mappedRootCategory
        ? null
        : FLUID_SYSTEM_CATEGORIES.find(option =>
            sectionNameKey(option.label) === sectionNameKey(rootName),
        );
    const rootSourceKey = mappedRootCategory ?? systemRoot?.id;
    const foundRoot = nextSections.find(section =>
        section.parentId === null
        && (
            (rootSourceKey && section.sourceKey === rootSourceKey)
            || sectionNameKey(section.name) === sectionNameKey(rootName)
        ),
    );

    let current: CarFluidSection;
    if (foundRoot) {
        current = foundRoot;
    } else {
        current = {
            id: createFluidSectionId(),
            parentId: null,
            name: normalizeSectionName(rootName),
            sourceKey: rootSourceKey,
            createdAt: new Date().toISOString(),
        };
        nextSections.push(current);
    }

    for (const segment of path.slice(rootIndex + 1)) {
        const normalizedSegment = normalizeSectionName(segment);
        if (!normalizedSegment || sectionNameKey(normalizedSegment) === sectionNameKey(current.name)) {
            continue;
        }
        const parentId: string = current.id;
        let child: CarFluidSection | undefined = nextSections.find(section =>
            section.parentId === parentId
            && sectionNameKey(section.name) === sectionNameKey(normalizedSegment),
        );
        if (!child) {
            child = {
                id: createFluidSectionId(),
                parentId,
                name: normalizedSegment,
                createdAt: new Date().toISOString(),
            };
            nextSections.push(child);
        }
        current = child;
    }

    return { sections: nextSections, sectionId: current.id };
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

    const createNestedSection = (parentId: string, name: string): string | null => {
        const parent = sections.find(section => section.id === parentId);
        const normalizedName = normalizeSectionName(name);
        if (!parent || !normalizedName) return null;

        const existing = sections.find(section =>
            section.parentId === parent.id
            && sectionNameKey(section.name) === sectionNameKey(normalizedName),
        );
        if (existing) return existing.id;

        const created: CarFluidSection = {
            id: createFluidSectionId(),
            parentId: parent.id,
            name: normalizedName,
            createdAt: new Date().toISOString(),
        };
        setSections(previous => [...previous, created]);
        setError('');
        return created.id;
    };

    const applyCatalogPath = () => {
        const destination = buildCatalogDestination(sections, article, catalogPath);
        setSections(destination.sections);
        setSectionId(destination.sectionId);
        setError('');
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
        createNestedSection,
        applyCatalogPath,
        save,
    };
}
