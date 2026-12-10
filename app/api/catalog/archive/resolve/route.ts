import { z } from 'zod';
import { getAuth } from '@/features/auth/lib/authServer';
import { archiveCatalogMatch, getArchiveLookupModels } from '@/features/catalog/lib/catalogArchiveLookup';
import { publishedCatalogKey } from '@/features/catalog/lib/publishedCatalogTypes';
import { getSharedCatalog } from '@/features/catalog/lib/sharedCatalogServer';
import { findCatalogFrameMatches } from '@/features/garage/add/lib/catalogFrameRules';
import { findCatalogVinMatches } from '@/features/garage/add/lib/catalogVinRules';
import { lookupLimitMessage } from '@/features/garage/add/lib/lookupPolicy';
import { consumeVinQuota } from '@/features/garage/add/lib/vinQuota';
import { readLookupJson } from '@/features/garage/add/lib/readLookupJson';
import { isValidVin } from '@/features/garage/add/lib/config/vin';
import type { StoredMasterModel } from '@/features/admin/lib/system-store/types';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'private, no-store' };

const inputSchema = z.object({
    identifier: z.string().trim().min(1).max(100),
    target: z.object({ brandSlug: z.string().min(1), modelSlug: z.string().min(1), modificationId: z.string().min(1) }),
    confirmed: z.boolean(),
});

function failure(message: string, status: number) {
    return Response.json({ message }, { status, headers });
}

export async function POST(request: Request) {
    const origin = new URL(process.env.BETTER_AUTH_URL ?? request.url).origin;
    if (request.headers.get('origin') !== origin) return failure('Запрос из другого источника.', 403);
    const body = await readLookupJson(request, 2 * 1024);
    if (body.status !== 200) return failure('Некорректный запрос.', body.status);
    const parsed = inputSchema.safeParse(body.body);
    if (!parsed.success) return failure('Некорректный запрос.', 400);

    try {
        const session = await getAuth()?.api.getSession({ headers: request.headers });
        if (!session) return failure('Войдите в аккаунт, чтобы добавить модификацию из архива.', 401);
        const retryAfter = await consumeVinQuota(request);
        if (retryAfter !== null) return Response.json({ message: lookupLimitMessage }, {
            status: 429, headers: { ...headers, 'Retry-After': String(retryAfter) },
        });

        const { target, identifier, confirmed } = parsed.data;
        const key = publishedCatalogKey(target);
        const decode = (models: StoredMasterModel[]) => (isValidVin(identifier)
            ? findCatalogVinMatches(identifier, models)
            : findCatalogFrameMatches(identifier, models)).map(archiveCatalogMatch);

        const working = await getSharedCatalog();
        const workingMatches = decode(working?.models ?? []);
        if (workingMatches.length) {
            const match = workingMatches.find(candidate => publishedCatalogKey(candidate) === key);
            if (!match || (!confirmed && (workingMatches.length !== 1 || match.requiresConfirmation))) {
                return failure('Вариант изменился. Выполните поиск ещё раз и проверьте модификацию.', 409);
            }
            return Response.json({ match }, { headers });
        }

        const archivedMatches = decode(await getArchiveLookupModels(working?.models ?? []));
        const match = archivedMatches.find(candidate => publishedCatalogKey(candidate) === key);
        if (!match || (!confirmed && (archivedMatches.length !== 1 || match.requiresConfirmation))) {
            return failure('Вариант изменился. Выполните поиск ещё раз и проверьте модификацию.', 409);
        }
        return Response.json({ match }, { headers });
    } catch (error) {
        console.error('Ошибка выбора модификации из архива:', error);
        return failure('Не удалось выбрать модификацию из архива. Повторите попытку.', 503);
    }
}
