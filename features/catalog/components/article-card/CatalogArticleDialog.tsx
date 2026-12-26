'use client';

import { useId, type RefObject } from 'react';
import { BookmarkMinus, BookmarkPlus } from 'lucide-react';
import type { CatalogArticle, CatalogSection } from '@/types/catalog/catalog';
import { compactAnalogArticleNumber } from '@/features/catalog/lib/catalogArticleNumber';
import { catalogOriginalArticle } from '@/features/catalog/lib/catalogOriginalArticle';
import { catalogProductKey, normalizeArticle } from '@/features/admin/lib/system-store/normalizeArticle';
import { formatFillCapacity } from '@/features/catalog/lib/fluidFillCapacities';
import { installationKey } from '@/features/catalog/lib/partInstallations';
import PartCardPhoto from '@/features/garage/components/PartCardPhoto';
import { PartInstallationBadge } from '@/features/garage/components/PartInstallationBadge';
import CatalogArticleTrust from '../CatalogTrustBadge';
import { CatalogFitmentList } from './CatalogFitmentList';
import { CopyNumberButton } from './CopyNumberButton';

type Props = {
    dialogRef: RefObject<HTMLDialogElement | null>;
    article: CatalogArticle;
    oemItems?: CatalogArticle[];
    isAlreadyAdded: (item: CatalogArticle) => boolean;
    onTogglePersonal: (item: CatalogArticle) => void;
    section: CatalogSection;
    catalogArticles: readonly CatalogArticle[];
    onClose: () => void;
};

export function CatalogArticleDialog({ dialogRef, article, section, catalogArticles, oemItems, isAlreadyAdded, onTogglePersonal, onClose }: Props) {
    const titleId = useId();
    const number = compactAnalogArticleNumber(article, section) ?? article.oem;
    const groups = catalogArticles.filter(group =>
        group.id === article.id || group.variants?.some(variant => variant.id === article.id)
    );

    const oemNumbers = new Map<string, string>();
    const addOem = (number: string) => {
        const key = normalizeArticle(number);
        if (key && !oemNumbers.has(key)) oemNumbers.set(key, number);
    };

    for (const number of article.originalNumbers ?? []) addOem(number);
    for (const group of groups) {
        if (group.isOem || group.canSave === false) addOem(group.oem);
        for (const number of group.originalNumbers ?? []) addOem(number);
    }

    for (const item of oemItems ?? []) addOem(item.oem);
    if (article.isOem && !oemItems) oemNumbers.delete(normalizeArticle(article.oem));

    const actionableOem = new Map((oemItems ?? []).map(item => [normalizeArticle(item.oem), item]));
    for (const group of groups) {
        if (group.isOem && group.canSave !== false && group.oem) {
            const key = normalizeArticle(group.oem);
            if (!actionableOem.has(key)) actionableOem.set(key, group);
        }
    }

    const variants = new Map<string, CatalogArticle>();
    const ownKey = catalogProductKey(article.brand, article.oem);
    for (const variant of [...(article.variants ?? []), ...groups.flatMap(group => group.variants ?? [])]) {
        if (!normalizeArticle(variant.oem)) continue;
        const key = catalogProductKey(variant.brand, variant.oem);
        if (variant.id === article.id || key === ownKey) continue;
        if (!variants.has(key)) variants.set(key, variant);
    }

    function personalAction(item: CatalogArticle) {
        if (item.canSave === false) return null;

        const added = isAlreadyAdded(item);
        const Icon = added ? BookmarkMinus : BookmarkPlus;
        const label = added ? 'Убрать из личного каталога' : 'Сохранить в личный каталог';
        return (
            <button type="button" onClick={() => onTogglePersonal(item)}
                aria-label={`${label}: ${item.oem}`} title={label}
                className="shrink-0 rounded-lg p-1.5 text-[var(--link)] hover:bg-[var(--bg-elevated)] focus-visible:outline-2 focus-visible:outline-[var(--link)]">
                <Icon size={16} aria-hidden="true" />
            </button>
        );
    }

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            onCancel={event => {
                event.preventDefault();
                onClose();
            }}
            onClick={event => {
                if (event.target === event.currentTarget) onClose();
            }}
            className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-2xl overflow-y-auto rounded-3xl border border-[var(--border)] bg-[var(--bg)] p-0 text-[var(--text)] backdrop:bg-black/60"
        >
            <div className="space-y-5 p-5 sm:p-6">
                <header className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                        <h2 id={titleId} className="break-words text-xl font-semibold sm:text-2xl">{article.name}</h2>
                    </div>
                    <button
                        type="button"
                        autoFocus
                        onClick={onClose}
                        className="shrink-0 rounded-xl border border-[var(--border)] px-3 py-2 text-sm"
                    >
                        Закрыть
                    </button>
                </header>

                <section className="grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
                    <PartCardPhoto key={article.image} src={article.image?.trim()} />
                    <div className="min-w-0 space-y-3">
                        {article.brand && <p className="break-words text-base font-semibold">{article.brand}</p>}
                        {article.oem && (
                            <div className="space-y-1">
                                <p className="text-sm text-[var(--text-muted)]">{article.isOem ? 'OEM-номер' : 'Артикул'}</p>
                                <div className="flex items-center gap-1">
                                    <span title={number !== article.oem ? article.oem : undefined}
                                        className="min-w-0 break-all font-mono text-lg font-semibold text-[var(--link)] sm:text-xl">{number}</span>
                                    <CopyNumberButton value={article.oem} size="large" />
                                    {personalAction(article)}
                                </div>
                            </div>
                        )}
                        <CatalogArticleTrust article={article} />
                        {article.installationOptions?.length ? (
                            <div className="flex flex-wrap gap-2">
                                {article.installationOptions.map(position => (
                                    <PartInstallationBadge key={installationKey(position)} value={position} />
                                ))}
                            </div>
                        ) : null}
                        {article.fluidSpec && <p className="break-words text-sm">{article.fluidSpec}</p>}
                        {article.packageVolumeLiters !== undefined && (
                            <p className="text-sm">Упаковка · {formatFillCapacity(article.packageVolumeLiters)}</p>
                        )}
                        {article.note && <p className="whitespace-pre-line break-words text-sm text-[var(--text-muted)]">{article.note}</p>}
                    </div>
                </section>
                <section className="space-y-2">
                    <h3 className="text-base font-semibold">Применимость</h3>
                    {article.appliesToCurrentCar !== undefined && (
                        <p className="text-sm text-[var(--text-muted)]">
                            {article.appliesToCurrentCar
                                ? 'В каталоге указана для этой модификации.'
                                : 'В каталоге пока не указана для этой модификации.'}
                        </p>
                    )}
                    <CatalogFitmentList items={article.fitments ?? []} showAll />
                </section>

                {oemNumbers.size > 0 && (
                    <section className="space-y-2">
                        <h3 className="text-sm font-semibold">Оригинальные номера</h3>
                        <ul className="divide-y divide-[var(--border)]">
                            {[...oemNumbers].map(([key, number]) => {
                                const item = actionableOem.get(key) ?? catalogOriginalArticle(article, number);
                                return (
                                    <li key={key} className="flex min-w-0 items-center gap-1 py-1">
                                        <span className="min-w-0 break-all font-mono text-sm font-semibold text-[var(--link)]">{number}</span>
                                        <CopyNumberButton value={number} />
                                        {personalAction(item)}
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                )}

                <section className="space-y-2">
                    <h3 className="text-sm font-semibold">Аналоги</h3>
                    {variants.size === 0 ? (
                        <p className="text-sm text-[var(--text-muted)]">Аналоги пока не добавлены.</p>
                    ) : (
                        <ul className="divide-y divide-[var(--border)]">
                            {[...variants.entries()].map(([key, variant]) => {
                                const number = compactAnalogArticleNumber(variant, section) ?? variant.oem;
                                return (
                                    <li key={key} className="flex flex-wrap items-center gap-x-2 py-1 text-sm">
                                        {variant.brand && <span className="font-medium">{variant.brand}</span>}
                                        <div className="flex min-w-0 items-center gap-1">
                                            <span title={number !== variant.oem ? variant.oem : undefined} className="min-w-0 break-all font-mono font-semibold text-[var(--link)]">{number}</span>
                                            <CopyNumberButton value={variant.oem} />
                                            {personalAction(variant)}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            </div>
        </dialog>
    );
}
