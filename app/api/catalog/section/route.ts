import { getArchivedCatalogModification, getSharedCatalog, hasWorkingCatalogModification, readSharedCatalogSection } from '@/features/catalog/lib/sharedCatalogServer';
import { readPublishedCatalogSection } from '@/features/catalog/lib/publishedCatalogServer';

export const runtime = 'nodejs';

export async function GET(request: Request) {
    const query = new URL(request.url).searchParams;
    const brandSlug = query.get('brand');
    const modelSlug = query.get('model');
    const modificationId = query.get('modification');
    const section = query.get('section');
    const mode = query.get('mode');
    if (!brandSlug || !modelSlug || !modificationId || (section !== 'parts' && section !== 'fluids') ||
        (mode !== 'confirmed' && mode !== 'selected')) return new Response(null, { status: 400 });
    try {
        const preference = { brandSlug, modelSlug, modificationId };
        const release = await getSharedCatalog();
        const working = hasWorkingCatalogModification(release, preference) ? release : undefined;
        const archive = working ? undefined : await getArchivedCatalogModification(preference);
        const revision = working?.revision ?? archive?.revision;
        if (!revision) return new Response(null, { status: 404 });
        if (query.get('revision') !== revision) return new Response(null, { status: 409 });
        const data = working
            ? await readSharedCatalogSection(working, preference, section, mode === 'selected')
            : archive && await readPublishedCatalogSection(archive, preference, section, mode === 'selected');
        if (!data) return new Response(null, { status: 404 });
        return Response.json(data, { headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } });
    } catch {
        return Response.json({ error: 'Раздел каталога временно недоступен.' }, { status: 503 });
    }
}
