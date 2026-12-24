'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Copy } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { toast } from 'sonner';
import type { CarCatalogPreference, CatalogBranch, CatalogPartPayload } from '@/types';
import type { CatalogSection } from '@/types/catalog/catalog';
import { z } from 'zod';
import { fluidFillOptions, formatFluidFillOption } from '@/features/catalog/lib/fluidFillCapacities';
import type { CatalogVinMatch } from '@/features/garage/add/lib/catalogVinRules';
import { catalogBranchKey, catalogBranchLabel } from '@/features/admin/lib/system-store/catalogBranches';
import { getCatalogSection } from '@/features/catalog/lib/catalogSections';
import { getCatalogCategoryLabel, getStandardCatalogCategoryKey } from '@/features/admin/lib/system-store/categoryLabels';
import { resolveCatalogBranch } from '@/features/admin/lib/system-store/actions/createCatalogBranch';
import { storage } from '@/features/admin/lib/system-store/storage';
import { createCatalogSnapshot } from '../lib/catalogSnapshot';
import { PartsImportTemplate } from './PartsImportTemplate';
import { buildPartsImportTemplate } from '../lib/partsImportTemplates';
import { bindPartsImportScope, checkPartsImportBranch, partsImportBranchSchema } from '../lib/scopedPartsImport';

const maxBatchBytes = 5 * 1024 * 1024;

const branchFieldsSchema = z.object({
    branches: z.array(partsImportBranchSchema).optional(),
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

type ImportResult = {
    count: number;
    alreadyPresent: {
        row: number;
        brand: string;
        article: string;
        name: string;
        branches: CatalogBranch[];
    }[];
};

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
        placements: { branch: CatalogBranch; action: 'create' | 'existing'; applicabilityToAdd?: string[] }[];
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
        catalogNodes: catalogNodes.map(({ id, brandSlug, modelSlug, category, title, assembly, path, allowedModificationIds, fillCapacitiesByModification, items }) => ({
            id, brandSlug, modelSlug, category, title, assembly, path, allowedModificationIds, fillCapacitiesByModification,
            items: items.map(({ brand, article, name, isOem, fluidAnalogDetached, fluidSpec, packageVolumeLiters, installation, compatibleModifications, oemCross, oemCrosses }) => ({
                brand, article, name, isOem, fluidAnalogDetached, fluidSpec, packageVolumeLiters, installation, compatibleModifications, oemCross, oemCrosses,
            })),
        })),
    };
}

function catalogSignature(catalog: ReturnType<typeof createCatalogSnapshot>) {
    return JSON.stringify([catalogForPreview(catalog), catalog.catalogCategoryLabels]);
}

export function PartsImportPreview({ section, selection, branch, onClose }: {
    section: CatalogSection;
    selection: CatalogVinMatch;
    branch?: CatalogBranch;
    onClose: () => void;
}) {
    const isFluids = section === 'fluids';
    const { model, modification } = selection;
    const jsonFieldId = useId();
    const scope: CarCatalogPreference = { brandSlug: model.brandSlug, modelSlug: model.modelSlug, modificationId: modification.id };
    const branchKey = branch ? catalogBranchKey(branch) : null;
    const [text, setText] = useState(() => branch ? buildPartsImportTemplate(model, [modification.id], section, branch, {}) : '');
    const [readingFile, setReadingFile] = useState(false);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const [preview, setPreview] = useState<{ report: PreviewReport; branchKey: string | null } | null>(null);
    const report = preview?.branchKey === branchKey ? preview.report : null;

    const [checkedCatalog, setCheckedCatalog] = useState('');
    const [checkedBatch, setCheckedBatch] = useState<unknown>(null);
    const [imported, setImported] = useState<ImportResult | null>(null);
    const resultRef = useRef<HTMLElement>(null);
    const [fluidActions, setFluidActions] = useState<Record<number, FluidAction | undefined>>({});
    const busy = pending || readingFile;
    const matchedRows = report?.rows.filter(row => row.matches?.length) ?? [];
    const activeRows = report?.rows.filter(row => fluidActions[row.row] !== 'skip') ?? [];
    const pendingErrors = report?.errors.filter(({ row, replaceable }) =>
        fluidActions[row] !== 'skip' && !(replaceable && fluidActions[row])) ?? [];
    const skipped = (report?.rows.length ?? 0) - activeRows.length;
    const canImport = Boolean(report && activeRows.length > 0 && !pendingErrors.length && (isFluids || report.valid));
    const branchesToCreate = report?.newBranches.filter(branch => activeRows.some(row =>
        row.placements.some(placement => catalogBranchKey(placement.branch) === catalogBranchKey(branch)))) ?? [];

    useEffect(() => {
        if (imported) resultRef.current?.scrollIntoView({ block: 'start' });
    }, [imported]);

    async function applyImport() {
        if (busy || !canImport || checkedBatch === null || imported !== null) return;

        setError('');
        setPending(true);

        try {
            if (catalogSignature(createCatalogSnapshot()) !== checkedCatalog) {
                setPreview(null);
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
                body: JSON.stringify({ batch: checkedBatch, section, scope, branch, ...(fluidDecisions.length && { fluidDecisions }) }),
            });
            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || 'Не удалось сохранить партию.');
            }

            setImported({ count: result.count, alreadyPresent: result.alreadyPresent ?? [] });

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

    function updateText(value: string) {
        setText(value);
        setCheckedBatch(null);
        setFluidActions({});
        setImported(null);
        setPreview(null);
        setError('');
    }

    async function copyJson() {
        try {
            await navigator.clipboard.writeText(text);
            toast.success('JSON скопирован');
        } catch {
            toast.error('Не удалось скопировать JSON');
        }
    }

    async function loadFile(file: File) {
        setPreview(null);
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
        setPreview(null);
        setError('');
        try {
            if (new TextEncoder().encode(text).byteLength > maxBatchBytes) throw new Error('JSON превышает 5 МБ.');
            let batch: unknown;
            try {
                batch = JSON.parse(text.replace(/^\uFEFF/, ''));
            } catch {
                throw new Error('Некорректный JSON. Проверьте данные в поле.');
            }
            batch = bindPartsImportScope(batch, scope, branch);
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
                        return resolveCatalogBranch(state, section, branch, model);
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
            if (branch) checkPartsImportBranch(batch, branch);
            const response = await fetch('/api/catalog/parts/preview', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ catalog: catalogForPreview(catalog), batch, section }),
            });
            const result = await response.json();
            if (!response.ok || result.error) throw new Error(result.error || 'Не удалось проверить партию.');
            setCheckedCatalog(catalogSignature(catalog));
            setCheckedBatch(batch);
            setPreview({ report: result, branchKey });
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Не удалось проверить партию.');
        } finally {
            setPending(false);
        }
    }

    return (
        <Dialog.Root open onOpenChange={open => { if (!open && !busy) onClose(); }}>
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-[300] bg-black/60" />
                <Dialog.Content className="fixed left-1/2 top-1/2 z-[301] max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 text-[var(--text)]">
                    <header className="flex items-start justify-between gap-3">
                        <Dialog.Title className="font-semibold">{isFluids ? 'Импорт жидкостей из JSON' : 'Импорт запчастей из JSON'}</Dialog.Title>
                        <Dialog.Close asChild><button type="button" disabled={busy} className="text-sm text-[var(--link)] hover:underline">Закрыть</button></Dialog.Close>
                    </header>
                    <Dialog.Description className="mt-1 text-sm text-[var(--text-muted)]">
                        {model.brandName} {model.modelName} · {modification.name}
                        {branch && ' · ' + [getCatalogCategoryLabel(branch.category, storage.getState().catalogCategoryLabels), catalogBranchLabel(branch)].filter(Boolean).join(' → ')}
                    </Dialog.Description>
                    <form onSubmit={submit} className="mt-4 space-y-3 text-sm">
                        <PartsImportTemplate section={section} selection={selection} branch={branch}
                            disabled={busy} onInsert={updateText} />
                        <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <label htmlFor={jsonFieldId} className="font-medium">
                                    {isFluids ? 'Вставьте JSON с партией масел и жидкостей' : 'Вставьте JSON с партией запчастей'}
                                </label>
                                <button type="button" disabled={!text.trim()} onClick={copyJson}
                                    aria-label="Скопировать JSON" title="Скопировать JSON"
                                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--link)] focus-visible:outline-2 focus-visible:outline-[var(--link)] disabled:opacity-50">
                                    <Copy className="size-4" aria-hidden="true" />
                                </button>
                            </div>
                            <textarea id={jsonFieldId} value={text} onChange={event => updateText(event.currentTarget.value)} rows={9}
                                spellCheck={false} required disabled={busy} placeholder="Вставьте готовый JSON или выберите шаблон"
                                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-sm" />
                        </div>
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
                            {branch ? 'Пример заполнен для открытого раздела. В JSON можно указать его дочерние разделы.' :
                                'Модель и модификация подставляются из каталога. Для отдельных позиций можно указать свой путь в branches.'}
                        </p>
                        <div className="flex flex-wrap items-center gap-3">
                            <button type="submit" disabled={!text.trim() || busy}
                                className="rounded-xl bg-[var(--btn-primary)] px-4 py-2 font-semibold text-[var(--btn-primary-text)] disabled:opacity-50">
                                {pending ? 'Проверяем…' : 'Проверить партию'}
                            </button>
                        </div>
                        {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
                    </form>
                    {imported && <section ref={resultRef} aria-label="Итог импорта"
                        className="mt-4 space-y-3 rounded-xl border border-[var(--border)] p-3 text-sm">
                        <p role="status" className="font-semibold">
                            Импорт завершён · обработано строк: {imported.count} · уже были для этой модификации: {imported.alreadyPresent.length}
                        </p>
                        {imported.alreadyPresent.length > 0 && <ul aria-label="Уже были в каталоге этой модификации"
                            className="max-h-64 space-y-2 overflow-y-auto">
                            {imported.alreadyPresent.map(({ row, brand, article, name, branches }) => (
                                <li key={row} className="space-y-1 break-words rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/10 p-3">
                                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                                        <p className="font-medium">Строка {row} · {brand} {article} · {name}</p>
                                        <span className="text-xs font-semibold text-[var(--danger)]">Уже в каталоге</span>
                                    </div>
                                    {branches.map(branch => <p key={catalogBranchKey(branch)} className="text-[var(--text-muted)]">
                                        {[getCatalogCategoryLabel(branch.category), catalogBranchLabel(branch)].filter(Boolean).join(' → ')}
                                    </p>)}
                                </li>
                            ))}
                        </ul>}
                    </section>}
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
                                    Будет создан раздел · {[getCatalogCategoryLabel(branch.category), catalogBranchLabel(branch)].filter(Boolean).join(' → ')}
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
                                            {catalogBranchLabel(branch) || getCatalogCategoryLabel(branch.category)} · {action === 'create' ? 'новая карточка' : 'существующая карточка'}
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
                                                <p className="text-[var(--text-muted)]">{catalogBranchLabel(match.branch) || getCatalogCategoryLabel(match.branch.category)}</p>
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
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
