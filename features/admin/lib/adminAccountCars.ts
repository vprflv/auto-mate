import type { Prisma } from '@/generated/prisma/client';
import type { Car } from '@/types';
import { garageCatalogCarSelect, readGarageCatalogCar } from '@/features/garage/lib/garageCatalogCar';
import { catalogReviewVersion, getCatalogCandidates } from '@/features/catalog/lib/catalogVehicleSelection';
import { getSharedCatalog } from '@/features/catalog/lib/sharedCatalogServer';
import type { PublishedModel } from '@/features/catalog/lib/publishedCatalogTypes';
import { formatTransmission } from '@/features/garage/add/lib/config/robotTransmission';

export const adminAccountCarSelect = garageCatalogCarSelect;
export const readAdminAccountCar = readGarageCatalogCar;

export const adminAccountCars = {
    select: adminAccountCarSelect,
    orderBy: [{ addedAt: 'asc' }, { id: 'asc' }],
} satisfies Prisma.UserSelect['cars'];

type AccountCarRow = Prisma.CarGetPayload<{ select: typeof adminAccountCarSelect }>;

export async function getAdminCatalogModels() {
    return (await getSharedCatalog().catch(() => undefined))?.models;
}

export function getAdminAccountCarCatalog(car: Car, models: PublishedModel[] | undefined) {
    const candidates = models && getCatalogCandidates(car, models);
    const choice = candidates?.preferred ?? candidates?.confirmed;
    if (choice && models) {
        const { bodyCode, displacementL, engine, transmission } = choice.modification.attributes;
        const motor = [displacementL && displacementL + ' л', engine].filter(Boolean).join(' ');
        const gearbox = formatTransmission(transmission);
        const gearboxCode = /\((\d+(?:AT|MT)|CVT)\)$/.exec(gearbox)?.[1] ?? gearbox;
        const label = [bodyCode, motor, gearboxCode].filter(Boolean).join(' · ') || choice.modification.name;
        return { label, choice, isManual: Boolean(candidates?.preferred) };
    }
    const waiting = car.catalogAwaitingReview === catalogReviewVersion(car);
    const label = waiting ? 'Ожидает проверки'
        : !models ? 'Опубликованный каталог недоступен'
        : candidates?.options.length ? 'Модификация не выбрана'
        : 'Подходящей модификации в каталоге нет';
    return { label, choice: undefined, isManual: false };
}

export function summarizeAdminAccountCar(row: AccountCarRow, models: PublishedModel[] | undefined) {
    const { id, make, model, year, nickname, addedAt } = row;
    const { label: catalogLabel } = getAdminAccountCarCatalog(readAdminAccountCar(row), models);
    return { id, make, model, year, nickname, addedAt: addedAt.toISOString(), catalogLabel };
}
