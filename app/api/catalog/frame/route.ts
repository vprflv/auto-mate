import { archiveCatalogMatch, getArchiveLookupModels } from '@/features/catalog/lib/catalogArchiveLookup';
import { getSharedCatalog } from '@/features/catalog/lib/sharedCatalogServer';
import { catalogPreferenceFor } from '@/features/catalog/lib/catalogVehicleSelection';
import { findCatalogFrameMatches, splitVehicleIdentifier } from '@/features/garage/add/lib/catalogFrameRules';
import { lookupLimitMessage } from '@/features/garage/add/lib/lookupPolicy';
import { consumeVinQuota } from '@/features/garage/add/lib/vinQuota';
import { readLookupJson } from '@/features/garage/add/lib/readLookupJson';

export const runtime = 'nodejs';
const maxRequestBytes = 2 * 1024;
const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
    try {
        const retryAfter = await consumeVinQuota(request);
        if (retryAfter !== null) return Response.json({ error: lookupLimitMessage }, {
            status: 429, headers: { ...headers, 'Retry-After': String(retryAfter) },
        });
        const requestJson = await readLookupJson(request, maxRequestBytes);
        if (requestJson.status !== 200) return new Response(null, { status: requestJson.status, headers });
        const { body } = requestJson;
        if (!body || typeof body !== 'object' || !('value' in body) || typeof body.value !== 'string' || body.value.length > 100) {
            return new Response(null, { status: 400, headers });
        }
        const release = await getSharedCatalog();
        const workingModels = release?.models ?? [];
        const { frameNumber, frameCode } = splitVehicleIdentifier(body.value, workingModels);
        const matches = findCatalogFrameMatches(frameNumber || frameCode || '', workingModels).map(match => ({
            ...catalogPreferenceFor(match), specificity: match.specificity, modelYear: match.modelYear,
            requiresConfirmation: match.requiresConfirmation,
        }));
        const workingResult = { identifier: { frameNumber, frameCode }, matches };
        if (matches.length) return Response.json(workingResult, { headers });

        const archiveModels = await getArchiveLookupModels(workingModels);
        const archiveIdentifier = splitVehicleIdentifier(body.value, archiveModels);
        const archiveMatches = findCatalogFrameMatches(
            archiveIdentifier.frameNumber || archiveIdentifier.frameCode || '', archiveModels,
        ).map(archiveCatalogMatch);
        if (archiveMatches.length) {
            return Response.json({
                ...workingResult,
                identifier: { frameNumber: archiveIdentifier.frameNumber, frameCode: archiveIdentifier.frameCode },
                archiveMatches,
            }, { headers });
        }
        if (!release) return new Response(null, { status: 404, headers });
        return Response.json(workingResult, { headers });
    } catch {
        return new Response(null, { status: 503, headers });
    }
}
