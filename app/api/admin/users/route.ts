import { z } from 'zod';
import { adminAccountCars, getAdminCatalogModels, summarizeAdminAccountCar } from '@/features/admin/lib/adminAccountCars';
import { adminAccountResponse, requireAccountAdministrator } from '@/features/admin/lib/adminAccountAccess';

export const runtime = 'nodejs';
const pageSize = 50;
const querySchema = z.object({
    search: z.string().trim().max(200).default(''),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
});

export async function GET(request: Request) {
    try {
        const access = await requireAccountAdministrator(request);
        if (access instanceof Response) return access;
        const params = new URL(request.url).searchParams;
        const query = querySchema.safeParse({ search: params.get('search') ?? undefined, page: params.get('page') ?? undefined });
        if (!query.success) return adminAccountResponse({ message: 'Проверьте параметры поиска.' }, 400);
        const { search, page } = query.data;
        const contains = { contains: search, mode: 'insensitive' as const };
        const rows = await access.db.user.findMany({
            where: search ? { OR: [{ name: contains }, { email: contains }, { id: search }] } : undefined,
            select: { id: true, name: true, email: true, createdAt: true, blockedAt: true, cars: adminAccountCars },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            skip: (page - 1) * pageSize,
            take: pageSize + 1,
        });
        const visibleUsers = rows.slice(0, pageSize);
        const models = visibleUsers.some(user => user.cars.length) ? await getAdminCatalogModels() : undefined;
        const users = visibleUsers.map(user => ({
            ...user, cars: user.cars.map(car => summarizeAdminAccountCar(car, models)), carsCount: user.cars.length,
        }));
        return adminAccountResponse({ users, hasNext: rows.length > pageSize });
    } catch {
        return adminAccountResponse({ message: 'Не удалось загрузить пользователей.' }, 503);
    }
}
