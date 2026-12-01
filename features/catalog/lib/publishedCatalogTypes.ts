import type { CatalogModification, StoredMasterModel } from '@/features/admin/lib/system-store/types';
import type { ServiceFluidFillOptions } from './fluidFillCapacities';
import type { CarCatalogPreference } from '@/types';
import type { CatalogSection, VehicleCatalog } from '@/types/catalog/catalog';

export type PublishedModel = Omit<StoredMasterModel, 'modifications'> & {
    modifications: (CatalogModification & { serviceFillOptions?: ServiceFluidFillOptions })[];
};
export type CatalogContent = Pick<VehicleCatalog, 'nodes' | 'articles'>;
export const publishedCatalogSections = ['parts', 'fluids'] as const satisfies readonly CatalogSection[];

export function publishedCatalogKey(preference: CarCatalogPreference) {
    return JSON.stringify([preference.brandSlug, preference.modelSlug, preference.modificationId]);
}
