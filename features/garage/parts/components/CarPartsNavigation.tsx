'use client';

import { useEffect, useRef, useState } from 'react';
import type { UIEvent } from 'react';
import CarPartsCategoryView from '@/features/garage/parts/components/CarPartsCategoryView';

type CategoryOption = {
    id: string;
    label: string;
    isCustom?: boolean;
};

type Props = {
    variant: 'mobile' | 'desktop';
    categories: CategoryOption[];
    activeCategory: string | null;
    onOpenCategory: (id: string) => void;
    onCreateCategory: () => void;
    onDeleteCategory: (id: string) => void;
};

const normalizeName = (value: string): string =>
    value
        .trim()
        .replace(/\s+/g, ' ')
        .toLocaleLowerCase('ru');

const PRESET_CATEGORY_NAMES = new Set(
    [
        'Двигатель',
        'Трансмиссия',
        'Электрика',
        'Топливная система',
        'Ходовая часть',
        'Кузов',
        'Салон',
    ].map(normalizeName)
);

export default function CarPartsNavigation({
                                               variant,
                                               categories,
                                               activeCategory,
                                               onOpenCategory,
                                               onCreateCategory,
                                               onDeleteCategory,
                                           }: Props) {
    const hideScrollbarTimer = useRef<number | null>(null);
    const [horizontalScrolling, setHorizontalScrolling] = useState(false);
    const [scrollbar, setScrollbar] = useState({ width: 100, left: 0 });

    useEffect(() => () => {
        if (hideScrollbarTimer.current !== null) window.clearTimeout(hideScrollbarTimer.current);
    }, []);

    function handleHorizontalScroll(event: UIEvent<HTMLDivElement>) {
        const viewport = event.currentTarget;
        const maxScroll = viewport.scrollWidth - viewport.clientWidth;
        if (maxScroll <= 0) return;

        const width = Math.min(100, Math.max(18, viewport.clientWidth / viewport.scrollWidth * 100));
        setScrollbar({
            width,
            left: viewport.scrollLeft / maxScroll * (100 - width),
        });
        setHorizontalScrolling(true);
        if (hideScrollbarTimer.current !== null) window.clearTimeout(hideScrollbarTimer.current);
        hideScrollbarTimer.current = window.setTimeout(() => setHorizontalScrolling(false), 650);
    }

    // Меняем признак только для отображения в навигации.
    // Исходные категории и данные хука остаются прежними.
    const displayCategories = categories.map((item) => ({
        ...item,
        isCustom:
            Boolean(item.isCustom) &&
            !PRESET_CATEGORY_NAMES.has(
                normalizeName(item.label)
            ),
    }));

    if (variant === 'desktop') {
        return (
            <div className="hidden w-48 shrink-0 border-r border-[var(--border)] bg-[var(--bg-elevated)]/30 md:block">
                <CarPartsCategoryView
                    categories={displayCategories}
                    activeCategory={activeCategory}
                    onOpenCategory={onOpenCategory}
                    onCreateCategory={onCreateCategory}
                    onDeleteCategory={onDeleteCategory}
                />
            </div>
        );
    }

    return (
        <div className="border-b border-[var(--border)] px-4 py-3 md:hidden">
            <div className="relative">
                <div
                    className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    onScroll={handleHorizontalScroll}
                >
                    {displayCategories.map((item) => {
                        const isActive =
                            activeCategory === item.id;

                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() =>
                                    onOpenCategory(item.id)
                                }
                                className={[
                                    'shrink-0 rounded-xl px-3 py-2 text-sm font-medium transition',
                                    isActive
                                        ? 'bg-[var(--btn-primary)] text-[var(--btn-primary-text)]'
                                        : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text)]',
                                ].join(' ')}
                            >
                                {item.isCustom && '★ '}
                                {item.label}
                            </button>
                        );
                    })}

                    <button
                        type="button"
                        onClick={onCreateCategory}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-dashed border-[var(--border)] px-3 py-2 text-sm font-medium text-[var(--text-muted)] transition hover:border-[var(--btn-primary)] hover:text-[var(--text)]"
                    >
                        <span>＋</span>
                        Категория
                    </button>
                </div>
                <div
                    aria-hidden="true"
                    data-visible={horizontalScrolling}
                    className={`pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden rounded-full transition-opacity duration-300 ${horizontalScrolling ? 'opacity-100' : 'opacity-0'}`}
                >
                    <span
                        className="absolute inset-y-0 rounded-full bg-[var(--btn-primary)]"
                        style={{ width: `${scrollbar.width}%`, left: `${scrollbar.left}%` }}
                    />
                </div>
            </div>
        </div>
    );
}

export function MobilePartsCategories({ categories, activeCategory, onOpenCategory, label = 'Категории запчастей', className = 'px-4' }: Pick<
    Props, 'categories' | 'activeCategory' | 'onOpenCategory'
> & { label?: string; className?: string }) {
    if (categories.length === 0) return null;

    return (
        <div className={`border-b border-[var(--border)] py-3 md:hidden ${className}`}>
            <div className="flex snap-x snap-proximity gap-2 overflow-x-auto pb-1 [scrollbar-width:none] empty:hidden [&::-webkit-scrollbar]:hidden" role="group" aria-label={label}>
                {categories.map((item) => {
                    const isActive = activeCategory === item.id;

                    return (
                        <button
                            key={item.id}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => onOpenCategory(item.id)}
                            className={[
                                'min-h-12 max-w-[85%] shrink-0 snap-start wrap-anywhere rounded-xl px-3 py-2 text-left text-base font-medium leading-tight transition focus-visible:-outline-offset-2',
                                isActive
                                    ? 'bg-[var(--bg-elevated)] text-[var(--text)] ring-2 ring-inset ring-[var(--btn-primary)]'
                                    : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text)]',
                            ].join(' ')}
                        >
                            {item.isCustom && '★ '}
                            {item.label}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
