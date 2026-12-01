import { getPublishedCatalog } from '@/features/catalog/lib/publishedCatalogServer';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'no-cache' };

export async function GET(request: Request) {
    try {
        const release = await getPublishedCatalog();
        if (!release) return Response.json({ revision: null, models: [] }, { headers });
        const etag = '"' + release.revision + '"';
        if (request.headers.get('if-none-match') === etag) {
            return new Response(null, { status: 304, headers: { ...headers, ETag: etag } });
        }
        const models = release.models.filter(model => model.verified).map(model => ({
            brandSlug: model.brandSlug, brandName: model.brandName, modelSlug: model.modelSlug,
            modelName: model.modelName, years: model.years, verified: true, registeredCount: 0,
            modifications: model.modifications.map(({ id, name, attributes, serviceFillOptions }) => ({
                id, name, attributes, serviceFillOptions, registeredCount: 0,
            })),
        }));
        return Response.json({ revision: release.revision, models }, { headers: { ...headers, ETag: etag } });
    } catch {
        return Response.json({ error: 'Общий каталог временно недоступен.' }, { status: 503 });
    }
}
