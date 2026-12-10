import type { CatalogModification, StoredCatalogNode, StoredMasterModel } from '@/features/admin/lib/system-store/types';
import { FLUID_CATEGORY_OPTIONS } from '@/features/garage/lib/config/serviceItemCategories';
import type { FluidCategory, FluidFillMethod, FluidFillAmounts, FluidFillOption, StoredFluidFillAmount } from '@/types/oil';
import { FLUID_CATALOG_CATEGORY } from './catalogSections';
import { catalogBranchAllowsModification } from './catalogBranchApplicability';

export const FLUID_FILL_CAPACITY_NOTICE =
    'Справочная информация основана на опыте и данных пользователей. Перед заправкой сверьте объём и способ замены с руководством производителя для вашей модификации.';

export const fluidFillMethodLabels: Record<FluidFillMethod, string> = {
    unspecified: 'Способ не указан',
    partial: 'Частичная замена',
    full: 'Полная заправка',
    withFilter: 'С заменой фильтра',
};

const fluidFillMethods = Object.keys(fluidFillMethodLabels) as FluidFillMethod[];

export function isValidFluidLiters(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 && Number(value.toFixed(3)) === value;
}

export function isValidFluidFillAmount(value: unknown): value is StoredFluidFillAmount {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return isValidFluidLiters(value);
    const entries = Object.entries(value);
    return entries.length > 0 && entries.every(([method, liters]) =>
        Object.hasOwn(fluidFillMethodLabels, method) && isValidFluidLiters(liters));
}

export function fluidFillAmounts(value?: StoredFluidFillAmount): FluidFillAmounts {
    return typeof value === 'number' ? { unspecified: value } : value ?? {};
}

export function compactFluidFillAmounts(amounts: FluidFillAmounts): StoredFluidFillAmount | undefined {
    const [first, second] = fluidFillOptions(amounts);
    if (!first) return undefined;
    return !second && first.method === 'unspecified' ? first.liters : amounts;
}

export function fluidFillOptions(value?: StoredFluidFillAmount): FluidFillOption[] {
    const amounts = fluidFillAmounts(value);
    return fluidFillMethods.flatMap(method => {
        const liters = amounts[method];
        return isValidFluidLiters(liters) ? [{ method, liters }] : [];
    });
}

export function formatFluidFillOption({ method, liters }: FluidFillOption): string {
    const volume = formatFillCapacity(liters);
    return fluidFillMethodLabels[method] + ' · ' + volume;
}

const litersFormatter = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 3,
});

export function formatFillCapacity(liters: number): string {
    return `${litersFormatter.format(liters)} л`;
}

export function getNodeFluidCategory(node: Pick<StoredCatalogNode, 'fluidCategory' | 'title'>): FluidCategory | null {
    if (node.fluidCategory !== undefined) return node.fluidCategory;
    const title = node.title.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru');
    if (title === 'трансмиссия' || title === 'трансмиссионное масло') return 'gearboxOil';
    return FLUID_CATEGORY_OPTIONS.find(option => option.label.toLocaleLowerCase('ru') === title)?.value ?? null;
}

function getNodeFillAmount(node: StoredCatalogNode, modification: CatalogModification): StoredFluidFillAmount | undefined {
    if (node.fillCapacitiesByModification) {
        return node.fillCapacitiesByModification[modification.id];
    }

    const category = getNodeFluidCategory(node);
    return category ? modification.fluidFillCapacities?.[category] : undefined;
}

export function getNodeFillOptions(node: StoredCatalogNode, modification: CatalogModification): FluidFillOption[] {
    return fluidFillOptions(getNodeFillAmount(node, modification));
}

export function getNodeFillCapacity(node: StoredCatalogNode, modification: CatalogModification): number | undefined {
    const [first, second] = getNodeFillOptions(node, modification);
    return second ? undefined : first?.liters;
}

export function nodeFillAmountsByModification(node: StoredCatalogNode, modifications: CatalogModification[]) {
    return node.fillCapacitiesByModification ?? Object.fromEntries(modifications.flatMap(modification => {
        const amount = getNodeFillAmount(node, modification);
        return amount === undefined ? [] : [[modification.id, amount] as const];
    }));
}

export type ServiceFluidFillOptions = Partial<Record<FluidCategory, FluidFillOption[]>>;

export function getServiceFillCapacities(
    nodes: StoredCatalogNode[],
    model: StoredMasterModel,
    modification: CatalogModification,
): ServiceFluidFillOptions {
    const capacities: ServiceFluidFillOptions = {};
    const volumesByCategory = new Map<FluidCategory, Map<FluidFillMethod, Set<number>>>();

    for (const node of nodes) {
        if (node.category !== FLUID_CATALOG_CATEGORY ||
            node.brandSlug !== model.brandSlug || node.modelSlug !== model.modelSlug ||
            !catalogBranchAllowsModification(node, modification.id)) continue;

        const category = getNodeFluidCategory(node);
        if (!category) continue;

        const methods = volumesByCategory.get(category) ?? new Map<FluidFillMethod, Set<number>>();
        for (const { method, liters } of getNodeFillOptions(node, modification)) {
            const values = methods.get(method) ?? new Set<number>();
            values.add(liters);
            methods.set(method, values);
        }
        volumesByCategory.set(category, methods);
    }

    for (const [category, methods] of volumesByCategory) {
        // Для одного способа замены справочник может содержать разные объёмы в разных ветках.
        capacities[category] = fluidFillMethods.flatMap(method => {
            const values = methods.get(method);
            return values?.size === 1 ? [{ method, liters: [...values][0] }] : [];
        });
    }
    return capacities;
}
