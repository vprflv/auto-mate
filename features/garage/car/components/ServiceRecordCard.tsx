import type { ServiceRecord } from '@/types';
import { ChevronRight } from 'lucide-react';

type Props = {
    record: ServiceRecord;
    onOpen: () => void;
};

export default function ServiceRecordCard({ record, onOpen }: Props) {
    return (
        <button
            type="button"
            aria-haspopup="dialog"
            onClick={onOpen}
            className="flex h-24 w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)]/30 bg-[var(--card)] px-4 text-left transition-colors hover:border-[var(--link)] hover:bg-[var(--bg-elevated)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link)] sm:px-5"
        >
            <span className="min-w-0">
                <span className="block truncate text-base font-semibold text-[var(--text)] sm:text-lg">
                    {record.title}
                </span>
                <span className="mt-1 flex flex-wrap items-baseline gap-x-3 text-sm text-[var(--text-muted)]">
                    <time dateTime={record.date}>{new Date(record.date).toLocaleDateString('ru-RU')}</time>
                    {record.mileage != null && <span>{record.mileage.toLocaleString('ru-RU')} км</span>}
                </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-[var(--link)]" aria-hidden="true" />
        </button>
    );
}
