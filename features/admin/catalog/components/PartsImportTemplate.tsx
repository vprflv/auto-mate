'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { storage } from '@/features/admin/lib/system-store/storage';
import type { StoredMasterModel } from '@/features/admin/lib/system-store/types';
import type { CatalogBranch } from '@/types';
import type { PartInstallation } from '@/types/partInstallation';
import type { CatalogSection } from '@/types/catalog/catalog';
import { FLUID_CATALOG_CATEGORY, getCatalogSection } from '@/features/catalog/lib/catalogSections';
import { createCatalogBranch, resolveCatalogBranch } from '@/features/admin/lib/system-store/actions/createCatalogBranch';
import { catalogBranchKey, catalogBranchLabel, getCatalogAssemblyNames, getCatalogBranches } from '@/features/admin/lib/system-store/catalogBranches';
import { getCatalogBranchTitles, getCatalogCategoryKeys, getCatalogCategoryLabel } from '@/features/admin/lib/system-store/categoryLabels';
import { fetchAdminData } from '@/features/admin/lib/adminAccountClient';
import { useAdminUserId } from '@/features/admin/lib/adminSession';
import { NodeEditorBlock } from '@/features/admin/catalog-inbox/components/part-moderation/NodeEditorBlock';
import { PartInstallationFields } from '@/features/garage/components/PartInstallationFields';
import { createPartsTemplateArchive } from '../lib/partsTemplateArchive';
import { buildPartsImportTemplate, catalogImportBranchesQueryKey, partsImportPresets } from '../lib/partsImportTemplates';

const modelKey = (model: StoredMasterModel) => JSON.stringify([model.brandSlug, model.modelSlug]);
const selectClass = 'rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2';
type TemplateAction = 'insert' | 'json' | 'archive';
type PublishedBranches = { branches: CatalogBranch[]; labels: Record<string, string> };
const branchOption = (branch: CatalogBranch) => 'branch:' + catalogBranchKey(branch);

function filenamePart(value: string): string {
    return value.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 90);
}

export function PartsImportTemplate({ section = 'parts', disabled, onInsert }: {
    section?: CatalogSection;
    disabled: boolean;
    onInsert: (text: string) => void;
}) {
    const [state, setState] = useState(() => storage.getState());
    const [selectedModel, setSelectedModel] = useState('');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [templateId, setTemplateId] = useState('universal');
    const [draft, setDraft] = useState({ category: '', title: '', assembly: '' });
    const [installation, setInstallation] = useState<PartInstallation>({});
    const [error, setError] = useState('');
    const userId = useAdminUserId();
    const published = useQuery({
        queryKey: [...catalogImportBranchesQueryKey, userId],
        retry: false,
        queryFn: ({ signal }) => fetchAdminData<PublishedBranches>(
            '/catalog/parts/import', signal, 'Не удалось загрузить ветки общего каталога.',
        ),
    });
    const selectableModels = state.masterModels.filter(model => model.modifications?.length);
    const model = selectableModels.find(item => modelKey(item) === selectedModel);
    const selected = model?.modifications.filter(item => selectedIds.includes(item.id)) ?? [];

    const allSelected = Boolean(model && selected.length === model.modifications.length);
    const category = section === 'fluids' ? FLUID_CATALOG_CATEGORY : draft.category;
    const labels = { ...published.data?.labels, ...state.catalogCategoryLabels };
    const branches = getCatalogBranches({
        catalogBranches: [...(published.data?.branches ?? []), ...(state.catalogBranches ?? [])],
        catalogNodes: state.catalogNodes,
    });
    const branchName = (branch: CatalogBranch) => getCatalogCategoryLabel(branch.category, labels) + ' → ' + catalogBranchLabel(branch);
    const branchOptions = branches.filter(branch => getCatalogSection(branch.category) === section && !state.hiddenCatalogCategories?.includes(branch.category))
        .sort((a, b) => branchName(a).localeCompare(branchName(b), 'ru'));
    const presets = partsImportPresets.filter(candidate => candidate.section === section);
    const preset = presets.find(candidate => candidate.id === templateId);
    const selectedBranch = branchOptions.find(candidate => branchOption(candidate) === templateId);
    const custom = templateId === 'custom';
    const validDraft = Boolean(category.trim() && draft.title.trim());
    const canExport = !disabled && selected.length > 0 && (!custom || validDraft) &&
        (!templateId.startsWith('branch:') || Boolean(selectedBranch));

    useEffect(() => {
        const refresh = () => setState(storage.getState());
        window.addEventListener('system-store-updated', refresh);
        window.addEventListener('storage', refresh);
        return () => {
            window.removeEventListener('system-store-updated', refresh);
            window.removeEventListener('storage', refresh);
        };
    }, []);

    function selectTemplate(id: string) {
        setTemplateId(id);
        setInstallation(presets.find(candidate => candidate.id === id)?.installation ?? {});
        setError('');
    }

    function resolveDraft(current = storage.getState()) {
        return resolveCatalogBranch({
            ...current,
            catalogBranches: [...(published.data?.branches ?? []), ...(current.catalogBranches ?? [])],
            catalogCategoryLabels: { ...published.data?.labels, ...current.catalogCategoryLabels },
        }, section, { ...draft, category });
    }

    function saveBranchTemplate() {
        try {
            const branch = createCatalogBranch(section, resolveDraft());
            setState(storage.getState());
            setTemplateId(branchOption(branch));
            setError('');
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Не удалось сохранить ветку.');
        }
    }

    function exportTemplate(action: TemplateAction) {
        setError('');
        const current = storage.getState();
        const matches = current.masterModels.filter(item => modelKey(item) === selectedModel);
        const model = matches.length === 1 ? matches[0] : undefined;
        const ids = model?.modifications.filter(item => selectedIds.includes(item.id)).map(item => item.id) ?? [];
        if (!model || !ids.length || ids.length !== selectedIds.length) {
            setState(current);
            setSelectedIds(ids);
            setError('Список модификаций изменился. Проверьте выбор и попробуйте ещё раз.');
            return;
        }
        const basename = ['auto-mate', section, filenamePart(model.brandSlug), filenamePart(model.modelSlug)].join('-');
        let blob: Blob;
        let filename: string;
        try {
            const branch = custom ? resolveDraft(current) : selectedBranch;
            const template = (ids: string[]) => buildPartsImportTemplate(model, ids, section, branch, installation, preset);
            if (action === 'insert') {
                onInsert(template(ids));
                return;
            }
            if (action === 'archive') {
                const modifications = model.modifications.filter(item => ids.includes(item.id));
                blob = createPartsTemplateArchive(modifications.map((item, index) => ({
                    name: [String(index + 1).padStart(2, '0'), filenamePart(item.name) || filenamePart(item.id)].join('-') + '.json',
                    text: template([item.id]),
                })));
                filename = basename + '-templates.zip';
            } else {
                blob = new Blob([template(ids)], { type: 'application/json;charset=utf-8' });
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
        <h3 className="font-semibold">Шаблоны импорта JSON</h3>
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
            <label className="grid min-w-0 gap-1">Шаблон
                <select className={`${selectClass} w-full max-w-full sm:max-w-sm`} value={templateId}
                    disabled={disabled} onChange={event => selectTemplate(event.currentTarget.value)}>
                    <option value="universal">Универсальный шаблон</option>
                    <option value="custom">Своя ветка</option>
                    <optgroup label="Готовые примеры">
                        {presets.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                    </optgroup>
                    {branchOptions.length > 0 && <optgroup label="Ветки каталога">
                        {branchOptions.map(branch => <option key={branchOption(branch)} value={branchOption(branch)}>{branchName(branch)}</option>)}
                    </optgroup>}
                    {templateId.startsWith('branch:') && !selectedBranch && <option value={templateId} disabled>Ветка больше недоступна</option>}
                </select>
            </label>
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
        <fieldset disabled={disabled} className="space-y-2">
            {custom && <>
                <NodeEditorBlock section={section} nodeCategory={category} nodeTitle={draft.title} assembly={draft.assembly}
                    setNodeCategory={value => setDraft(previous => ({ ...previous, category: value, assembly: '' }))}
                    setNodeTitle={value => setDraft(previous => ({ ...previous, title: value, assembly: '' }))}
                    setAssembly={value => setDraft(previous => ({ ...previous, assembly: value }))}
                    existingCategories={getCatalogCategoryKeys(branches, state.hiddenCatalogCategories)}
                    existingSubcategories={getCatalogBranchTitles(branches, category)}
                    existingAssemblies={getCatalogAssemblyNames(branches, { category, title: draft.title })}
                />
                <button type="button" disabled={!validDraft} onClick={saveBranchTemplate}
                    className="text-sm font-medium text-[var(--link)] hover:underline disabled:opacity-50">
                    Сохранить ветку в шаблоны
                </button>
            </>}
            {section === 'parts' && <PartInstallationFields partName="" value={installation}
                onChange={patch => setInstallation(previous => ({ ...previous, ...patch }))} />}
        </fieldset>
        <div className="flex flex-wrap gap-3">
            <button type="button" disabled={!canExport} onClick={() => exportTemplate('insert')}
                className="rounded-xl border border-[var(--border)] px-3 py-2 font-semibold disabled:opacity-50">Вставить пример</button>
            <button type="button" disabled={!canExport} onClick={() => exportTemplate('json')}
                className="px-2 py-2 text-[var(--link)] hover:underline disabled:opacity-50">Скачать общий JSON</button>
            <button type="button" disabled={!canExport} onClick={() => exportTemplate('archive')}
                className="px-2 py-2 text-[var(--link)] hover:underline disabled:opacity-50">Скачать шаблоны ZIP</button>
        </div>
        <p className="text-[var(--text-muted)]">Заполните строку в <code>parts</code> и добавьте остальные позиции. Для разных путей задайте <code>branches</code> в самих строках. В ZIP для каждой модификации свой файл.</p>
        {section === 'fluids' && <p className="text-[var(--text-muted)]">Укажите артикулы и известные объёмы. В fillCapacitiesByModification используйте partial для частичной замены, full для полной заправки, withFilter для замены с фильтром или unspecified, если способ неизвестен. Остальные значения оставьте пустыми (null). Для оригинала задайте isOem: true и уберите fluidAnalogDetached. Для аналога с подтверждённым OEM-кроссом укажите oemCrosses и уберите fluidAnalogDetached.</p>}
        {published.isError && <p role="status" className="text-[var(--text-muted)]">Ветки общего каталога недоступны. Можно выбрать ветку из редактора или ввести свою.</p>}
        {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
    </div>;
}
