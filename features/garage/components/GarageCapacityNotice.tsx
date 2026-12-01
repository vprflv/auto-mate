import Link from 'next/link';
import { accountGarageLimitMessage, guestCarLimit, guestGarageLimitMessage } from '@/features/garage/lib/garageLimits';

export function GarageCapacityNotice({ limit, showGarageLink = false }: { limit: number; showGarageLink?: boolean }) {
    const guest = limit === guestCarLimit;
    return <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4 text-sm">
        <h2 className="font-semibold text-[var(--text)]">Гараж заполнен</h2>
        <p className="text-[var(--text-muted)]">{guest ? guestGarageLimitMessage : accountGarageLimitMessage}</p>
        <div className="flex flex-wrap gap-4 font-semibold text-[var(--link)]">
            {guest && <Link href="/login?mode=register" className="hover:underline">Зарегистрироваться</Link>}
            {showGarageLink && <Link href="/garage" className="hover:underline">В гараж</Link>}
        </div>
    </section>;
}
