import type { CatalogModification, StoredMasterModel } from '@/features/admin/lib/system-store/types';
import type { ServiceFluidFillOptions } from './fluidFillCapacities';
import type { Car, CarCatalogPreference } from '@/types';
import type { CatalogSection, VehicleCatalog } from '@/types/catalog/catalog';

export type PublishedModel = Omit<StoredMasterModel, 'modifications'> & {
    modifications: (CatalogModification & { serviceFillOptions?: ServiceFluidFillOptions })[];
};
export type ArchiveCatalogMatch = CarCatalogPreference & {
    brandName: string;
    modelName: string;
    modificationName: string;
    modelYear?: number;
    specificity?: number;
    requiresConfirmation?: true;
};

export type CatalogContent = Pick<VehicleCatalog, 'nodes' | 'articles'>;
export const publishedCatalogSections = ['parts', 'fluids'] as const satisfies readonly CatalogSection[];

export function storedCatalogTarget(car: Pick<Car, 'catalogBrandSlug' | 'catalogModelSlug' | 'catalogModificationId'>) {
    const { catalogBrandSlug: brandSlug, catalogModelSlug: modelSlug, catalogModificationId: modificationId } = car;
    return brandSlug && modelSlug && modificationId ? { brandSlug, modelSlug, modificationId } : undefined;
}

export function publishedCatalogKey(preference: CarCatalogPreference) {
    return JSON.stringify([preference.brandSlug, preference.modelSlug, preference.modificationId]);
}
