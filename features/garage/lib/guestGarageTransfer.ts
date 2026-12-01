import type { Car, ServiceRecord } from '@/types';
import { STORAGE_KEYS } from '@/features/garage/add/lib/config/storage';
import type { GarageSnapshot } from './garageTypes';
import { splitGarageMedia } from './media';
import { accountCarLimit } from './garageLimits';

type Manifest = { carIds: string[]; recordIds: string[] };
export const guestGarageTransferRequested = 'automate:guest-garage-transfer';
const pendingKey = (accountId: string) => `automate-guest-garage-transfer:${accountId}`;

function readGuestGarage(): GarageSnapshot {
    const cars: Car[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.garage) ?? '[]');
    const records: ServiceRecord[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.service) ?? '[]');
    return { cars, records };
}

export function captureGuestGarage(): Manifest {
    const { cars, records } = readGuestGarage();
    const carIds = new Set(cars.map(car => car.id));
    return { carIds: [...carIds], recordIds: records.filter(record => carIds.has(record.carId)).map(record => record.id) };
}

export function requestGuestGarageTransfer(accountId: string, manifest: Manifest) {
    if (!manifest.carIds.length) return;
    localStorage.setItem(pendingKey(accountId), JSON.stringify(manifest));
    window.dispatchEvent(new Event(guestGarageTransferRequested));
}

export function getPendingGuestGarage(accountId: string): GarageSnapshot | null {
    let pending: string | null;
    try {
        pending = localStorage.getItem(pendingKey(accountId));
    } catch {
        return null;
    }
    if (!pending) return null;
    const { carIds, recordIds }: Manifest = JSON.parse(pending);
    const guest = readGuestGarage();
    const cars = guest.cars.filter(car => carIds.includes(car.id));
    const records = guest.records.filter(record => carIds.includes(record.carId) && recordIds.includes(record.id));
    return { cars, records };
}

export function finishGuestGarageTransfer(accountId: string, transferred: GarageSnapshot) {
    const guest = readGuestGarage();
    const matches = <T extends { id: string }>(rows: T[], row: T) => rows.some(item => item.id === row.id && JSON.stringify(item) === JSON.stringify(row));
    const records = guest.records.filter(record => !matches(transferred.records, record));
    const carsWithOtherRecords = new Set(records.map(record => record.carId));
    const cars = guest.cars.filter(car => carsWithOtherRecords.has(car.id) || !matches(transferred.cars, car));
    if (records.length !== guest.records.length) localStorage.setItem(STORAGE_KEYS.service, JSON.stringify(records));
    if (cars.length !== guest.cars.length) localStorage.setItem(STORAGE_KEYS.garage, JSON.stringify(cars));
    localStorage.removeItem(pendingKey(accountId));
    return cars.some(car => transferred.cars.some(item => item.id === car.id));
}

export function mergeGuestGarage(account: GarageSnapshot, guest: GarageSnapshot) {
    const cars = new Map(account.cars.map(car => [car.id, car]));
    const records = new Map(account.records.map(record => [record.id, record]));
    for (const car of guest.cars) {
        if (cars.size < accountCarLimit && !cars.has(car.id)) cars.set(car.id, car);
    }
    for (const record of guest.records) {
        if (cars.has(record.carId) && !records.has(record.id)) records.set(record.id, record);
    }
    return { cars: [...cars.values()], records: [...records.values()] };
}

function comparable(value: object) {
    return JSON.stringify(value, (key, item) => {
        if (key === 'updatedAt') return undefined;
        if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
        return Object.fromEntries(Object.keys(item).sort().map(name => [name, item[name]]));
    });
}

export function confirmedGuestGarage(account: GarageSnapshot, guest: GarageSnapshot): GarageSnapshot {
    const saved = splitGarageMedia(account).snapshot;
    const pending = splitGarageMedia(guest).snapshot;
    const cars = new Map(saved.cars.map(car => [car.id, comparable(car)]));
    const records = new Map(saved.records.map(record => [record.id, comparable(record)]));
    return {
        cars: guest.cars.filter((car, index) => cars.get(car.id) === comparable(pending.cars[index])),
        records: guest.records.filter((record, index) => records.get(record.id) === comparable(pending.records[index])),
    };
}
