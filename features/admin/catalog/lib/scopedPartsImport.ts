import { z } from 'zod';
import type { CarCatalogPreference, CatalogBranch } from '@/types';
import { catalogBranchAtPath, catalogBranchPath, matchesCatalogSection } from '@/features/admin/lib/system-store/catalogBranches';

export const partsImportBranchSchema = z.object({
    category: z.string().trim().min(1),
    title: z.string().trim().optional(),
    assembly: z.string().trim().nullish().transform(value => value || undefined),
    path: z.array(z.string().trim().min(1)).optional(),
}).transform(({ category, title, assembly, path }, context): CatalogBranch => {
    if (path) return catalogBranchAtPath(category, path);
    if (title) return { category, title, assembly };
    context.addIssue({ code: 'custom', message: 'Укажите title или полный путь в path.' });
    return z.NEVER;
});

export const partsImportScopeSchema = z.object({
    brandSlug: z.string().trim().min(1),
    modelSlug: z.string().trim().min(1),
    modificationId: z.string().trim().min(1),
});

const batchSchema = z.object({
    target: z.record(z.string(), z.unknown()).optional(),
    parts: z.array(z.unknown()),
}).loose();

export function bindPartsImportScope(input: unknown, scope: CarCatalogPreference, defaultBranch?: CatalogBranch) {
    const parsed = batchSchema.safeParse(input);
    if (!parsed.success) throw new Error('В JSON нужен массив parts и, если указан, объект target.');
    const { target = {}, ...batch } = parsed.data;
    if ((target.brandSlug !== undefined && target.brandSlug !== scope.brandSlug) ||
        (target.modelSlug !== undefined && target.modelSlug !== scope.modelSlug)) {
        throw new Error('В JSON указана другая модель. Откройте её каталог для импорта.');
    }

    const compatible = target.compatibleModifications;
    if ((target.modificationId !== undefined && target.modificationId !== scope.modificationId) ||
        (compatible !== undefined && (!Array.isArray(compatible) || compatible.length !== 1 || compatible[0] !== scope.modificationId))) {
        throw new Error('В JSON указана другая применимость. Импортируйте файл для открытой модификации.');
    }

    const noPaths = (value: unknown) => value === undefined || (Array.isArray(value) && value.length === 0);
    return {
        schemaVersion: 1,
        ...batch,
        target: {
            ...target,
            ...(defaultBranch && noPaths(target.branches) && noPaths(target.branchIds) && { branches: [defaultBranch] }),
            brandSlug: scope.brandSlug,
            modelSlug: scope.modelSlug,
            compatibleModifications: [scope.modificationId],
        },
    };
}

export function checkPartsImportBranch(batch: unknown, branch: CatalogBranch) {
    const parsed = batchSchema.parse(batch);
    const target = { category: branch.category, path: catalogBranchPath(branch) };
    const verify = (value: unknown) => {
        const bindings = z.object({
            branches: z.array(partsImportBranchSchema).optional(),
            branchIds: z.array(z.unknown()).optional(),
        }).parse(value);
        if (bindings.branchIds?.length || bindings.branches?.some(path => !matchesCatalogSection(path, target))) {
            throw new Error('В JSON есть позиции за пределами открытого раздела. Откройте нужный раздел или используйте импорт по шаблону.');
        }
    };
    verify(parsed.target ?? {});
    for (const row of parsed.parts) verify(row);
}
