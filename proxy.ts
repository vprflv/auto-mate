import { NextResponse, type NextRequest } from 'next/server';
import { getAdministratorAccess } from '@/features/admin/lib/adminAccountAccess';

const headers = { 'Cache-Control': 'private, no-store' };

export async function proxy(request: NextRequest) {
    try {
        const access = await getAdministratorAccess(request.headers);
        if (access.status === 200) return NextResponse.next({ headers });
        if (access.status === 401) {
            return NextResponse.redirect(new URL('/login?next=wrkspacr', request.url), { headers });
        }
        if (access.status === 403) return new NextResponse(null, { status: 404, headers });
        return new NextResponse(access.message, { status: 503, headers });
    } catch {
        return new NextResponse('Админка временно недоступна.', { status: 503, headers });
    }
}

export const config = {
    matcher: '/wrkspacr/:path*',
};
