import type { ReactNode } from 'react';
import { ChevronDown, Droplet } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { FluidFillOption } from '@/types/oil';
import { fluidFillMethodLabels, formatFillCapacity } from '../lib/fluidFillCapacities';

type Props = {
    title?: string;
    className?: string;
    children: ReactNode;
};

export default function FillCapacityDetails({ title = 'Справочный заправочный объём', className, children }: Props) {
    return (
        <details className={cn('group rounded-xl border border-[var(--border)] bg-[var(--card)]', className)}>
            <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-xl px-3 py-1.5 text-xs max-sm:min-h-11 font-semibold text-[var(--link)] hover:bg-[var(--bg-elevated)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link)] [&::-webkit-details-marker]:hidden">
                <span className="grid size-6 shrink-0 place-items-center rounded-md bg-[var(--link)]/10">
                    <Droplet size={15} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">{title}</span>
                <ChevronDown size={15} aria-hidden="true" className="shrink-0 group-open:rotate-180 motion-safe:transition-transform" />
            </summary>
            <div className="space-y-2 px-3 pb-3 pt-1">
                {children}
            </div>
        </details>
    );
}

export function FillCapacityRows({ options, hideMethod = false }: { options: FluidFillOption[]; hideMethod?: boolean }) {
    return (
        <dl className="rounded-lg bg-[var(--bg-elevated)] px-3 py-1 text-xs">
            {options.map(({ method, liters }) => (
                <div key={method} className="flex items-baseline gap-2 py-1.5">
                    <dt className="flex min-w-0 flex-1 items-baseline gap-2">
                        <span className="min-w-0 wrap-anywhere">{hideMethod || method === 'unspecified' ? 'Объём' : fluidFillMethodLabels[method]}</span>
                        <span aria-hidden="true" className="min-w-3 flex-1 border-b border-dotted border-[var(--text-dim)]" />
                    </dt>
                    <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums">{formatFillCapacity(liters)}</dd>
                </div>
            ))}
        </dl>
    );
}
