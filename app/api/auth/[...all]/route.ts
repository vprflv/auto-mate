import { getAuth } from '@/features/auth/lib/authServer';

export const runtime = 'nodejs';

function handleAuth(request: Request) {
    const auth = getAuth();
    if (!auth) {
        return Response.json({ code: 'AUTH_UNAVAILABLE', message: 'Сервис входа пока недоступен.' }, { status: 503 });
    }
    return auth.handler(request);
}

export { handleAuth as GET, handleAuth as POST };
