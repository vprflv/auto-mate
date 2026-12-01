'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from './AuthProvider';
import { guestModeDescription } from '../lib/guestModeCopy';

export function GuestModeNotice() {
    const pathname = usePathname();
    const { user, loading } = useAuth();
    const isGarageEntry = pathname === '/' || pathname === '/garage' || pathname.startsWith('/garage/');
    if (loading || user || !isGarageEntry) return null;

    return <aside aria-label="Гостевой режим" className="relative z-10 mx-auto max-w-5xl px-6 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#39ff14]/40 bg-[#161616] px-4 py-3 text-sm text-[#39ff14]">
            <div className="min-w-0 flex-1 basis-64 space-y-1">
                <p className="font-bold">Вы в гостевом режиме</p>
                <p className="font-medium leading-relaxed">{guestModeDescription}</p>
            </div>
            <Link href="/login?mode=register"
                className="shrink-0 rounded-xl bg-[#39ff14] px-4 py-2 font-semibold text-[#111111] transition-colors hover:bg-[#57ff3a]">
                Зарегистрироваться
            </Link>
        </div>
    </aside>;
}
