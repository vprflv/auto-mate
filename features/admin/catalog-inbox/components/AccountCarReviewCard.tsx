'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { AccountCarReview, AccountCarReviewDecision } from '@/features/admin/lib/accountCarReviewTypes';
import { accountCarReviewFieldKeys, accountCarReviewFields } from '@/features/admin/lib/accountCarReviewFields';
import { syncModeratedCatalogModel, type ApproveCarModelPayload } from '@/features/admin/lib/system-store/actions/catalog';
import { catalogPreferenceKey } from '@/features/catalog/lib/catalogVehicleSelection';
import { formatFacelift } from '@/features/catalog/lib/facelift';
import { accountCarReviewQuery } from '../hooks/useAccountCarReviews';
import { CarModerationModal } from './CarModerationModal';

const primary = 'rounded-xl bg-[var(--btn-primary)] px-3 py-2 text-sm font-medium text-[var(--btn-primary-text)] disabled:opacity-50';
const input = 'min-w-0 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2 text-sm';
const showValue = (field: string, value: string) => value ? field === 'facelift' ? formatFacelift(value) : value : '—';

export function AccountCarReviewCard({ item }: { item: AccountCarReview }) {
    const queryClient = useQueryClient();
    const [optionKey, setOptionKey] = useState<string>();
    const [approveYearMismatch, setApproveYearMismatch] = useState(false);
    const [catalogFormOpen, setCatalogFormOpen] = useState(false);
    const [carEdit, setCarEdit] = useState<Pick<AccountCarReview, 'fields' | 'version'> | null>(null);
    const option = optionKey === undefined
        ? item.options.find(option => option.preference.modificationId === item.proposedModificationId)
        : item.options.find(option => catalogPreferenceKey(option.preference) === optionKey);
    const change = useMutation({
        mutationFn: async (decision: AccountCarReviewDecision) => {
            const response = await fetch('/api/admin/catalog/car-reviews/' + encodeURIComponent(item.id), {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(decision),
            });
            if (!response.ok) {
                const data = await response.json().catch(() => null);
                throw new Error(data?.message ?? 'Не удалось сохранить решение.');
            }
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey: accountCarReviewQuery }),
    });

    async function saveCatalog(_id: string, payload?: ApproveCarModelPayload) {
        if (!payload) return;
        await change.mutateAsync({ ...payload, action: 'save-catalog', version: item.version });
        setCatalogFormOpen(false);
        try {
            if (payload.modification) syncModeratedCatalogModel(payload);
            toast.success('Автомобиль сохранён в каталоге.');
        } catch {
            toast.info('Автомобиль сохранён в общем каталоге. Браузер не смог обновить локальный редактор.');
        }
    }

    return (
        <article className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
            <div className="space-y-1">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                    {item.openCatalog?.differences.length ? 'Есть расхождения с текущей модификацией' : item.openCatalog ? 'Каталог открыт' : 'Ожидает решения'}
                </p>
                <Link href={'/wrkspacr/cars/' + encodeURIComponent(item.id)} className="break-words font-semibold text-[var(--link)] hover:underline">
                    {item.title} · {item.year} г.
                </Link>
                <p className="break-all text-sm text-[var(--text-muted)]">{item.owner}</p>
            </div>
            <details className="space-y-3">
                <summary className="w-fit cursor-pointer text-sm font-medium text-[var(--link)]">Модерировать</summary>
                <section className="space-y-1">
                    <h3 className="text-sm font-semibold">Изменения в машине</h3>
                    {item.changes?.length ? <table className="w-full table-fixed text-left text-xs">
                        <thead><tr className="text-[var(--text-muted)]">
                            <th scope="col" className="p-1">Поле</th><th scope="col" className="p-1">Было</th><th scope="col" className="p-1">Стало</th>
                        </tr></thead>
                        <tbody>{item.changes.map(({ field, before, after }) => <tr key={field} className="border-t border-[var(--border)] align-top">
                            <th scope="row" className="break-words p-1 font-medium">{field === 'catalogModification' ? 'Проверенная модификация' : accountCarReviewFields[field]}</th>
                            <td className="whitespace-pre-wrap break-words p-1">{showValue(field, before)}</td>
                            <td className="whitespace-pre-wrap break-words p-1">{showValue(field, after)}</td>
                        </tr>)}</tbody>
                    </table> : <p className="text-xs text-[var(--text-muted)]">
                        {item.changes ? 'Данные совпадают с предыдущей версией.' : 'Для этой заявки предыдущая версия не записана.'}
                    </p>}
                </section>
                {carEdit ? <form className="space-y-3" onSubmit={event => {
                    event.preventDefault();
                    change.mutate({ action: 'edit-car', ...carEdit }, { onSuccess: () => { setOptionKey(undefined); setApproveYearMismatch(false); setCarEdit(null); } });
                }}>
                    <fieldset disabled={change.isPending} className="grid grid-cols-2 gap-2">
                        {accountCarReviewFieldKeys.map(field => {
                            const props = {
                                value: carEdit.fields[field],
                                onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                                    const value = event.currentTarget.value;
                                    setCarEdit(current => current && { ...current, fields: { ...current.fields, [field]: value } });
                                },
                                className: input,
                            };
                            return <label key={field} className={field === 'notes' ? 'col-span-2 grid min-w-0 gap-1 text-xs' : 'grid min-w-0 gap-1 text-xs'}>
                                {accountCarReviewFields[field]}
                                {field === 'notes' ? <textarea {...props} rows={3} /> : <input {...props}
                                    inputMode={field === 'year' || field === 'currentMileage' ? 'numeric' : undefined}
                                    required={field === 'make' || field === 'model' || field === 'year'} />}
                            </label>;
                        })}
                    </fieldset>
                    <div className="flex flex-wrap gap-2">
                        <button type="submit" className={primary} disabled={change.isPending}>Сохранить данные автомобиля</button>
                        <button type="button" className="px-3 py-2 text-sm" disabled={change.isPending} onClick={() => { change.reset(); setCarEdit(null); }}>Отмена</button>
                    </div>
                </form> : <>
                    <details className="space-y-2">
                        <summary className="w-fit cursor-pointer text-sm text-[var(--link)]">Все данные автомобиля</summary>
                        <dl className="grid gap-1 text-sm">
                            {accountCarReviewFieldKeys.map(field => <div key={field} className="flex flex-wrap gap-x-2">
                                <dt className="text-[var(--text-muted)]">{accountCarReviewFields[field]}</dt>
                                <dd className="min-w-0 whitespace-pre-wrap break-words">{showValue(field, item.fields[field])}</dd>
                            </div>)}
                        </dl>
                    </details>
                    <button type="button" disabled={change.isPending} className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm"
                        onClick={() => { change.reset(); setCarEdit({ fields: item.fields, version: item.version }); }}>Изменить данные автомобиля</button>
                </>}
                {!carEdit && item.openCatalog && <>
                    <p className="text-sm">{item.openCatalog.label}</p>
                    {item.openCatalog.differences.length > 0 && <ul className="list-disc space-y-1 pl-4 text-sm">
                        {item.openCatalog.differences.map(text => <li key={text}>{text}</li>)}
                    </ul>}
                    <button type="button" className={primary} disabled={change.isPending}
                        onClick={() => change.mutate({ action: 'close', version: item.version })}>
                        {item.openCatalog.differences.length ? 'Оставить текущую привязку' : 'Завершить проверку'}
                    </button>
                </>}
                {!carEdit && <>
                    {item.options.length > 0 ? <label className="grid gap-1 text-sm">
                        {item.openCatalog ? 'Другая модификация для общего каталога' : 'Модификация для общего каталога'}
                        <select value={option ? catalogPreferenceKey(option.preference) : ''} disabled={change.isPending}
                            className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2"
                            onChange={event => { setOptionKey(event.target.value); setApproveYearMismatch(false); change.reset(); }}>
                            <option value="">Выберите модификацию</option>
                            {item.options.map(candidate => <option key={catalogPreferenceKey(candidate.preference)}
                                value={catalogPreferenceKey(candidate.preference)}>{candidate.label}</option>)}
                        </select>
                    </label> : !item.openCatalog && <p className="text-sm text-[var(--text-muted)]">Добавьте модель или модификацию в каталог прямо из заявки.</p>}
                    {!!option?.conflicts.length && <ul className="list-disc pl-4 text-sm text-[var(--danger)]">
                        {option.conflicts.map(text => <li key={text}>{text}</li>)}
                    </ul>}
                    {!!option?.yearConflicts.length && <div className="space-y-1 text-sm">
                        <ul className="list-disc pl-4">{option.yearConflicts.map(text => <li key={text}>{text}</li>)}</ul>
                        <label className="flex items-start gap-2">
                            <input type="checkbox" checked={approveYearMismatch} disabled={change.isPending}
                                onChange={event => setApproveYearMismatch(event.target.checked)} />
                            Подтвердить привязку с расхождением по году
                        </label>
                    </div>}
                    <div className="flex flex-wrap gap-2">
                        {item.options.length > 0 && <button type="button" className={primary}
                            disabled={!option || change.isPending || !!option.conflicts.length || (!!option.yearConflicts.length && !approveYearMismatch)}
                            onClick={() => option && change.mutate({ action: 'approve', version: item.version,
                                preference: option.preference, approveYearMismatch })}>
                            {item.openCatalog ? 'Сменить привязку' : 'Открыть общий каталог'}
                        </button>}
                        <button type="button" className={item.options.length ? 'rounded-xl border border-[var(--border)] px-3 py-2 text-sm' : primary}
                            disabled={change.isPending} onClick={() => { change.reset(); setCatalogFormOpen(true); }}>
                            {item.openCatalog ? 'Выбрать или добавить модификацию' : 'Добавить в каталог'}
                        </button>
                        {!item.openCatalog && <button type="button" className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm disabled:opacity-50"
                            disabled={change.isPending} onClick={() => change.mutate({ action: 'reject', version: item.version })}>Отклонить</button>}
                    </div>
                </>}
                {change.isError && <p role="alert" className="text-sm text-[var(--danger)]">{change.error.message}</p>}
            </details>
            {catalogFormOpen && <CarModerationModal item={item.ticket} isOpen={catalogFormOpen} onClose={() => setCatalogFormOpen(false)}
                onApprove={saveCatalog} approveLabel="Сохранить в каталог" requireModification />}
        </article>
    );
}
