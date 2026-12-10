import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { z } from 'zod';
import { archiveCatalogMatch, getArchiveLookupModels } from '@/features/catalog/lib/catalogArchiveLookup';
import { getSharedCatalog } from '@/features/catalog/lib/sharedCatalogServer';
import { consumeVinQuota } from '@/features/garage/add/lib/vinQuota';
import { lookupLimitMessage } from '@/features/garage/add/lib/lookupPolicy';
import { readLookupJson } from '@/features/garage/add/lib/readLookupJson';

import { isValidVin, MAX_MODEL_YEAR, MIN_MODEL_YEAR, normalizeVin, VIN_LENGTH } from '@/features/garage/add/lib/config/vin';

import { isUsableCatalogModel, isUsableCatalogModification } from '@/features/garage/add/lib/catalogDecoderRecords';
import { findCatalogVinMatches, isValidCatalogVinRule } from '@/features/garage/add/lib/catalogVinRules';
import { vinVersionHintSchema } from '@/features/garage/add/lib/vinVersionHint';

export const runtime = 'nodejs';
const maxRequestBytes = 2 * 1024 * 1024;
const maxConcurrentDecoders = 2;
const headers = { 'Cache-Control': 'no-store' };
let activeDecoders = 0;

const modelYear = z.number().int().min(MIN_MODEL_YEAR).max(MAX_MODEL_YEAR).nullish().transform(year => year ?? undefined);

const matchSchema = z.object({
    brandSlug: z.string(),
    modelSlug: z.string(),
    modificationId: z.string(),
    specificity: z.number().int().positive(),
    modelYear,
});

const vinRuleSchema = z.object({
    sample: z.string().transform(normalizeVin),
    modelYear,
    positions: z.array(z.number().int().min(0).max(VIN_LENGTH - 1)).default([]),
}).refine(isValidCatalogVinRule);

const modificationSchema = z.object({
    id: z.string(),
    name: z.string(),
    attributes: z.record(z.string(), z.string()),
    vinRules: z.unknown().optional().transform(value => (Array.isArray(value) ? value : []).flatMap(rule => {
        const parsed = vinRuleSchema.safeParse(rule);
        return parsed.success ? [parsed.data] : [];
    })),
    vinExceptions: z.unknown().optional().transform(value => (Array.isArray(value) ? value : []).flatMap(sample => {
        if (typeof sample !== 'string') return [];
        const vin = normalizeVin(sample);
        return isValidVin(vin) ? [vin] : [];
    })),
});

const modelSchema = z.object({
    brandSlug: z.string(),
    brandName: z.string(),
    modelSlug: z.string(),
    modelName: z.string(),
    verified: z.literal(true),
    modifications: z.array(z.unknown()).transform(values => values.flatMap(value => {
        if (!isUsableCatalogModification(value)) return [];
        const parsed = modificationSchema.safeParse(value);
        return parsed.success ? [parsed.data] : [];
    })),
});

const requestSchema = z.object({
    vin: z.string().transform(normalizeVin).refine(isValidVin),
    masterModels: z.array(z.unknown()).transform(values => values.flatMap(value => {
        if (!isUsableCatalogModel(value)) return [];
        const parsed = modelSchema.safeParse(value);
        return parsed.success ? [parsed.data] : [];
    })),
});

const resultSchema = z.object({
    status: z.enum(['matched', 'ambiguous', 'no_match']),
    matches: z.array(matchSchema),
    hint: vinVersionHintSchema.optional(),
});

function runDecoder(input: { vin: string; masterModels: unknown[] }, signal: AbortSignal) {
    if (activeDecoders >= maxConcurrentDecoders) return undefined;
    const payload = JSON.stringify({ schemaVersion: 1, ...input });
    return new Promise<string>((resolve, reject) => {
        const python = process.env.AUTO_MATE_PYTHON_EXECUTABLE || 'python';
        const script = join(process.cwd(), 'scripts', 'decode_vin.py');
        const child = execFile(python, [script, '--stdin'], {
            signal,
            timeout: 5_000,
            killSignal: 'SIGKILL',
            windowsHide: true,
            encoding: 'utf8',
        }, (error, stdout) => {
            if (error) reject(error);
            else resolve(stdout);
        });

        activeDecoders++;
        // An abort can reject the request before the child has actually closed.
        child.once('close', () => { activeDecoders--; });
        child.stdin?.on('error', reject);
        child.stdin?.end(payload, 'utf8');
    });
}

function decoderBusy() {
    return Response.json({ error: 'Декодер VIN занят. Попробуйте чуть позже.' }, {
        status: 503, headers: { ...headers, 'Retry-After': '2' },
    });
}

export async function POST(request: Request) {
    const retryAfter = await consumeVinQuota(request);
    if (retryAfter !== null) return Response.json({ error: lookupLimitMessage }, {
        status: 429, headers: { ...headers, 'Retry-After': String(retryAfter) },
    });
    const requestJson = await readLookupJson(request, maxRequestBytes);
    if (requestJson.status === 413) return Response.json({ error: 'Данные для проверки VIN превышают 2 МБ.' }, { status: 413, headers });
    const input = requestSchema.safeParse(requestJson.status === 200 ? requestJson.body : null);
    if (!input.success) {
        return Response.json({ error: 'Некорректные данные для проверки VIN.' }, { status: 400, headers });
    }

    try {
        const published = await getSharedCatalog().catch(() => undefined);
        const publishedModels = (published?.models ?? []).filter(model => model.verified);
        const decoding = runDecoder({ vin: input.data.vin, masterModels: publishedModels }, request.signal);
        if (!decoding) return decoderBusy();
        const result = resultSchema.parse(JSON.parse(await decoding));
        if (result.status !== 'no_match') return Response.json(result, { headers });

        const archiveModels = await getArchiveLookupModels(publishedModels);
        const archiveMatches = findCatalogVinMatches(input.data.vin, archiveModels).map(archiveCatalogMatch);
        if (archiveMatches.length) return Response.json({ ...result, archiveMatches }, { headers });

        const fallback = input.data.masterModels.flatMap(model => {
            const current = publishedModels.find(item => item.brandSlug === model.brandSlug && item.modelSlug === model.modelSlug);
            if (!current) return [model];
            const ids = new Set(current.modifications.map(({ id }) => id));
            const modifications = model.modifications.filter(item => !ids.has(item.id));
            return modifications.length ? [{ ...model, modifications }] : [];
        });
        if (!fallback.length) return Response.json(result, { headers });

        const localDecoding = runDecoder({ vin: input.data.vin, masterModels: fallback }, request.signal);
        if (!localDecoding) return decoderBusy();
        return Response.json(resultSchema.parse(JSON.parse(await localDecoding)), { headers });
    } catch {
        return Response.json({ error: 'Python-декодер недоступен.' }, { status: 503, headers });
    }
}
