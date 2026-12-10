import type { Car } from '@/types';

export const accountCarReviewFields = {
    make: 'Марка',
    model: 'Модель',
    year: 'Год выпуска по документам',
    vin: 'VIN автомобиля',
    frameNumber: 'Номер кузова (Frame)',
    bodyCode: 'Код кузова',
    facelift: 'Версия кузова',
    engine: 'Двигатель',
    bodyClass: 'Тип кузова',
    fuel: 'Тип топлива',
    transmission: 'КПП',
    driveType: 'Привод',
    displacementL: 'Объём двигателя, л',
    trim: 'Комплектация',
    cylinders: 'Количество цилиндров',
    doors: 'Количество дверей',
    plantCountry: 'Страна сборки',
    color: 'Цвет',
    nickname: 'Прозвище',
    currentMileage: 'Текущий пробег, км',
    notes: 'Заметки',
} as const;

export type AccountCarReviewField = keyof typeof accountCarReviewFields;
export type AccountCarReviewFields = Record<AccountCarReviewField, string>;
export const accountCarReviewFieldKeys = Object.keys(accountCarReviewFields) as AccountCarReviewField[];

export function getAccountCarReviewFields(car: Car): AccountCarReviewFields {
    return Object.fromEntries(accountCarReviewFieldKeys.map(key => [
        key, key === 'vin' && car.vin === 'UNKNOWN' ? '' : String(car[key] ?? ''),
    ])) as AccountCarReviewFields;
}

export function getAccountCarReviewSnapshot(car: Car) {
    const preference = car.catalogPreference ?? (car.catalogBrandSlug && car.catalogModelSlug && car.catalogModificationId
        ? { brandSlug: car.catalogBrandSlug, modelSlug: car.catalogModelSlug, modificationId: car.catalogModificationId } : undefined);
    return { ...getAccountCarReviewFields(car), catalogModification: preference ?? null };
}
