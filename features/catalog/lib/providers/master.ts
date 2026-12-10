import { storage } from '@/features/admin/lib/system-store/storage';
import { getGarageCars } from '@/features/garage/add/lib/storage';
import { buildOemCatalog } from '../buildOemCatalog';
import { catalogPreferenceFor, getCatalogCandidates } from '../catalogVehicleSelection';
import { effectiveCatalogModels, fetchPublishedCatalogSection, loadVehicleCatalogIndex } from '../publishedCatalogClient';

import { storedCatalogTarget } from '../publishedCatalogTypes';
import type { CatalogProvider } from '@/types/catalog/catalog';

export const masterCatalogProvider: CatalogProvider = {
    async getCatalog(params) {
        const local = storage.getState();
        const car = getGarageCars().find(
            item => item.id === params.carId
        );

        for (let attempt = 0; attempt < 2; attempt++) {
            const index = await loadVehicleCatalogIndex(car && (car.catalogPreference ?? storedCatalogTarget(car)));
            const state = { ...local, masterModels: effectiveCatalogModels(local.masterModels, index.models) };
            const candidates = car && getCatalogCandidates(car, state.masterModels);
            const choice = candidates && (candidates.preferred ?? candidates.confirmed);
            const publishedContent = choice && params.section
                ? await fetchPublishedCatalogSection(catalogPreferenceFor(choice), params.section, Boolean(candidates.preferred), index)
                : undefined;
            if (publishedContent !== 'outdated') return buildOemCatalog(state, params, car, { allowSelection: true, publishedContent });
        }
        throw new Error('Вышла новая версия каталога. Повторите загрузку.');
    },
};