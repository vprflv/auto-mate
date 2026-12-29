import type { ReactNode } from 'react';
import { ChevronRight, FolderTree } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getPartSectionIcon } from '../utils/partSectionIcons';
import styles from './CarPartsSectionCard.module.css';

export type PartSectionIconProps = {
    name?: string;
    subcategoryId?: string;
    parentName?: string;
    className?: string;
};

export function PartSectionIcon({ name = '', subcategoryId = '', parentName, className = 'size-20' }: PartSectionIconProps) {
    const icon = getPartSectionIcon(name, subcategoryId, parentName);
    return (
        <span
            aria-hidden="true"
            className={cn(styles.icon, 'inline-block shrink-0 self-center', className)}
            style={{ maskPosition: icon.position, maskImage: icon.image ? `url('${icon.image}')` : undefined, maskSize: icon.image ? 'contain' : undefined }}
        />
    );
}

type Props = {
    name: string;
    subcategoryId: string;
    parentName?: string;
    countLabel: string;
    onOpen: () => void;
    custom?: boolean;
    action?: ReactNode;
};

export default function CarPartsSectionCard({ name, countLabel, onOpen, custom, action }: Props) {
    return (
        <div className="relative flex w-full min-w-0 rounded-2xl border border-[var(--btn-primary)] bg-[var(--bg-elevated)] shadow-sm transition-shadow hover:border-[var(--link)] hover:shadow-md">
            <button
                type="button"
                onClick={onOpen}
                className="group flex min-h-52 min-w-0 flex-1 flex-col items-start gap-3 rounded-2xl p-3 md:min-h-56 md:p-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--btn-primary)]"
            >
                <span
                    aria-hidden="true"
                    className="grid aspect-square w-full max-w-24 shrink-0 self-center place-items-center rounded-[28%] border border-[var(--link)]/20 bg-[var(--link)]/10 text-[var(--link)] md:max-w-28"
                >
                    <FolderTree className="size-1/2" strokeWidth={1.6} />
                </span>

                <span className="flex min-h-7 w-full min-w-0 items-center justify-center text-center">
                    <span className="min-w-0 wrap-anywhere text-base font-semibold leading-snug text-[var(--text)] md:text-lg">
                        {custom && <span className="mr-1 text-[var(--link)]" aria-hidden="true">★</span>}
                        {name}
                    </span>
                </span>

                <span className={cn(
                    'mt-auto flex min-h-9 w-full items-center justify-between gap-2 border-t border-[var(--border)] pt-2 text-xs text-[var(--text-muted)]',
                    action && 'max-md:pr-10'
                )}>
                    {countLabel}
                    <ChevronRight
                        size={17}
                        className={cn(
                            'shrink-0 text-[var(--link)] motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5',
                            action && 'max-md:hidden'
                        )}
                        aria-hidden="true"
                    />
                </span>
            </button>

            {action && <div className="absolute right-2 top-2 max-md:bottom-1 max-md:right-1 max-md:top-auto">{action}</div>}
        </div>
    );
}
