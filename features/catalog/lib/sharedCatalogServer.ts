import { createHash } from 'node:crypto';
import { getDatabase } from '@/features/auth/lib/database';
import type { CarCatalogPreference } from '@/types';
import type { CatalogSection } from '@/types/catalog/catalog';
import { getCatalogArchive, getPublishedCatalog, readPublishedCatalogSection } from './publishedCatalogServer';
import { publishedCatalogKey, type PublishedModel } from './publishedCatalogTypes';

export async function getSharedCatalog() {
    const connection = process.env.DATABASE_URL;
    const [base, additions] = await Promise.all([
        getPublishedCatalog(),
        connection ? getDatabase(connection).moderatedCatalogModification.findMany({ orderBy: { id: 'asc' } }).catch(() => []) : [],
    ]);
    if (!base && !additions.length) return undefined;
    const models = new Map((base?.models ?? []).map(model =>
        [JSON.stringify([model.brandSlug, model.modelSlug]), model]));
    const additionsKeys = new Set<string>();
    for (const { id, brandSlug, brandName, modelSlug, modelName, years, name, attributes } of additions) {
        const key = JSON.stringify([brandSlug, modelSlug]);
        const current: PublishedModel = models.get(key) ??
            { brandSlug, brandName, modelSlug, modelName, years, verified: true, registeredCount: 0, modifications: [] };
        if (current.verified && current.modifications.some(modification => modification.id === id)) continue;
        const modification = { id, name, attributes: attributes as Record<string, string>, registeredCount: 0 };
        models.set(key, { ...current, verified: true, modifications: [...current.modifications, modification] });
        additionsKeys.add(publishedCatalogKey({ brandSlug, modelSlug, modificationId: id }));
    }
    const revision = additionsKeys.size
        ? createHash('sha256').update(JSON.stringify([base?.revision, [...additionsKeys]])).digest('hex').slice(0, 32)
        : base?.revision;
    if (!revision) return undefined;
    return { base, revision, models: [...models.values()], additionsKeys };
}

export async function readSharedCatalogSection(
    release: NonNullable<Awaited<ReturnType<typeof getSharedCatalog>>>,
    preference: CarCatalogPreference, section: CatalogSection, selected: boolean,
) {
    if (release.additionsKeys.has(publishedCatalogKey(preference))) return { nodes: [], articles: [] };
    if (release.base) return readPublishedCatalogSection(release.base, preference, section, selected);
}

export function hasWorkingCatalogModification(release: Awaited<ReturnType<typeof getSharedCatalog>>, preference: CarCatalogPreference) {
    const key = publishedCatalogKey(preference);
    return Boolean(release?.additionsKeys.has(key) || release?.base?.keys.has(key));
}

export async function getArchivedCatalogModification(preference: CarCatalogPreference) {
    const archive = await getCatalogArchive();
    return archive?.keys.has(publishedCatalogKey(preference)) ? archive : undefined;
}
