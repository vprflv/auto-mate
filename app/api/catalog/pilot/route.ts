import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { CatalogSection, VehicleCatalog } from '@/types/catalog/catalog';

export const runtime = 'nodejs';

type CatalogContent = Pick<VehicleCatalog, 'nodes' | 'articles'>;
type PilotCatalog = {
    schemaVersion: 1;
    revision: string;
    modification: { brandSlug: string; modelSlug: string; id: string; name: string };
    sections: Record<CatalogSection, CatalogContent>;
};

const file = join(process.cwd(), 'data', 'catalog', 'pilot', 'auto-mate-pilot-toyota-camry-xv70-2gr-fks.json');
let cached: { mtime: number; size: number; data: Promise<PilotCatalog> } | undefined;

async function loadPilotCatalog(): Promise<PilotCatalog> {
    const data: PilotCatalog = JSON.parse(await readFile(file, 'utf8'));
    if (data.schemaVersion !== 1 || typeof data.revision !== 'string' ||
        data.modification?.id !== 'mod_9cd4b979-78ec-436f-be1c-5bc855d9b2a8' ||
        !['parts', 'fluids'].every(section => {
            const content = data.sections?.[section as CatalogSection];
            return Array.isArray(content?.nodes) && Array.isArray(content.articles);
        })) {
        throw new Error('Invalid pilot catalog');
    }
    return data;
}

export async function GET(request: Request) {
    if (process.env.NODE_ENV !== 'development') return new Response(null, { status: 404 });

    const section = new URL(request.url).searchParams.get('section');
    if (section !== 'parts' && section !== 'fluids') {
        return Response.json({ error: 'Укажите раздел parts или fluids.' }, { status: 400 });
    }

    const started = performance.now();
    try {
        const { mtimeMs, size } = await stat(file);
        const current = cached;
        const hit = current !== undefined && current.mtime === mtimeMs && current.size === size;
        const entry = hit ? current : { mtime: mtimeMs, size, data: loadPilotCatalog() };
        cached = entry;
        let data;
        try {
            data = await entry.data;
        } catch (error) {
            if (cached === entry) cached = undefined;
            throw error;
        }
        return Response.json({
            schemaVersion: data.schemaVersion,
            revision: data.revision,
            modification: data.modification,
            section,
            ...data.sections[section],
        }, { headers: {
            'Cache-Control': 'no-store',
            'Server-Timing': 'pilot;dur=' + (performance.now() - started).toFixed(2) + ';desc=' + (hit ? 'hit' : 'miss'),
        } });
    } catch {
        return Response.json({ error: 'Пилотный каталог недоступен.' }, { status: 503 });
    }
}
