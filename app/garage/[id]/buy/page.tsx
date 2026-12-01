import Link from 'next/link';
import { SupplierOfferSearch } from '@/features/price/components/SupplierOfferSearch';
import { purchaseSearchEnabled } from '@/features/price/lib/purchaseAvailability';

type Props = {
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function BuyPage({ params, searchParams }: Props) {
    const { id } = await params;
    const query = await searchParams;
    const value = (key: string) => {
        const entry = query[key];
        return typeof entry === 'string' ? entry.trim() : '';
    };
    const article = value('article') || value('analog') || value('oem');
    const brand = value('brand');
    const name = value('name');

    return <main className="mx-auto max-w-3xl space-y-4 px-4 py-6 text-[var(--text)]">
        <Link href={`/garage/${id}/catalog`} className="text-sm font-medium text-[var(--link)] hover:underline">← В каталог</Link>
        <h1 className="text-2xl font-semibold">Где купить</h1>
        {purchaseSearchEnabled ? <>
            {(name || article) && <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
                {name && <p className="break-words font-semibold">{name}</p>}
                <p className="break-words text-sm text-[var(--text-muted)]">{[brand, article].filter(Boolean).join(' · ')}</p>
            </div>}
            <SupplierOfferSearch key={JSON.stringify([brand, article])} part={{ brand, article }} />
        </> : <p className="text-sm text-[var(--text-muted)]">В разработке</p>}
    </main>;
}
