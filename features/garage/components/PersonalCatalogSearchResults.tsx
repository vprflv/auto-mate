import type { ReactElement } from 'react';

export default function PersonalCatalogSearchResults({ children }: { children: ReactElement[] }) {
    return (
        <section aria-label="Результаты поиска" className="space-y-3 p-4 md:p-5">
            <p role="status" className="text-sm text-[var(--text-muted)]">
                {children.length ? `Найдено: ${children.length}` : 'Ничего не найдено'}
            </p>
            {children.length > 0 && (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-3">
                    {children}
                </div>
            )}
        </section>
    );
}
