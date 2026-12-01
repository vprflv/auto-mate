import Link from 'next/link';
import { ShoppingCart } from 'lucide-react';
import { purchaseSearchEnabled } from '../lib/purchaseAvailability';

type Props = { carId: string; name: string; brand?: string; article?: string; compact?: boolean };

export function BuyPartAction({ carId, name, brand, article, compact }: Props) {
    if (purchaseSearchEnabled && article) {
        return <Link href={{ pathname: `/garage/${carId}/buy`, query: { name, brand, article } }}
            aria-label={compact ? `Где купить ${article}` : undefined}
            className="inline-flex items-center justify-center rounded-xl bg-[var(--bg)] px-2.5 py-2 text-xs text-[var(--link)] hover:underline">
            {compact ? <ShoppingCart className="h-5 w-5" aria-hidden /> : 'Где купить'}
        </Link>;
    }

    return <button type="button" disabled title="Где купить · В разработке"
        aria-label={compact ? `Где купить ${article ?? ''} · В разработке` : undefined}
        className={`inline-flex cursor-not-allowed items-center justify-center rounded-xl border border-[var(--border)] text-[var(--text-muted)] ${compact ? 'shrink-0 p-2' : 'flex-col gap-0.5 px-2 py-1.5 text-xs'}`}>
        {compact ? <ShoppingCart className="h-5 w-5" aria-hidden /> : <>
            <span>Где купить</span>
            <span className="text-[10px]">В разработке</span>
        </>}
    </button>;
}
