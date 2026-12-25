'use client';

import { Pencil, Trash2 } from 'lucide-react';
import { ConfirmDeleteDialog } from '@/components/ui/ConfirmDeleteDialog';
import PartCardPhoto from '@/features/garage/components/PartCardPhoto';

import { PartInstallationBadge } from '@/features/garage/components/PartInstallationBadge';
import { BuyPartAction } from '@/features/price/components/BuyPartAction';
import { PrepareForServiceButton } from '@/features/garage/components/ServicePreparation';
import type { CarPartItem } from '@/types';
import { getSubcategoryLabel } from '@/features/garage/lib/getSubcategories';
import { cleanPartAssembly } from '../utils/personalPartAssemblies';
import { PartSectionIcon } from './CarPartsSectionCard';
import styles from './CarPartItemCard.module.css';

type Props = {
    carId: string;
    item: CarPartItem;
    onEdit: (item: CarPartItem) => void;
    onDelete: (id: string) => boolean;
};

export default function CarPartItemCard({ carId, item, onEdit, onDelete }: Props) {
    const article = item.analogNumber?.trim() || item.oemNumber?.trim();
    const photo = item.photo?.trim();
    const subcategoryId = item.subcategory || 'other';
    const subcategoryName = getSubcategoryLabel(item.category, subcategoryId);
    const assemblyName = cleanPartAssembly(item.assembly);
    const placeholder = (
        <PartSectionIcon
            name={assemblyName || subcategoryName}
            subcategoryId={subcategoryId}
            parentName={assemblyName ? subcategoryName : undefined}
        />
    );
    const hasQuantity = item.quantity !== undefined && item.quantity > 1;

    return (
        <article className={`${styles.card} flex h-full min-w-0 flex-col rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-sm transition-colors hover:border-[var(--link)]`}>
            <button
                type="button"
                onClick={() => onEdit(item)}
                className="group flex w-full flex-1 flex-col rounded-2xl p-3 text-left max-sm:p-5"
            >
                <span className="sr-only">Изменить запчасть</span>
                <PartCardPhoto key={photo} src={photo} placeholder={placeholder}>
                    <span className="absolute right-2 top-2 grid size-8 place-items-center rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--text-muted)] transition-colors group-hover:text-[var(--link)]">
                        <Pencil size={14} aria-hidden="true" />
                    </span>
                </PartCardPhoto>

                <span className="flex w-full min-w-0 flex-col gap-2 px-1 pb-1 pt-3 max-sm:pt-4">
                    <span className="break-words text-base font-semibold leading-snug text-[var(--text)] max-sm:text-xl">
                        {item.name}
                    </span>

                    {article ? (
                        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="text-xs text-[var(--text-muted)]">Артикул</span>
                            <span className="min-w-0 break-all font-mono text-sm font-medium text-[var(--text)]">
                                {article}
                            </span>
                        </span>
                    ) : (
                        <span className="text-xs text-[var(--text-muted)]">Артикул не указан</span>
                    )}

                    {(item.brand || hasQuantity) && (
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 break-words text-xs text-[var(--text-muted)]">
                            {item.brand && <span className="min-w-0">{item.brand}</span>}
                            {hasQuantity && <span>{item.quantity} шт.</span>}
                        </span>
                    )}

                    <PartInstallationBadge value={item} />
                </span>
            </button>

            <div className="mx-4 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pb-3 pt-2.5 max-sm:mx-5 max-sm:pb-4 max-sm:pt-3">
                <PrepareForServiceButton source={{ itemType: 'part', item }} />
                <BuyPartAction carId={carId} name={item.name} brand={item.brand} article={article} />
                <ConfirmDeleteDialog
                    title={`Удалить запчасть «${item.name}»?`}
                    description="Запчасть будет удалена из личного каталога автомобиля."
                    onConfirm={() => onDelete(item.id)}
                >
                    <button
                        type="button"
                        aria-label={`Удалить запчасть «${item.name}»`}
                        title="Удалить запчасть"
                        className="ml-auto grid size-11 shrink-0 place-items-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-red-500/10 hover:text-[var(--danger)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--danger)]"
                    >
                        <Trash2 size={18} aria-hidden="true" />
                    </button>
                </ConfirmDeleteDialog>
            </div>
        </article>
    );
}
