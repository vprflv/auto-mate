'use client';

import { cn } from '@/lib/utils';
import styles from './FluidPlaceholderIcon.module.css';

export type FluidPlaceholderVariant = 'engineOil' | 'transmission' | 'brakeFluid';

const variantClass: Record<FluidPlaceholderVariant, string> = {
    engineOil: styles.engineOil,
    transmission: styles.transmission,
    brakeFluid: styles.brakeFluid,
};

type Props = {
    variant: FluidPlaceholderVariant;
    className?: string;
};

export default function FluidPlaceholderIcon({ variant, className = 'size-24 sm:size-28' }: Props) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                styles.icon,
                variantClass[variant],
                'shrink-0',
                className,
            )}
        />
    );
}
