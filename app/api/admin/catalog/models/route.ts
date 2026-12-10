import { isDeepStrictEqual } from 'node:util';
import { acquireCatalogPublication, publishCatalogSnapshot, readCatalogSource } from '@/features/catalog/lib/catalogPublication';
import { getPublishedCatalog } from '@/features/catalog/lib/publishedCatalogServer';
import { readLookupJson } from '@/features/garage/add/lib/readLookupJson';
import { parseCatalogSnapshot } from '@/features/admin/catalog/lib/parseCatalogSnapshot';
import type { StoredMasterModel } from '@/features/admin/lib/system-store/types';
import { adminAccountResponse, requireAccountAdministrator } from '@/features/admin/lib/adminAccountAccess';
import { getAdminCatalogPage, getSavedCatalogModel } from '@/features/admin/catalog/lib/adminCatalogModels';

export const runtime = 'nodejs';

export async function GET(request: Request) {
    const access = await requireAccountAdministrator(request);
    if (access instanceof Response) return access;
    const params = new URL(request.url).searchParams;
    try {
        if (params.has('brand') || params.has('model')) {
            const brand = params.get('brand');
            const model = params.get('model');
            if (!brand || !model || brand.length > 200 || model.length > 200) {
                return adminAccountResponse({ message: 'Укажите марку и модель.' }, 400);
            }
            const result = await getSavedCatalogModel(brand, model);
            return result ? adminAccountResponse(result) : adminAccountResponse({ message: 'Модель не найдена.' }, 404);
        }

        const query = params.get('q')?.trim() ?? '';
        const letter = params.get('letter')?.toLocaleUpperCase('ru') ?? 'ALL';
        const page = Number(params.get('page') ?? '1');
        if (query.length > 120 || (letter !== 'ALL' && Array.from(letter).length !== 1) || !Number.isSafeInteger(page) || page < 1) {
            return adminAccountResponse({ message: 'Некорректные параметры каталога.' }, 400);
        }
        return adminAccountResponse(await getAdminCatalogPage(query, letter === 'ALL' ? 'all' : letter, page));
    } catch (error) {
        console.error('Ошибка чтения списка моделей:', error);
        return adminAccountResponse({ message: 'Список моделей временно недоступен.' }, 503);
    }
}

export async function POST(request: Request) {
    const access = await requireAccountAdministrator(request);
    if (access instanceof Response) return access;
    const origin = new URL(process.env.BETTER_AUTH_URL ?? request.url).origin;
    if (request.headers.get('origin') !== origin) {
        return adminAccountResponse({ message: 'Запрос из другого источника.' }, 403);
    }

    const input = await readLookupJson(request, 5 * 1024 * 1024);
    if (input.status !== 200) {
        return adminAccountResponse({ message: 'Не удалось прочитать данные модели.' }, input.status);
    }

    let incoming: StoredMasterModel;
    try {
        const { snapshot } = parseCatalogSnapshot(JSON.stringify(input.body));
        if (snapshot.masterModels.length !== 1 || !snapshot.masterModels[0].verified || snapshot.catalogNodes.length) {
            return adminAccountResponse({ message: 'Передайте одну эталонную модель с её модификациями.' }, 422);
        }
        [incoming] = snapshot.masterModels;
    } catch (error) {
        return adminAccountResponse({ message: error instanceof Error ? error.message : 'Некорректные данные модели.' }, 422);
    }

    let unlock: (() => Promise<void>) | undefined;
    try {
        unlock = await acquireCatalogPublication(request.signal);
        if (!unlock) return adminAccountResponse({ message: 'Дождитесь завершения публикации каталога.' }, 409);

        const release = await getPublishedCatalog();
        const current = release && await readCatalogSource(release.directory);
        if (release && !current) {
            return adminAccountResponse({ message: 'У текущей версии каталога отсутствует исходный JSON.' }, 409);
        }
        const snapshot = current ?? { schemaVersion: 1 as const, exportedAt: new Date().toISOString(), masterModels: [], catalogNodes: [] };
        const masterModels = [...snapshot.masterModels];
        const index = masterModels.findIndex(model => model.brandSlug === incoming.brandSlug && model.modelSlug === incoming.modelSlug);
        const existing = masterModels[index];
        if (existing) {
            const modifications = new Map(existing.modifications.map(modification => [modification.id, modification]));
            for (const modification of incoming.modifications) modifications.set(modification.id, modification);
            const updated = { ...existing, ...incoming, modifications: [...modifications.values()] };
            if (isDeepStrictEqual(existing, updated)) return adminAccountResponse({ saved: true });
            masterModels[index] = updated;
        } else {
            masterModels.push(incoming);
        }

        request.signal.throwIfAborted();
        await publishCatalogSnapshot(snapshot, { ...snapshot, masterModels });
        return adminAccountResponse({ saved: true });
    } catch (error) {
        console.error('Ошибка сохранения модели в рабочем каталоге:', error);
        return adminAccountResponse({ message: 'Не удалось сохранить модель в рабочем каталоге. Повторите сохранение.' }, 503);
    } finally {
        await unlock?.();
    }
}
