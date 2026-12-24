import type { CatalogPartPayload } from '@/types';
import {
    adminAccountResponse,
    requireAccountAdministrator,
} from '@/features/admin/lib/adminAccountAccess';
import { runPartsImportPreview } from '@/features/admin/catalog/lib/runPartsImportPreview';
import { getCatalogBranches } from '@/features/admin/lib/system-store/catalogBranches';
import {
    applyCatalogPartsClear,
    applyCatalogPartsImport,
} from '@/features/admin/lib/system-store/storage';
import type { SystemState } from '@/features/admin/lib/system-store/types';
import { acquireCatalogPublication, publishCatalogSnapshot, readCatalogSource } from '@/features/catalog/lib/catalogPublication';
import { getSharedCatalog } from '@/features/catalog/lib/sharedCatalogServer';
import { readLookupJson } from '@/features/garage/add/lib/readLookupJson';

export const runtime = 'nodejs';

type ImportReport = {
    valid?: boolean;
    error?: string;
    errors?: { message: string }[];
    target?: { brandSlug: string; modelSlug: string };
    rows?: {
        catalogPartPayload?: CatalogPartPayload;
        oemCrossesToAdd?: string[];
    }[];
};

export async function GET(request: Request) {
    const access = await requireAccountAdministrator(request);
    if (access instanceof Response) return access;
    try {
        const release = await getSharedCatalog();
        const snapshot = release?.base && await readCatalogSource(release.base.directory);
        const hidden = new Set(snapshot?.hiddenCatalogCategories);
        return adminAccountResponse({
            branches: getCatalogBranches(snapshot).filter(branch => !hidden.has(branch.category)),
            labels: snapshot?.catalogCategoryLabels ?? {},
        });
    } catch {
        return adminAccountResponse({ message: 'Не удалось загрузить ветки общего каталога.' }, 503);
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
        return adminAccountResponse({ message: 'Не удалось прочитать JSON запроса.' }, input.status);
    }

    const body = input.body;
    if (!body || typeof body !== 'object') {
        return adminAccountResponse({ message: 'Некорректный запрос.' }, 400);
    }

    let unlock: (() => Promise<void>) | undefined;
    try {
        unlock = await acquireCatalogPublication(request.signal);
        if (!unlock) return adminAccountResponse({ message: 'Дождитесь завершения публикации каталога.' }, 409);
        const release = await getSharedCatalog();
        let clearTarget: { brandSlug: string; modelSlug: string } | undefined;
        if ('action' in body && body.action === 'clear') {
            if (
                !('brandSlug' in body) || typeof body.brandSlug !== 'string' || !body.brandSlug ||
                !('modelSlug' in body) || typeof body.modelSlug !== 'string' || !body.modelSlug
            ) {
                return adminAccountResponse({ message: 'Укажите марку и модель.' }, 400);
            }

            const { brandSlug, modelSlug } = body;
            clearTarget = { brandSlug, modelSlug };
            const publishedModel = release?.base?.models.find(model =>
                model.brandSlug === brandSlug && model.modelSlug === modelSlug && model.verified,
            );
            if (!publishedModel) {
                return adminAccountResponse({ target: clearTarget, scope: 'local' });
            }
        }

        const snapshot = release?.base && await readCatalogSource(release.base.directory);

        if (!snapshot) {
            return adminAccountResponse({
                message: 'У текущей версии каталога отсутствует исходный JSON.',
            }, 409);
        }

        const modelKey = ({ brandSlug, modelSlug }: { brandSlug: string; modelSlug: string }) =>
            JSON.stringify([brandSlug, modelSlug]);

        const models = new Map(snapshot.masterModels.map(model => [modelKey(model), model]));

        for (const published of release?.models ?? []) {
            const key = modelKey(published);
            const source = models.get(key);

            if (!source) {
                models.set(key, published);
                continue;
            }

            const existingIds = new Set(source.modifications.map(({ id }) => id));
            models.set(key, {
                ...source,
                verified: source.verified || published.verified,
                modifications: [
                    ...source.modifications,
                    ...published.modifications.filter(({ id }) => !existingIds.has(id)),
                ],
            });
        }

        const state: SystemState = {
            ...snapshot,
            masterModels: [...models.values()],
            users: [],
            cars: [],
            serviceRecords: [],
            inbox: [],
        };

        if (clearTarget) {
            const { brandSlug, modelSlug } = clearTarget;
            await publishCatalogSnapshot(snapshot, applyCatalogPartsClear(state, brandSlug, modelSlug));
            return adminAccountResponse({ target: clearTarget });
        }

        if (
            !('batch' in body) || !('section' in body) ||
            (body.section !== 'parts' && body.section !== 'fluids')
        ) {
            return adminAccountResponse({ message: 'Укажите партию и раздел каталога.' }, 400);
        }

        const report = await runPartsImportPreview(JSON.stringify({
            catalog: {
                ...snapshot,
                masterModels: state.masterModels,
                catalogBranches: getCatalogBranches(state),
            },
            batch: body.batch,
            section: body.section,
            fluidDecisions: 'fluidDecisions' in body ? body.fluidDecisions : undefined,
        })) as ImportReport;

        if (!report.valid || !report.target || !report.rows?.length) {
            return adminAccountResponse({
                message: report.error ?? report.errors?.[0]?.message ?? 'Партия не прошла проверку.',
            }, 422);
        }

        const rows = report.rows.map(({ catalogPartPayload, oemCrossesToAdd }) => {
            if (!catalogPartPayload) throw new Error('В отчёте нет данных детали.');
            return { catalogPartPayload, oemCrossesToAdd };
        });

        const updated = applyCatalogPartsImport(
            state,
            report.target.brandSlug,
            report.target.modelSlug,
            rows,
        );

        await publishCatalogSnapshot(snapshot, updated);

        return adminAccountResponse({
            count: rows.length,
            target: report.target,
            rows,
        });
    } catch (error) {
        console.error('Ошибка публикации каталога:', error);
        return adminAccountResponse({
            message: 'Сервер не смог опубликовать изменения каталога.',
        }, 503);
    } finally {
        await unlock?.();
    }
}
