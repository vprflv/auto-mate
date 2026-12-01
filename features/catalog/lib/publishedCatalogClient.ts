import type { StoredMasterModel } from '@/features/admin/lib/system-store/types';
import type { CarCatalogPreference } from '@/types';
import type { CatalogSection } from '@/types/catalog/catalog';
import { publishedCatalogKey, type CatalogContent, type PublishedModel } from './publishedCatalogTypes';

type CatalogIndex = { revision: string | null; models: PublishedModel[] };
let index: CatalogIndex = { revision: null, models: [] };
let request: Promise<CatalogIndex> | undefined;

export function loadPublishedCatalogIndex(): Promise<CatalogIndex> {
    if (!request) {
        request = (async () => {
            try {
                const response = await fetch('/api/catalog/index', { cache: 'no-cache', signal: AbortSignal.timeout(4_000) });
                if (response.ok) index = await response.json() as CatalogIndex;
            } catch {
                // If the server is unavailable, the last loaded metadata remains usable.
            }
            return index;
        })().finally(() => { request = undefined; });
    }
    return request;
}

export function effectiveCatalogModels(local: StoredMasterModel[], published = index.models): StoredMasterModel[] {
    if (!published.length) return local;
    const models = new Map(local.map(model => [JSON.stringify([model.brandSlug, model.modelSlug]), model]));
    for (const model of published) {
        const key = JSON.stringify([model.brandSlug, model.modelSlug]);
        const draft = models.get(key);
        const ids = new Set(model.modifications.map(({ id }) => id));
        models.set(key, draft ? {
            ...model,
            modifications: [...model.modifications, ...draft.modifications.filter(modification => !ids.has(modification.id))],
        } : model);
    }
    return [...models.values()];
}

function publishedModification(preference: CarCatalogPreference, models = index.models) {
    return models.find(model => model.brandSlug === preference.brandSlug && model.modelSlug === preference.modelSlug)
        ?.modifications.find(mod => mod.id === preference.modificationId);
}

export function hasPublishedModification(preference: CarCatalogPreference) {
    return Boolean(publishedModification(preference));
}

export function getPublishedServiceFillOptions(preference: CarCatalogPreference) {
    return publishedModification(preference)?.serviceFillOptions;
}

export async function fetchPublishedCatalogSection(
    preference: CarCatalogPreference, section: CatalogSection, selected: boolean, catalog: CatalogIndex,
): Promise<CatalogContent | 'outdated' | undefined> {
    if (!catalog.revision || !publishedModification(preference, catalog.models)) return undefined;
    const query = new URLSearchParams({
        brand: preference.brandSlug, model: preference.modelSlug, modification: preference.modificationId,
        section, mode: selected ? 'selected' : 'confirmed', revision: catalog.revision,
    });
    const response = await fetch('/api/catalog/section?' + query);
    if (response.status === 409) return 'outdated';
    if (response.ok) return await response.json() as CatalogContent;
    if (response.status === 404) return undefined;
    throw new Error('Раздел каталога временно недоступен.');
}

type FrameMatch = CarCatalogPreference & {
    specificity?: number; modelYear?: number; requiresConfirmation?: true;
};
type FrameResult = {
    identifier: { frameNumber: string; frameCode?: string };
    matches: FrameMatch[];
};

export async function lookupPublishedFrame(value: string, signal: AbortSignal): Promise<FrameResult | 'limited' | undefined> {
    if (!index.revision) return undefined;
    const response = await fetch('/api/catalog/frame', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value }), signal,
    });
    if (response.status === 429) return 'limited';
    return response.ok ? response.json() as Promise<FrameResult> : undefined;
}

export function matchPublishedFrame(result: FrameResult, models: StoredMasterModel[]) {
    const identity = new Map(models.flatMap(model => model.modifications.map(modification => [
        publishedCatalogKey({ brandSlug: model.brandSlug, modelSlug: model.modelSlug, modificationId: modification.id }),
        { model, modification },
    ] as const)));
    return result.matches.flatMap(match => {
        const found = identity.get(publishedCatalogKey(match));
        return found ? [{ ...found, specificity: match.specificity, modelYear: match.modelYear, requiresConfirmation: match.requiresConfirmation }] : [];
    });
}
