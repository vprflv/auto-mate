import { belongsToCatalogModel, catalogBranchKey, matchesCatalogSection, type ModelCatalogSectionTarget } from '../catalogBranches';
import { storage } from '../storage';
import type { SystemState } from '../types';

export function getCatalogSectionContents(state: Pick<SystemState, 'catalogNodes'> | null, target: ModelCatalogSectionTarget) {
    const nodes = state?.catalogNodes.filter(node => belongsToCatalogModel(node, target) && matchesCatalogSection(node, target)) ?? [];
    const branches = [...new Set(nodes.map(catalogBranchKey))];
    return {
        nodes,
        branchCount: branches.length,
        itemCount: nodes.reduce((count, node) => count + node.items.length, 0),
        hasFillCapacities: nodes.some(node => Object.keys(node.fillCapacitiesByModification ?? {}).length > 0),
        revision: JSON.stringify([branches, nodes]),
    };
}

export function checkCatalogSectionDeletion(target: ModelCatalogSectionTarget, confirmedRevision?: string) {
    const state = storage.getState();
    const contents = getCatalogSectionContents(state, target);
    if (!contents.branchCount) throw new Error('Ветка больше не найдена.');
    if (confirmedRevision !== undefined) {
        if (contents.revision !== confirmedRevision) throw new Error('Содержимое ветки изменилось. Проверьте список и подтвердите удаление снова.');
    } else if (contents.itemCount || contents.hasFillCapacities) {
        throw new Error('Перенесите позиции или выберите удаление вместе с содержимым.');
    }
    return { state, contents };
}

export function deleteCatalogSection(target: ModelCatalogSectionTarget, confirmedRevision?: string): void {
    const { state, contents } = checkCatalogSectionDeletion(target, confirmedRevision);
    storage.saveState({ ...state, catalogNodes: withoutCatalogSection(state, contents.nodes) });
}

export function withoutCatalogSection(state: Pick<SystemState, 'catalogNodes'>, nodes: SystemState['catalogNodes']) {
    const removed = new Set(nodes);
    return state.catalogNodes.filter(node => !removed.has(node));
}
