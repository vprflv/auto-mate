'use client';

import { useState, type FormEvent } from 'react';
import type { CatalogBranch, CatalogPartPayload } from '@/types';
import type { CatalogSection } from '@/types/catalog/catalog';
import { z } from 'zod';
import { fluidFillOptions, formatFluidFillOption } from '@/features/catalog/lib/fluidFillCapacities';
import { getCatalogSection } from '@/features/catalog/lib/catalogSections';
import { getCatalogCategoryLabel, getStandardCatalogCategoryKey } from '@/features/admin/lib/system-store/categoryLabels';
import { resolveCatalogBranch } from '@/features/admin/lib/system-store/actions/createCatalogBranch';
import { storage } from '@/features/admin/lib/system-store/storage';
import { createCatalogSnapshot } from '../lib/catalogSnapshot';
import { PartsImportTemplate } from './PartsImportTemplate';

const maxBatchBytes = 5 * 1024 * 1024;

const branchFieldsSchema = z.object({
    branches: z.array(z.object({ category: z.string(), title: z.string(), assembly: z.string().nullish() })).optional(),
}).passthrough();

const batchBranchesSchema = z.object({
    target: branchFieldsSchema,
    parts: z.array(z.unknown()),
}).passthrough();

type PreviewReport = {
    valid: boolean;
    target: { brandSlug: string; modelSlug: string };
    targetModifications: { id: string; name: string; engine: string | null }[];
    appliesToAllModifications: boolean;
    newBranches: CatalogBranch[];
    newCategories: string[];
    rows: {
        row: number;
        part: Pick<CatalogPartPayload['part'], 'brand' | 'article' | 'name' | 'isOem' | 'fluidAnalogDetached' | 'fluidSpec' | 'packageVolumeLiters'>;
        placements: { branch: { category: string; title: string; assembly?: string }; action: 'create' | 'existing'; applicabilityToAdd?: string[] }[];
        warnings: string[];
        oemCrossesToAdd?: string[];
        catalogPartPayload?: CatalogPartPayload;
    }[];
    errors: { row: number; message: string }[];
};

function catalogForPreview({ schemaVersion, masterModels, catalogNodes, catalogBranches }: ReturnType<typeof createCatalogSnapshot>) {
    return {
        schemaVersion,
        masterModels: masterModels.map(({ brandSlug, modelSlug, modifications }) => ({
            brandSlug, modelSlug, modifications: modifications.map(({ id, name, attributes }) => ({ id, name, attributes })),
        })),
        catalogBranches,
        catalogNodes: catalogNodes.map(({ id, brandSlug, modelSlug, category, title, assembly, allowedModificationIds, fillCapacitiesByModification, items }) => ({
            id, brandSlug, modelSlug, category, title, assembly, allowedModificationIds, fillCapacitiesByModification,
            items: items.map(({ brand, article, name, isOem, fluidAnalogDetached, fluidSpec, packageVolumeLiters, installation, compatibleModifications, oemCross, oemCrosses }) => ({
                brand, article, name, isOem, fluidAnalogDetached, fluidSpec, packageVolumeLiters, installation, compatibleModifications, oemCross, oemCrosses,
            })),
        })),
    };
}

function catalogSignature(catalog: ReturnType<typeof createCatalogSnapshot>) {
    return JSON.stringify([catalogForPreview(catalog), catalog.catalogCategoryLabels]);
}

export function PartsImportPreview({ section = 'parts' }: { section?: CatalogSection } = {}) {
    const isFluids = section === 'fluids';
    const [open, setOpen] = useState(false);
    const [text, setText] = useState('');
    const [readingFile, setReadingFile] = useState(false);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const [branches, setBranches] = useState<CatalogBranch[] | null>(null);
    const [branchQuery, setBranchQuery] = useState('');
    const [modelModifications, setModelModifications] = useState<{ id: string; name: string }[] | null>(null);
    const [report, setReport] = useState<PreviewReport | null>(null);

    const [checkedCatalog, setCheckedCatalog] = useState('');
    const [imported, setImported] = useState<number | null>(null);
    const busy = pending || readingFile;

    function applyImport() {
        if (busy || !report?.valid || imported !== null) return;
        setError('');
        try {
            const current = createCatalogSnapshot();
            if (catalogSignature(current) !== checkedCatalog) {
                setReport(null);
                throw new Error('Каталог изменился. Проверьте партию ещё раз.');
            }
            const rows = report.rows.map(({ catalogPartPayload, oemCrossesToAdd }) => {
                if (!catalogPartPayload) throw new Error('Для одной из строк отсутствуют данные импорта.');
                return { catalogPartPayload, oemCrossesToAdd };
            });
            storage.importCatalogParts(report.target.brandSlug, report.target.modelSlug, rows);
            setImported(rows.length);
            setBranches(null);
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Не удалось сохранить партию.');
        }
    }

    const visibleBranches = branches?.filter(branch =>
        [branch.category, branch.title, branch.assembly].filter(Boolean).join(' ').toLowerCase().includes(branchQuery.trim().toLowerCase()));

    function updateText(value: string) {
        setText(value);
        setImported(null);
        setModelModifications(null);
        setReport(null);
        setError('');
    }

    function selectBranch(branch: CatalogBranch) {
        try {
            const batch = JSON.parse(text.replace(/^\uFEFF/, ''));
            if (!batch || Array.isArray(batch) || typeof batch !== 'object' ||
                !batch.target || Array.isArray(batch.target) || typeof batch.target !== 'object') {
                throw new Error('Missing target');
            }
            delete batch.target.branchIds;
            batch.target.branches = [branch];
            updateText(JSON.stringify(batch, null, 2));
        } catch {
            setError('Для подстановки ветки нужен корректный JSON с объектом target.');
        }
    }

    async function loadFile(file: File) {
        setReport(null);
        setError('');
        if (file.size > maxBatchBytes) {
            setError('Файл превышает 5 МБ.');
            return;
        }
        setReadingFile(true);
        try {
            updateText(await file.text());
        } catch {
            setError('Не удалось прочитать файл.');
        } finally {
            setReadingFile(false);
        }
    }

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!text.trim() || busy) return;
        setPending(true);
        setImported(null);
        setModelModifications(null);
        setReport(null);
        setError('');
        try {
            if (new TextEncoder().encode(text).byteLength > maxBatchBytes) throw new Error('JSON превышает 5 МБ.');
            let batch: unknown;
            try {
                batch = JSON.parse(text.replace(/^\uFEFF/, ''));
            } catch {
                throw new Error('Некорректный JSON. Проверьте данные в поле.');
            }
            const state = storage.getState();
            const catalog = createCatalogSnapshot(state);
            const parsed = batchBranchesSchema.safeParse(batch);
            if (parsed.success) {
                const available = catalog.catalogBranches ?? [];
                const resolveBranches = (row: z.infer<typeof branchFieldsSchema>) => {
                    if (!row.branches) return row;
                    return { ...row, branches: row.branches.map(branch => {
                        const category = branch.category.trim();
                        const existing = available.find(item => item.category === category) ?? available.find(item =>
                            getCatalogCategoryLabel(item.category, catalog.catalogCategoryLabels).trim().toLowerCase() === category.toLowerCase());
                        const section = getCatalogSection(existing?.category ?? getStandardCatalogCategoryKey(category) ?? category);
                        return resolveCatalogBranch(state, section, { ...branch, assembly: branch.assembly ?? undefined });
                    }) };
                };
                const parts = parsed.data.parts.map((value, index) => {
                    const row = branchFieldsSchema.safeParse(value);
                    if (!row.success) return value;
                    try {
                        return resolveBranches(row.data);
                    } catch (error) {
                        throw new Error('Строка ' + (index + 1) + ' · ' + (error instanceof Error ? error.message : 'Не удалось определить ветку.'));
                    }
                });
                batch = { ...parsed.data, target: resolveBranches(parsed.data.target), parts };
            }
            const target = (batch as { target?: { brandSlug?: unknown; modelSlug?: unknown } } | null)?.target;
            if (typeof target?.brandSlug === 'string' && typeof target.modelSlug === 'string') {
                const matches = catalog.masterModels.filter(model =>
                    model.brandSlug === target.brandSlug && model.modelSlug === target.modelSlug);
                if (matches.length === 1) {
                    setModelModifications(matches[0].modifications.map(({ id, name }) => ({ id, name })));
                }
            }
            const response = await fetch('/api/catalog/parts/preview', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ catalog: catalogForPreview(catalog), batch, section }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Не удалось проверить партию.');
            setCheckedCatalog(catalogSignature(catalog));
            setReport(result);
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Не удалось проверить партию.');
        } finally {
            setPending(false);
        }
    }

    return (
        <details className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4" onToggle={event => setOpen(event.currentTarget.open)}>
            <summary className="cursor-pointer font-semibold">{isFluids ? 'Импорт масел и технических жидкостей' : 'Импорт запчастей и OEM-номеров'}</summary>
            <form onSubmit={submit} className="mt-4 space-y-3 text-sm">
                {open && <PartsImportTemplate section={section} disabled={busy} onInsert={updateText} />}
                <label className="block space-y-2">
                    <span className="block font-medium">{isFluids ? 'Вставьте JSON с партией масел и жидкостей' : 'Вставьте JSON с партией запчастей'}</span>
                    <textarea value={text} onChange={event => updateText(event.currentTarget.value)} rows={9}
                        spellCheck={false} required disabled={busy} placeholder="Вставьте JSON или выберите образец для модификации"
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-sm" />
                </label>
                <label className="block space-y-2">
                    <span className="block font-medium">Или откройте JSON-файл</span>
                    <input type="file" accept=".json,application/json" disabled={busy}
                        className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:border-[var(--border)] file:px-3 file:py-2"
                        onChange={event => {
                            const file = event.currentTarget.files?.[0];
                            event.currentTarget.value = '';
                            if (file) void loadFile(file);
                        }} />
                </label>
                <p className="text-[var(--text-muted)]">
                    Укажите модель и модификации в <code>target</code>. Задайте общий путь через <code>target.branches</code>
                    или отдельные пути через <code>branches</code> у {isFluids ? 'жидкостей' : 'деталей'}. Уровни пути: <code>category</code> → <code>title</code> → <code>assembly</code>.
                    Новые ветки создаются при подтверждении импорта.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                    <button type="submit" disabled={!text.trim() || busy}
                        className="rounded-xl bg-[var(--btn-primary)] px-4 py-2 font-semibold text-[var(--btn-primary-text)] disabled:opacity-50">
                        {pending ? 'Проверяем…' : 'Проверить партию'}
                    </button>
                </div>
                {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
                <details className="rounded-xl border border-[var(--border)] p-3"
                    onToggle={event => {
                        if (event.currentTarget.open) {
                            const catalogBranches = createCatalogSnapshot().catalogBranches ?? [];
                            setBranches(catalogBranches.filter(branch => getCatalogSection(branch.category) === section));
                        }
                    }}>
                    <summary className="cursor-pointer font-medium">Ветки текущего каталога</summary>
                    {branches && (
                        <div className="mt-2 space-y-2">
                            <label className="block space-y-1">
                                <span className="block">Найти ветку по названию, категории или узлу</span>
                                <input type="search" value={branchQuery} onChange={event => setBranchQuery(event.currentTarget.value)}
                                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2" />
                            </label>
                            {visibleBranches?.length ? (
                                <ul className="max-h-60 space-y-2 overflow-y-auto">
                                    {visibleBranches.map(branch => <li key={JSON.stringify(branch)} className="flex flex-wrap items-start justify-between gap-2">
                                        <code className="select-all break-all">{JSON.stringify(branch)}</code>
                                        <button type="button" disabled={busy} onClick={() => selectBranch(branch)}
                                            className="text-[var(--link)] hover:underline disabled:opacity-50">Выбрать эту ветку</button>
                                    </li>)}
                                </ul>
                            ) : <p>Подходящих веток нет.</p>}
                            <p className="text-[var(--text-muted)]">Выбранная ветка заменит общий путь в target. Отдельные пути {isFluids ? 'жидкостей' : 'деталей'} сохранятся.</p>
                        </div>
                    )}
                </details>
                {modelModifications && (
                    <details open={Boolean(error)} className="rounded-xl border border-[var(--border)] p-3">
                        <summary className="cursor-pointer font-medium">ID модификаций выбранной модели</summary>
                        {modelModifications.length ? (
                            <ul className="mt-2 max-h-52 space-y-2 overflow-y-auto">
                                {modelModifications.map(({ id, name }) => <li key={id}>
                                    {name} · <code className="select-all break-all">{id}</code>
                                </li>)}
                            </ul>
                        ) : <p className="mt-2">У модели пока нет модификаций.</p>}
                        <p className="mt-2 text-[var(--text-muted)]">
                            Укажите нужные ID в <code>compatibleModifications</code> и в ключах{' '}
                            <code>{isFluids ? 'fillCapacitiesByModification' : 'installationsByModification'}</code>.
                        </p>
                    </details>
                )}
            </form>
            {report && (
                <div className="mt-4 space-y-3 text-sm">
                    <p role="status" className="font-semibold">
                        {report.valid ? 'Партия прошла проверку' : 'В партии есть ошибки'} · строк в отчёте: {report.rows.length}
                    </p>
                    <section aria-label="Применимость партии" className="space-y-1">
                        <p className="font-medium">
                            {report.appliesToAllModifications ? 'Применимость ко всем модификациям модели' : 'Модификации для импорта'}
                        </p>
                        {report.targetModifications.length > 0 && <ul className="max-h-52 space-y-1 overflow-y-auto">
                            {report.targetModifications.map(({ id, name, engine }) => <li key={id}>
                                {name}{engine && <> · двигатель {engine}</>}
                            </li>)}
                        </ul>}
                    </section>
                    {imported === null && !!report.newBranches?.length && <ul className="space-y-1">
                        {report.newCategories.map(category => <li key={category}>
                            Будет создана категория · {getCatalogCategoryLabel(category)}
                        </li>)}
                        {report.newBranches.map(branch => <li key={JSON.stringify(branch)}>
                            Будет создана ветка · {getCatalogCategoryLabel(branch.category)} → {branch.title}{branch.assembly && ' → ' + branch.assembly}
                        </li>)}
                    </ul>}
                    {report.valid && imported === null && <button type="button" onClick={applyImport} disabled={busy}
                        className="rounded-xl bg-[var(--btn-primary)] px-4 py-2 font-semibold text-[var(--btn-primary-text)] disabled:opacity-50">
                        Подтвердить импорт
                    </button>}
                    {imported !== null && <p role="status" className="font-semibold">{isFluids ? 'Жидкости сохранены' : 'Детали сохранены'} · строк: {imported}</p>}
                    {report.errors.length > 0 && <ul className="space-y-1 text-[var(--danger)]">
                        {report.errors.map(({ row, message }) => <li key={`${row}:${message}`}>Строка {row} · {message}</li>)}
                    </ul>}
                    <ol className="max-h-96 space-y-2 overflow-y-auto">
                        {report.rows.map(row => {
                            const crosses = row.oemCrossesToAdd ?? row.catalogPartPayload?.part.oemCrosses;
                            return <li key={row.row} className="space-y-1 rounded-xl border border-[var(--border)] p-3">
                                <p className="font-medium">{row.row}. {row.part.brand} {row.part.article} · {row.part.name} · {row.part.isOem ? 'OEM' : row.part.fluidAnalogDetached ? 'Самостоятельная жидкость' : 'аналог'}</p>
                                {row.placements.map(({ branch, action, applicabilityToAdd }) => <p key={JSON.stringify(branch)}>
                                    {branch.title}{branch.assembly && ` → ${branch.assembly}`} · {action === 'create' ? 'новая карточка' : 'существующая карточка'}
                                    {!!applicabilityToAdd?.length && ` · добавить применимость: ${applicabilityToAdd.join(', ')}`}
                                </p>)}
                                {row.part.fluidSpec && <p>Вязкость или допуск · {row.part.fluidSpec}</p>}
                                {row.part.packageVolumeLiters && <p>Упаковка · {row.part.packageVolumeLiters} л</p>}
                                {Object.entries(row.catalogPartPayload?.fillCapacitiesByModification ?? {}).flatMap(([id, amount]) =>
                                    fluidFillOptions(amount).map(option => <p key={id + ':' + option.method}>
                                        Заправочный объём · {report.targetModifications.find(modification => modification.id === id)?.name ?? id} · {formatFluidFillOption(option)}
                                    </p>)
                                )}
                                {!!crosses?.length && <p>OEM-кроссы · {crosses.join(', ')}</p>}
                                {row.warnings.map(warning => <p key={warning} className="text-[var(--text-muted)]">{warning}</p>)}
                            </li>;
                        })}
                    </ol>
                </div>
            )}
        </details>
    );
}
