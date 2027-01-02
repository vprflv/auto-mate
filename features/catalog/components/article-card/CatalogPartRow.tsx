import { BookmarkCheck, BookmarkPlus, Check } from 'lucide-react';
import { formatFillCapacity, getNodeFluidCategory } from '@/features/catalog/lib/fluidFillCapacities';
import { compactAnalogArticleNumber } from '@/features/catalog/lib/catalogArticleNumber';
import { installationKey } from '@/features/catalog/lib/partInstallations';
import PartCardPhoto from '@/features/garage/components/PartCardPhoto';
import { PartSectionIcon, type PartSectionIconProps } from '@/features/garage/parts/components/CarPartsSectionCard';
import { PartInstallationBadge } from '@/features/garage/components/PartInstallationBadge';
import FluidPlaceholderIcon from '@/features/garage/oil/components/FluidPlaceholderIcon';
import type { CatalogArticle, CatalogSection } from '@/types/catalog/catalog';

import CatalogArticleTrust from '../CatalogTrustBadge';
import { CatalogFitmentList } from './CatalogFitmentList';
import { CopyNumberButton } from './CopyNumberButton';
import { CatalogArticleDetailsTrigger, openDetailsFromCard } from './CatalogArticleDetailsTrigger';

type Props = {
    article: CatalogArticle;
    section: CatalogSection;
    onShowDetails: () => void;
    originalNumber: string;
    alreadyAdded: boolean;
    onAdd: () => void;
    onRemove: () => void;
    showPersonalAction?: boolean;
    analogCount?: number;
    showAllOem?: boolean;
    sectionIcon?: PartSectionIconProps;
};

export function CatalogPartRow({
    article,
    section,
    onShowDetails,
    originalNumber,
    alreadyAdded,
    onAdd,
    onRemove,
    showPersonalAction = true,
    analogCount,
    showAllOem,
    sectionIcon,
}: Props) {
    const SaveIcon = alreadyAdded ? BookmarkCheck : BookmarkPlus;
    const photo = article.image?.trim();
    const number = article.isOem ? article.oem : compactAnalogArticleNumber(article, section) ?? article.oem;
    const fluidCategory = section === 'fluids'
        ? getNodeFluidCategory({ title: sectionIcon?.name ?? '' })
            ?? getNodeFluidCategory({ title: sectionIcon?.parentName ?? '' })
        : null;
    const fluidPlaceholder = fluidCategory === 'engineOil'
        ? 'engineOil'
        : fluidCategory === 'gearboxOil'
            ? 'transmission'
            : fluidCategory === 'brakeFluid'
                ? 'brakeFluid'
                : null;

    const numberRow = article.oem ? (
        <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
                <span className="shrink-0 text-xs text-[var(--text-muted)]">{article.isOem ? 'OEM:' : 'Артикул:'}</span>
                <span title={number !== article.oem ? article.oem : undefined}
                    className="min-w-0 break-all font-mono text-sm font-semibold text-[var(--link)]">{number}</span>
                <CopyNumberButton value={article.oem} />
            </div>
            {showAllOem && (
                <button type="button" aria-haspopup="dialog" onClick={onShowDetails}
                    className="shrink-0 rounded-sm px-1 py-1.5 text-xs font-semibold text-[var(--link)] underline decoration-dashed underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link)]">
                    Все OEM
                </button>
            )}
        </div>
    ) : (
        <p className="text-xs text-[var(--text-muted)]">{article.isOem ? 'OEM-номер не указан' : 'Артикул не указан'}</p>
    );

    return (
        <article onClick={event => openDetailsFromCard(event, onShowDetails)}
            className="flex h-full min-w-0 cursor-pointer flex-col rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-sm transition-colors hover:border-[var(--link)]">
            <div className="flex flex-1 flex-col p-3">
                <PartCardPhoto
                    key={photo}
                    src={photo}
                    placeholder={article.isOem ? (
                        <span aria-hidden="true" className="inline-flex items-center gap-2 rounded-xl border border-[var(--link)]/30 bg-[var(--link)]/10 px-3 py-2 text-[var(--link)]">
                            <span className="font-mono text-lg font-bold tracking-wider">OEM</span>
                            <span className="grid size-5 place-items-center rounded-full bg-[var(--link)] text-[var(--card)]">
                                <Check size={13} strokeWidth={2.75} />
                            </span>
                        </span>
                    ) : fluidPlaceholder ? (
                        <FluidPlaceholderIcon variant={fluidPlaceholder} className="size-24 sm:size-28" />
                    ) : (
                        <PartSectionIcon {...sectionIcon} />
                    )}
                />
                <div className="space-y-2 px-1 pb-1 pt-3">
                    {numberRow}
                    <h4 className="break-words text-xs font-semibold leading-snug text-[var(--text)]">
                        <CatalogArticleDetailsTrigger name={article.name} onOpen={onShowDetails} />
                    </h4>

                    <CatalogArticleTrust article={article} />

                    {article.brand && <p className="break-words text-xs text-[var(--text-muted)]">{article.brand}</p>}
                    {article.fluidAnalogDetached ? (
                        <p className="text-xs text-[var(--text-muted)]">Совместимая жидкость</p>
                    ) : originalNumber && (
                        <p className="break-words text-xs text-[var(--text-muted)]">Аналог для OEM {originalNumber}</p>
                    )}
                    {article.fluidSpec && <p className="text-sm">{article.fluidSpec}</p>}
                    {article.packageVolumeLiters !== undefined && (
                        <p className="text-sm">Упаковка · {formatFillCapacity(article.packageVolumeLiters)}</p>
                    )}
                    {article.installationOptions?.map(position => (
                        <PartInstallationBadge key={installationKey(position)} value={position} />
                    ))}
                </div>
            </div>

            <div className="mx-4 space-y-3 border-t border-[var(--border)] pb-3 pt-2.5">
                {showPersonalAction && (
                    <button
                        type="button"
                        onClick={alreadyAdded ? onRemove : onAdd}
                        aria-label={alreadyAdded ? 'Сохранено. Убрать из личного каталога' : 'Сохранить в личный каталог'}
                        title={alreadyAdded ? 'Убрать из личного каталога' : 'Сохранить в личный каталог'}
                        className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link)] ${
                            alreadyAdded
                                ? 'bg-[var(--link)]/10 text-[var(--link)] hover:bg-[var(--link)]/20'
                                : 'bg-[var(--btn-primary)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]'
                        }`}
                    >
                        <SaveIcon size={16} aria-hidden="true" />
                        {alreadyAdded ? 'Сохранено' : 'Сохранить'}
                    </button>
                )}

                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2 text-xs">
                    {analogCount !== undefined && <span className="text-[var(--text-muted)]">Аналогов: {analogCount}</span>}
                    <details className="min-w-0 text-[var(--text-muted)]">
                        <summary className="cursor-pointer hover:text-[var(--text)]">Применимость</summary>
                        <div className="mt-2 space-y-2">
                            {article.appliesToCurrentCar !== undefined && (
                                <p>
                                    {article.appliesToCurrentCar
                                        ? 'В каталоге указана для этой модификации.'
                                        : 'В каталоге пока не указана для этой модификации.'}
                                </p>
                            )}
                            <CatalogFitmentList items={article.fitments ?? []} />
                        </div>
                    </details>
                </div>
            </div>
        </article>
    );
}
