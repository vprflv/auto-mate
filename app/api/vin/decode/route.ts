import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { z } from 'zod';
import { getPublishedCatalog } from '@/features/catalog/lib/publishedCatalogServer';
import { consumeVinQuota } from '@/features/garage/add/lib/vinQuota';
import { lookupLimitMessage } from '@/features/garage/add/lib/lookupPolicy';

import { isValidVin, MAX_MODEL_YEAR, MIN_MODEL_YEAR, normalizeVin, VIN_LENGTH } from '@/features/garage/add/lib/config/vin';

import { isUsableCatalogModel, isUsableCatalogModification } from '@/features/garage/add/lib/catalogDecoderRecords';
import { isValidCatalogVinRule } from '@/features/garage/add/lib/catalogVinRules';
import { vinVersionHintSchema } from '@/features/garage/add/lib/vinVersionHint';

export const runtime = 'nodejs';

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
    return new Promise<string>((resolve, reject) => {
        const python = process.env.AUTO_MATE_PYTHON_EXECUTABLE || 'python';
        const script = join(process.cwd(), 'scripts', 'decode_vin.py');
        const child = execFile(python, [script, '--stdin'], {
            signal,
            timeout: 5_000,
            windowsHide: true,
            encoding: 'utf8',
        }, (error, stdout) => {
            if (error) reject(error);
            else resolve(stdout);
        });

        child.stdin?.on('error', reject);
        child.stdin?.end(JSON.stringify({ schemaVersion: 1, ...input }), 'utf8');
    });
}

export async function POST(request: Request) {
    const retryAfter = await consumeVinQuota(request);
    if (retryAfter !== null) return Response.json({ error: lookupLimitMessage }, {
        status: 429, headers: { 'Retry-After': String(retryAfter), 'Cache-Control': 'no-store' },
    });
    const body: unknown = await request.json().catch(() => null);
    const input = requestSchema.safeParse(body);
    if (!input.success) {
        return Response.json({ error: 'Некорректные данные для проверки VIN.' }, { status: 400 });
    }

    try {
        const published = await getPublishedCatalog().catch(() => undefined);
        const publishedModels = (published?.models ?? []).filter(model => model.verified);
        const fallback = input.data.masterModels.flatMap(model => {
            const current = publishedModels.find(item => item.brandSlug === model.brandSlug && item.modelSlug === model.modelSlug);
            if (!current) return [model];
            const ids = new Set(current.modifications.map(({ id }) => id));
            const modifications = model.modifications.filter(item => !ids.has(item.id));
            return modifications.length ? [{ ...model, modifications }] : [];
        });
        const stdout = await runDecoder({ ...input.data, masterModels: [...publishedModels, ...fallback] }, request.signal);
        return Response.json(resultSchema.parse(JSON.parse(stdout)));
    } catch {
        return Response.json({ error: 'Python-декодер недоступен.' }, { status: 503 });
    }
}
