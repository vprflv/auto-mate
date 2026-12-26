import type { Car, CarPartItem, ServicePreparationItem } from '@/types';
import type { CarFluidItem } from '@/types/oil';
import { getGarageCars, saveGarageCars } from '@/features/garage/add/lib/storage';
import { FLUID_CATEGORY_OPTIONS } from '@/features/garage/lib/config/serviceItemCategories';
import { createEmptyPart, type PartForm } from '@/features/garage/add/types/serviceForm';
import { createClientId } from '@/lib/createClientId';

export type PreparationSource =
    | { itemType: 'part'; item: CarPartItem }
    | { itemType: 'fluid'; item: CarFluidItem };

export function preparationMatches(prepared: ServicePreparationItem, source: PreparationSource) {
    return prepared.catalogItemId === source.item.id && prepared.itemType === source.itemType;
}

export function prepareServiceItem(source: PreparationSource): ServicePreparationItem {
    const { item } = source;
    const common = { id: createClientId(), catalogItemId: item.id, name: item.name, brand: item.brand };

    if (source.itemType === 'part') {
        return {
            ...common, itemType: 'part', quantity: Math.max(1, Math.trunc(source.item.quantity || 1)),
            oemNumber: source.item.analogNumber?.trim() || source.item.oemNumber,
            partCategory: source.item.category, subcategory: source.item.subcategory,
            axle: source.item.axle, side: source.item.side,
        };
    }

    return {
        ...common, itemType: 'fluid', quantity: 1, oemNumber: source.item.oemNumber,
        spec: source.item.spec, volume: source.item.volume,
        fluidCategory: FLUID_CATEGORY_OPTIONS.find(option => option.value === source.item.category)?.value ?? 'otherFluid',
    };
}

export function writeServicePreparation(
    carId: string,
    update: (items: ServicePreparationItem[]) => ServicePreparationItem[],
) {
    const cars = getGarageCars();
    const car = cars.find(item => item.id === carId);
    if (!car) throw new Error('Автомобиль не найден.');
    const items = car.servicePreparation ?? [];
    const next = update(items);
    if (next === items) return;
    saveGarageCars(cars.map(item => item.id === carId
        ? { ...item, servicePreparation: next, updatedAt: new Date().toISOString() }
        : item));
}

export function preparationPartForm(item: ServicePreparationItem): PartForm {
    return {
        ...createEmptyPart(),
        preparationItemId: item.id,
        itemType: item.itemType,
        name: item.name,
        brand: item.brand ?? '',
        oemNumber: item.oemNumber ?? '',
        quantity: String(item.quantity),
        axle: item.axle ?? '',
        side: item.side ?? '',
        partCategory: item.partCategory ?? 'other',
        subcategory: item.subcategory ?? 'other',
        fluidCategory: item.fluidCategory ?? 'otherFluid',
        spec: item.spec,
        volume: item.volume,
    };
}

export function consumeServicePreparation(car: Car, usedIds: ReadonlySet<string>) {
    const items = car.servicePreparation;
    if (!items?.some(item => usedIds.has(item.id))) return car;
    return { ...car, servicePreparation: items.filter(item => !usedIds.has(item.id)) };
}
