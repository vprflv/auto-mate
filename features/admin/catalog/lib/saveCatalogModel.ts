'use client';

import type { StoredMasterModel } from '@/features/admin/lib/system-store/types';
import type { CatalogSnapshot } from './catalogSnapshot';

export async function saveCatalogModel(model: StoredMasterModel) {
    const catalog: CatalogSnapshot = {
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        masterModels: [model],
        catalogNodes: [],
    };
    const response = await fetch('/api/admin/catalog/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(catalog),
    });
    if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.message || 'Не удалось сохранить модель в рабочем каталоге.');
    }
}
