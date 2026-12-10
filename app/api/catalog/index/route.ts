import { getArchivedCatalogModification, getSharedCatalog, hasWorkingCatalogModification } from '@/features/catalog/lib/sharedCatalogServer';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'no-cache' };

export async function GET(request: Request) {
    try {
        const query = new URL(request.url).searchParams;
        const brandSlug = query.get('brand');
        const modelSlug = query.get('model');
        const modificationId = query.get('modification');
        const targeted = brandSlug !== null || modelSlug !== null || modificationId !== null;
        if (targeted && (!brandSlug || !modelSlug || !modificationId)) return new Response(null, { status: 400 });
        const preference = brandSlug && modelSlug && modificationId ? { brandSlug, modelSlug, modificationId } : undefined;
        const working = await getSharedCatalog();
        const release = preference && !hasWorkingCatalogModification(working, preference)
            ? await getArchivedCatalogModification(preference) : working;
        if (!release) return Response.json({ revision: null, models: [] }, { headers });
        const etag = '"' + release.revision + '"';
        if (request.headers.get('if-none-match') === etag) {
            return new Response(null, { status: 304, headers: { ...headers, ETag: etag } });
        }
        const models = release.models.filter(model => model.verified && (!preference ||
            (model.brandSlug === brandSlug && model.modelSlug === modelSlug))).map(model => ({
            brandSlug: model.brandSlug, brandName: model.brandName, modelSlug: model.modelSlug,
            modelName: model.modelName, years: model.years, verified: true, registeredCount: 0,
            modifications: model.modifications.filter(({ id }) => !preference || id === modificationId).map(({ id, name, attributes, serviceFillOptions }) => ({
                id, name, attributes, serviceFillOptions, registeredCount: 0,
            })),
        }));
        return Response.json({ revision: release.revision, models }, { headers: { ...headers, ETag: etag } });
    } catch {
        return Response.json({ error: 'Общий каталог временно недоступен.' }, { status: 503 });
    }
}
