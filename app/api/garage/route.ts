import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { getAuth } from '@/features/auth/lib/authServer';
import { getDatabase } from '@/features/auth/lib/database';
import { catalogPreferenceKey, catalogReviewVersion } from '@/features/catalog/lib/catalogVehicleSelection';
import { getAccountCarReviewSnapshot } from '@/features/admin/lib/accountCarReviewFields';
import { garageCatalogCarSelect, readGarageCarData, readGarageCatalogCar } from '@/features/garage/lib/garageCatalogCar';
import type { Prisma } from '@/generated/prisma/client';
import { splitGarageMedia } from '@/features/garage/lib/media';
import type { GarageSnapshot } from '@/features/garage/lib/garageTypes';
import { accountCarLimit, accountGarageLimitMessage } from '@/features/garage/lib/garageLimits';

export const runtime = 'nodejs';

class GarageCapacityError extends Error {}

const id = z.string().min(1).max(128);
const word = z.string().trim().min(1).max(300);
const mileage = z.number().int().min(0).max(2147483647).optional();
const timestamp = z.iso.datetime({ offset: true });
const namedItem = z.looseObject({ id, name: word });
const partAssembly = z.object({ category: z.string().min(1), subcategory: z.string().min(1), name: z.string().trim().min(1) });
const preparedItem = namedItem.extend({
    catalogItemId: id,
    itemType: z.enum(['part', 'fluid']),
    quantity: z.number().finite().positive(),
    brand: z.string().max(300).optional(),
    oemNumber: z.string().max(300).optional(),
    axle: z.enum(['front', 'rear', 'both']).optional(),
    side: z.enum(['left', 'right', 'both']).optional(),
    partCategory: word.optional(),
    subcategory: word.optional(),
    fluidCategory: word.optional(),
    spec: z.string().max(300).optional(),
    volume: z.string().max(300).optional(),
});
const car = z.looseObject({ id, make: word, model: word, year: z.number().int().min(0).max(3000),
    vin: z.string().max(100), frameNumber: z.string().max(100).optional(), nickname: z.string().optional(),
    notes: z.string().optional(), currentMileage: mileage, addedAt: timestamp, updatedAt: timestamp.optional(),
    partsCatalog: z.object({ items: z.array(namedItem), assemblies: z.array(partAssembly).optional() }).optional(), fluids: z.object({ items: z.array(namedItem) }).optional(),
    servicePreparation: z.array(preparedItem).optional(),
});
const record = z.looseObject({ id, carId: id, date: z.iso.date(), title: word, description: z.string().optional(), mileage,
    cost: z.number().min(-9999999999).max(9999999999).optional(), createdAt: timestamp,
    parts: z.array(namedItem.extend({ quantity: z.number().finite(), itemType: z.enum(['fluid', 'part']) })),
});
const batch = z.object({ accountId: id, revision: z.number().int().min(0), cars: z.array(car), records: z.array(record) });
const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store' } });
const conflict = () => json({ message: 'Гараж изменился в другом окне. Проверьте данные и повторите сохранение.' }, 409);
const unavailable = () => json({ message: 'Не удалось подключиться к гаражу. Попробуйте ещё раз.' }, 503);

async function account(request: Request) {
    const auth = getAuth();
    const connectionString = process.env.DATABASE_URL;
    if (!auth || !connectionString) return unavailable();
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) return json({ message: 'Войдите в аккаунт, чтобы открыть гараж.' }, 401);
    return { accountId: session.user.id, db: getDatabase(connectionString) };
}

export async function GET(request: Request) {
    try {
        const scope = await account(request);
        if (scope instanceof Response) return scope;
        const { accountId, db } = scope;
        const snapshot = await db.$transaction(async tx => {
            const user = await tx.user.findUnique({ where: { id: accountId }, select: { garageRevision: true } });
            if (!user) return null;
            const cars = await tx.car.findMany({ where: { userId: accountId }, orderBy: { addedAt: 'asc' } });
            const records = await tx.serviceRecord.findMany({ where: { car: { userId: accountId } }, orderBy: { createdAt: 'asc' } });
            return { accountId, revision: user.garageRevision,
                cars: cars.map(item => {
                    const { catalogReviewPrevious: _, ...data } = readGarageCarData(item.data);
                    return { id: item.id, make: item.make, model: item.model, year: item.year,
                        vin: item.vin ?? '', frameNumber: item.frameNumber ?? undefined, nickname: item.nickname ?? undefined,
                        currentMileage: item.currentMileage ?? undefined, notes: item.notes ?? undefined,
                        addedAt: item.addedAt.toISOString(), updatedAt: item.updatedAt.toISOString(), ...data };
                }),
                records: records.map(item => ({ id: item.id, carId: item.carId, date: item.date.toISOString().slice(0, 10),
                    title: item.title, description: item.description ?? undefined, mileage: item.mileage ?? undefined,
                    cost: item.cost?.toNumber(), parts: [], createdAt: item.createdAt.toISOString(), ...item.data as object })),
            };
        }, { isolationLevel: 'RepeatableRead' });
        return snapshot ? json(snapshot) : json({ message: 'Аккаунт больше не найден.' }, 401);
    } catch {
        return unavailable();
    }
}

const maxRequestBytes = 5 * 1024 * 1024;

async function readBatch(request: Request) {
    const reader = request.body?.getReader();
    if (!reader) return null;
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > maxRequestBytes) {
            await reader.cancel();
            throw new RangeError('Garage snapshot is too large');
        }
        chunks.push(value);
    }
    return batch.safeParse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
}

export async function PUT(request: Request) {
    try {
        const origin = request.headers.get('origin');
        const scope = await account(request);
        if (scope instanceof Response) return scope;
        if (origin && origin !== new URL(process.env.BETTER_AUTH_URL ?? request.url).origin) {
            return json({ message: 'Запрос из другого источника.' }, 403);
        }
        if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ message: 'Ожидаются данные гаража.' }, 415);
        let parsed: Awaited<ReturnType<typeof readBatch>>;
        try {
            parsed = await readBatch(request);
        } catch (error) {
            return error instanceof RangeError ? json({ message: 'Данные гаража превышают 5 МБ.' }, 413)
                : json({ message: 'Не удалось прочитать данные гаража.' }, 400);
        }
        if (!parsed?.success) return json({ message: 'Проверьте данные автомобиля и записи ТО.' }, 400);
        const { accountId, db } = scope;
        if (parsed.data.accountId !== accountId) return json({ message: 'Сменился аккаунт. Обновите страницу.' }, 403);
        const { revision } = parsed.data;
        const { snapshot: { cars, records } } = splitGarageMedia(parsed.data as GarageSnapshot);
        const carIds = new Set(cars.map(item => item.id));
        const recordIds = new Set(records.map(item => item.id));
        if (carIds.size !== cars.length || recordIds.size !== records.length || records.some(item => !carIds.has(item.carId))) {
            return json({ message: 'Обнаружены повторы или запись ТО без автомобиля.' }, 400);
        }

        const saved = await db.$transaction(async tx => {
            const owner = await tx.user.updateMany({ where: { id: accountId, garageRevision: revision }, data: { garageRevision: { increment: 1 } } });
            if (owner.count !== 1) return false;
            const storedCars = await tx.car.findMany({ where: { userId: accountId }, select: { ...garageCatalogCarSelect, catalogReviewRequestedAt: true } });
            const storedById = new Map(storedCars.map(item => [item.id, item]));
            if (cars.length > accountCarLimit && cars.some(item => !storedById.has(item.id))) throw new GarageCapacityError();
            await tx.serviceRecord.deleteMany({ where: { car: { userId: accountId }, id: { notIn: [...recordIds] } } });
            await tx.car.deleteMany({ where: { userId: accountId, id: { notIn: [...carIds] } } });
            const storedRecords = await tx.serviceRecord.findMany({ where: { car: { userId: accountId } }, select: { id: true, data: true } });
            const recordData = new Map(storedRecords.map(item => [item.id, item.data]));
            for (const item of cars) {
                const stored = storedById.get(item.id);
                const { catalogReviewPrevious: previousReview, ...storedData } = readGarageCarData(stored?.data);
                if (stored && isDeepStrictEqual(storedData, item)) continue;
                const data = { make: item.make, model: item.model, year: item.year, vin: item.vin || null,
                    frameNumber: item.frameNumber ?? null, nickname: item.nickname ?? null, currentMileage: item.currentMileage ?? null,
                    notes: item.notes ?? null, addedAt: new Date(item.addedAt), data: item as Prisma.InputJsonValue };
                const before = stored && readGarageCatalogCar(stored);
                const next = readGarageCatalogCar({ id: item.id, ...data, data: item as unknown as Prisma.JsonValue });
                const version = catalogReviewVersion(next);
                const previousVersion = before && catalogReviewVersion(before);
                const approvedPreference = before?.catalogModeratorApproval && before.catalogPreference;
                const keepsModeratorApproval = approvedPreference && next.catalogPreference &&
                    catalogPreferenceKey(approvedPreference) === catalogPreferenceKey(next.catalogPreference);
                const queue = !before || previousVersion !== version ||
                    before.catalogProposedModificationId !== next.catalogProposedModificationId ||
                    (next.catalogAwaitingReview === version && before.catalogAwaitingReview !== version);
                const { catalogModeratorApproval: _, catalogReviewDraft: _draft, catalogReviewPrevious: _previous, ...userData } =
                    readGarageCarData(item as unknown as Prisma.JsonValue);
                const previousDraft = storedData.catalogReviewDraft;
                const oldFields = before && (queue || stored?.catalogReviewRequestedAt) && getAccountCarReviewSnapshot(before);
                const baseline = previousReview ?? (oldFields && !isDeepStrictEqual(oldFields, getAccountCarReviewSnapshot(next)) ? oldFields : undefined);
                data.data = { ...userData, ...(keepsModeratorApproval ? { catalogModeratorApproval: true } : {}),
                    ...(previousDraft && previousVersion === version ? { catalogReviewDraft: previousDraft } : {}),
                    ...(baseline ? { catalogReviewPrevious: baseline } : {}) } as Prisma.InputJsonValue;
                await tx.car.upsert({ where: { id: item.id, userId: accountId },
                    create: { id: item.id, userId: accountId, ...data },
                    update: { ...data, ...(queue ? { catalogReviewRequestedAt: new Date() } : {}) } });
            }
            for (const item of records) {
                if (isDeepStrictEqual(recordData.get(item.id), item)) continue;
                const data = { carId: item.carId, date: new Date(item.date), title: item.title,
                    description: item.description ?? null, mileage: item.mileage ?? null, cost: item.cost ?? null,
                    createdAt: new Date(item.createdAt), data: item as Prisma.InputJsonValue };
                await tx.serviceRecord.upsert({ where: { id: item.id, car: { userId: accountId } },
                    create: { id: item.id, ...data }, update: data });
            }
            return true;
        });
        return saved ? json({ revision: revision + 1 }) : conflict();
    } catch (error) {
        if (error instanceof GarageCapacityError) return json({ message: accountGarageLimitMessage }, 422);
        if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') return conflict();
        return unavailable();
    }
}
