import type { StoredCatalogNode, StoredMasterModel, StoredPartItem, SystemState } from '../types';
import { catalogBranchLabel, catalogBranchPath, matchesCatalogSection } from '../catalogBranches';
import { fluidProductKey, withCatalogNodeItems } from '../fluidAnalogFamily';
import { getOemCrosses } from '../oemCrosses';
import { normalizeArticle } from '../normalizeArticle';
import { catalogBranchAllowsModification } from '@/features/catalog/lib/catalogBranchApplicability';
import { FLUID_CATALOG_CATEGORY } from '@/features/catalog/lib/catalogSections';

type ChildPlacement = { node: StoredCatalogNode; part: StoredPartItem };

function hasAdditionalData(part: StoredPartItem, children: ChildPlacement[]) {
    const crosses = new Set(children.flatMap(({ part }) => getOemCrosses(part).map(normalizeArticle)));
    return Boolean(part.installationsCount || part.installation || Object.keys(part.installationsByModification ?? {}).length ||
        Object.keys(part.compatibilityScoresByModification ?? {}).length ||
        getOemCrosses(part).some(number => !crosses.has(normalizeArticle(number))) ||
        (part.isVerified && !children.some(child => child.part.isVerified)) ||
        (part.note && !children.some(child => child.part.note === part.note)) ||
        (part.priceRange && !children.some(child => child.part.priceRange === part.priceRange)));
}

function applies({ node, part }: ChildPlacement, id: string) {
    return catalogBranchAllowsModification(node, id) && (part.compatibleModifications ?? []).some(value => value === 'all' || value === id);
}

export function planCatalogRootCleanup(state: SystemState, model: StoredMasterModel) {
    const nodes = state.catalogNodes.filter(node => node.brandSlug === model.brandSlug && node.modelSlug === model.modelSlug &&
        node.category !== FLUID_CATALOG_CATEGORY);
    const modifications = model.modifications ?? [];
    return nodes.filter(node => catalogBranchPath(node).length <= 1 && node.items.length).flatMap(root => {
        const path = catalogBranchPath(root);
        const children = nodes.filter(node => catalogBranchPath(node).length > path.length &&
            matchesCatalogSection(node, { category: root.category, path }));
        const index = new Map<string, ChildPlacement[]>();
        for (const node of children) {
            for (const part of node.items) {
                const key = fluidProductKey(part);
                const placements = index.get(key) ?? [];
                placements.push({ node, part });
                index.set(key, placements);
            }
        }
        const rows = root.items.flatMap(part => {
            const matches = index.get(fluidProductKey(part));
            if (!matches?.length || !normalizeArticle(part.article) || !part.brand.trim() || hasAdditionalData(part, matches)) return [];
            const before = modifications.filter(({ id }) => applies({ node: root, part }, id));
            const after = new Set(modifications.filter(({ id }) => matches.some(match => applies(match, id))).map(({ id }) => id));
            if (before.length && !after.size) return [];
            return [{ part, branches: matches.map(({ node }) => catalogBranchLabel({ ...node, path: catalogBranchPath(node).slice(path.length) })), removedFitments: before.filter(({ id }) => !after.has(id))
                .map(({ id, name }) => ({ id, name })), savedPlacements: matches.map(({ node, part }) => ({ nodeId: node.id, part })) }];
        });
        return rows.length ? [{ nodeId: root.id, category: root.category, title: root.title, rows }] : [];
    });
}

export function applyCatalogRootCleanup(state: SystemState, model: StoredMasterModel, plan: ReturnType<typeof planCatalogRootCleanup>[number]): SystemState {
    const current = planCatalogRootCleanup(state, model).find(root => root.nodeId === plan.nodeId);
    if (!current || JSON.stringify(current) !== JSON.stringify(plan)) throw new Error('Каталог изменился. Откройте предпросмотр очистки заново.');
    const removedIds = new Set(current.rows.map(row => row.part.id));
    return { ...state, catalogNodes: state.catalogNodes.flatMap(node => {
        if (node.id !== current.nodeId) return [node];
        const remaining = node.items.filter(part => !removedIds.has(part.id));
        return remaining.length || node.allowedModificationIds || node.path ? [withCatalogNodeItems(node, remaining)] : [];
    }) };
}
