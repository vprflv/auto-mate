import type { Car, ServiceRecord } from '@/types';
import { STORAGE_KEYS } from './config/storage';
import { getGarageAccountId, notifyGarageUpdated, readAccountGarage, writeAccountGarage } from '@/features/garage/lib/accountGarage';

import { accountCarLimit, accountGarageLimitMessage, guestCarLimit, guestGarageLimitMessage } from '@/features/garage/lib/garageLimits';

export { flushGarageChanges } from '@/features/garage/lib/accountGarage';

function readLocal<T>(key: string): T[] {
    if (typeof window === 'undefined') return [];
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : [];
}

export function getGarageCars(): Car[] {
    const cars = readAccountGarage()?.cars ?? readLocal<Car>(STORAGE_KEYS.garage);
    return cars.map(car => {
        const needsParts = car.partsCatalogSections !== undefined
            && car.partsCatalog?.sections === undefined;
        const needsFluids = car.fluidsCatalogSections !== undefined
            && car.fluids?.sections === undefined;
        if (!needsParts && !needsFluids) return car;

        return {
            ...car,
            ...(needsParts
                ? {
                    partsCatalog: {
                        ...(car.partsCatalog ?? { items: [] }),
                        sections: car.partsCatalogSections,
                    },
                }
                : {}),
            ...(needsFluids
                ? {
                    fluids: {
                        ...(car.fluids ?? { items: [] }),
                        sections: car.fluidsCatalogSections,
                    },
                }
                : {}),
        };
    });
}

export function saveGarageCars(cars: Car[]) {
    if (writeAccountGarage({ cars })) return;
    localStorage.setItem(STORAGE_KEYS.garage, JSON.stringify(cars));
    notifyGarageUpdated();
}

export function getServiceRecords(): ServiceRecord[] {
    return readAccountGarage()?.records ?? readLocal<ServiceRecord>(STORAGE_KEYS.service);
}

export function saveServiceRecords(records: ServiceRecord[]) {
    if (writeAccountGarage({ records })) return;
    localStorage.setItem(STORAGE_KEYS.service, JSON.stringify(records));
    notifyGarageUpdated();
}

export function getGarageCarLimit() {
    return getGarageAccountId() ? accountCarLimit : guestCarLimit;
}

export function addCarToGarage(car: Car) {
    const cars = getGarageCars();
    const limit = getGarageCarLimit();
    if (cars.length >= limit) throw new Error(limit === guestCarLimit ? guestGarageLimitMessage : accountGarageLimitMessage);
    saveGarageCars([...cars, car]);
}

export function removeGarageCar(id: string) {
    const cars = getGarageCars().filter(car => car.id !== id);
    const records = getServiceRecords().filter(record => record.carId !== id);
    if (writeAccountGarage({ cars, records })) return;
    saveServiceRecords(records);
    saveGarageCars(cars);
}
