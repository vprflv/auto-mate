import type { StoredCatalogNode, StoredPartItem, SystemState } from './types';
import { getOemCrosses } from './oemCrosses';
import { normalizeArticle } from './normalizeArticle';
import { installationKey } from '@/features/catalog/lib/partInstallations';

export const catalogHistoryLimit = 1000;

export type CatalogPartChange = {
    at: string;
    kind: 'added' | 'updated' | 'removed';
    before?: CatalogPartPlacement;
    after?: CatalogPartPlacement;
};

export type CatalogPartPlacement = {
    brandSlug: string;
    modelSlug: string;
    category: string;
    title: string;
    assembly?: string;
    brand: string;
    article: string;
    name: string;
    isOem: boolean;
    verified: boolean;
    declaredApplicability?: string[];
    modificationIds: string[];
    oemCrosses: string[];
    installation?: StoredPartItem['installation'];
    installationsByModification?: StoredPartItem['installationsByModification'];
    detached?: boolean;
};

type CatalogState = Pick<SystemState, 'catalogNodes' | 'masterModels'>;

export function catalogPartPlacement(node: StoredCatalogNode, part: StoredPartItem, modelIds: readonly string[]): CatalogPartPlacement {
    const ids = part.compatibleModifications ?? [];
    const allowed = node.allowedModificationIds;
    return {
        brandSlug: node.brandSlug, modelSlug: node.modelSlug, category: node.category, title: node.title, assembly: node.assembly,
        brand: part.brand, article: part.article, name: part.name, isOem: part.isOem, verified: part.isVerified === true,
        declaredApplicability: [...ids].sort(),
        modificationIds: modelIds.filter(id => (ids.includes('all') || ids.includes(id)) && (!allowed || allowed.includes(id))).sort(),
        oemCrosses: getOemCrosses(part), installation: part.installation,
        installationsByModification: part.installationsByModification, detached: part.fluidAnalogDetached,
    };
}

function placementIndex(state: CatalogState) {
    const models = new Map(state.masterModels.map(model => [JSON.stringify([model.brandSlug, model.modelSlug]),
        model.modifications?.map(modification => modification.id) ?? []]));
    const entries = new Map<string, CatalogPartPlacement>();
    for (const node of state.catalogNodes) {
        const modelIds = models.get(JSON.stringify([node.brandSlug, node.modelSlug])) ?? [];
        for (const part of node.items) entries.set(JSON.stringify([node.id, part.id]), catalogPartPlacement(node, part, modelIds));
    }
    return entries;
}

function placementSignature(placement: CatalogPartPlacement) {
    const { oemCrosses, installation, installationsByModification, ...details } = placement;
    const positions = Object.entries(installationsByModification ?? {}).sort(([a], [b]) => a.localeCompare(b));
    return JSON.stringify([details, oemCrosses.map(normalizeArticle).sort(), installationKey(installation),
        positions.map(([id, values]) => [id, values.map(installationKey).sort()])]);
}

export function updateCatalogPartHistory(previous: CatalogState, current: CatalogState, history: CatalogPartChange[], at: string) {
    const before = placementIndex(previous);
    const after = placementIndex(current);
    const changes: CatalogPartChange[] = [];
    for (const [key, placement] of after) {
        const old = before.get(key);
        if (!old) changes.push({ at, kind: 'added', after: placement });
        else if (placementSignature(old) !== placementSignature(placement)) {
            changes.push({ at, kind: 'updated', before: old, after: placement });
        }
    }
    for (const [key, placement] of before) {
        if (!after.has(key)) changes.push({ at, kind: 'removed', before: placement });
    }
    return changes.length ? [...changes, ...history].slice(0, catalogHistoryLimit) : history;
}
