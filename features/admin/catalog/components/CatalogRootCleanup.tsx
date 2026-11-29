'use client';

import { useState } from 'react';
import { ConfirmDeleteDialog } from '@/components/ui/ConfirmDeleteDialog';
import { getCatalogCategoryLabel } from '@/features/admin/lib/system-store/categoryLabels';
import { applyCatalogRootCleanup, planCatalogRootCleanup } from '@/features/admin/lib/system-store/actions/cleanCatalogRootPlacements';
import { storage } from '@/features/admin/lib/system-store/storage';
import type { StoredMasterModel, SystemState } from '@/features/admin/lib/system-store/types';

export function CatalogRootCleanup({ state, model }: { state: SystemState; model: StoredMasterModel }) {
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [reviewed, setReviewed] = useState<ReturnType<typeof planCatalogRootCleanup>[number] | null>(null);
    const plans = planCatalogRootCleanup(state, model);

    return <details className="space-y-2 rounded-xl border border-[var(--border)] p-3">
        <summary className="cursor-pointer font-semibold">Очистить дубли в «Общих позициях»</summary>
        {message && <p role="status">{message}</p>}
        {plans.length ? <ul className="space-y-2">
            {plans.map(plan => <li key={plan.nodeId} className="flex flex-wrap items-center gap-3">
                <span>{getCatalogCategoryLabel(plan.category, state.catalogCategoryLabels)} → {plan.title} · дубли: {plan.rows.length}</span>
                <ConfirmDeleteDialog title="Убрать дубли из «Общих позиций»?"
                    description="Будут удалены только перечисленные корневые размещения. Дочерние карточки сохранятся. Если применимость была указана только в корне, она исчезнет из этой ветки."
                    confirmLabel="Убрать дубли"
                    onOpen={() => { setError(''); setMessage(''); setReviewed(structuredClone(plan)); }}
                    onConfirm={() => {
                        try {
                            const latest = storage.getState();
                            const currentModel = latest.masterModels.find(item => item.brandSlug === model.brandSlug && item.modelSlug === model.modelSlug);
                            if (!currentModel) throw new Error('Модель больше не найдена.');
                            if (reviewed?.nodeId !== plan.nodeId) throw new Error('Откройте предпросмотр очистки заново.');
                            storage.saveState(applyCatalogRootCleanup(latest, currentModel, reviewed));
                            setMessage(`Удалено корневых размещений: ${reviewed.rows.length}.`);
                            return true;
                        } catch (error) {
                            setError(error instanceof Error ? error.message : 'Не удалось убрать дубли.');
                            return false;
                        }
                    }}
                    content={<div className="mt-3 space-y-2 text-sm">
                        <ul className="max-h-60 space-y-2 overflow-y-auto">
                            {(reviewed?.nodeId === plan.nodeId ? reviewed : plan).rows.map(({ part, branches, removedFitments }) => <li key={part.id}>
                                <strong>{part.brand} {part.article}</strong> · останется в {branches.join(', ')}
                                {!!removedFitments.length && <details>
                                    <summary className="cursor-pointer text-[var(--danger)]">Будет убрана прямая применимость из этой ветки · {removedFitments.length}</summary>
                                    <ul className="pl-3">{removedFitments.map(({ id, name }) => <li key={id}>{name}</li>)}</ul>
                                </details>}
                            </li>)}
                        </ul>
                        {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
                    </div>}>
                    <button type="button" className="font-medium text-[var(--link)] hover:underline">Показать, что будет удалено</button>
                </ConfirmDeleteDialog>
            </li>)}
        </ul> : <p>Нет корневых дублей, которые можно убрать без потери данных карточки.</p>}
    </details>;
}
