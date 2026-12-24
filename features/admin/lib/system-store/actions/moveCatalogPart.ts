import { withCatalogNodeItems as withItems } from '../fluidAnalogFamily';
import { getCatalogCategoryKeys, getCatalogCategoryLabel } from '../categoryLabels';
import type { CatalogBranch } from '@/types';
import { getCatalogSection } from '@/features/catalog/lib/catalogSections';
import { belongsToCatalogModel, catalogBranchKey, catalogBranchPath, getCatalogBranches, getModelCatalogBranches, matchesCatalogSection,
    type CatalogModelKey, type ModelCatalogSectionTarget } from '../catalogBranches';
import { normalizeArticle } from '../normalizeArticle';
import { storage } from '../storage';
import type { StoredCatalogNode } from '../types';

type MoveCatalogPartInput = CatalogBranch & { nodeId: string; partId: string };

function movePartBetweenNodes(
    nodes: StoredCatalogNode[],
    model: CatalogModelKey,
    { nodeId, partId, category, assembly, title, path }: MoveCatalogPartInput,
): StoredCatalogNode[] {
    const targetCategory = category.trim();
    const targetTitle = title.trim();
    const targetBranch = { category: targetCategory, assembly: assembly?.trim() || undefined, title: targetTitle, ...(path && { path }) };

    if (!targetCategory || !targetTitle) {
        throw new Error('Выберите категорию и подкатегорию.');
    }

    const source = nodes.find(node => belongsToCatalogModel(node, model) && node.id === nodeId);

    if (!source) {
        throw new Error('Исходный раздел больше не найден.');
    }

    const part = source.items.find(
        item => item.id === partId
    );

    if (!part) {
        throw new Error('Запчасть больше не найдена в исходном разделе.');
    }

    const target = nodes.find(node =>
        belongsToCatalogModel(node, model) &&
        catalogBranchKey(node) === catalogBranchKey(targetBranch)
    );

    if (target?.id === source.id) {
        throw new Error('Запчасть уже находится в этой подкатегории.');
    }

    const brandKey = part.brand.trim().toUpperCase();
    const articleKey = normalizeArticle(part.article);

    if (target?.items.some(item =>
        item.id === part.id ||
        (
            Boolean(articleKey) &&
            item.brand.trim().toUpperCase() === brandKey &&
            normalizeArticle(item.article) === articleKey
        )
    )) {
        throw new Error(`В выбранной подкатегории уже есть деталь «${part.brand} ${part.article}».`);
    }

    const updatedSource = withItems(source, source.items.filter(item => item.id !== partId));

    const destination = target ?? {
        id: `node_${crypto.randomUUID()}`,
        brandSlug: source.brandSlug,
        modelSlug: source.modelSlug,
        ...targetBranch,
        path: catalogBranchPath(targetBranch),
        items: [],
        compatibleModifications: [],
    };
    const updatedTarget = withItems(destination, [...destination.items, part]);

    const catalogNodes = nodes.map(node => {
        if (node === source) return updatedSource;
        if (node === target) return updatedTarget;
        return node;
    });

    if (!target) catalogNodes.push(updatedTarget);

    return catalogNodes;
}

export function moveCatalogCategoryParts(
    source: CatalogModelKey & { category: string },
    parts: readonly Pick<MoveCatalogPartInput, 'nodeId' | 'partId'>[],
    destination: CatalogBranch
): void {
    const state = storage.getState();
    const inputCategory = destination.category.trim();
    const keys = getCatalogCategoryKeys(
        [...getModelCatalogBranches(state, source), ...getCatalogBranches(state)],
        state.hiddenCatalogCategories
    );
    const category = keys.includes(inputCategory) ? inputCategory : keys.find(key =>
        getCatalogCategoryLabel(key, state.catalogCategoryLabels).toLocaleLowerCase('ru') ===
        inputCategory.toLocaleLowerCase('ru')
    ) ?? inputCategory;

    if (!parts.length) throw new Error('Выберите запчасти для переноса.');
    if (source.category === category) throw new Error('Выберите другую категорию.');
    if (getCatalogSection(category) !== getCatalogSection(source.category)) {
        throw new Error('Выберите категорию в том же разделе каталога.');
    }

    const sourceIds = new Set(state.catalogNodes
        .filter(node => belongsToCatalogModel(node, source) && node.category === source.category)
        .map(node => node.id));
    let catalogNodes = state.catalogNodes;
    for (const part of parts) {
        if (!sourceIds.has(part.nodeId)) {
            throw new Error('Исходный раздел изменился. Откройте окно переноса заново.');
        }
        catalogNodes = movePartBetweenNodes(catalogNodes, source, { ...part, ...destination, category });
    }
    storage.saveState({ ...state, catalogNodes });
}

export function moveCatalogBranchParts(
    source: ModelCatalogSectionTarget,
    parts: readonly Pick<MoveCatalogPartInput, 'nodeId' | 'partId'>[],
    destination: CatalogBranch,
): void {
    const state = storage.getState();
    const branches = [...getModelCatalogBranches(state, source), ...getCatalogBranches(state)];
    const target = branches.find(branch => catalogBranchKey(branch) === catalogBranchKey(destination)) ?? destination;
    if (matchesCatalogSection(target, source)) throw new Error('Выберите ветку за пределами удаляемого раздела.');
    const section = getCatalogSection(source.category);
    if (getCatalogSection(target.category.trim()) !== section) {
        throw new Error('Выберите подкатегорию в том же разделе каталога.');
    }
    const sourceNodes = state.catalogNodes.filter(node => belongsToCatalogModel(node, source) && matchesCatalogSection(node, source));
    const sourceIds = new Set(sourceNodes.map(node => node.id));
    if (!parts.length) throw new Error('Выберите позиции для переноса.');
    if (section === 'fluids') {
        const selected = new Set(parts.map(part => JSON.stringify([part.nodeId, part.partId])));
        if (sourceNodes.some(node => node.items.some(part => !selected.has(JSON.stringify([node.id, part.id]))))) {
            throw new Error('Перенесите все жидкости из подкатегории одним действием.');
        }
    }
    let catalogNodes = state.catalogNodes;
    for (const part of parts) {
        if (!sourceIds.has(part.nodeId)) throw new Error('Подкатегория изменилась. Проверьте список позиций.');
        catalogNodes = movePartBetweenNodes(catalogNodes, source, { ...part, ...target });
    }
    storage.saveState({ ...state, catalogNodes });
}
