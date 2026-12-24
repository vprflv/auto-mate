import { getCatalogSection } from '@/features/catalog/lib/catalogSections';
import type { CatalogBranch } from '@/types';
import { fluidProductKey } from './fluidAnalogFamily';
import type { StoredCatalogNode, StoredPartItem, SystemState } from './types';

const nameKey = (value?: string) => value?.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru') ?? '';

export function catalogBranchPath(branch: CatalogBranch): string[] {
    return branch.path ?? (branch.assembly?.trim() ? [branch.title, branch.assembly] : [branch.title]);
}

export function catalogBranchAtPath(category: string, path: string[]): CatalogBranch {
    return { category, title: path[0] ?? category, assembly: path[1], path };
}

export function catalogSubcategoryKey(branch: Pick<CatalogBranch, 'category' | 'title'>): string {
    return JSON.stringify([branch.category.trim(), branch.title.trim().toLocaleLowerCase('ru')]);
}

export function catalogBranchKey(branch: CatalogBranch): string {
    const category = branch.category.trim();
    const [first, second, ...rest] = catalogBranchPath(branch);
    if (first === undefined) return JSON.stringify([category]);
    const title = first.trim().toLocaleLowerCase('ru');
    const assembly = nameKey(second);
    if (rest.length) return JSON.stringify([category, assembly, title, ...rest.map(nameKey)]);
    return JSON.stringify(assembly ? [category, assembly, title] : [category, title]);
}

export type CatalogSectionTarget = { category: string; title?: string; assembly?: string; path?: string[]; includeAssemblies?: boolean };
export type CatalogModelKey = Pick<StoredCatalogNode, 'brandSlug' | 'modelSlug'>;
export type ModelCatalogSectionTarget = CatalogSectionTarget & CatalogModelKey;

export function belongsToCatalogModel(node: CatalogModelKey, model: CatalogModelKey): boolean {
    return node.brandSlug === model.brandSlug && node.modelSlug === model.modelSlug;
}

export function matchesCatalogSection(branch: CatalogBranch, target: CatalogSectionTarget): boolean {
    const { category, title, assembly, includeAssemblies } = target;
    if (branch.category !== category) return false;
    if (target.path) {
        const path = catalogBranchPath(branch);
        return path.length >= target.path.length &&
            catalogBranchKey(catalogBranchAtPath(category, path.slice(0, target.path.length))) ===
            catalogBranchKey(catalogBranchAtPath(category, target.path));
    }
    if (title === undefined) return true;
    const path = { category, title, assembly };
    return includeAssemblies
        ? catalogSubcategoryKey(branch) === catalogSubcategoryKey(path)
        : catalogBranchKey(branch) === catalogBranchKey(path);
}

export function catalogBranchReference({ category, assembly, title, path }: CatalogBranch): CatalogBranch {
    return { category, assembly, title, ...(path && { path }) };
}

export function catalogBranchLabel(branch: CatalogBranch): string {
    return catalogBranchPath(branch).join(' → ');
}

export function getCatalogAssemblyNames(
    branches: readonly CatalogBranch[],
    parent: Pick<CatalogBranch, 'category' | 'title'>,
): string[] {
    const names = new Map<string, string>();
    for (const branch of branches) {
        if (branch.category === parent.category && nameKey(branch.title) === nameKey(parent.title) && branch.assembly?.trim()) {
            names.set(nameKey(branch.assembly), branch.assembly);
        }
    }
    return [...names.values()].sort((first, second) => first.localeCompare(second, 'ru'));
}

export function getCatalogBranches(state?: Pick<SystemState, 'catalogBranches' | 'catalogNodes'> | null): CatalogBranch[] {
    const branches = new Map<string, CatalogBranch>();

    for (const branch of [...(state?.catalogBranches ?? []), ...(state?.catalogNodes ?? [])]) {
        if (branch.path || !branch.category.trim() || !branch.title.trim()) continue;
        const key = catalogBranchKey(branch);
        if (!branches.has(key)) branches.set(key, catalogBranchReference(branch));
    }

    return [...branches.values()];
}

export function getModelCatalogBranches(state: Pick<SystemState, 'catalogNodes'> | null, model: CatalogModelKey): CatalogBranch[] {
    const branches = new Map<string, CatalogBranch>();
    for (const node of state?.catalogNodes ?? []) {
        if (belongsToCatalogModel(node, model)) branches.set(catalogBranchKey(node), catalogBranchReference(node));
    }
    return [...branches.values()];
}

export function getCatalogPartPlacements(nodes: StoredCatalogNode[], source: StoredCatalogNode, part: StoredPartItem) {
    const key = fluidProductKey(part);
    const section = getCatalogSection(source.category);

    return nodes.flatMap(node => {
        if (node.brandSlug !== source.brandSlug || node.modelSlug !== source.modelSlug ||
            getCatalogSection(node.category) !== section) return [];

        const match = node.items.find(item => fluidProductKey(item) === key);
        return match ? [{ node, part: match }] : [];
    });
}

export function normalizeCatalogBranches(branches: CatalogBranch[]): CatalogBranch[] {
    const unique = new Map<string, CatalogBranch>();
    for (const branch of branches) {
        const category = branch.category.trim();
        const title = branch.title.trim();
        if (!category || !title) throw new Error('Укажите категорию и подкатегорию.');
        const path = branch.path
            ? catalogBranchAtPath(category, branch.path.map(value => value.trim().replace(/\s+/g, ' ')))
            : { category, assembly: branch.assembly?.trim().replace(/\s+/g, ' ') || undefined, title };
        if (path.path?.some(value => !value)) throw new Error('В пути раздела есть пустое название.');
        unique.set(catalogBranchKey(path), path);
    }

    const result = [...unique.values()];
    if (result.length === 0) throw new Error('Выберите хотя бы одну ветку каталога.');
    if (result.some(branch => getCatalogSection(branch.category) !== getCatalogSection(result[0].category))) {
        throw new Error('Выберите ветки в пределах одного раздела каталога.');
    }
    return result;
}
