'use client';

import { useState, type FormEvent } from 'react';
import { ZodError } from 'zod';
import { ConfirmDeleteDialog } from '@/components/ui/ConfirmDeleteDialog';
import { SupplierOfferSearch } from '@/features/price/components/SupplierOfferSearch';
import { saveSupplier, saveSupplierOffer, type Supplier, type SupplierOffer } from '@/features/price/lib/catalog';
import { updateSupplierCatalog, useSupplierCatalog } from '@/features/price/lib/storage';

const inputClass = 'w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2';
const panelClass = 'min-w-0 space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4';
const actionClass = 'rounded-xl bg-[var(--btn-primary)] px-4 py-2 font-semibold text-[var(--btn-primary-text)]';
const editClass = 'text-sm font-medium text-[var(--link)] hover:underline';
const field = (form: FormData, name: string) => String(form.get(name) ?? '');
const rubles = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' });

function message(error: unknown) {
    if (error instanceof ZodError) return error.issues[0]?.message ?? 'Проверьте введённые данные.';
    return error instanceof Error ? error.message : 'Не удалось сохранить изменения.';
}

export default function SuppliersPage() {
    const catalog = useSupplierCatalog();
    const [supplierEdit, setSupplierEdit] = useState<Supplier | null>(null);
    const [offerEdit, setOfferEdit] = useState<SupplierOffer | null>(null);
    const [supplierError, setSupplierError] = useState('');
    const [offerError, setOfferError] = useState('');

    function submitSupplier(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        try {
            const supplier = { id: supplierEdit?.id ?? crypto.randomUUID(), name: field(form, 'name'), active: form.has('active') };
            updateSupplierCatalog(current => saveSupplier(current, supplier));
            event.currentTarget.reset();
            setSupplierEdit(null);
            setSupplierError('');
        } catch (error) {
            setSupplierError(message(error));
        }
    }

    function submitOffer(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        try {
            const offer = { id: offerEdit?.id ?? crypto.randomUUID(), supplierId: field(form, 'supplierId'),
                brand: field(form, 'brand'), article: field(form, 'article'), price: Number(field(form, 'price')),
                url: field(form, 'url'), city: field(form, 'city'),
                inStock: form.has('inStock'), shipsNationwide: form.has('shipsNationwide') };
            updateSupplierCatalog(current => saveSupplierOffer(current, offer));
            event.currentTarget.reset();
            setOfferEdit(null);
            setOfferError('');
        } catch (error) {
            setOfferError(message(error));
        }
    }

    function removeOffer(id: string) {
        try {
            updateSupplierCatalog(current => ({ ...current, offers: current.offers.filter(offer => offer.id !== id) }));
            if (offerEdit?.id === id) setOfferEdit(null);
            setOfferError('');
            return true;
        } catch (error) {
            setOfferError(message(error));
            return false;
        }
    }

    return <div className="space-y-5">
        <header>
            <h2 className="text-2xl font-bold">Поставщики</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">Предложения и настройки пока хранятся в этом браузере.</p>
        </header>
        {!catalog ? <p role="alert" className="text-sm text-[var(--danger)]">Не удалось прочитать каталог поставщиков.</p> : <>
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                <section className={panelClass}>
                    <h3 className="font-semibold">{supplierEdit ? 'Редактировать поставщика' : 'Добавить поставщика'}</h3>
                    <form key={supplierEdit?.id ?? 'new'} onSubmit={submitSupplier} className="space-y-3 text-sm">
                        <label className="grid gap-1">Название<input name="name" defaultValue={supplierEdit?.name} className={inputClass} required /></label>
                        <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={supplierEdit?.active ?? true} /> Активен</label>
                        {supplierError && <p role="alert" className="text-[var(--danger)]">{supplierError}</p>}
                        <div className="flex flex-wrap items-center gap-3">
                            <button className={actionClass}>{supplierEdit ? 'Сохранить поставщика' : 'Добавить поставщика'}</button>
                            {supplierEdit && <button type="button" className={editClass} onClick={() => { setSupplierEdit(null); setSupplierError(''); }}>Отмена</button>}
                        </div>
                    </form>
                    {catalog.suppliers.length > 0 && <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                        {catalog.suppliers.map(supplier => <li key={supplier.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                            <span className="min-w-0 break-words">{supplier.name} · {supplier.active ? 'Активен' : 'Отключён'}</span>
                            <button type="button" className={editClass} onClick={() => { setSupplierEdit(supplier); setSupplierError(''); }}>Изменить</button>
                        </li>)}
                    </ul>}
                </section>
                <section className={panelClass}>
                    <h3 className="font-semibold">{offerEdit ? 'Редактировать предложение' : 'Добавить предложение'}</h3>
                    {catalog.suppliers.length === 0 ? <p className="text-sm text-[var(--text-muted)]">Сначала добавьте поставщика.</p> :
                        <form key={offerEdit?.id ?? 'new'} onSubmit={submitOffer} className="space-y-3 text-sm">
                            <div className="grid gap-3 sm:grid-cols-2">
                                <label className="grid gap-1">Поставщик
                                    <select name="supplierId" defaultValue={offerEdit?.supplierId ?? ''} className={inputClass} required>
                                        <option value="" disabled>Выберите поставщика</option>
                                        {catalog.suppliers.map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
                                    </select>
                                </label>
                                <label className="grid gap-1">Бренд детали<input name="brand" className={inputClass} defaultValue={offerEdit?.brand} required /></label>
                                <label className="grid gap-1">Артикул<input name="article" className={inputClass} defaultValue={offerEdit?.article} required /></label>
                                <label className="grid gap-1">Цена, ₽<input name="price" type="number" min="0.01" step="0.01" className={inputClass} defaultValue={offerEdit?.price} required /></label>
                                <label className="grid gap-1 sm:col-span-2">Прямая ссылка на товар<input name="url" type="url" className={inputClass} defaultValue={offerEdit?.url} required /></label>
                                <label className="grid gap-1">Город самовывоза<input name="city" className={inputClass} defaultValue={offerEdit?.city} /></label>
                            </div>
                            <div className="flex flex-wrap gap-4">
                                <label className="flex items-center gap-2"><input type="checkbox" name="inStock" defaultChecked={offerEdit?.inStock ?? true} /> В наличии</label>
                                <label className="flex items-center gap-2"><input type="checkbox" name="shipsNationwide" defaultChecked={offerEdit?.shipsNationwide} /> Доставка по России</label>
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                                <button className={actionClass}>{offerEdit ? 'Сохранить предложение' : 'Добавить предложение'}</button>
                                {offerEdit && <button type="button" className={editClass} onClick={() => { setOfferEdit(null); setOfferError(''); }}>Отмена</button>}
                            </div>
                        </form>}
                    {offerError && <p role="alert" className="text-sm text-[var(--danger)]">{offerError}</p>}
                    {catalog.offers.length > 0 && <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                        {catalog.offers.map(offer => <li key={offer.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                            <div className="min-w-0 break-words">
                                <p className="font-semibold">{offer.brand} · {offer.article} · {rubles.format(offer.price)}</p>
                                <p className="text-[var(--text-muted)]">{catalog.suppliers.find(supplier => supplier.id === offer.supplierId)?.name} · {offer.city || 'Доставка по России'}</p>
                            </div>
                            <div className="flex gap-3">
                                <button type="button" className={editClass} onClick={() => { setOfferEdit(offer); setOfferError(''); }}>Изменить</button>
                                <ConfirmDeleteDialog title="Удалить предложение?" description={`${offer.brand} · ${offer.article}`} onConfirm={() => removeOffer(offer.id)}>
                                    <button type="button" className="text-[var(--danger)] hover:underline">Удалить</button>
                                </ConfirmDeleteDialog>
                            </div>
                        </li>)}
                    </ul>}
                </section>
            </div>
            <section className={panelClass}>
                <h3 className="font-semibold">Предпросмотр «Где купить»</h3>
                <SupplierOfferSearch />
            </section>
        </>}
    </div>;
}
