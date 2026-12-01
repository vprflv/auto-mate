import { storage } from '../storage';
import { FLUID_CATALOG_CATEGORY } from '@/features/catalog/lib/catalogSections';
import { compactFluidFillAmounts, isValidFluidLiters, nodeFillAmountsByModification } from '@/features/catalog/lib/fluidFillCapacities';
import { catalogBranchAllowsModification } from '@/features/catalog/lib/catalogBranchApplicability';
import type { FluidFillAmounts, FluidFillMethod } from '@/types/oil';

export function saveFluidFillCapacities(
    nodeId: string,
    modificationId: string,
    values: Record<FluidFillMethod, string>,
): void {
    const state = storage.getState();
    const node = state.catalogNodes.find(item => item.id === nodeId && item.category === FLUID_CATALOG_CATEGORY);
    if (!node) throw new Error('Подкатегория жидкостей больше не найдена.');

    const currentModel = state.masterModels.find(item =>
        item.brandSlug === node.brandSlug && item.modelSlug === node.modelSlug
    );
    const modifications = currentModel?.modifications ?? [];
    const modification = modifications.find(item => item.id === modificationId);
    if (!modification || !catalogBranchAllowsModification(node, modification.id)) {
        throw new Error('Модификация недоступна для этой ветки.');
    }

    const amounts: FluidFillAmounts = {};
    for (const [method, raw] of Object.entries(values) as [FluidFillMethod, string][]) {
        const value = raw.trim();
        if (!value) continue;
        const liters = Number(value.replace(',', '.'));
        if (!/^\d+(?:[.,]\d{1,3})?$/.test(value) || !isValidFluidLiters(liters)) {
            throw new Error('Укажите объём больше нуля, до трёх знаков после запятой.');
        }
        amounts[method] = liters;
    }

    const capacities = { ...nodeFillAmountsByModification(node, modifications) };
    const amount = compactFluidFillAmounts(amounts);
    if (amount === undefined) delete capacities[modification.id];
    else capacities[modification.id] = amount;

    node.fillCapacitiesByModification = capacities;
    storage.saveState(state);
}
