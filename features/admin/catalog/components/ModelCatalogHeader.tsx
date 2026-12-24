'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
    ChevronLeft,
    CarFront,
    Check,
    CheckCircle2,
    ClipboardPaste,
    Copy,
    Trash2,
} from 'lucide-react';

import type { StoredMasterModel } from '@/features/admin/lib/system-store/types';
import { ConfirmDeleteDialog } from '@/components/ui/ConfirmDeleteDialog';
import { deleteCatalogModel, getCatalogModelDeletionCounts } from '@/features/admin/lib/system-store/actions/deleteCatalogModel';
import { copyCatalogScheme, pasteCatalogScheme } from '../lib/catalogScheme';

const schemeButtonClass = 'inline-flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors';
const schemeButtonDefault = 'border-[var(--border)] text-[var(--link)] hover:border-[var(--link)]';
const schemeButtonCopied = 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';

interface Props {
    model: StoredMasterModel;
}

export function ModelCatalogHeader({ model }: Props) {
    const router = useRouter();
    const [counts, setCounts] = useState<ReturnType<typeof getCatalogModelDeletionCounts> | null>(null);
    const [deleteError, setDeleteError] = useState('');
    const [schemeCopied, setSchemeCopied] = useState(false);

    function transferScheme(action: 'copy' | 'paste') {
        try {
            if (action === 'copy') {
                copyCatalogScheme(model);
                setSchemeCopied(true);
            } else {
                const added = pasteCatalogScheme(model);
                if (added) toast.success(`Схема вставлена · добавлено разделов: ${added}`);
                else toast.info('Все разделы схемы уже есть в этом каталоге.');
            }
        } catch (error) {
            if (action === 'copy') setSchemeCopied(false);
            toast.error(error instanceof Error ? error.message : 'Не удалось перенести схему каталога.');
        }
    }

    function openDeleteConfirmation() {
        setDeleteError('');
        setCounts(null);
        try {
            setCounts(getCatalogModelDeletionCounts(model));
        } catch (error) {
            setDeleteError(error instanceof Error ? error.message : 'Не удалось открыть подтверждение.');
        }
    }

    function confirmDelete(): boolean {
        if (!counts) return false;
        try {
            deleteCatalogModel(model, counts);
        } catch (error) {
            setDeleteError(error instanceof Error ? error.message : 'Не удалось удалить модель.');
            return false;
        }
        toast.success('Модель удалена из каталога');
        router.replace('/wrkspacr/catalog');
        return true;
    }

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Link
                    href="/wrkspacr/catalog"
                    className="inline-flex items-center gap-1 text-sm font-medium text-[var(--text-muted)] transition hover:text-[var(--link)]"
                >
                    <ChevronLeft className="h-4 w-4" />
                    Назад к списку марок
                </Link>
                <ConfirmDeleteDialog
                    title={`Удалить «${model.brandName} ${model.modelName}» из каталога?`}
                    description="Будут удалены карточка модели, её модификации, VIN-правила и разделы с запчастями и жидкостями."
                    confirmLabel="Удалить модель"
                    onOpen={openDeleteConfirmation}
                    onConfirm={confirmDelete}
                    content={(
                        <div className="mt-3 space-y-2 text-sm">
                            {counts && (
                                <ul className="text-[var(--text-muted)]">
                                    <li>Модификации · {counts.modifications}</li>
                                    <li>VIN-правила и исключения · {counts.vinRules}</li>
                                    <li>Разделы модели · {counts.sections}</li>
                                    <li>Записи запчастей и жидкостей · {counts.items}</li>
                                </ul>
                            )}
                            {deleteError && <p role="alert" className="text-[var(--danger)]">{deleteError}</p>}
                        </div>
                    )}
                >
                    <button type="button" className="inline-flex items-center gap-2 rounded-xl border border-[var(--danger)]/30 px-3 py-2 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger)]/10">
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Удалить модель
                    </button>
                </ConfirmDeleteDialog>
            </div>

            <div className="relative overflow-hidden rounded-3xl border border-[var(--border)]/40 bg-[var(--card)] p-6 shadow-sm sm:p-8">
                <div className="pointer-events-none absolute -right-10 -top-10 text-[var(--bg-elevated)]/50">
                    <CarFront className="h-64 w-64 rotate-12" />
                </div>

                <div className="relative z-10 flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
                    <div className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-3">
                            <h1 className="break-words text-3xl font-extrabold tracking-tight text-[var(--text)]">
                                {model.brandName}{' '}
                                {model.modelName}
                            </h1>

                            {model.verified && (
                                <span className="flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-500">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Эталон
                                </span>
                            )}
                        </div>

                        <p className="text-sm text-[var(--text-muted)]">
                            Годы выпуска:{' '}
                            <span className="text-[var(--text)]">
                                {model.years}
                            </span>
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" className={`${schemeButtonClass} ${schemeCopied ? schemeButtonCopied : schemeButtonDefault}`}
                            onClick={() => transferScheme('copy')}>
                            {schemeCopied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                            <span aria-live="polite">{schemeCopied ? 'Схема скопирована' : 'Скопировать схему'}</span>
                        </button>
                        <button type="button" className={`${schemeButtonClass} ${schemeButtonDefault}`} onClick={() => transferScheme('paste')}>
                            <ClipboardPaste className="size-4" aria-hidden="true" />
                            Вставить схему
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
