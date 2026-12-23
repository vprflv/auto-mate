import type { ReactElement } from 'react';
import { cn } from '@/lib/utils';

type Props = {
    children: ReactElement[];
    wideCards?: boolean;
};

export default function PersonalCatalogSearchResults({ children, wideCards }: Props) {
    return (
        <section aria-label="Результаты поиска" className="space-y-3 p-4 md:p-5">
            <p role="status" className="text-sm text-[var(--text-muted)]">
                {children.length ? `Найдено: ${children.length}` : 'Ничего не найдено'}
            </p>
            {children.length > 0 && (
                <div className={cn(
                    'grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-3',
                    wideCards && 'max-sm:grid-cols-1 md:grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))]'
                )}>
                    {children}
                </div>
            )}
        </section>
    );
}
