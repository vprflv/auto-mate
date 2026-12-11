'use client';

import { Pencil } from 'lucide-react';
import PartCardPhoto from '@/features/garage/components/PartCardPhoto';

import { PartInstallationBadge } from '@/features/garage/components/PartInstallationBadge';
import { BuyPartAction } from '@/features/price/components/BuyPartAction';
import type { CarPartItem } from '@/types';

type Props = {
    carId: string;
    item: CarPartItem;
    onEdit: (item: CarPartItem) => void;
};

export default function CarPartItemCard({ carId, item, onEdit }: Props) {
    const article = item.analogNumber?.trim() || item.oemNumber?.trim();
    const photo = item.photo?.trim();
    const hasQuantity = item.quantity !== undefined && item.quantity > 1;

    return (
        <article className="flex h-full min-w-0 flex-col rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-sm transition-colors hover:border-[var(--link)]">
            <button
                type="button"
                onClick={() => onEdit(item)}
                className="group flex w-full flex-1 flex-col rounded-2xl p-3 text-left"
            >
                <span className="sr-only">Изменить запчасть</span>
                <PartCardPhoto key={photo} src={photo}>
                    <span className="absolute right-2 top-2 grid size-8 place-items-center rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--text-muted)] transition-colors group-hover:text-[var(--link)]">
                        <Pencil size={14} aria-hidden="true" />
                    </span>
                </PartCardPhoto>

                <span className="flex w-full min-w-0 flex-col gap-2 px-1 pb-1 pt-3">
                    <span className="break-words text-base font-semibold leading-snug text-[var(--text)]">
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

            <div className="mx-4 grid border-t border-[var(--border)] pb-3 pt-2.5">
                <BuyPartAction carId={carId} name={item.name} brand={item.brand} article={article} />
            </div>
        </article>
    );
}
