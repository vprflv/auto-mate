import { getCatalogProductionYears, normalizeCode } from '@/features/catalog/lib/carCatalogIdentity';
import { matchesFacelift } from '@/features/catalog/lib/facelift';
import { formatTransmission } from '@/features/garage/add/lib/config/robotTransmission';
import type { Car } from '@/types';
import { getSharedSs11CarReviewVin } from './system-store/belgeeCarReview';
import type { CarSpecs, CatalogModification, InboxItem } from './system-store/types';

export function getCarReviewSpecs(car: Car): CarSpecs {
    return {
        vin: car.vin === 'UNKNOWN' ? undefined : car.vin,
        frameNumber: car.frameNumber,
        bodyCode: car.bodyCode,
        bodyClass: car.bodyClass,
        facelift: car.facelift,
        displacementL: car.displacementL,
        cylinders: car.cylinders,
        fuel: car.fuel,
        transmission: car.transmission,
        driveType: car.driveType,
        trim: car.trim,
        doors: car.doors,
        plantCountry: car.plantCountry,
        color: car.color,
    };
}

export function checkCarReviewModification(
    ticket: InboxItem,
    modification: CatalogModification
) {
    const conflicts: string[] = [];
    const yearConflicts: string[] = [];
    const warnings: string[] = [];
    const attributes = modification.attributes;
    if (getSharedSs11CarReviewVin(ticket)) {
        const entered = formatTransmission(ticket.carSpecs?.transmission ?? ticket.transmission);
        const stored = formatTransmission(attributes?.transmission);
        if (entered && stored && entered !== stored && !entered.startsWith(`${stored} (`) && !stored.startsWith(`${entered} (`)) {
            conflicts.push(`КПП в заявке — ${entered}, у модификации — ${stored}.`);
        }
    }
    const ticketCode = ticket.carSpecs?.bodyCode;
    const catalogCode = attributes?.bodyCode;
    const requestedCode = normalizeCode(ticketCode);
    const storedCode = normalizeCode(catalogCode);

    if (requestedCode && storedCode && requestedCode !== storedCode) {
        conflicts.push(`Код кузова в заявке — ${ticketCode}, у модификации — ${catalogCode}.`);
    } else if (!requestedCode || !storedCode) {
        warnings.push('Код кузова не указан в заявке или каталоге.');
    }

    if (!matchesFacelift(ticket.carSpecs?.facelift, attributes?.facelift)) {
        conflicts.push('Версия кузова в заявке отличается от версии выбранной модификации.');
    }

    const year = ticket.carYear;
    const { start, end } = getCatalogProductionYears(modification);

    if (year && start && year < start) {
        yearConflicts.push(`Год машины ${year} раньше начала выпуска модификации (${start}).`);
    }
    if (year && end && year > end) {
        yearConflicts.push(`Год машины ${year} позже окончания выпуска модификации (${end}).`);
    }
    if (!year || start === undefined || end === undefined || end < start) {
        warnings.push('Не хватает данных, чтобы полностью сверить годы выпуска.');
    }

    return { conflicts, yearConflicts, warnings };
}
