'use client';

import { sortCatalogModifications } from '@/features/catalog/lib/sortCatalogModifications';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import type { StoredCatalogNode, StoredMasterModel } from '@/features/admin/lib/system-store/types';
import { saveFluidFillCapacities } from '@/features/admin/lib/system-store/actions/fluidFillCapacities';
import { catalogBranchAllowsModification } from '@/features/catalog/lib/catalogBranchApplicability';
import { fluidFillMethodLabels, getNodeFillOptions } from '@/features/catalog/lib/fluidFillCapacities';
import type { FluidFillMethod } from '@/types/oil';

const methods = Object.keys(fluidFillMethodLabels) as FluidFillMethod[];
const fieldClass = 'rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm';

export function NodeFluidFillCapacity({ node, model }: { node: StoredCatalogNode; model: StoredMasterModel }) {
    const [selectedId, setSelectedId] = useState('');
    const modifications = sortCatalogModifications(model.modifications ?? []).filter(item => catalogBranchAllowsModification(node, item.id));
    const modification = modifications.length === 1
        ? modifications[0]
        : modifications.find(item => item.id === selectedId);
    const options = modification ? getNodeFillOptions(node, modification) : [];

    function handleSave(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!modification) return;

        const form = event.currentTarget;
        const data = new FormData(form);
        const values = Object.fromEntries(methods.map(method => [method, String(data.get(method) ?? '')])) as Record<FluidFillMethod, string>;

        try {
            saveFluidFillCapacities(node.id, modification.id, values);
            toast.success('Заправочные объёмы сохранены');
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Не удалось сохранить объём.');
        }
    }

    return (
        <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
            <h2 className="font-semibold">Заправочный объём</h2>
            {modifications.length > 0 ? (
                <label className="grid max-w-md gap-1 text-sm">
                    Модификация
                    <select className={fieldClass} value={modification?.id ?? ''} onChange={event => setSelectedId(event.target.value)}>
                        <option value="" disabled>Выберите модификацию</option>
                        {modifications.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                </label>
            ) : (
                <p className="text-sm text-[var(--text-muted)]">Нет модификаций, для которых можно указать объём этой ветки.</p>
            )}

            {modification && (
                <form
                    key={JSON.stringify([modification.id, options])}
                    className="flex flex-wrap items-end gap-3"
                    onSubmit={handleSave}
                >
                    {methods.map(method => (
                        <label key={method} className="grid gap-1 text-sm">
                            {fluidFillMethodLabels[method]}, л
                            <input
                                name={method}
                                inputMode="decimal"
                                defaultValue={options.find(option => option.method === method)?.liters.toLocaleString('ru-RU', {
                                    maximumFractionDigits: 3,
                                    useGrouping: false,
                                }) ?? ''}
                                className={fieldClass + ' w-32'}
                            />
                        </label>
                    ))}
                    <button type="submit" className="rounded-xl bg-[var(--btn-primary)] px-3 py-2 text-sm font-medium text-[var(--btn-primary-text)]">
                        Сохранить
                    </button>
                    <p className="w-full text-xs text-[var(--text-muted)]">
                        Заполните известные объёмы. Чтобы удалить значение, очистите его поле и сохраните.
                    </p>
                </form>
            )}
        </section>
    );
}
