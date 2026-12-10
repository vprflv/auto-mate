import { z } from 'zod';
import { adminAccountResponse, requireAccountAdministrator } from '@/features/admin/lib/adminAccountAccess';
import { accountCarReviewSelect, accountCarReviewTicket, accountCarReviewVersion, readAccountReviewDraft } from '@/features/admin/lib/accountCarReviews';
import { checkCarReviewModification } from '@/features/admin/lib/carReviewChecks';
import { getAdminCatalogModels } from '@/features/admin/lib/adminAccountCars';
import { catalogPreferenceKey, catalogReviewVersion, getCatalogCandidates, resolveCatalogPreference } from '@/features/catalog/lib/catalogVehicleSelection';
import { readGarageCarData, readGarageCatalogCar } from '@/features/garage/lib/garageCatalogCar';
import { normalizeSlug } from '@/features/admin/lib/system-store/utils';
import { accountCarReviewFieldKeys, getAccountCarReviewSnapshot } from '@/features/admin/lib/accountCarReviewFields';
import { getManualFormError, mapManualFormToCar } from '@/features/garage/add/lib/manualForm';
import type { Prisma } from '@/generated/prisma/client';

export const runtime = 'nodejs';
const version = z.string().regex(/^[a-f0-9]{64}$/);
const idSchema = z.string().min(1).max(128);
const name = z.string().trim().min(1).max(300);
const preference = z.object({ brandSlug: idSchema, modelSlug: idSchema, modificationId: idSchema });
const decision = z.discriminatedUnion('action', [
    z.object({ action: z.literal('close'), version }),
    z.object({ action: z.literal('reject'), version }),
    z.object({ action: z.literal('edit-car'), version, fields: z.record(z.enum(accountCarReviewFieldKeys), z.string()) }),
    z.object({ action: z.literal('save-catalog'), version, brandName: name, modelName: name, years: name,
        existingModificationId: idSchema.optional(), approveYearMismatch: z.boolean().optional(),
        modification: z.object({ id: idSchema, name, attributes: z.record(z.string(), z.string()) }).optional() }),
    z.object({ action: z.literal('approve'), version, approveYearMismatch: z.boolean(), preference }),
]);
const stale = () => adminAccountResponse({ message: 'Заявка изменилась или уже закрыта. Обновите очередь.' }, 409);

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const access = await requireAccountAdministrator(request);
        if (access instanceof Response) return access;
        if (request.headers.get('origin') !== new URL(process.env.BETTER_AUTH_URL ?? request.url).origin) {
            return adminAccountResponse({ message: 'Запрос из другого источника.' }, 403);
        }
        if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
            return adminAccountResponse({ message: 'Ожидается запрос в формате JSON.' }, 415);
        }
        const parsed = decision.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return adminAccountResponse({ message: 'Проверьте решение по заявке.' }, 400);
        const { id } = await params;
        const row = await access.db.car.findUnique({ where: { id }, select: accountCarReviewSelect });
        if (!row?.catalogReviewRequestedAt) return stale();
        const car = readGarageCatalogCar(row);
        const input = parsed.data;
        const draft = readAccountReviewDraft(row.data);
        if (accountCarReviewVersion(car, row.catalogReviewRequestedAt, draft) !== input.version) return stale();

        const models = input.action === 'edit-car' ? undefined : await getAdminCatalogModels();
        if (!models && (input.action === 'close' || input.action === 'approve')) {
            return adminAccountResponse({ message: 'Опубликованный каталог временно недоступен.' }, 503);
        }
        const candidates = getCatalogCandidates(car, models ?? []);
        const open = draft ? undefined : candidates.preferred ?? candidates.confirmed;
        if (input.action === 'close' && !open) return stale();

        const data: Prisma.JsonObject = { ...readGarageCarData(row.data), updatedAt: new Date().toISOString() };
        let carUpdate: Prisma.CarUpdateInput = {};
        if (input.action === 'edit-car') {
            const inputError = getManualFormError(input.fields);
            if (inputError) return adminAccountResponse({ message: inputError }, 422);
            const mileage = input.fields.currentMileage.trim();
            if (mileage && (!/^\d+$/.test(mileage) || Number(mileage) > 2147483647)) {
                return adminAccountResponse({ message: 'Укажите корректный пробег.' }, 422);
            }
            const edited = { ...mapManualFormToCar(input.fields),
                currentMileage: mileage ? Number(mileage) : undefined, notes: input.fields.notes.trim() || undefined };
            const { make, model, year, vin, frameNumber, nickname, currentMileage, notes } = edited;
            carUpdate = { make, model, year, vin, frameNumber: frameNumber ?? null, nickname: nickname ?? null,
                currentMileage: currentMileage ?? null, notes: notes ?? null };
            data.catalogReviewPrevious ??= getAccountCarReviewSnapshot(car);
            for (const key of accountCarReviewFieldKeys) {
                const value = edited[key];
                if (value === undefined) delete data[key];
                else data[key] = value;
            }
            if (car.catalogAwaitingReview === catalogReviewVersion(car)) {
                data.catalogAwaitingReview = catalogReviewVersion(readGarageCatalogCar({ ...row, make, model, year, vin,
                    frameNumber: frameNumber ?? null, nickname: nickname ?? null, currentMileage: currentMileage ?? null, notes: notes ?? null, data }));
            }
        } else {
            delete data.catalogAwaitingReview;
            delete data.catalogProposedModificationId;
            delete data.catalogReviewDraft;
            delete data.catalogReviewPrevious;
        }
        let addition: Prisma.ModeratedCatalogModificationCreateInput | undefined;
        if (input.action === 'save-catalog') {
            const brandSlug = normalizeSlug(input.brandName);
            const modelSlug = normalizeSlug(input.modelName);
            const modificationId = input.existingModificationId ?? input.modification?.id;
            if (!brandSlug || !modelSlug || !modificationId) {
                return adminAccountResponse({ message: 'Укажите марку, модель и модификацию.' }, 422);
            }
            const target = { brandSlug, modelSlug, modificationId };
            const existing = resolveCatalogPreference(target, models ?? []);
            if (existing) {
                const { conflicts, yearConflicts } = checkCarReviewModification(accountCarReviewTicket(car), existing.modification);
                if (conflicts.length || (yearConflicts.length && !input.approveYearMismatch)) {
                    return adminAccountResponse({ message: [...conflicts, ...yearConflicts].join(' ') }, 422);
                }
            } else {
                const { modification } = input;
                if (!modification || modification.id !== modificationId || !modification.attributes.fuel?.trim() || !modification.attributes.bodyClass?.trim()) {
                    return adminAccountResponse({ message: 'Укажите модификацию, тип топлива и тип кузова.' }, 422);
                }
                addition = { id: modificationId, brandSlug, modelSlug, brandName: input.brandName,
                    modelName: input.modelName, years: input.years, name: modification.name, attributes: modification.attributes };
            }
            Object.assign(data, { catalogPreference: target, catalogModeratorApproval: true });
        }
        if (input.action === 'approve') {
            const choice = resolveCatalogPreference(input.preference, models ?? []);
            const matchesDraft = draft && catalogPreferenceKey(draft) === catalogPreferenceKey(input.preference);
            if (!choice || (!matchesDraft && !candidates.options.some(candidate => candidate.modification === choice.modification && candidate.model === choice.model))) {
                return adminAccountResponse({ message: 'Выберите опубликованную модификацию из списка.' }, 422);
            }
            const { conflicts, yearConflicts } = checkCarReviewModification(accountCarReviewTicket(car), choice.modification);
            if (conflicts.length || (yearConflicts.length && !input.approveYearMismatch)) {
                return adminAccountResponse({ message: [...conflicts, ...yearConflicts].join(' ') }, 422);
            }
            Object.assign(data, { catalogPreference: input.preference, catalogModeratorApproval: true });
        }
        const saved = await access.db.$transaction(async tx => {
            const owner = await tx.user.updateMany({ where: { id: row.user.id, garageRevision: row.user.garageRevision },
                data: { garageRevision: { increment: 1 } } });
            if (!owner.count) return false;
            if (addition) await tx.moderatedCatalogModification.create({ data: addition });
            await tx.car.update({ where: { id, userId: row.user.id },
                data: { ...carUpdate, data: data as Prisma.InputJsonObject,
                    catalogReviewRequestedAt: input.action === 'edit-car' ? row.catalogReviewRequestedAt : null } });
            return true;
        });
        return saved ? adminAccountResponse({ ok: true }) : stale();
    } catch {
        return adminAccountResponse({ message: 'Не удалось сохранить решение по заявке.' }, 503);
    }
}
