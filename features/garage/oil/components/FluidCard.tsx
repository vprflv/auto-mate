'use client';

import Image from 'next/image';
import { Package, Trash2 } from 'lucide-react';

import type { CarFluidItem } from '@/types/oil';
import { PrepareForServiceButton } from '@/features/garage/components/ServicePreparation';
import FluidPlaceholderIcon, { type FluidPlaceholderVariant } from './FluidPlaceholderIcon';

type Props = {
    item: CarFluidItem;
    onClick: () => void;
    onDelete?: (id: string) => void;
};

export default function FluidCard({
                                      item,
                                      onClick,
                                      onDelete,
                                  }: Props) {
    const photo = item.photos?.[0];
    const categoryLabel = item.categoryLabel?.trim().toLocaleLowerCase('ru') ?? '';
    const isEngineOil = item.category === 'engineOil'
        || categoryLabel === 'моторное масло';
    const isTransmission = item.category === 'gearboxOil'
        || categoryLabel.includes('трансмисс')
        || /(?:^|[^а-яё])(?:акпп|мкпп)(?:$|[^а-яё])/u.test(categoryLabel);
    const isBrakeFluid = item.category === 'brakeFluid'
        || categoryLabel.includes('тормозн');
    const placeholderVariant: FluidPlaceholderVariant | null = isEngineOil
        ? 'engineOil'
        : isTransmission
            ? 'transmission'
            : isBrakeFluid
                ? 'brakeFluid'
                : null;

    return (
        <div className="relative flex h-full flex-col rounded-2xl border border-[var(--border)] bg-[var(--card)] transition-colors hover:border-[var(--btn-primary)]">
            <button
                type="button"
                onClick={onClick}
                className="flex w-full flex-1 flex-col overflow-hidden rounded-2xl text-left"
            >
                <div className="flex aspect-[4/3] w-full shrink-0 items-center justify-center bg-[var(--bg-elevated)]">
                    {photo ? (
                        <Image
                            src={photo}
                            alt={item.name}
                            width={400}
                            height={300}
                            className="h-full w-full object-contain"
                        />
                    ) : placeholderVariant ? (
                        <FluidPlaceholderIcon variant={placeholderVariant} />
                    ) : (
                        <Package className="size-10 text-[var(--text-dim)]" aria-hidden="true" />
                    )}
                </div>

                <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <h4 className="break-words text-base font-semibold leading-snug text-[var(--text)] max-sm:text-2xl">
                                {item.name}
                            </h4>

                            {item.brand && (
                                <p className="mt-1 break-words text-xs text-[var(--text-muted)] max-sm:text-sm">
                                    {item.brand}
                                </p>
                            )}
                        </div>

                        {item.volume && (
                            <span className="shrink-0 text-xs font-medium text-[var(--link)] max-sm:text-sm">
                                {item.volume}
                            </span>
                        )}
                    </div>

                    {item.oemNumber && (
                        <p className="mt-2 break-all text-xs text-[var(--text-muted)] max-sm:text-sm">
                            Артикул{' '}
                            <span className="font-mono font-medium text-[var(--text)] max-sm:text-base">
                                {item.oemNumber}
                            </span>
                        </p>
                    )}
                    {item.spec && item.spec !== item.oemNumber && (
                        <p className="mt-2 line-clamp-2 text-xs leading-snug text-[var(--text-muted)] max-sm:text-sm">
                            {item.spec}
                        </p>
                    )}
                </div>
            </button>

            <div className="mx-4 flex gap-2 border-t border-[var(--border)] py-3">
                <PrepareForServiceButton source={{ itemType: 'fluid', item }} />
            </div>

            {onDelete && (
                <button
                    type="button"
                    aria-label={`Удалить ${item.name}`}
                    onClick={() => onDelete(item.id)}
                    className="absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--card)] text-[var(--text-muted)] shadow-sm transition-colors hover:border-[var(--danger)] hover:text-[var(--danger)]"
                >
                    <Trash2
                        size={18}
                        aria-hidden="true"
                    />
                </button>
            )}
        </div>
    );
}
