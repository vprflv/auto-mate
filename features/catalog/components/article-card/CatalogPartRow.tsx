import { formatFillCapacity } from '@/features/catalog/lib/fluidFillCapacities';
import { installationKey } from '@/features/catalog/lib/partInstallations';
import PartCardPhoto from '@/features/garage/components/PartCardPhoto';
import { PartInstallationBadge } from '@/features/garage/components/PartInstallationBadge';
import { BuyPartAction } from '@/features/price/components/BuyPartAction';
import type { CatalogArticle } from '@/types/catalog/catalog';

import { CatalogFitmentList } from './CatalogFitmentList';
import { CopyNumberButton } from './CopyNumberButton';

type Props = {
    article: CatalogArticle;
    onShowAnalogs: () => void;
    carId?: string;
    originalNumber: string;
    alreadyAdded: boolean;
    onAdd: () => void;
    onRemove: () => void;
};

export function CatalogPartRow({
    article,
    onShowAnalogs,
    carId,
    originalNumber,
    alreadyAdded,
    onAdd,
    onRemove,
}: Props) {
    const photo = article.image?.trim();

    return (
        <article className="flex h-full min-w-0 flex-col rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-sm transition-colors hover:border-[var(--link)]">
            <div className="flex flex-1 flex-col p-3">
                <PartCardPhoto key={photo} src={photo} />
                <div className="space-y-2 px-1 pb-1 pt-3">
                    <h4 className="break-words text-base font-semibold leading-snug text-[var(--text)]">
                        {article.name}
                    </h4>

                    {article.oem ? (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-xs text-[var(--text-muted)]">Артикул</span>
                            <span className="min-w-0 break-all font-mono text-sm font-medium text-[var(--text)]">{article.oem}</span>
                            <CopyNumberButton value={article.oem} />
                        </div>
                    ) : (
                        <p className="text-xs text-[var(--text-muted)]">Артикул не указан</p>
                    )}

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
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={alreadyAdded ? onRemove : onAdd}
                        className={`rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                            alreadyAdded
                                ? 'bg-[var(--danger)]/10 text-[var(--danger)] hover:bg-[var(--danger)]/20'
                                : 'bg-[var(--btn-primary)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]'
                        }`}
                    >
                        {alreadyAdded ? 'Убрать из личного каталога' : 'В личный каталог'}
                    </button>
                    {carId && <BuyPartAction carId={carId} name={article.name} brand={article.brand} article={article.oem} />}
                </div>

                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2 text-xs">
                    <button type="button" aria-haspopup="dialog" onClick={onShowAnalogs}
                        className="font-semibold text-[var(--link)] hover:underline">
                        Посмотреть аналоги
                    </button>
                    <details className="min-w-0 text-[var(--text-muted)]">
                        <summary className="cursor-pointer hover:text-[var(--text)]">Применимость</summary>
                        <div className="mt-2 space-y-2">
                            {article.appliesToCurrentCar !== undefined && (
                                <p>
                                    {article.appliesToCurrentCar
                                        ? 'Подтверждена для вашей модификации.'
                                        : 'Для вашей модификации пока не подтверждена.'}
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
