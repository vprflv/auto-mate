import type { CarPartSection } from '@/types';

const LEGACY_UNSORTED_SECTION_ID = 'section_unsorted';
const LEGACY_UNSORTED_SOURCE_KEY = '__unsorted__';

export type SectionStats = {
    directParts: number;
    directSections: number;
    totalParts: number;
    totalSections: number;
};

type CategorizedCatalogItem = {
    sectionId?: string;
    category: string;
};

export function normalizeSectionName(value: string): string {
    return value.trim().replace(/\s+/g, ' ');
}

export function sectionNameKey(value: string): string {
    return normalizeSectionName(value).toLocaleLowerCase('ru');
}

export function isRootSection(section: CarPartSection): boolean {
    return section.parentId === null;
}

export function isLegacyUnsortedSection(section: CarPartSection): boolean {
    return section.id === LEGACY_UNSORTED_SECTION_ID
        || section.sourceKey === LEGACY_UNSORTED_SOURCE_KEY;
}

export function removeLegacyUnsortedSections(
    sections: readonly CarPartSection[],
): CarPartSection[] {
    const removedIds = new Set(
        sections.filter(isLegacyUnsortedSection).map(section => section.id),
    );
    if (removedIds.size === 0) return [...sections];

    return sections
        .filter(section => !removedIds.has(section.id))
        .map(section => section.parentId && removedIds.has(section.parentId)
            ? { ...section, parentId: null }
            : section);
}

export function getChildSections(
    sections: readonly CarPartSection[],
    parentId: string | null,
): CarPartSection[] {
    return sections.filter(section => section.parentId === parentId);
}

export function getSectionPath(
    sections: readonly CarPartSection[],
    sectionId: string,
): CarPartSection[] {
    const path: CarPartSection[] = [];
    const visited = new Set<string>();
    let current = sections.find(section => section.id === sectionId);

    while (current && !visited.has(current.id)) {
        visited.add(current.id);
        path.unshift(current);
        current = current.parentId
            ? sections.find(section => section.id === current?.parentId)
            : undefined;
    }

    return path;
}

export function getSectionPathLabel(
    sections: readonly CarPartSection[],
    sectionId: string,
    separator = ' / ',
): string {
    return getSectionPath(sections, sectionId)
        .map(section => section.name)
        .join(separator);
}

export function getRootSection(
    sections: readonly CarPartSection[],
    sectionId: string,
): CarPartSection | undefined {
    return getSectionPath(sections, sectionId)[0];
}

export function getDescendantIds(
    sections: readonly CarPartSection[],
    sectionId: string,
): string[] {
    const result: string[] = [];
    const visited = new Set<string>();
    const queue = [sectionId];

    while (queue.length > 0) {
        const current = queue.shift();
        if (!current || visited.has(current)) continue;
        visited.add(current);
        result.push(current);

        for (const child of sections) {
            if (child.parentId === current) queue.push(child.id);
        }
    }

    return result;
}

export function getOrderedSectionOptions(
    sections: readonly CarPartSection[],
): { id: string; label: string }[] {
    const ids = new Set(sections.map(section => section.id));
    const roots = sections.filter(
        section => section.parentId === null || !ids.has(section.parentId),
    );
    const result: { id: string; label: string }[] = [];
    const visited = new Set<string>();

    const visit = (section: CarPartSection, prefix: string) => {
        if (visited.has(section.id)) return;
        visited.add(section.id);
        const label = prefix ? `${prefix} / ${section.name}` : section.name;
        result.push({ id: section.id, label });
        for (const child of sections) {
            if (child.parentId === section.id) visit(child, label);
        }
    };

    roots.forEach(root => visit(root, ''));
    return result;
}

export type SectionDestinationOption = {
    id: string;
    label: string;
    menuLabel: string;
    fullLabel: string;
    depth: number;
};

const MAX_FULL_SECTION_PATH_LENGTH = 5;
const COMPACT_LEADING_SECTIONS = 2;

export function getSectionOptionsWithinRoot(
    sections: readonly CarPartSection[],
    rootId: string,
): SectionDestinationOption[] {
    const root = sections.find(section => section.id === rootId && section.parentId === null);
    if (!root) return [];

    const result: SectionDestinationOption[] = [];
    const visited = new Set<string>();

    const visit = (section: CarPartSection, parentPath: readonly CarPartSection[]) => {
        if (visited.has(section.id)) return;
        visited.add(section.id);

        const fullPath = [...parentPath, section];
        const depth = fullPath.length - 1;
        const relativeNames = fullPath.slice(1).map(item => item.name);
        let label: string;

        if (depth === 0) {
            label = `${section.name} — без вложенного раздела`;
        } else if (fullPath.length > MAX_FULL_SECTION_PATH_LENGTH) {
            label = [
                ...relativeNames.slice(0, COMPACT_LEADING_SECTIONS),
                '…',
                relativeNames[relativeNames.length - 1],
            ].join(' / ');
        } else {
            label = relativeNames.join(' / ');
        }

        result.push({
            id: section.id,
            label,
            menuLabel: depth === 0 ? label : section.name,
            fullLabel: depth === 0
                ? label
                : fullPath.map(item => item.name).join(' / '),
            depth,
        });

        for (const child of sections) {
            if (child.parentId === section.id) visit(child, fullPath);
        }
    };

    visit(root, []);
    return result;
}

export function resolveItemSectionId(
    item: CategorizedCatalogItem,
    sections: readonly CarPartSection[],
): string {
    if (item.sectionId) {
        const selected = sections.find(section => section.id === item.sectionId);
        if (selected && !isLegacyUnsortedSection(selected)) return selected.id;
    }

    const rootSections = sections.filter(
        section => section.parentId === null && !isLegacyUnsortedSection(section),
    );
    const legacyRoot = rootSections.find(
        section => section.sourceKey === item.category,
    );
    if (legacyRoot) return legacyRoot.id;

    const otherRoot = rootSections.find(section => section.sourceKey === 'other');
    if (otherRoot) return otherRoot.id;

    return rootSections[0]?.id
        ?? sections.find(section => !isLegacyUnsortedSection(section))?.id
        ?? '';
}

export function buildSectionStats(
    sections: readonly CarPartSection[],
    items: readonly CategorizedCatalogItem[],
): Map<string, SectionStats> {
    const stats = new Map<string, SectionStats>(
        sections.map(section => [section.id, {
            directParts: 0,
            directSections: 0,
            totalParts: 0,
            totalSections: 0,
        }]),
    );

    for (const section of sections) {
        const current = stats.get(section.id);
        if (!current) continue;
        if (section.parentId && stats.has(section.parentId)) current.directSections += 1;
    }

    for (const item of items) {
        const sectionId = resolveItemSectionId(item, sections);
        const current = stats.get(sectionId);
        if (current) current.directParts += 1;
    }

    const calculate = (sectionId: string, trail: Set<string>): SectionStats => {
        const current = stats.get(sectionId);
        if (!current || trail.has(sectionId)) {
            return { directParts: 0, directSections: 0, totalParts: 0, totalSections: 0 };
        }

        const nextTrail = new Set(trail).add(sectionId);
        let totalParts = current.directParts;
        let totalSections = 0;
        for (const child of sections) {
            if (child.parentId !== sectionId) continue;
            const childStats = calculate(child.id, nextTrail);
            totalParts += childStats.totalParts;
            totalSections += 1 + childStats.totalSections;
        }

        current.totalParts = totalParts;
        current.totalSections = totalSections;
        return current;
    };

    sections.forEach(section => calculate(section.id, new Set()));
    return stats;
}

export function reorderRootSections(
    sections: readonly CarPartSection[],
    orderedIds: readonly string[],
): CarPartSection[] {
    const rootIds = new Set(sections.filter(isRootSection).map(section => section.id));
    const rank = new Map(orderedIds.map((id, index) => [id, index]));
    return sections.map((section, index) => ({ section, index }))
        .sort((left, right) => {
            if (!rootIds.has(left.section.id) || !rootIds.has(right.section.id)) {
                return left.index - right.index;
            }
            return (rank.get(left.section.id) ?? orderedIds.length + left.index)
                - (rank.get(right.section.id) ?? orderedIds.length + right.index);
        })
        .map(({ section }) => section);
}
