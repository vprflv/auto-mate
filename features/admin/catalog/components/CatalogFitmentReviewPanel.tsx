'use client';

import { useEffect, useState } from 'react';
import { storage } from '@/features/admin/lib/system-store/storage';
import type { SystemState } from '@/features/admin/lib/system-store/types';
import { catalogHistoryLimit } from '@/features/admin/lib/system-store/catalogPartHistory';
import { getCatalogCategoryLabel } from '@/features/admin/lib/system-store/categoryLabels';
import { buildCatalogFitmentReview } from '../lib/catalogFitmentReview';
import { CatalogRootCleanup } from './CatalogRootCleanup';
import { getCatalogSection } from '@/features/catalog/lib/catalogSections';
import type { CatalogSection } from '@/types/catalog/catalog';
import type { StoredCatalogNode } from '@/features/admin/lib/system-store/types';

const inputClass = 'rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2';
const modelKey = (model: { brandSlug: string; modelSlug: string }) => JSON.stringify([model.brandSlug, model.modelSlug]);

function recentBranches(state: SystemState, since: string | null, section: CatalogSection) {
    const branches = new Map<string, { model: string; path: string; latest: string; added: number; updated: number; removed: number; volumes: number; mods: Set<string> }>();
    function record(
        placement: Pick<StoredCatalogNode, 'brandSlug' | 'modelSlug' | 'category' | 'title' | 'assembly'> | undefined,
        at: string, kind: 'added' | 'updated' | 'removed' | 'volumes', ids: string[],
    ) {
        if (!placement || (since !== null && at < since) || getCatalogSection(placement.category) !== section) return;
        const model = modelKey(placement);
        const path = [getCatalogCategoryLabel(placement.category, state.catalogCategoryLabels), placement.title, placement.assembly].filter(Boolean).join(' → ');
        const key = JSON.stringify([model, placement.category, placement.title, placement.assembly]);
        const branch = branches.get(key) ?? { model, path, latest: at, added: 0, updated: 0, removed: 0, volumes: 0, mods: new Set<string>() };
        branch[kind]++;
        if (at > branch.latest) branch.latest = at;
        for (const id of ids) branch.mods.add(id);
        branches.set(key, branch);
    }

    for (const { before, after, at, kind } of state.catalogPartHistory ?? []) {
        record(after ?? before, at, kind, [...(before?.modificationIds ?? []), ...(after?.modificationIds ?? [])]);
    }
    if (section === 'fluids') {
        for (const { before, after, at } of state.catalogFluidCapacityHistory ?? []) {
            const placement = after ?? before;
            if (placement) record(placement, at, 'volumes', [placement.modificationId]);
        }
    }
    return [...branches.values()].sort((a, b) => b.latest.localeCompare(a.latest));
}

export function CatalogFitmentReviewPanel({ section = 'parts' }: { section?: CatalogSection } = {}) {
    const isFluids = section === 'fluids';
    const [open, setOpen] = useState(false);
    const [state, setState] = useState<SystemState | null>(null);
    const [selectedModel, setSelectedModel] = useState('');
    const [selectedModification, setSelectedModification] = useState('');
    const [days, setDays] = useState<number | 'all'>(30);
    const [asOf, setAsOf] = useState(0);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!open) return;
        const refresh = () => {
            setAsOf(Date.now());
            setState(storage.getState());
        };
        window.addEventListener('system-store-updated', refresh);
        window.addEventListener('storage', refresh);
        return () => {
            window.removeEventListener('system-store-updated', refresh);
            window.removeEventListener('storage', refresh);
        };
    }, [open]);

    const models = (state?.masterModels ?? []).filter(model => model.modifications?.length);
    const labels = new Map(models.map(model => [modelKey(model), `${model.brandName} ${model.modelName}`]));
    const model = models.find(model => modelKey(model) === selectedModel);
    const modification = model?.modifications.find(modification => modification.id === selectedModification);
    const since = days === 'all' ? null : new Date(asOf - days * 86_400_000).toISOString();
    const recent = state ? recentBranches(state, since, section) : [];

    function selectModel(value: string) {
        setSelectedModel(value);
        const found = models.find(model => modelKey(model) === value);
        setSelectedModification(found?.modifications.length === 1 ? found.modifications[0].id : '');
        setError('');
    }

    function download(changesOnly: boolean) {
        if (!model || !modification) return;
        setError('');
        try {
            const current = storage.getState();
            const currentModel = current.masterModels.find(candidate => modelKey(candidate) === selectedModel);
            const currentModification = currentModel?.modifications.find(candidate => candidate.id === selectedModification);
            if (!currentModel || !currentModification) throw new Error('Модификация изменилась. Выберите её заново.');
            const report = buildCatalogFitmentReview(current, { model: currentModel, modification: currentModification }, changesOnly ? since : undefined, section);
            const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' }));
            const link = document.createElement('a');
            link.href = url;
            const period = days === 'all' ? 'all-time' : `${days}d`;
            link.download = `auto-mate-review-${isFluids ? 'fluids-' : ''}${model.brandSlug}-${model.modelSlug}-${modification.id}-${changesOnly ? period : 'full'}.json`;
            document.body.appendChild(link);
            try { link.click(); } finally {
                link.remove();
                window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Не удалось подготовить отчёт.');
        }
    }

    return (
        <details className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4" onToggle={event => {
            const expanded = event.currentTarget.open;
            setOpen(expanded);
            if (expanded) {
                setAsOf(Date.now());
                setState(storage.getState());
            }
        }}>
            <summary className="cursor-pointer font-semibold">{isFluids ? 'Проверка каталога масел и технических жидкостей' : 'Проверка каталога запчастей'}</summary>
            {open && <div className="mt-4 space-y-4 text-sm">
                <div className="flex flex-wrap items-end gap-3">
                    <label className="grid gap-1">Модель
                        <select className={inputClass} value={selectedModel} onChange={event => selectModel(event.currentTarget.value)}>
                            <option value="">Выберите модель</option>
                            {[...labels].sort(([, a], [, b]) => a.localeCompare(b, 'ru')).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                        </select>
                    </label>
                    <label className="grid gap-1">Модификация
                        <select className={inputClass} value={selectedModification} disabled={!model} onChange={event => { setSelectedModification(event.currentTarget.value); setError(''); }}>
                            <option value="">Выберите модификацию</option>
                            {model?.modifications.map(modification => <option key={modification.id} value={modification.id}>{modification.name}</option>)}
                        </select>
                    </label>
                    <label className="grid gap-1">Период изменений
                        <select className={inputClass} value={days} onChange={event => {
                            const value = event.currentTarget.value;
                            setDays(value === 'all' ? 'all' : Number(value));
                        }}>
                            {[7, 30, 90].map(days => <option key={days} value={days}>{days} дней</option>)}
                            {!isFluids && <option value="all">За всё время</option>}
                        </select>
                    </label>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={!modification} onClick={() => download(false)} className="rounded-xl bg-[var(--btn-primary)] px-4 py-2 font-semibold text-[var(--btn-primary-text)] disabled:opacity-50">{isFluids ? 'Скачать все жидкости (JSON)' : 'Скачать все детали (JSON)'}</button>
                    <button type="button" disabled={!modification} onClick={() => download(true)} className="rounded-xl border border-[var(--border)] px-4 py-2 font-semibold disabled:opacity-50">Скачать изменения (JSON)</button>
                </div>
                {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
                {!isFluids && state && model && <CatalogRootCleanup key={selectedModel} state={state} model={model} />}
                <div className="space-y-2">
                    <h3 className="font-semibold">{days === 'all' ? 'Изменения по веткам за всё время' : 'Недавние изменения по веткам'}</h3>
                    <p className="text-[var(--text-muted)]">Полный отчёт включает {isFluids ? 'все жидкости и текущие заправочные объёмы' : 'старые детали'}. Журнал хранит до {catalogHistoryLimit} изменений каждого типа с момента включения проверки.</p>
                    {recent.length ? <ul className="max-h-72 space-y-2 overflow-y-auto">
                        {recent.map(branch => <li key={JSON.stringify([branch.model, branch.path])} className="rounded-lg border border-[var(--border)] p-2">
                            <div>{labels.get(branch.model) ?? JSON.parse(branch.model).join(' / ')} · {branch.path}</div>
                            <div className="text-[var(--text-muted)]">{new Date(branch.latest).toLocaleString('ru-RU')} · добавлено {branch.added}, обновлено {branch.updated}, удалено {branch.removed}{isFluids && ` · изменений объёма ${branch.volumes}`} · модификаций {branch.mods.size}</div>
                            {labels.has(branch.model) && <button type="button" className="text-[var(--link)] hover:underline" onClick={() => {
                                selectModel(branch.model);
                                if (branch.mods.size === 1) {
                                    const id = [...branch.mods][0];
                                    if (models.find(model => modelKey(model) === branch.model)?.modifications.some(modification => modification.id === id)) setSelectedModification(id);
                                }
                            }}>Выбрать для выгрузки</button>}
                        </li>)}
                    </ul> : <p>За выбранный период изменений пока нет.</p>}
                </div>
            </div>}
        </details>
    );
}
