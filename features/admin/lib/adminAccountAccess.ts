import { getAuth } from '@/features/auth/lib/authServer';
import { getDatabase } from '@/features/auth/lib/database';

export function adminAccountResponse(body: unknown, status = 200) {
    return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function getAdministratorAccess(headers: Headers) {
    const auth = getAuth();
    const connection = process.env.DATABASE_URL;
    if (!auth || !connection) {
        return { status: 503, message: 'Админка временно недоступна.' } as const;
    }
    const session = await auth.api.getSession({ headers });
    if (!session) return { status: 401, message: 'Войдите, чтобы открыть админку.' } as const;
    const admins = (process.env.AUTO_MATE_ADMIN_USER_IDS ?? '').split(',').map(id => id.trim());
    if (!admins.includes(session.user.id)) {
        return { status: 403, message: 'Для доступа нужны права администратора.' } as const;
    }
    const { id, name, accountNumber } = session.user;
    return { status: 200, actorId: id, profile: { id, name, accountNumber }, db: getDatabase(connection) } as const;
}

export async function requireAccountAdministrator(request: Request) {
    const access = await getAdministratorAccess(request.headers);
    if (access.status !== 200) return adminAccountResponse({ message: access.message }, access.status);
    return access;
}
