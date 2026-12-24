import { z } from 'zod';
import type { CatalogBranch } from '@/types';
import {
    belongsToCatalogModel,
    catalogBranchAtPath,
    catalogBranchKey,
    catalogBranchPath,
    getModelCatalogBranches,
    type CatalogModelKey,
} from '@/features/admin/lib/system-store/catalogBranches';
import { storage } from '@/features/admin/lib/system-store/storage';

const schemeKey = 'carr:catalog-scheme:v1';
const schemeSchema = z.object({
    branches: z.array(z.object({
        category: z.string().trim().min(1),
        path: z.array(z.string().trim().min(1)),
    })).min(1),
});

function indexSchemePaths(branches: CatalogBranch[]) {
    const paths = new Map<string, CatalogBranch>();
    for (const branch of branches) {
        const path = catalogBranchPath(branch);
        for (let depth = 0; depth <= path.length; depth++) {
            const prefix = catalogBranchAtPath(branch.category, path.slice(0, depth));
            const key = catalogBranchKey(prefix);
            if (!paths.has(key)) paths.set(key, prefix);
        }
    }
    return paths;
}

export function copyCatalogScheme(model: CatalogModelKey): number {
    const paths = indexSchemePaths(getModelCatalogBranches(storage.getState(), model));
    if (!paths.size) throw new Error('В каталоге этой модели пока нет разделов для копирования.');

    const branches = [...paths.values()].map(branch => ({
        category: branch.category,
        path: catalogBranchPath(branch),
    }));
    localStorage.setItem(schemeKey, JSON.stringify({ branches }));
    return paths.size;
}

export function pasteCatalogScheme(model: CatalogModelKey): number {
    const raw = localStorage.getItem(schemeKey);
    if (!raw) throw new Error('Сначала скопируйте схему из каталога другой модели.');

    let data: unknown;
    try {
        data = JSON.parse(raw);
    } catch {
        throw new Error('Не удалось прочитать схему. Скопируйте её заново.');
    }
    const parsed = schemeSchema.safeParse(data);
    if (!parsed.success) throw new Error('Не удалось прочитать схему. Скопируйте её заново.');

    const state = storage.getState();
    if (!state.masterModels.some(item => belongsToCatalogModel(item, model))) throw new Error('Модель больше не найдена.');

    const existing = indexSchemePaths(getModelCatalogBranches(state, model));
    const incoming = indexSchemePaths(parsed.data.branches.map(({ category, path }) => catalogBranchAtPath(category, path)));
    const additions = [...incoming].filter(([key]) => !existing.has(key)).map(([, branch]) => ({
        ...branch,
        id: `node_${crypto.randomUUID()}`,
        brandSlug: model.brandSlug,
        modelSlug: model.modelSlug,
        compatibleModifications: [],
        items: [],
    }));
    if (additions.length) storage.saveState({ ...state, catalogNodes: [...state.catalogNodes, ...additions] });
    return additions.length;
}
