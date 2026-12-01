'use client';

import { useEffect, useState } from 'react';
import { storage } from '@/features/admin/lib/system-store/storage';
import type { StoredMasterModel } from '@/features/admin/lib/system-store/types';
import type { CatalogSection } from '@/types/catalog/catalog';
import { fluidFillMethodLabels } from '@/features/catalog/lib/fluidFillCapacities';
import { createPartsTemplateArchive } from '../lib/partsTemplateArchive';

const modelKey = (model: StoredMasterModel) => JSON.stringify([model.brandSlug, model.modelSlug]);
const selectClass = 'rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2';
type PartsTemplateKind = 'filters' | 'front-brakes';
type TemplateKind = PartsTemplateKind | 'fluids';
type TemplateAction = 'insert' | 'json' | 'archive';

function filenamePart(value: string): string {
    return value.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 90);
}

function buildTemplate(model: StoredMasterModel, modificationIds: string[], kind: TemplateKind) {
    const brakes = kind === 'front-brakes';
    const fluids = kind === 'fluids';
    const items = fluids ? [
        { name: 'Моторное масло', branch: { category: 'fluids', title: 'Моторное масло' } },
        { name: 'Жидкость для CVT', branch: { category: 'fluids', title: 'Трансмиссия', assembly: 'Вариатор' } },
    ] : brakes ? [
        { name: 'Колодки тормозные передние', branch: { category: 'brakes', title: 'Колодки', assembly: 'Передние' } },
        { name: 'Диск тормозной передний', branch: { category: 'brakes', title: 'Диски', assembly: 'Передние' } },
    ] : [
        { name: 'Фильтр масляный', branch: { category: 'service', title: 'Фильтры', assembly: 'Масляные' } },
        { name: 'Фильтр воздушный', branch: { category: 'service', title: 'Фильтры', assembly: 'Воздушные' } },
        { name: 'Фильтр салонный', branch: { category: 'service', title: 'Фильтры', assembly: 'Салонные' } },
    ];
    const [first] = items;
    return JSON.stringify({
        schemaVersion: 1,
        target: {
            brandSlug: model.brandSlug,
            modelSlug: model.modelSlug,
            branches: [],
            branchIds: [],
            compatibleModifications: modificationIds,
            modificationDetails: model.modifications.filter(({ id }) => modificationIds.includes(id))
                .map(({ id, name, attributes }) => ({ id, name, attributes: attributes ?? {} })),
            installationsByModification: Object.fromEntries(modificationIds.map(id => [id, brakes ? [{ axle: 'front' }] : []])),
        },
        parts: fluids ? items.map(({ name, branch }) => ({
            brand: '', article: '', name, isOem: false, fluidAnalogDetached: true, oemCrosses: [],
            fluidSpec: '', packageVolumeLiters: null, branches: [branch],
            fillCapacitiesByModification: Object.fromEntries(modificationIds.map(id => [
                id, Object.fromEntries(Object.keys(fluidFillMethodLabels).map(method => [method, null])),
            ])),
        })) : [
            ...items.map(({ name, branch }) => ({ brand: model.brandName, article: '', name, isOem: true, oemCrosses: [], branches: [branch] })),
            { brand: '', article: '', name: first.name, isOem: false, oemCrosses: [''], branches: [first.branch] },
        ],
    }, null, 2) + '\n';
}

export function PartsImportTemplate({ section = 'parts', disabled, onInsert }: {
    section?: CatalogSection;
    disabled: boolean;
    onInsert: (text: string) => void;
}) {
    const [models, setModels] = useState(() => storage.getState().masterModels);
    const [selectedModel, setSelectedModel] = useState('');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [partsKind, setPartsKind] = useState<PartsTemplateKind>('filters');
    const kind = section === 'fluids' ? 'fluids' : partsKind;
    const [error, setError] = useState('');
    const selectableModels = models.filter(model => model.modifications?.length);
    const model = selectableModels.find(item => modelKey(item) === selectedModel);
    const selected = model?.modifications.filter(item => selectedIds.includes(item.id)) ?? [];

    const allSelected = Boolean(model && selected.length === model.modifications.length);

    useEffect(() => {
        const refresh = () => setModels(storage.getState().masterModels);
        window.addEventListener('system-store-updated', refresh);
        window.addEventListener('storage', refresh);
        return () => {
            window.removeEventListener('system-store-updated', refresh);
            window.removeEventListener('storage', refresh);
        };
    }, []);

    function exportTemplate(action: TemplateAction) {
        setError('');
        const current = storage.getState().masterModels;
        const matches = current.filter(item => modelKey(item) === selectedModel);
        const model = matches.length === 1 ? matches[0] : undefined;
        const ids = model?.modifications.filter(item => selectedIds.includes(item.id)).map(item => item.id) ?? [];
        if (!model || !ids.length || ids.length !== selectedIds.length) {
            setModels(current);
            setSelectedIds(ids);
            setError('Список модификаций изменился. Проверьте выбор и попробуйте ещё раз.');
            return;
        }
        if (action === 'insert') {
            onInsert(buildTemplate(model, ids, kind));
            return;
        }
        const basename = ['auto-mate-parts', filenamePart(model.brandSlug), filenamePart(model.modelSlug), kind].join('-');
        let blob: Blob;
        let filename: string;
        try {
            if (action === 'archive') {
                const modifications = model.modifications.filter(item => ids.includes(item.id));
                blob = createPartsTemplateArchive(modifications.map((item, index) => ({
                    name: [String(index + 1).padStart(2, '0'), filenamePart(item.name) || filenamePart(item.id), kind].join('-') + '.json',
                    text: buildTemplate(model, [item.id], kind),
                })));
                filename = basename + '-templates.zip';
            } else {
                blob = new Blob([buildTemplate(model, ids, kind)], { type: 'application/json;charset=utf-8' });
                filename = basename + '.json';
            }
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Не удалось подготовить файл.');
            return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        try { link.click(); } finally {
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
    }

    return <div className="space-y-3 rounded-xl border border-[var(--border)] p-3">
        {!selectableModels.length && <p>Добавьте модель и хотя бы одну модификацию в каталог.</p>}
        <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1">Модель
                <select className={selectClass} value={selectedModel} disabled={disabled} onChange={event => {
                    const key = event.currentTarget.value;
                    const chosen = selectableModels.find(model => modelKey(model) === key);
                    setSelectedModel(key);
                    setSelectedIds(chosen?.modifications.length === 1 ? [chosen.modifications[0].id] : []);
                    setError('');
                }}>
                    <option value="">Выберите модель</option>
                    {[...selectableModels].sort((first, second) => `${first.brandName} ${first.modelName}`.localeCompare(`${second.brandName} ${second.modelName}`, 'ru'))
                        .map(model => <option key={modelKey(model)} value={modelKey(model)}>{model.brandName} {model.modelName}</option>)}
                </select>
            </label>
            {section === 'fluids' ? (
                <p className="text-[var(--text-muted)]">Шаблон · моторное масло и жидкость для CVT</p>
            ) : (
                <label className="grid gap-1">Шаблон
                    <select className={selectClass} value={partsKind} disabled={disabled}
                        onChange={event => setPartsKind(event.currentTarget.value === 'front-brakes' ? 'front-brakes' : 'filters')}>
                        <option value="filters">Фильтры</option>
                        <option value="front-brakes">Передние колодки и диски</option>
                    </select>
                </label>
            )}
        </div>
        {model && <fieldset disabled={disabled} className="space-y-1">
            <legend className="font-medium">Модификации</legend>
            <div className="flex items-center gap-3">
                <button type="button" onClick={() => {
                    setSelectedIds(allSelected ? [] : model.modifications.map(item => item.id));
                    setError('');
                }} className="font-medium text-[var(--link)] hover:underline">{allSelected ? 'Снять все' : 'Выбрать все'}</button>
                <span className="text-[var(--text-muted)]">Выбрано {selected.length} из {model.modifications.length}</span>
            </div>
            <div className="max-h-48 space-y-1 overflow-y-auto">
                {model.modifications.map(item => <label key={item.id} className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg)]">
                    <input type="checkbox" className="mt-1" checked={selectedIds.includes(item.id)} onChange={event => {
                        const checked = event.currentTarget.checked;
                        setSelectedIds(ids => checked ? [...ids, item.id] : ids.filter(id => id !== item.id));
                        setError('');
                    }} />
                    <span>{item.name}</span>
                </label>)}
            </div>
        </fieldset>}
        <div className="flex flex-wrap gap-3">
            <button type="button" disabled={disabled || !selected.length} onClick={() => exportTemplate('insert')}
                className="rounded-xl border border-[var(--border)] px-3 py-2 font-semibold disabled:opacity-50">Вставить пример</button>
            <button type="button" disabled={disabled || !selected.length} onClick={() => exportTemplate('json')}
                className="px-2 py-2 text-[var(--link)] hover:underline disabled:opacity-50">Скачать общий JSON</button>
            <button type="button" disabled={disabled || !selected.length} onClick={() => exportTemplate('archive')}
                className="px-2 py-2 text-[var(--link)] hover:underline disabled:opacity-50">Скачать примеры ZIP</button>
        </div>
        <p className="text-[var(--text-muted)]">Общий пример подходит, когда артикулы одинаковы для всех отмеченных модификаций. В ZIP каждой модификации соответствует свой JSON.</p>
        {kind === 'fluids' && <p className="text-[var(--text-muted)]">Укажите артикулы и известные объёмы. В fillCapacitiesByModification используйте partial для частичной замены, full для полной заправки, withFilter для замены с фильтром или unspecified, если способ неизвестен. Остальные значения оставьте пустыми (null). Для оригинала задайте isOem: true и уберите fluidAnalogDetached. Для аналога с подтверждённым OEM-кроссом укажите oemCrosses и уберите fluidAnalogDetached.</p>}
        {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
    </div>;
}
