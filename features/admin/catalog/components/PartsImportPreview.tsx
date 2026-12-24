'use client';

import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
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
import { catalogImportBranchesQueryKey } from '../lib/partsImportTemplates';

const maxBatchBytes = 5 * 1024 * 1024;

const branchFieldsSchema = z.object({
    branches: z.array(z.object({ category: z.string(), title: z.string(), assembly: z.string().nullish() })).optional(),
}).passthrough();

const batchBranchesSchema = z.object({
    target: branchFieldsSchema,
    parts: z.array(z.unknown()),
}).passthrough();

type FluidMatch = {
    branch: CatalogBranch;
    name: string;
    fluidSpec: string | null;
    packageVolumeLiters: number | null;
    isOem: boolean;
    fluidAnalogDetached: boolean;
};

type FluidAction = 'skip' | 'replace' | 'keep-both';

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
        matches?: FluidMatch[];
        canReplace?: boolean;
        oemCrossesToAdd?: string[];
        catalogPartPayload?: CatalogPartPayload;
    }[];
    errors: { row: number; message: string; replaceable?: boolean }[];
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
    const queryClient = useQueryClient();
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
    const [checkedBatch, setCheckedBatch] = useState<unknown>(null);
    const [imported, setImported] = useState<number | null>(null);
    const [fluidActions, setFluidActions] = useState<Record<number, FluidAction | undefined>>({});
    const busy = pending || readingFile;
    const matchedRows = report?.rows.filter(row => row.matches?.length) ?? [];
    const activeRows = report?.rows.filter(row => fluidActions[row.row] !== 'skip') ?? [];
    const pendingErrors = report?.errors.filter(({ row, replaceable }) =>
        fluidActions[row] !== 'skip' && !(replaceable && fluidActions[row])) ?? [];
    const skipped = (report?.rows.length ?? 0) - activeRows.length;
    const canImport = Boolean(report && activeRows.length > 0 && !pendingErrors.length && (isFluids || report.valid));
    const branchesToCreate = report?.newBranches.filter(branch => activeRows.some(row =>
        row.placements.some(placement => placement.branch.category === branch.category &&
            placement.branch.title === branch.title && placement.branch.assembly === branch.assembly))) ?? [];

    async function applyImport() {
        if (busy || !canImport || checkedBatch === null || imported !== null) return;

        setError('');
        setPending(true);

        try {
            if (catalogSignature(createCatalogSnapshot()) !== checkedCatalog) {
                setReport(null);
                setCheckedBatch(null);
                throw new Error('Каталог изменился. Проверьте партию ещё раз.');
            }

            const fluidDecisions = matchedRows.flatMap(({ row, matches }) => {
                const action = fluidActions[row];
                return action ? [{ row, action, expectedMatches: action !== 'skip' ? matches : undefined }] : [];
            });
            const response = await fetch('/api/admin/catalog/parts/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ batch: checkedBatch, section, ...(fluidDecisions.length && { fluidDecisions }) }),
            });
            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || 'Не удалось сохранить партию.');
            }

            setImported(result.count);
            setBranches(null);
            void queryClient.invalidateQueries({ queryKey: catalogImportBranchesQueryKey });

            try {
                storage.importCatalogParts(
                    result.target.brandSlug,
                    result.target.modelSlug,
                    result.rows,
                );
            } catch {
                setError('Общий каталог обновлён. Не удалось обновить редактор в этом браузере.');
            }
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Не удалось сохранить партию.');
        } finally {
            setPending(false);
        }
    }

    const visibleBranches = branches?.filter(branch =>
        [branch.category, branch.title, branch.assembly].filter(Boolean).join(' ').toLowerCase().includes(branchQuery.trim().toLowerCase()));

    function updateText(value: string) {
        setText(value);
        setCheckedBatch(null);
        setFluidActions({});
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
        setFluidActions({});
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
            setCheckedBatch(batch);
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
                        spellCheck={false} required disabled={busy} placeholder="Вставьте готовый JSON или заполните универсальный шаблон"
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
                        {pendingErrors.length ? 'Есть строки, требующие решения' : 'Партия прошла проверку'} · строк к импорту: {activeRows.length}
                        {skipped > 0 && ` · пропущено: ${skipped}`}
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
                    {imported === null && branchesToCreate.length > 0 && <ul className="space-y-1">
                        {report.newCategories.filter(category => branchesToCreate.some(branch => branch.category === category)).map(category => <li key={category}>
                            Будет создана категория · {getCatalogCategoryLabel(category)}
                        </li>)}
                        {branchesToCreate.map(branch => <li key={JSON.stringify(branch)}>
                            Будет создана ветка · {getCatalogCategoryLabel(branch.category)} → {branch.title}{branch.assembly && ' → ' + branch.assembly}
                        </li>)}
                    </ul>}
                    {imported === null && <div className="flex flex-wrap gap-2">
                        {canImport && <button type="button" onClick={applyImport} disabled={busy}
                            className="rounded-xl bg-[var(--btn-primary)] px-4 py-2 font-semibold text-[var(--btn-primary-text)] disabled:opacity-50">
                            {skipped ? 'Импортировать без пропущенных' : 'Подтвердить импорт'}
                        </button>}
                        {matchedRows.length > 0 && <button type="button" disabled={busy} onClick={() =>
                            setFluidActions(Object.fromEntries(matchedRows.map(({ row }) => [row, 'skip'] as const)))}
                            className="rounded-xl border border-[var(--border)] px-4 py-2 font-semibold disabled:opacity-50">
                            Пропустить все совпадения
                        </button>}
                    </div>}
                    {imported !== null && <p role="status" className="font-semibold">{isFluids ? 'Жидкости сохранены' : 'Детали сохранены'} · строк: {imported}</p>}
                    {pendingErrors.length > 0 && <ul className="space-y-1 text-[var(--danger)]">
                        {pendingErrors.map(({ row, message }) => <li key={`${row}:${message}`}>Строка {row} · {message}</li>)}
                    </ul>}
                    <ol className="max-h-96 space-y-2 overflow-y-auto">
                        {report.rows.map(row => {
                            const crosses = row.oemCrossesToAdd ?? row.catalogPartPayload?.part.oemCrosses;
                            const action = fluidActions[row.row];
                            return <li key={row.row} className="space-y-2 rounded-xl border border-[var(--border)] p-3">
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
                                {!!row.matches?.length && <div className="space-y-2 rounded-lg bg-[var(--bg-elevated)] p-3">
                                    <p className="font-semibold">{action === 'skip' ? 'Строка пропущена' : 'Есть совпадение по бренду и артикулу'}</p>
                                    {row.matches.map((match, index) => <div key={index} className="space-y-1">
                                        <p className="text-[var(--text-muted)]">{match.branch.title}{match.branch.assembly && ` → ${match.branch.assembly}`}</p>
                                        <div className="grid gap-2 break-words sm:grid-cols-2">
                                            <div>
                                                <p className="font-semibold">В каталоге</p>
                                                <p>{match.name}</p>
                                                {match.fluidSpec && <p>{match.fluidSpec}</p>}
                                                {match.packageVolumeLiters !== null && <p>Упаковка · {match.packageVolumeLiters} л</p>}
                                                <p>{match.isOem ? 'OEM' : match.fluidAnalogDetached ? 'Самостоятельная жидкость' : 'Аналог'}</p>
                                            </div>
                                            <div>
                                                <p className="font-semibold">В JSON</p>
                                                <p>{row.part.name}</p>
                                                {row.part.fluidSpec && <p>{row.part.fluidSpec}</p>}
                                                {row.part.packageVolumeLiters && <p>Упаковка · {row.part.packageVolumeLiters} л</p>}
                                                <p>{row.part.isOem ? 'OEM' : row.part.fluidAnalogDetached ? 'Самостоятельная жидкость' : 'Аналог'}</p>
                                            </div>
                                        </div>
                                    </div>)}
                                    {imported === null && <label className="block space-y-1">
                                        <span className="block font-medium">Действие для строки {row.row}</span>
                                        <select value={action ?? ''} disabled={busy} onChange={event => {
                                            const value = event.currentTarget.value;
                                            setFluidActions(previous => ({
                                                ...previous, [row.row]: value === 'replace' || value === 'keep-both' || value === 'skip' ? value : undefined,
                                            }));
                                        }} className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
                                            <option value="">{report.errors.some(error => error.row === row.row) ? 'Выберите действие' : 'Импортировать строку'}</option>
                                            {row.canReplace && <option value="replace">Заменить данными из JSON</option>}
                                            {row.canReplace && <option value="keep-both">Сохранить обе версии</option>}
                                            <option value="skip">Пропустить строку</option>
                                        </select>
                                    </label>}
                                </div>}
                                {row.warnings.map(warning => <p key={warning} className="text-[var(--text-muted)]">{warning}</p>)}
                            </li>;
                        })}
                    </ol>
                </div>
            )}
        </details>
    );
}
