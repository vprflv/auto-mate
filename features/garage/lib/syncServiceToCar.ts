import {
    Car,
    CarPartItem,
    CarParts,
    ServicePart,
} from '@/types';

import {
    getGarageCars,
    saveGarageCars,
} from '@/features/garage/add/lib/storage';

import { detectSubcategory } from '@/features/garage/lib/detectSubcategory';

import {
    CarFluidItem,
    CarFluids,
} from '@/types/oil';

import {
    getFluidCategoryLabel,
} from '@/features/garage/lib/getFluidCategories';

function upsertFluid(
    fluids: CarFluids,
    part: ServicePart
): CarFluids {
    /*
     * Для жидкости категория обязательна.
     */
    if (!part.fluidCategory || !part.name.trim()) {
        return fluids;
    }

    const items = [
        ...(fluids.items || []),
    ];

    const category = part.fluidCategory;
    const name = part.name.trim();

    const newItem: CarFluidItem = {
        id: part.id,
        category,
        categoryLabel:
            getFluidCategoryLabel(category),
        name,
        brand:
            part.brand?.trim() || undefined,
        oemNumber: part.oemNumber?.trim() || undefined,
        spec: part.spec?.trim() || undefined,
        volume: part.volume?.trim() || undefined,
    };

    const normalizedName =
        name.toLowerCase();

    const index = items.findIndex((item) => {
        /*
         * Если это та же запись ТО —
         * обновляем её.
         */
        if (item.id === part.id) {
            return true;
        }

        /*
         * Если такая жидкость уже есть
         * в этой категории — обновляем её.
         */
        return (
            item.category === category &&
            item.name
                .trim()
                .toLowerCase() ===
            normalizedName
        );
    });

    if (index >= 0) {
        items[index] = {
            ...items[index],
            ...newItem,
            oemNumber: newItem.oemNumber ?? items[index].oemNumber,
            volume: newItem.volume ?? items[index].volume,
            spec: newItem.spec ?? items[index].spec,
            categoryLabel:
                newItem.categoryLabel ||
                items[index].categoryLabel,
        };
    } else {
        items.push(newItem);
    }

    return {
        ...fluids,
        items,
    };
}

function upsertPart(
    parts: CarParts,
    part: ServicePart
): CarParts {
    const category = part.partCategory || 'other';
    const name = part.name.trim();

    if (!name) return parts;

    const subcategory =
        part.subcategory?.trim() ||
        detectSubcategory(category, name) ||
        'other';

    const items = [...(parts.items || [])];

    const newItem: CarPartItem = {
        id: part.id,
        category,
        subcategory,
        name,
        brand: part.brand?.trim() || undefined,
        oemNumber: part.oemNumber?.trim() || undefined,
        quantity: part.quantity > 0 ? part.quantity : 1,
        axle: part.axle,
        side: part.side,
    };

    const normalize = (value?: string) =>
        (value ?? '').trim().toLowerCase();

    const normalizeNumber = (value?: string) =>
        normalize(value).replace(/[\s-]/g, '');

    const index = items.findIndex(item => {
        if (item.id === newItem.id) {
            return true;
        }

        // Разные места установки сохраняем отдельно.
        if (
            item.axle !== newItem.axle ||
            item.side !== newItem.side
        ) {
            return false;
        }

        if (normalize(item.brand) !== normalize(newItem.brand)) {
            return false;
        }

        const incomingNumber = normalizeNumber(
            newItem.oemNumber
        );

        const existingNumber = normalizeNumber(
            item.oemNumber
        );

        // Если хотя бы у одной записи есть номер,
        // совпадения названия недостаточно.
        if (incomingNumber || existingNumber) {
            return Boolean(
                incomingNumber &&
                incomingNumber === existingNumber
            );
        }

        return (
            item.category === category &&
            normalize(item.name) === normalize(name)
        );
    });

    if (index >= 0) {
        items[index] = {
            ...items[index],
            ...newItem,
            ...(items[index].assembly && {
                category: items[index].category,
                subcategory: items[index].subcategory,
            }),
        };
    } else {
        items.push(newItem);
    }

    return { ...parts, items };
}

export function syncServicePartsToCar(
    carId: string,
    parts: ServicePart[]
): Car | null {
    const cars =
        getGarageCars();

    const carIndex =
        cars.findIndex(
            (car) =>
                car.id === carId
        );

    if (carIndex < 0) {
        return null;
    }

    const currentCar =
        cars[carIndex];

    let fluids: CarFluids = {
        ...currentCar.fluids,
        items: [
            ...(currentCar.fluids?.items ||
                []),
        ],
    };

    let partsCatalog: CarParts = {
        ...currentCar.partsCatalog,
        items: [
            ...(currentCar.partsCatalog
                ?.items || []),
        ],
    };

    for (const part of parts) {
        /*
         * ВАЖНО:
         * жидкость обрабатываем только здесь.
         */
        if (
            part.itemType === 'fluid'
        ) {
            fluids =
                upsertFluid(
                    fluids,
                    part
                );

            continue;
        }

        /*
         * Запчасть обрабатываем только
         * как part.
         */
        if (
            part.itemType === 'part'
        ) {
            partsCatalog =
                upsertPart(
                    partsCatalog,
                    part
                );
        }
    }

    const updatedCar: Car = {
        ...currentCar,

        fluids,

        partsCatalog,

        updatedAt:
            new Date().toISOString(),
    };

    cars[carIndex] =
        updatedCar;

    saveGarageCars(cars);

    if (
        typeof window !==
        'undefined'
    ) {
        window.dispatchEvent(
            new Event(
                'automate:garage-updated'
            )
        );
    }

    return updatedCar;
}
