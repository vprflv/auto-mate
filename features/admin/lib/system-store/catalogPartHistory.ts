import type { StoredCatalogNode, StoredPartItem, SystemState } from './types';
import { getOemCrosses } from './oemCrosses';
import { normalizeArticle } from './normalizeArticle';
import { installationKey } from '@/features/catalog/lib/partInstallations';
import type { FluidFillMethod } from '@/types/oil';
import { getNodeFillOptions } from '@/features/catalog/lib/fluidFillCapacities';
import { catalogBranchAllowsModification } from '@/features/catalog/lib/catalogBranchApplicability';
import { FLUID_CATALOG_CATEGORY } from '@/features/catalog/lib/catalogSections';

export const catalogHistoryLimit = 1000;

type CatalogChange<T> = {
    at: string;
    kind: 'added' | 'updated' | 'removed';
    before?: T;
    after?: T;
};

export type CatalogPartChange = CatalogChange<CatalogPartPlacement>;
export type CatalogFluidCapacityChange = CatalogChange<CatalogFluidCapacity>;

type CatalogFluidCapacity = Pick<StoredCatalogNode, 'brandSlug' | 'modelSlug' | 'category' | 'title' | 'assembly'> & {
    modificationId: string;
    method?: FluidFillMethod;
    liters: number;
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
    fluidSpec?: string;
    packageVolumeLiters?: number;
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
        fluidSpec: part.fluidSpec, packageVolumeLiters: part.packageVolumeLiters,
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

function updateHistory<T>(
    before: Map<string, T>, after: Map<string, T>, history: CatalogChange<T>[],
    at: string, signature: (value: T) => string,
) {
    const changes: CatalogChange<T>[] = [];
    for (const [key, placement] of after) {
        const old = before.get(key);
        if (!old) changes.push({ at, kind: 'added', after: placement });
        else if (signature(old) !== signature(placement)) {
            changes.push({ at, kind: 'updated', before: old, after: placement });
        }
    }
    for (const [key, placement] of before) {
        if (!after.has(key)) changes.push({ at, kind: 'removed', before: placement });
    }
    return changes.length ? [...changes, ...history].slice(0, catalogHistoryLimit) : history;
}

export function updateCatalogPartHistory(previous: CatalogState, current: CatalogState, history: CatalogPartChange[], at: string) {
    return updateHistory(placementIndex(previous), placementIndex(current), history, at, placementSignature);
}

function capacityIndex(state: CatalogState) {
    const modelKey = ({ brandSlug, modelSlug }: Pick<StoredCatalogNode, 'brandSlug' | 'modelSlug'>) =>
        JSON.stringify([brandSlug, modelSlug]);
    const models = new Map(state.masterModels.map(model => [modelKey(model), model.modifications]));
    const entries = new Map<string, CatalogFluidCapacity>();
    for (const node of state.catalogNodes) {
        if (node.category !== FLUID_CATALOG_CATEGORY) continue;
        const { brandSlug, modelSlug, category, title, assembly } = node;
        for (const modification of models.get(modelKey(node)) ?? []) {
            if (!catalogBranchAllowsModification(node, modification.id)) continue;
            for (const option of getNodeFillOptions(node, modification)) {
                entries.set(JSON.stringify([node.id, modification.id, option.method]), {
                    brandSlug, modelSlug, category, title, assembly, modificationId: modification.id, ...option,
                });
            }
        }
    }
    return entries;
}

export function updateCatalogFluidCapacityHistory(
    previous: CatalogState, current: CatalogState, history: CatalogFluidCapacityChange[], at: string,
) {
    return updateHistory(capacityIndex(previous), capacityIndex(current), history, at, value => JSON.stringify(value));
}
