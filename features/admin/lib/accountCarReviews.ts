import { createHash } from 'node:crypto';
import type { Prisma } from '@/generated/prisma/client';
import type { Car, CarCatalogPreference } from '@/types';
import { catalogPreferenceFor, catalogReviewVersion, getCatalogCandidates, getCatalogChoiceDifferences, resolveCatalogPreference } from '@/features/catalog/lib/catalogVehicleSelection';
import type { PublishedModel } from '@/features/catalog/lib/publishedCatalogTypes';
import { garageCatalogCarSelect, readGarageCarData, readGarageCatalogCar } from '@/features/garage/lib/garageCatalogCar';
import { checkCarReviewModification, getCarReviewSpecs } from './carReviewChecks';
import type { AccountCarReview } from './accountCarReviewTypes';
import { accountCarReviewFieldKeys, getAccountCarReviewFields, getAccountCarReviewSnapshot } from './accountCarReviewFields';

export const accountCarReviewSelect = {
    ...garageCatalogCarSelect,
    catalogReviewRequestedAt: true,
    user: { select: { id: true, accountNumber: true, garageRevision: true } },
} satisfies Prisma.CarSelect;

type ReviewRow = Prisma.CarGetPayload<{ select: typeof accountCarReviewSelect }>;

function readCatalogPreference(data: Prisma.JsonValue | undefined) {
    const { brandSlug, modelSlug, modificationId } = readGarageCarData(data);
    if (typeof brandSlug === 'string' && typeof modelSlug === 'string' && typeof modificationId === 'string') {
        return { brandSlug, modelSlug, modificationId };
    }
}

export function readAccountReviewDraft(data: Prisma.JsonValue) {
    return readCatalogPreference(readGarageCarData(data).catalogReviewDraft);
}

export function accountCarReviewVersion(car: Car, requestedAt: Date, draft?: CarCatalogPreference) {
    return createHash('sha256').update(JSON.stringify([
        requestedAt.getTime(), catalogReviewVersion(car), car.catalogProposedModificationId, getAccountCarReviewFields(car), draft,
    ])).digest('hex');
}

export function accountCarReviewTicket(car: Car) {
    return {
        id: car.id, type: 'car_model' as const, carBrand: car.make, carModel: car.model, carYear: car.year,
        carVin: car.vin, engine: car.engine, carSpecs: getCarReviewSpecs(car),
    };
}

export function describeAccountCarReview(row: ReviewRow, requestedAt: Date, models: PublishedModel[]): AccountCarReview {
    const car = readGarageCatalogCar(row);
    const catalogDraft = readAccountReviewDraft(row.data);
    const candidates = getCatalogCandidates(car, models);
    const open = catalogDraft ? undefined : candidates.preferred ?? candidates.confirmed;
    const draftChoice = resolveCatalogPreference(catalogDraft, models);
    const options = draftChoice && !candidates.options.some(option => option.model === draftChoice.model && option.modification === draftChoice.modification)
        ? [draftChoice, ...candidates.options] : candidates.options;
    const label = (choice: typeof candidates.options[number] | NonNullable<typeof open>) =>
        [choice.model.brandName, choice.model.modelName, choice.modification.name].join(' · ');
    const ticket = accountCarReviewTicket(car);
    const fields = getAccountCarReviewFields(car);
    const previous = readGarageCarData(readGarageCarData(row.data).catalogReviewPrevious);
    const changes: NonNullable<AccountCarReview['changes']> = accountCarReviewFieldKeys.flatMap(field => {
        const before = previous[field];
        return typeof before === 'string' && before !== fields[field] ? [{ field, before, after: fields[field] }] : [];
    });
    const previousModification = readCatalogPreference(previous.catalogModification);
    const currentModification = getAccountCarReviewSnapshot(car).catalogModification;
    if ('catalogModification' in previous && JSON.stringify(previousModification ?? null) !== JSON.stringify(currentModification)) {
        const modificationLabel = (preference: CarCatalogPreference | undefined) => {
            const choice = resolveCatalogPreference(preference, models);
            return choice ? label(choice) : preference?.modificationId ?? '';
        };
        changes.push({ field: 'catalogModification', before: modificationLabel(previousModification), after: modificationLabel(currentModification ?? undefined) });
    }

    const owner = `ID ${row.user.accountNumber}`;
    return {
        id: row.id,
        version: accountCarReviewVersion(car, requestedAt, catalogDraft),
        title: [row.make, row.model].join(' '),
        year: row.year,
        owner,
        fields,
        changes: Object.keys(previous).length ? changes : null,
        proposedModificationId: catalogDraft?.modificationId ?? car.catalogProposedModificationId,
        ticket: { ...ticket, submittedBy: owner, proposedModificationId: catalogDraft?.modificationId },
        openCatalog: open ? { label: label(open), differences: getCatalogChoiceDifferences(car, open, models) } : undefined,
        options: options.filter(option => !open || option.model !== open.model || option.modification !== open.modification).map(option => {
            const { conflicts, yearConflicts } = checkCarReviewModification(ticket, option.modification);
            return { preference: catalogPreferenceFor(option), label: label(option), conflicts, yearConflicts };
        }),
    };
}
