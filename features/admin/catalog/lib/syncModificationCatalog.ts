import { nodeFillAmountsByModification } from '@/features/catalog/lib/fluidFillCapacities';
import { catalogBranchAllowsModification } from '@/features/catalog/lib/catalogBranchApplicability';
import { FLUID_CATALOG_CATEGORY } from '@/features/catalog/lib/catalogSections';
import { belongsToCatalogModel, catalogBranchKey } from '@/features/admin/lib/system-store/catalogBranches';
import { fluidProductKey, withCatalogNodeItems } from '@/features/admin/lib/system-store/fluidAnalogFamily';
import type { CatalogModification, StoredCatalogNode, StoredPartItem } from '@/features/admin/lib/system-store/types';
import type { CatalogSnapshot } from './catalogSnapshot';

function forModification<T>(values: Record<string, T> | undefined, id: string, value: T | undefined) {
    const updated = { ...values };
    if (value === undefined) delete updated[id];
    else updated[id] = value;
    return updated;
}

function selectedPlacement(part: StoredPartItem, modificationId: string): StoredPartItem {
    return {
        ...part,
        compatibleModifications: [modificationId],
        installationsByModification: forModification(undefined, modificationId, part.installationsByModification?.[modificationId]),
        compatibilityScoresByModification: forModification(undefined, modificationId, part.compatibilityScoresByModification?.[modificationId]),
    };
}

function mergePlacement(
    published: StoredPartItem,
    draft: StoredPartItem | undefined,
    modificationId: string,
    otherIds: string[],
): StoredPartItem | undefined {
    const ids = published.compatibleModifications ?? [];
    if (!draft && !ids.includes('all') && !ids.includes(modificationId)) return published;

    const remaining = ids.includes('all') ? otherIds : ids.filter(id => id !== modificationId);
    if (!remaining.length) return draft && { ...selectedPlacement(draft, modificationId), id: published.id };

    const installation = published.installation;
    const otherInstallations = installation
        ? Object.fromEntries(remaining.map(id => [id, [installation]]))
        : published.installationsByModification;
    const installations = draft?.installation ? [draft.installation] : draft?.installationsByModification?.[modificationId];
    return {
        ...published,
        compatibleModifications: draft ? ids.includes('all') ? ['all'] : [...remaining, modificationId] : remaining,
        installation: undefined,
        installationsByModification: forModification(otherInstallations, modificationId, installations),
        compatibilityScoresByModification: forModification(published.compatibilityScoresByModification, modificationId,
            draft && (draft.compatibilityScoresByModification?.[modificationId] ?? draft.compatibilityScore)),
    };
}

function syncNode(
    published: StoredCatalogNode | undefined,
    draft: StoredCatalogNode | undefined,
    modifications: CatalogModification[],
    modification: CatalogModification,
    nodeIds: Set<string>,
) {
    const node = published ?? draft!;
    const id = modification.id;
    const applicable = Boolean(draft && catalogBranchAllowsModification(draft, id));
    const incoming = new Map((applicable ? draft!.items : []).filter(part =>
        part.compatibleModifications?.some(value => value === 'all' || value === id))
        .map(part => [fluidProductKey(part), part]));
    const parts = incoming.size;

    const otherIds = modifications.map(({ id }) => id).filter(otherId => otherId !== id);
    const items = (published?.items ?? []).flatMap(part => {
        const key = fluidProductKey(part);
        const next = incoming.get(key);
        incoming.delete(key);
        // A branch restriction can already exclude the selected modification from this placement.
        if (!next && published && !applicable && !catalogBranchAllowsModification(published, id)) return [part];
        const merged = mergePlacement(part, next, id, otherIds);
        return merged ? [merged] : [];
    });
    const itemIds = new Set(items.map(item => item.id));
    for (const part of incoming.values()) {
        items.push({
            ...selectedPlacement(part, id),
            id: itemIds.has(part.id) ? `part_${crypto.randomUUID()}` : part.id,
        });
    }

    const allowedModificationIds = published
        ? published.allowedModificationIds && [
            ...published.allowedModificationIds.filter(otherId => otherId !== id), ...(applicable ? [id] : []),
        ]
        : draft?.allowedModificationIds && (applicable ? [id] : []);
    const fillCapacitiesByModification = node.category === FLUID_CATALOG_CATEGORY
        ? forModification(published && nodeFillAmountsByModification(published, modifications), id,
            applicable ? nodeFillAmountsByModification(draft!, [modification])[id] : undefined)
        : node.fillCapacitiesByModification;
    const nodeId = !published && nodeIds.has(node.id) ? `node_${crypto.randomUUID()}` : node.id;
    nodeIds.add(nodeId);
    return {
        node: withCatalogNodeItems({ ...node, id: nodeId, allowedModificationIds, fillCapacitiesByModification }, items),
        parts,
    };
}

export function syncModificationCatalog(current: CatalogSnapshot | undefined, editor: CatalogSnapshot, modificationId: string) {
    const incoming = editor.masterModels[0];
    const modification = incoming.modifications.find(({ id }) => id === modificationId);
    if (!modification) throw new Error('В редакторе нет выбранной модификации.');
    const published = current?.masterModels.find(model => belongsToCatalogModel(model, incoming));
    const publishedModifications = published?.modifications ?? [];
    const catalogLayout = {
        categoryOrder: editor.catalogCategoryOrder ?? [],
        categoryLabels: editor.catalogCategoryLabels ?? {},
        branchOrder: editor.catalogNodes.map(catalogBranchKey),
    };
    const selected = { ...modification, catalogLayout };
    const modifications = publishedModifications.some(({ id }) => id === modificationId)
        ? publishedModifications.map(mod => mod.id === modificationId ? { ...mod, catalogLayout } : mod)
        : [...publishedModifications, selected];
    const model = { ...(published ?? incoming), verified: Boolean(published?.verified || incoming.verified), modifications };
    const masterModels = published
        ? current!.masterModels.map(item => item === published ? model : item)
        : [...(current?.masterModels ?? []), model];

    const draftByKey = new Map(editor.catalogNodes.map(node => [catalogBranchKey(node), node]));
    const existing = current?.catalogNodes ?? [];
    const nodeIds = new Set(existing.map(({ id }) => id));
    let parts = 0;
    const catalogNodes = existing.map(node => {
        if (!belongsToCatalogModel(node, incoming)) return node;
        const key = catalogBranchKey(node);
        const draft = draftByKey.get(key);
        draftByKey.delete(key);
        const result = syncNode(node, draft, modifications, modification, nodeIds);
        parts += result.parts;
        return result.node;
    });
    for (const draft of draftByKey.values()) {
        const result = syncNode(undefined, draft, modifications, modification, nodeIds);
        catalogNodes.push(result.node);
        parts += result.parts;
    }

    const snapshot: CatalogSnapshot = {
        ...(current ?? { schemaVersion: 1, exportedAt: editor.exportedAt }),
        masterModels,
        catalogNodes,
    };
    return { snapshot, parts };
}
