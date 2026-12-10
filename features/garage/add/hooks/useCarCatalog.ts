'use client';

import { useEffect, useState } from 'react';

import { effectiveCatalogModels, loadVehicleCatalogIndex } from '@/features/catalog/lib/publishedCatalogClient';
import { storage } from '@/features/admin/lib/system-store/storage';
import { STORAGE_KEY } from '@/features/admin/lib/system-store/defaults';

import type { StoredMasterModel } from '@/features/admin/lib/system-store/types';

export function useCarCatalog(brandSlug?: string, modelSlug?: string, modificationId?: string) {
    const [models, setModels] = useState<StoredMasterModel[]>([]);
    const [loaded, setLoaded] = useState(false);

    useEffect(() => {
        let active = true;
        const controller = new AbortController();
        let remote: Awaited<ReturnType<typeof loadVehicleCatalogIndex>> | undefined;
        const loadCatalog = () => {
            if (!active) return;
            setModels(effectiveCatalogModels(storage.getState().masterModels ?? [], remote?.models));
            setLoaded(true);
        };

        const handleStorageChange = (event: StorageEvent) => {
            if (
                event.key === STORAGE_KEY ||
                event.key === null
            ) {
                loadCatalog();
            }
        };

        loadCatalog();
        const preference = brandSlug && modelSlug && modificationId ? { brandSlug, modelSlug, modificationId } : undefined;
        void loadVehicleCatalogIndex(preference, controller.signal).then(result => {
            remote = result.additional ? result : undefined;
            loadCatalog();
        });

        window.addEventListener(
            'system-store-updated',
            loadCatalog
        );

        window.addEventListener(
            'storage',
            handleStorageChange
        );

        return () => {
            active = false;
            controller.abort();
            window.removeEventListener(
                'system-store-updated',
                loadCatalog
            );

            window.removeEventListener(
                'storage',
                handleStorageChange
            );
        };
    }, [brandSlug, modelSlug, modificationId]);

    const brandNames = new Map<string, string>();

    for (const model of models) {
        if (!brandNames.has(model.brandSlug)) {
            brandNames.set(model.brandSlug, model.brandName);
        }
    }

    const brands = Array.from(
        brandNames,
        ([value, label]) => ({ value, label })
    ).sort((a, b) => a.label.localeCompare(b.label));

    return {
        loaded,
        models,
        brands
    };
}