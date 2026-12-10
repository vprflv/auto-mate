import { z } from 'zod';
import { adminAccountResponse, requireAccountAdministrator } from '@/features/admin/lib/adminAccountAccess';
import { accountCarReviewSelect, describeAccountCarReview } from '@/features/admin/lib/accountCarReviews';
import { getAdminCatalogModels } from '@/features/admin/lib/adminAccountCars';

export const runtime = 'nodejs';
const pageSize = 30;
const pageSchema = z.coerce.number().int().min(1).max(10_000);

export async function GET(request: Request) {
    try {
        const access = await requireAccountAdministrator(request);
        if (access instanceof Response) return access;
        const page = pageSchema.safeParse(new URL(request.url).searchParams.get('page') ?? '1');
        if (!page.success) return adminAccountResponse({ message: 'Некорректная страница очереди.' }, 400);
        const where = { catalogReviewRequestedAt: { not: null } };
        const [total, rows] = await access.db.$transaction([
            access.db.car.count({ where }),
            access.db.car.findMany({ where, select: accountCarReviewSelect,
                orderBy: [{ catalogReviewRequestedAt: 'desc' }, { id: 'desc' }], skip: (page.data - 1) * pageSize, take: pageSize }),
        ]);
        const models = rows.length ? await getAdminCatalogModels() ?? [] : [];
        const items = rows.flatMap(row => row.catalogReviewRequestedAt ? [describeAccountCarReview(row, row.catalogReviewRequestedAt, models)] : []);
        return adminAccountResponse({ items, total, pageSize });
    } catch {
        return adminAccountResponse({ message: 'Не удалось загрузить заявки на автомобили.' }, 503);
    }
}
