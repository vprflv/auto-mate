import { z } from 'zod';
import { adminAccountCars, getAdminCatalogModels, summarizeAdminAccountCar } from '@/features/admin/lib/adminAccountCars';
import { adminAccountResponse, requireAccountAdministrator } from '@/features/admin/lib/adminAccountAccess';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };
const change = z.discriminatedUnion('action', [
    z.object({ action: z.literal('rename'), name: z.string().trim().min(1).max(100) }),
    z.object({ action: z.literal('revoke-sessions') }),
    z.object({ action: z.literal('block') }),
    z.object({ action: z.literal('unblock') }),
]);
const notFound = () => adminAccountResponse({ message: 'Пользователь не найден.' }, 404);

export async function GET(request: Request, { params }: Context) {
    try {
        const access = await requireAccountAdministrator(request);
        if (access instanceof Response) return access;
        const { id } = await params;
        const user = await access.db.user.findUnique({
            where: { id },
            select: {
                id: true, accountNumber: true, name: true, createdAt: true, blockedAt: true,
                cars: adminAccountCars,
                _count: { select: { sessions: { where: { expiresAt: { gt: new Date() } } } } },
            },
        });
        if (!user) return notFound();
        const { _count, ...profile } = user;
        const models = profile.cars.length ? await getAdminCatalogModels() : undefined;
        return adminAccountResponse({ ...profile, cars: profile.cars.map(car => summarizeAdminAccountCar(car, models)),
            activeSessions: _count.sessions, isCurrentAccount: access.actorId === id });
    } catch {
        return adminAccountResponse({ message: 'Не удалось открыть карточку пользователя.' }, 503);
    }
}

export async function PATCH(request: Request, { params }: Context) {
    try {
        const access = await requireAccountAdministrator(request);
        if (access instanceof Response) return access;
        const origin = request.headers.get('origin');
        if (origin !== new URL(process.env.BETTER_AUTH_URL ?? request.url).origin) {
            return adminAccountResponse({ message: 'Запрос из другого источника.' }, 403);
        }
        if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
            return adminAccountResponse({ message: 'Ожидается запрос в формате JSON.' }, 415);
        }
        const parsed = change.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return adminAccountResponse({ message: 'Проверьте данные действия.' }, 400);
        const { id } = await params;
        if (parsed.data.action === 'rename') {
            const updated = await access.db.user.updateMany({ where: { id }, data: { name: parsed.data.name } });
            return updated.count ? adminAccountResponse({ ok: true }) : notFound();
        }
        if (parsed.data.action === 'block') {
            if (access.actorId === id) return adminAccountResponse({ message: 'Свой аккаунт заблокировать нельзя.' }, 409);
            const found = await access.db.$transaction(async tx => {
                const updated = await tx.user.updateMany({ where: { id, blockedAt: null }, data: { blockedAt: new Date() } });
                if (!updated.count) return Boolean(await tx.user.findUnique({ where: { id }, select: { id: true } }));
                await tx.session.deleteMany({ where: { userId: id } });
                return true;
            });
            return found ? adminAccountResponse({ ok: true }) : notFound();
        }
        if (parsed.data.action === 'unblock') {
            const updated = await access.db.user.updateMany({ where: { id }, data: { blockedAt: null } });
            return updated.count ? adminAccountResponse({ ok: true }) : notFound();
        }
        if (access.actorId === id) return adminAccountResponse({ message: 'Выйдите из своего аккаунта через меню профиля.' }, 409);
        const user = await access.db.user.findUnique({ where: { id }, select: { id: true } });
        if (!user) return notFound();
        await access.db.session.deleteMany({ where: { userId: id } });
        return adminAccountResponse({ ok: true });
    } catch {
        return adminAccountResponse({ message: 'Не удалось применить действие.' }, 503);
    }
}
