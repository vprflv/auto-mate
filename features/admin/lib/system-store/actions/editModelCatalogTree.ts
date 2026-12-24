import type { CatalogBranch } from '@/types';
import type { CatalogSection } from '@/types/catalog/catalog';
import { getCatalogSection, FLUID_CATALOG_CATEGORY } from '@/features/catalog/lib/catalogSections';
import { belongsToCatalogModel, catalogBranchAtPath, catalogBranchKey, catalogBranchPath,
    matchesCatalogSection, type CatalogModelKey } from '../catalogBranches';
import { getCatalogCategoryLabel, getStandardCatalogCategoryKey } from '../categoryLabels';
import { storage } from '../storage';

const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ');
const nameKey = (name: string) => cleanName(name).toLocaleLowerCase('ru');

export function addModelCatalogSection(model: CatalogModelKey, section: CatalogSection, name: string, parent?: CatalogBranch) {
    const state = storage.getState();
    const nodes = state.catalogNodes.filter(node => belongsToCatalogModel(node, model));
    const title = cleanName(name);
    if (!title) throw new Error('Введите название раздела.');
    if (!state.masterModels.some(item => belongsToCatalogModel(item, model))) throw new Error('Модель больше не найдена.');

    const category = parent?.category ?? (section === 'fluids' ? FLUID_CATALOG_CATEGORY : getStandardCatalogCategoryKey(title) ?? title);
    if (getCatalogSection(category) !== section) throw new Error('Выберите название категории в текущем разделе.');
    const parentPath = parent ? catalogBranchPath(parent) : [];
    if (parent && !nodes.some(node => matchesCatalogSection(node, { category, path: parentPath }))) {
        throw new Error('Родительский раздел больше не найден.');
    }

    const branch = catalogBranchAtPath(category, parent ? [...parentPath, title] : []);
    const duplicate = nodes.some(node => matchesCatalogSection(node, branch) || (!parent &&
        nameKey(getCatalogCategoryLabel(node.category, state.catalogCategoryLabels)) === nameKey(title)));
    if (duplicate) throw new Error('Раздел с таким названием уже есть.');

    storage.saveState({
        ...state,
        catalogNodes: [...state.catalogNodes, {
            brandSlug: model.brandSlug, modelSlug: model.modelSlug, ...branch,
            id: `node_${crypto.randomUUID()}`, compatibleModifications: [], items: [],
        }],
    });
    return branch;
}

export function renameModelCatalogSection(model: CatalogModelKey, branch: CatalogBranch, name: string): CatalogBranch {
    const state = storage.getState();
    const title = cleanName(name);
    if (!title) throw new Error('Введите название раздела.');
    const path = catalogBranchPath(branch);
    const category = path.length ? branch.category : getStandardCatalogCategoryKey(title) ?? title;
    if (getCatalogSection(category) !== getCatalogSection(branch.category)) throw new Error('Выберите другое название категории.');

    const renamed = catalogBranchAtPath(category, path.length ? [...path.slice(0, -1), title] : []);
    const inModel = state.catalogNodes.filter(node => belongsToCatalogModel(node, model));
    const matching = new Set(inModel.filter(node => matchesCatalogSection(node, { category: branch.category, path })));
    if (!matching.size) throw new Error('Раздел больше не найден.');
    if (catalogBranchKey(branch) !== catalogBranchKey(renamed) && inModel.some(node => !matching.has(node) &&
        (matchesCatalogSection(node, renamed) || (!path.length &&
            nameKey(getCatalogCategoryLabel(node.category, state.catalogCategoryLabels)) === nameKey(title))))) {
        throw new Error('Раздел с таким названием уже есть.');
    }

    storage.saveState({
        ...state,
        catalogNodes: state.catalogNodes.map(node => matching.has(node)
            ? { ...node, ...catalogBranchAtPath(category, [...catalogBranchPath(renamed), ...catalogBranchPath(node).slice(path.length)]) }
            : node),
    });
    return renamed;
}
