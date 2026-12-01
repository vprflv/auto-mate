import { getPublishedCatalog } from '@/features/catalog/lib/publishedCatalogServer';
import { catalogPreferenceFor } from '@/features/catalog/lib/catalogVehicleSelection';
import { findCatalogFrameMatches, splitVehicleIdentifier } from '@/features/garage/add/lib/catalogFrameRules';
import { lookupLimitMessage } from '@/features/garage/add/lib/lookupPolicy';
import { consumeVinQuota } from '@/features/garage/add/lib/vinQuota';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
    const body = await request.json().catch(() => null);
    if (typeof body?.value !== 'string' || body.value.length > 100) return new Response(null, { status: 400 });
    try {
        const release = await getPublishedCatalog();
        if (!release) return new Response(null, { status: 404 });
        const retryAfter = await consumeVinQuota(request);
        if (retryAfter !== null) return Response.json({ error: lookupLimitMessage }, {
            status: 429, headers: { ...headers, 'Retry-After': String(retryAfter) },
        });
        const { frameNumber, frameCode } = splitVehicleIdentifier(body.value, release.models);
        const matches = findCatalogFrameMatches(frameNumber || frameCode || '', release.models).map(match => ({
            ...catalogPreferenceFor(match), specificity: match.specificity, modelYear: match.modelYear,
            requiresConfirmation: match.requiresConfirmation,
        }));
        return Response.json({ identifier: { frameNumber, frameCode }, matches }, { headers });
    } catch {
        return new Response(null, { status: 503 });
    }
}
