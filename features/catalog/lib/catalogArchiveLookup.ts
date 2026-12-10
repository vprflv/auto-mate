import type { StoredMasterModel } from '@/features/admin/lib/system-store/types';
import type { CatalogVinMatch } from '@/features/garage/add/lib/catalogVinRules';
import { catalogPreferenceFor } from './catalogVehicleSelection';
import { getCatalogArchive } from './publishedCatalogServer';
import { publishedCatalogKey, type ArchiveCatalogMatch } from './publishedCatalogTypes';

export async function getArchiveLookupModels(workingModels: StoredMasterModel[]) {
    const archive = await getCatalogArchive().catch(() => undefined);
    if (!archive) return [];

    const workingKeys = new Set(workingModels.flatMap(model => model.modifications.map(({ id }) =>
        publishedCatalogKey({ brandSlug: model.brandSlug, modelSlug: model.modelSlug, modificationId: id }),
    )));
    return archive.models.flatMap(model => {
        const modifications = model.modifications.filter(({ id }) => !workingKeys.has(
            publishedCatalogKey({ brandSlug: model.brandSlug, modelSlug: model.modelSlug, modificationId: id }),
        ));
        return modifications.length ? [{ ...model, modifications }] : [];
    });
}

export function archiveCatalogMatch(match: CatalogVinMatch & { requiresConfirmation?: true }): ArchiveCatalogMatch {
    return {
        ...catalogPreferenceFor(match),
        brandName: match.model.brandName,
        modelName: match.model.modelName,
        modificationName: match.modification.name,
        modelYear: match.modelYear,
        specificity: match.specificity,
        requiresConfirmation: match.requiresConfirmation,
    };
}
