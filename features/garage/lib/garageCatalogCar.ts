import type { Prisma } from '@/generated/prisma/client';
import type { Car } from '@/types';

export const garageCatalogCarSelect = {
    id: true, make: true, model: true, year: true, nickname: true, addedAt: true,
    vin: true, frameNumber: true, currentMileage: true, notes: true, data: true,
} satisfies Prisma.CarSelect;

type GarageCatalogCarRow = Prisma.CarGetPayload<{ select: typeof garageCatalogCarSelect }>;

export function readGarageCarData(value: Prisma.JsonValue | undefined): Prisma.JsonObject {
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function text(data: Prisma.JsonObject, key: string) {
    const value = data[key];
    return typeof value === 'string' ? value.trim() || undefined : undefined;
}

export function readGarageCatalogCar(row: GarageCatalogCarRow): Car {
    const data = readGarageCarData(row.data);
    const preference = readGarageCarData(data.catalogPreference);
    const brandSlug = text(preference, 'brandSlug');
    const modelSlug = text(preference, 'modelSlug');
    const modificationId = text(preference, 'modificationId');
    return {
        id: row.id, make: row.make, model: row.model, year: row.year,
        vin: row.vin ?? '', frameNumber: row.frameNumber ?? undefined,
        nickname: row.nickname ?? undefined, addedAt: row.addedAt.toISOString(),
        currentMileage: row.currentMileage ?? undefined, notes: row.notes ?? undefined,
        bodyCode: text(data, 'bodyCode'), engine: text(data, 'engine'), transmission: text(data, 'transmission'),
        driveType: text(data, 'driveType'), displacementL: text(data, 'displacementL'), fuel: text(data, 'fuel'),
        bodyClass: text(data, 'bodyClass'), facelift: text(data, 'facelift'), trim: text(data, 'trim'),
        cylinders: text(data, 'cylinders'), doors: text(data, 'doors'), plantCountry: text(data, 'plantCountry'),
        color: text(data, 'color'),
        catalogBrandSlug: text(data, 'catalogBrandSlug'), catalogModelSlug: text(data, 'catalogModelSlug'),
        catalogModificationId: text(data, 'catalogModificationId'), modificationName: text(data, 'modificationName'),
        catalogYearApproval: text(data, 'catalogYearApproval'), catalogAwaitingReview: text(data, 'catalogAwaitingReview'),
        catalogProposedModificationId: text(data, 'catalogProposedModificationId'),
        catalogModeratorApproval: data.catalogModeratorApproval === true ? true : undefined,
        catalogPreference: brandSlug && modelSlug && modificationId ? { brandSlug, modelSlug, modificationId } : undefined,
    };
}
