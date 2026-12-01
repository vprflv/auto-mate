'use client';

import { useState, type FormEvent } from 'react';
import { ExternalLink } from 'lucide-react';
import { normalizeArticle } from '@/features/admin/lib/system-store/normalizeArticle';
import { searchSupplierOffers, type SupplierOfferQuery } from '../lib/catalog';
import { useSupplierCatalog } from '../lib/storage';

const rubles = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' });
const inputClass = 'min-w-0 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2';

export function SupplierOfferSearch({ part }: { part?: { brand: string; article: string } }) {
    const catalog = useSupplierCatalog();
    const [query, setQuery] = useState<SupplierOfferQuery | null>(part ? { ...part, city: '' } : null);
    const offers = catalog && query ? searchSupplierOffers(catalog, query) : [];
    const partIsMissing = query && (!query.brand.trim() || !normalizeArticle(query.article) || normalizeArticle(query.article) === 'УТОЧНИТЬ');

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setQuery({ brand: part?.brand ?? String(form.get('brand') ?? ''),
            article: part?.article ?? String(form.get('article') ?? ''), city: String(form.get('city') ?? '') });
    }

    if (!catalog) return <p role="alert" className="text-sm text-[var(--danger)]">Не удалось прочитать каталог поставщиков.</p>;
    if (part && partIsMissing) return <p className="text-sm text-[var(--text-muted)]">Для поиска предложений нужны бренд и артикул детали.</p>;

    return <div className="space-y-4">
        <form onSubmit={submit} className="flex flex-wrap items-end gap-3 text-sm">
            {!part && <>
                <label className="grid gap-1">Бренд детали<input name="brand" className={inputClass} required /></label>
                <label className="grid gap-1">Артикул<input name="article" className={inputClass} required /></label>
            </>}
            <label className="grid gap-1">Город<input name="city" className={inputClass} placeholder="Любой город" /></label>
            <button className="rounded-xl bg-[var(--btn-primary)] px-4 py-2 font-semibold text-[var(--btn-primary-text)]">Найти предложения</button>
        </form>
        {query && <div aria-live="polite" className="space-y-2 text-sm">
            {partIsMissing ? <p className="text-[var(--text-muted)]">Укажите бренд и артикул детали.</p>
                : offers.length === 0 ? <p className="text-[var(--text-muted)]">Предложений для выбранной детали пока нет.</p>
                : <ul className="grid gap-2">
                    {offers.map(offer => <li key={offer.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3">
                        <div className="min-w-0 space-y-1">
                            <p className="break-words font-semibold">{offer.supplierName} · {rubles.format(offer.price)}</p>
                            <p className="break-words text-[var(--text-muted)]">{offer.brand} · {offer.article} · {offer.inStock ? 'В наличии' : 'Под заказ'}</p>
                            <p className="break-words text-[var(--text-muted)]">
                                {[offer.city && `Самовывоз · ${offer.city}`, offer.shipsNationwide && 'Доставка по России'].filter(Boolean).join(' / ')}
                            </p>
                        </div>
                        <a href={offer.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-[var(--link)] hover:underline">
                            К поставщику <ExternalLink className="h-4 w-4" aria-hidden />
                        </a>
                    </li>)}
                </ul>}
        </div>}
    </div>;
}
