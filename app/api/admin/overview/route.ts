import { adminAccountResponse, requireAccountAdministrator } from '@/features/admin/lib/adminAccountAccess';

export const runtime = 'nodejs';

export async function GET(request: Request) {
    try {
        const access = await requireAccountAdministrator(request);
        if (access instanceof Response) return access;
        const { db } = access;
        const [usersCount, carsCount, users, cars] = await db.$transaction([
            db.user.count(),
            db.car.count(),
            db.user.findMany({ take: 5, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                select: { id: true, name: true, createdAt: true } }),
            db.car.findMany({ take: 5, orderBy: [{ addedAt: 'desc' }, { id: 'desc' }],
                select: { id: true, make: true, model: true, year: true, addedAt: true } }),
        ], { isolationLevel: 'RepeatableRead' });
        return adminAccountResponse({ usersCount, carsCount, users, cars });
    } catch {
        return adminAccountResponse({ message: 'Не удалось загрузить показатели обзора.' }, 503);
    }
}
