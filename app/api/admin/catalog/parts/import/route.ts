import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { CatalogBranch, CatalogPartPayload } from '@/types';
import {
    adminAccountResponse,
    requireAccountAdministrator,
} from '@/features/admin/lib/adminAccountAccess';
import { runPartsImportPreview } from '@/features/admin/catalog/lib/runPartsImportPreview';
import { bindPartsImportScope, checkPartsImportBranch, partsImportBranchSchema, partsImportScopeSchema } from '@/features/admin/catalog/lib/scopedPartsImport';
import { belongsToCatalogModel, getCatalogBranches } from '@/features/admin/lib/system-store/catalogBranches';
import { getCatalogSectionContents, withoutCatalogSection } from '@/features/admin/lib/system-store/actions/deleteCatalogSection';
import {
    applyCatalogPartsClear,
    applyCatalogPartsImport,
} from '@/features/admin/lib/system-store/storage';
import type { SystemState } from '@/features/admin/lib/system-store/types';
import { acquireCatalogPublication, publishCatalogSnapshot, readCatalogSource } from '@/features/catalog/lib/catalogPublication';
import { getPublishedCatalog } from '@/features/catalog/lib/publishedCatalogServer';
import { getSharedCatalog } from '@/features/catalog/lib/sharedCatalogServer';
import { readLookupJson } from '@/features/garage/add/lib/readLookupJson';

export const runtime = 'nodejs';

const branchActionSchema = z.object({
    action: z.enum(['branch-preview', 'branch-delete']),
    target: z.object({
        brandSlug: z.string().trim().min(1),
        modelSlug: z.string().trim().min(1),
        category: z.string().trim().min(1),
        path: z.array(z.string().trim().min(1)),
    }),
    revision: z.string().nullable().optional(),
});

type ImportReport = {
    valid?: boolean;
    error?: string;
    errors?: { message: string }[];
    target?: { brandSlug: string; modelSlug: string };
    rows?: {
        row: number;
        part: Pick<CatalogPartPayload['part'], 'brand' | 'article' | 'name'>;
        placements: { branch: CatalogBranch; action: 'create' | 'existing'; applicabilityToAdd?: string[] }[];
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

    const branchAction = 'action' in body && (body.action === 'branch-preview' || body.action === 'branch-delete')
        ? branchActionSchema.safeParse(body) : undefined;
    if (branchAction && !branchAction.success) {
        return adminAccountResponse({ message: 'Укажите модель и полный путь удаляемой ветки.' }, 400);
    }

    let batch = 'batch' in body ? body.batch : undefined;
    if ('scope' in body) {
        const scope = partsImportScopeSchema.safeParse(body.scope);
        if (!scope.success) return adminAccountResponse({ message: 'Укажите открытую модификацию каталога.' }, 400);
        try {
            const branch = 'branch' in body ? partsImportBranchSchema.parse(body.branch) : undefined;
            batch = bindPartsImportScope(batch, scope.data, branch);
            if (branch) checkPartsImportBranch(batch, branch);
        } catch (error) {
            return adminAccountResponse({ message: error instanceof Error ? error.message : 'Некорректная партия.' }, 422);
        }
    }

    let unlock: (() => Promise<void>) | undefined;
    try {
        unlock = await acquireCatalogPublication(request.signal);
        if (!unlock) return adminAccountResponse({ message: 'Дождитесь завершения публикации каталога.' }, 409);
        if (branchAction?.success) {
            const { action, target, revision } = branchAction.data;
            const base = await getPublishedCatalog();
            const publishedModel = base?.models.some(model => model.verified && belongsToCatalogModel(model, target));
            const snapshot = publishedModel && base ? await readCatalogSource(base.directory) : undefined;
            if (publishedModel && !snapshot) {
                return adminAccountResponse({ message: 'У текущей версии каталога отсутствует исходный JSON.' }, 409);
            }

            const { nodes, branchCount, itemCount, hasFillCapacities, revision: contents } = getCatalogSectionContents(snapshot ?? null, target);
            const currentRevision = branchCount ? createHash('sha256').update(contents).digest('hex') : null;
            if (action === 'branch-preview') {
                return adminAccountResponse({ branchCount, itemCount, hasFillCapacities, revision: currentRevision });
            }
            if (!snapshot || !branchCount) return adminAccountResponse({ target, scope: 'local' });
            if (revision !== currentRevision) {
                return adminAccountResponse({ message: 'Содержимое ветки в общем каталоге изменилось. Проверьте его и подтвердите удаление снова.' }, 409);
            }

            await publishCatalogSnapshot(snapshot, { ...snapshot, catalogNodes: withoutCatalogSection(snapshot, nodes) });
            return adminAccountResponse({ target, scope: 'published' });
        }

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
            batch,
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
        const alreadyPresent = report.rows.flatMap(({ row, part, placements }) => {
            const branches = placements
                .filter(placement => placement.action === 'existing' && placement.applicabilityToAdd?.length === 0)
                .map(placement => placement.branch);
            return branches.length ? [{ row, brand: part.brand, article: part.article, name: part.name, branches }] : [];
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
            alreadyPresent,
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
