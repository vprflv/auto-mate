import { z } from 'zod';
import { adminAccountResponse, requireAccountAdministrator } from '@/features/admin/lib/adminAccountAccess';
import { validateCatalogSnapshot } from '@/features/admin/catalog/lib/parseCatalogSnapshot';
import { syncModificationCatalog } from '@/features/admin/catalog/lib/syncModificationCatalog';
import { acquireCatalogPublication, publishCatalogSnapshot, readCatalogSource } from '@/features/catalog/lib/catalogPublication';
import { getPublishedCatalog } from '@/features/catalog/lib/publishedCatalogServer';
import { readLookupJson } from '@/features/garage/add/lib/readLookupJson';

export const runtime = 'nodejs';

const syncRequest = z.object({ modificationId: z.string().trim().min(1), snapshot: z.object({}).loose() });

export async function POST(request: Request) {
    const access = await requireAccountAdministrator(request);
    if (access instanceof Response) return access;
    const origin = new URL(process.env.BETTER_AUTH_URL ?? request.url).origin;
    if (request.headers.get('origin') !== origin) {
        return adminAccountResponse({ message: 'Запрос из другого источника.' }, 403);
    }

    const input = await readLookupJson(request, 16 * 1024 * 1024);
    if (input.status !== 200) {
        const message = input.status === 413 ? 'Данные редактора превышают 16 МБ.' : 'Не удалось прочитать каталог редактора.';
        return adminAccountResponse({ message }, input.status);
    }

    const body = syncRequest.safeParse(input.body);
    if (!body.success) return adminAccountResponse({ message: 'Укажите выбранную модификацию и её каталог.' }, 400);
    const { modificationId } = body.data;
    let editor: ReturnType<typeof validateCatalogSnapshot>['snapshot'];
    try {
        editor = validateCatalogSnapshot(body.data.snapshot).snapshot;
        if (editor.masterModels.length !== 1 || !editor.masterModels[0].modifications.some(({ id }) => id === modificationId)) {
            return adminAccountResponse({ message: 'Передайте каталог одной модели с выбранной модификацией.' }, 422);
        }
    } catch (error) {
        return adminAccountResponse({ message: error instanceof Error ? error.message : 'Каталог редактора не прошёл проверку.' }, 422);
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

        let updated: ReturnType<typeof syncModificationCatalog>;
        try {
            updated = syncModificationCatalog(current, editor, modificationId);
            updated.snapshot = validateCatalogSnapshot(updated.snapshot).snapshot;
        } catch (error) {
            return adminAccountResponse({ message: error instanceof Error ? error.message : 'Не удалось объединить каталоги.' }, 422);
        }

        request.signal.throwIfAborted();
        await publishCatalogSnapshot(updated.snapshot, updated.snapshot);
        return adminAccountResponse({ counts: { parts: updated.parts } });
    } catch (error) {
        console.error('Ошибка синхронизации общего каталога:', error);
        return adminAccountResponse({ message: 'Не удалось синхронизировать общий каталог. Повторите попытку.' }, 503);
    } finally {
        await unlock?.();
    }
}
