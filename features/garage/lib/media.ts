import type { GarageSnapshot } from './garageTypes';

type Media = Record<string, string | string[]>;
const key = (...parts: string[]) => JSON.stringify(parts);

export function splitGarageMedia({ cars, records }: GarageSnapshot) {
    const media: Media = {};
    const keep = (value: string | string[] | undefined, ...parts: string[]) => {
        if (value?.length) media[key(...parts)] = value;
    };
    const snapshot: GarageSnapshot = {
        cars: cars.map(({ photos, partsCatalog, fluids, ...car }) => {
            keep(photos, 'car', car.id);
            return { ...car,
                ...(partsCatalog && { partsCatalog: { ...partsCatalog, items: partsCatalog.items.map(({ photo, ...part }) => {
                    keep(photo, 'part', car.id, part.id);
                    return part;
                }) } }),
                ...(fluids && { fluids: { ...fluids, items: fluids.items.map(({ photos, ...fluid }) => {
                    keep(photos, 'fluid', car.id, fluid.id);
                    return fluid;
                }) } }),
            };
        }),
        records: records.map(({ photos, ...record }) => {
            keep(photos, 'record', record.id);
            return record;
        }),
    };
    return { snapshot, media };
}

export function restoreGarageMedia({ cars, records }: GarageSnapshot, media: Media): GarageSnapshot {
    const photos = (...parts: string[]) => {
        const value = media[key(...parts)];
        return Array.isArray(value) ? value.filter(item => typeof item === 'string') : undefined;
    };
    return {
        cars: cars.map(car => ({ ...car, photos: photos('car', car.id),
            ...(car.partsCatalog && { partsCatalog: { ...car.partsCatalog, items: car.partsCatalog.items.map(part => {
                const photo = media[key('part', car.id, part.id)];
                return { ...part, photo: typeof photo === 'string' ? photo : undefined };
            }) } }),
            ...(car.fluids && { fluids: { ...car.fluids, items: car.fluids.items.map(fluid => ({ ...fluid, photos: photos('fluid', car.id, fluid.id) })) } }),
        })),
        records: records.map(record => ({ ...record, photos: photos('record', record.id) })),
    };
}
