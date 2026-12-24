import type { CatalogBranch } from '@/types';
import type { CatalogSection } from '@/types/catalog/catalog';
import type { PartInstallation } from '@/types/partInstallation';
import type { StoredMasterModel } from '@/features/admin/lib/system-store/types';
import { fluidFillMethodLabels } from '@/features/catalog/lib/fluidFillCapacities';

type Preset = {
    id: string;
    label: string;
    section: CatalogSection;
    rows: { name: string; branch: CatalogBranch }[];
    installation?: PartInstallation;
};

export const partsImportPresets: readonly Preset[] = [
    { id: 'filters', label: 'Фильтры', section: 'parts', rows: [
        { name: 'Фильтр масляный', branch: { category: 'service', title: 'Фильтры', assembly: 'Масляные' } },
        { name: 'Фильтр воздушный', branch: { category: 'service', title: 'Фильтры', assembly: 'Воздушные' } },
        { name: 'Фильтр салонный', branch: { category: 'service', title: 'Фильтры', assembly: 'Салонные' } },
    ] },
    { id: 'front-brakes', label: 'Передние колодки и диски', section: 'parts', installation: { axle: 'front' }, rows: [
        { name: 'Колодки тормозные передние', branch: { category: 'brakes', title: 'Колодки', assembly: 'Передние' } },
        { name: 'Диск тормозной передний', branch: { category: 'brakes', title: 'Диски', assembly: 'Передние' } },
    ] },
    { id: 'fluids', label: 'Моторное масло и жидкость для CVT', section: 'fluids', rows: [
        { name: 'Моторное масло', branch: { category: 'fluids', title: 'Моторное масло' } },
        { name: 'Жидкость для CVT', branch: { category: 'fluids', title: 'Трансмиссия', assembly: 'Вариатор' } },
    ] },
];

export const catalogImportBranchesQueryKey = ['admin-catalog-import-branches'] as const;

export function buildPartsImportTemplate(
    model: StoredMasterModel,
    modificationIds: string[],
    section: CatalogSection,
    branch: CatalogBranch | undefined,
    installation: PartInstallation,
    preset?: Preset,
) {
    const fluids = section === 'fluids';
    const commonInstallation = installation.axle || installation.side ? [installation] : [];
    const rows = preset?.rows ?? [{ name: '', branch: undefined }];
    const parts = rows.map(row => ({
        brand: fluids ? '' : model.brandName,
        article: '',
        name: row.name,
        isOem: !fluids,
        oemCrosses: [] as string[],
        ...(row.branch && { branches: [row.branch] }),
        ...(fluids && {
            fluidAnalogDetached: true,
            fluidSpec: '',
            packageVolumeLiters: null,
            fillCapacitiesByModification: Object.fromEntries(modificationIds.map(id => [
                id, Object.fromEntries(Object.keys(fluidFillMethodLabels).map(method => [method, null])),
            ])),
        }),
    }));
    if (preset && !fluids && parts.length) {
        parts.push({ ...parts[0], brand: '', isOem: false, oemCrosses: [''] });
    }

    return JSON.stringify({
        schemaVersion: 1,
        target: {
            brandSlug: model.brandSlug,
            modelSlug: model.modelSlug,
            branches: branch ? [branch] : [],
            compatibleModifications: modificationIds,
            modificationDetails: model.modifications.filter(({ id }) => modificationIds.includes(id))
                .map(({ id, name, attributes }) => ({ id, name, attributes: attributes ?? {} })),
            installationsByModification: Object.fromEntries(modificationIds.map(id => [id, commonInstallation])),
        },
        parts,
    }, null, 2) + '\n';
}
