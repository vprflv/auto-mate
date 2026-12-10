import { z } from 'zod';
import { adminAccountResponse, requireAccountAdministrator } from '@/features/admin/lib/adminAccountAccess';
import { getSharedCatalog } from '@/features/catalog/lib/sharedCatalogServer';
import { Prisma } from '@/generated/prisma/client';

export const runtime = 'nodejs';
const slug = z.string().min(1).max(128);
const modelQuery = z.object({ brand: slug, model: slug });

export async function GET(request: Request) {
    try {
        const access = await requireAccountAdministrator(request);
        if (access instanceof Response) return access;
        const { db } = access;
        const url = new URL(request.url);
        const query = modelQuery.safeParse({ brand: url.searchParams.get('brand'), model: url.searchParams.get('model') });
        if (!query.success) return adminAccountResponse({ message: 'Укажите марку и модель.' }, 400);

        const { brand, model } = query.data;
        const catalog = await getSharedCatalog();
        if (!catalog) return adminAccountResponse({ message: 'Сначала опубликуйте каталог.' }, 404);
        const modelEntry = catalog.models.find(item => item.verified && item.brandSlug === brand && item.modelSlug === model);
        const modificationIds = modelEntry?.modifications.map(item => item.id) ?? [];
        if (!modificationIds.length) return adminAccountResponse({ message: 'Статистика появится после публикации модификаций.' }, 404);

        const rows = await db.$queryRaw<{ modificationId: string | null; count: number }[]>`
            WITH garage_choices AS (
                SELECT
                    "userId",
                    CASE WHEN data->'catalogPreference'->>'modificationId' IS NOT NULL
                        THEN data->'catalogPreference'->>'brandSlug' ELSE data->>'catalogBrandSlug' END AS brand,
                    CASE WHEN data->'catalogPreference'->>'modificationId' IS NOT NULL
                        THEN data->'catalogPreference'->>'modelSlug' ELSE data->>'catalogModelSlug' END AS model,
                    COALESCE(data->'catalogPreference'->>'modificationId', data->>'catalogModificationId') AS modification_id
                FROM cars
                WHERE (data->>'catalogBrandSlug' = ${brand} AND data->>'catalogModelSlug' = ${model})
                    OR (data->'catalogPreference'->>'brandSlug' = ${brand} AND data->'catalogPreference'->>'modelSlug' = ${model})
            )
            SELECT modification_id AS "modificationId", COUNT(DISTINCT "userId")::int AS count
            FROM garage_choices
            WHERE brand = ${brand} AND model = ${model} AND modification_id IN (${Prisma.join(modificationIds)})
            GROUP BY GROUPING SETS ((modification_id), ())
        `;
        const counts = new Map(rows.map(row => [row.modificationId, row.count]));
        return adminAccountResponse({
            total: counts.get(null) ?? 0,
            modifications: modificationIds.map(id => ({ id, count: counts.get(id) ?? 0 })),
        });
    } catch {
        return adminAccountResponse({ message: 'Не удалось загрузить статистику гаражей.' }, 503);
    }
}
