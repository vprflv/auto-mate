import { z } from 'zod';
import { hasValidCatalogVinRuleShape } from '@/features/garage/add/lib/catalogVinRules';
import { storedFrameRuleSchema } from '@/features/garage/add/lib/catalogFrameRules';
import { isValidVin, MAX_MODEL_YEAR, MIN_MODEL_YEAR, normalizeVin, VIN_LENGTH } from '@/features/garage/add/lib/config/vin';
import type { CatalogSnapshot } from './catalogSnapshot';

const id = z.string().trim().min(1);
const count = z.number().int().nonnegative();

const installationSchema = z.object({
    axle: z.enum(['front', 'rear', 'both']).optional(),
    side: z.enum(['left', 'right', 'both']).optional(),
}).passthrough();

const modificationSchema = z.object({
    id,
    name: z.string(),
    registeredCount: count,
    attributes: z.record(z.string(), z.string()),
    catalogLayout: z.object({
        categoryOrder: z.array(id),
        categoryLabels: z.record(z.string(), z.string()),
        branchOrder: z.array(id),
    }).optional(),
    vinExceptions: z.array(z.string().transform(normalizeVin).refine(isValidVin)).optional(),
    frameRules: z.array(storedFrameRuleSchema).optional(),
    vinRules: z.array(z.object({
        sample: z.string().transform(normalizeVin),
        modelYear: z.number().int().min(MIN_MODEL_YEAR).max(MAX_MODEL_YEAR).nullish().transform(year => year ?? undefined),
        source: z.string().trim().min(1).optional(),
        positions: z.array(z.number().int().min(0).max(VIN_LENGTH - 1)).default([]),
    }).refine(hasValidCatalogVinRuleShape)).optional(),
}).passthrough();

const modelSchema = z.object({
    brandSlug: id,
    brandName: z.string(),
    modelSlug: id,
    modelName: z.string(),
    years: z.string(),
    verified: z.boolean(),
    registeredCount: count,
    modifications: z.array(modificationSchema),
}).passthrough();

const partSchema = z.object({
    id,
    brand: z.string(),
    article: z.string(),
    name: z.string(),
    isOem: z.boolean(),
    oemCross: z.string().optional(),
    oemCrosses: z.array(z.string()).optional(),
    compatibleModifications: z.array(id).optional(),
    installation: installationSchema.optional(),
    installationsByModification: z.record(
        id,
        z.array(installationSchema)
    ).optional(),
    isVerified: z.boolean().optional(),
    installationsCount: count,
    compatibilityScore: z.number(),
    compatibilityScoresByModification: z.record(id, z.number().int().min(0).max(100)).optional(),
    priceRange: z.string().optional(),
    note: z.string().optional(),
    importedFluidVersions: z.array(z.object({
        name: id,
        fluidSpec: z.string().optional(),
        packageVolumeLiters: z.number().positive().optional(),
    })).optional(),
}).passthrough();

const nodeSchema = z.object({
    id,
    brandSlug: id,
    modelSlug: id,
    title: z.string(),
    category: z.string(),
    assembly: id.optional(),
    path: z.array(id).optional(),
    allowedModificationIds: z.array(id).optional(),
    compatibleModifications: z.array(id),
    items: z.array(partSchema),
}).passthrough();

const snapshotSchema = z.object({
    schemaVersion: z.literal(1),
    exportedAt: z.string().refine(value => Number.isFinite(Date.parse(value))),
    masterModels: z.array(modelSchema),
    catalogNodes: z.array(nodeSchema),
    catalogBranches: z.array(z.object({ category: id, assembly: id.optional(), title: id })).optional(),
    catalogCategoryLabels: z.record(z.string(), z.string()).optional(),
    catalogCategoryOrder: z.array(id).optional(),
    hiddenCatalogCategories: z.array(id).optional(),
});

function checkUnique(ids: string[], context: string): void {
    const seen = new Set<string>();

    for (const id of ids) {
        if (seen.has(id)) {
            throw new Error(`Повторяющийся ID «${id}» в ${context}.`);
        }
        seen.add(id);
    }
}

function modelKey(brandSlug: string, modelSlug: string): string {
    return JSON.stringify([brandSlug, modelSlug]);
}

export function parseCatalogSnapshot(text: string) {
    let data: unknown;

    try {
        data = JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch {
        throw new Error('Не удалось прочитать JSON. Проверьте файл выгрузки.');
    }
    return validateCatalogSnapshot(data);
}

export function validateCatalogSnapshot(data: unknown) {
    const parsed = snapshotSchema.safeParse(data);

    if (!parsed.success) {
        const field = parsed.error.issues[0]?.path.join('.') || 'корень файла';
        throw new Error(`Некорректное поле «${field}». Ожидается выгрузка каталога версии 1.`);
    }

    const snapshot: CatalogSnapshot = parsed.data;
    const modelIds = new Map<string, Set<string>>();
    let modificationCount = 0;
    let partCount = 0;

    for (const model of snapshot.masterModels) {
        const key = modelKey(model.brandSlug, model.modelSlug);
        const label = `${model.brandName} ${model.modelName}`;

        if (modelIds.has(key)) {
            throw new Error(`Модель «${label}» встречается в файле дважды.`);
        }

        const ids = model.modifications.map(modification => modification.id);
        checkUnique(ids, `модификациях модели «${label}»`);
        modelIds.set(key, new Set(ids));
        modificationCount += ids.length;
    }

    checkUnique(
        snapshot.catalogNodes.map(node => node.id),
        'разделах каталога'
    );

    for (const node of snapshot.catalogNodes) {
        const ids = modelIds.get(modelKey(node.brandSlug, node.modelSlug));

        if (!ids) {
            throw new Error(`Раздел «${node.title}» ссылается на модель, которой нет в файле.`);
        }

        checkUnique(node.items.map(part => part.id), `разделе «${node.title}»`);
        partCount += node.items.length;

        const unknownAllowedId = node.allowedModificationIds?.find(id => !ids.has(id));
        if (unknownAllowedId) throw new Error(`В разделе «${node.title}» ограничение ссылается на отсутствующую модификацию «${unknownAllowedId}».`);

        const references = [
            ...node.compatibleModifications,
            ...node.items.flatMap(part => part.compatibleModifications ?? []),
        ];

        const unknownId = references.find(id => id !== 'all' && !ids.has(id));
        if (unknownId) {
            throw new Error(`В разделе «${node.title}» не найдена модификация «${unknownId}».`);
        }

        for (const part of node.items) {
            const unknownPositionId = Object.keys(
                part.installationsByModification ?? {}
            ).find(id => !ids.has(id));

            if (unknownPositionId) {
                throw new Error(
                    `У детали «${part.name}» указано расположение для отсутствующей модификации «${unknownPositionId}».`
                );
            }
        }
    }

    return {
        snapshot,
        counts: {
            models: snapshot.masterModels.length,
            modifications: modificationCount,
            sections: snapshot.catalogNodes.length,
            parts: partCount,
        },
    };
}
