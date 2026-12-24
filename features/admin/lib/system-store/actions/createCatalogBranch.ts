import type { CatalogBranch } from '@/types';
import type { CatalogSection } from '@/types/catalog/catalog';
import { getCatalogSection } from '@/features/catalog/lib/catalogSections';
import { catalogBranchAtPath, catalogBranchKey, catalogBranchPath, getCatalogBranches, getModelCatalogBranches, type CatalogModelKey } from '../catalogBranches';
import { getCatalogCategoryLabel, getStandardCatalogCategoryKey } from '../categoryLabels';
import { storage } from '../storage';
import type { SystemState } from '../types';

const cleanName = (value: string) => value.trim().replace(/\s+/g, ' ');
const nameKey = (value: string) => cleanName(value).toLocaleLowerCase('ru');

export function resolveCatalogBranch(state: SystemState, section: CatalogSection, branch: CatalogBranch, model?: CatalogModelKey): CatalogBranch {
    const inputCategory = cleanName(branch.category);
    const title = cleanName(branch.title);
    if (!inputCategory || !title) throw new Error('Укажите категорию и подкатегорию.');

    const branches = [...(model ? getModelCatalogBranches(state, model) : []), ...getCatalogBranches(state)];
    const categoryKey = nameKey(inputCategory);
    const category = branches.find(item => item.category === inputCategory)?.category ??
        branches.find(item => getCatalogSection(item.category) === section &&
            nameKey(getCatalogCategoryLabel(item.category, state.catalogCategoryLabels)) === categoryKey
        )?.category ?? getStandardCatalogCategoryKey(inputCategory) ?? inputCategory;

    if (getCatalogSection(category) !== section) throw new Error('Выберите категорию в текущем разделе каталога.');
    if (branch.path) {
        const path = branch.path.map(cleanName);
        if (path.some(value => !value)) throw new Error('В пути раздела есть пустое название.');
        const reference = catalogBranchAtPath(category, path);
        return branches.find(item => catalogBranchKey(item) === catalogBranchKey(reference)) ?? reference;
    }
    const inputAssembly = cleanName(branch.assembly ?? '') || undefined;
    const siblings = branches.filter(item => item.category === category && catalogBranchPath(item).length > 0 && nameKey(item.title) === nameKey(title));
    const requested = { category, title, assembly: inputAssembly };
    const existing = siblings.find(item => catalogBranchKey(item) === catalogBranchKey(requested));
    return existing ?? { category, title: siblings[0]?.title ?? title, assembly: inputAssembly };
}

export function createCatalogBranch(section: CatalogSection, branch: CatalogBranch, model?: CatalogModelKey): CatalogBranch {
    const state = storage.getState();
    const saved = resolveCatalogBranch(state, section, branch, model);
    if (model) {
        const existing = getModelCatalogBranches(state, model).find(item => catalogBranchKey(item) === catalogBranchKey(saved));
        if (existing) return existing;
        const scopedBranch = catalogBranchAtPath(saved.category, catalogBranchPath(saved));
        storage.saveState({
            ...state,
            catalogNodes: [...state.catalogNodes, {
                brandSlug: model.brandSlug, modelSlug: model.modelSlug, ...scopedBranch,
                id: `node_${crypto.randomUUID()}`, compatibleModifications: [], items: [],
            }],
        });
        return scopedBranch;
    }
    const branches = getCatalogBranches(state);
    const existing = branches.some(item => catalogBranchKey(item) === catalogBranchKey(saved));
    const category = saved.category;
    const hidden = state.hiddenCatalogCategories;
    if (!existing || hidden?.includes(category)) {
        storage.saveState({
            ...state,
            catalogBranches: existing ? branches : [...branches, saved],
            hiddenCatalogCategories: hidden?.filter(key => key !== category),
        });
    }
    return saved;
}
