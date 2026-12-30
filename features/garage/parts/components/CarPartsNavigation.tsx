'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { UIEvent } from 'react';
import { ChevronRight } from 'lucide-react';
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
    const viewportRef = useRef<HTMLDivElement>(null);
    const [horizontalScrolling, setHorizontalScrolling] = useState(false);
    const [scrollbar, setScrollbar] = useState({ width: 100, left: 0 });
    const [canScrollRight, setCanScrollRight] = useState(false);
    const [scrollHintDismissed, setScrollHintDismissed] = useState(false);

    const syncScrollState = useCallback((viewport: HTMLDivElement) => {
        const maxScroll = viewport.scrollWidth - viewport.clientWidth;
        if (maxScroll <= 1) {
            setScrollbar({ width: 100, left: 0 });
            setCanScrollRight(false);
            return;
        }

        const width = Math.min(100, Math.max(18, viewport.clientWidth / viewport.scrollWidth * 100));
        const progress = Math.min(1, Math.max(0, viewport.scrollLeft / maxScroll));
        setScrollbar({ width, left: progress * (100 - width) });
        setCanScrollRight(viewport.scrollLeft < maxScroll - 1);
    }, []);

    useEffect(() => () => {
        if (hideScrollbarTimer.current !== null) window.clearTimeout(hideScrollbarTimer.current);
    }, []);

    useEffect(() => {
        const viewport = viewportRef.current;
        if (!viewport) return;

        const sync = () => syncScrollState(viewport);
        const observer = new ResizeObserver(sync);
        const frame = window.requestAnimationFrame(sync);
        observer.observe(viewport);
        window.addEventListener('resize', sync);

        return () => {
            window.cancelAnimationFrame(frame);
            observer.disconnect();
            window.removeEventListener('resize', sync);
        };
    }, [categories, syncScrollState]);

    function handleHorizontalScroll(event: UIEvent<HTMLDivElement>) {
        const viewport = event.currentTarget;
        const maxScroll = viewport.scrollWidth - viewport.clientWidth;
        setScrollHintDismissed(true);
        syncScrollState(viewport);
        if (maxScroll <= 0) return;

        setHorizontalScrolling(true);
        if (hideScrollbarTimer.current !== null) window.clearTimeout(hideScrollbarTimer.current);
        hideScrollbarTimer.current = window.setTimeout(() => setHorizontalScrolling(false), 650);
    }

    function scrollCategoriesRight() {
        const viewport = viewportRef.current;
        if (!viewport) return;

        setScrollHintDismissed(true);
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        viewport.scrollBy({
            left: Math.max(160, viewport.clientWidth * 0.75),
            behavior: reduceMotion ? 'auto' : 'smooth',
        });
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
                <div className="sticky top-[calc(var(--app-header-height,0px)+1rem)] max-h-[calc(100dvh-var(--app-header-height,0px)-2rem)] overflow-y-auto overscroll-contain">
                    <CarPartsCategoryView
                        categories={displayCategories}
                        activeCategory={activeCategory}
                        onOpenCategory={onOpenCategory}
                        onCreateCategory={onCreateCategory}
                        onDeleteCategory={onDeleteCategory}
                    />
                </div>
            </div>
        );
    }

    return (
        <div className="border-b border-[var(--border)] px-4 py-3 md:hidden">
            <div className="relative">
                <div
                    ref={viewportRef}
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
                                    'inline-flex min-h-12 shrink-0 items-center rounded-2xl px-4 py-3 text-base font-medium leading-tight transition',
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

                </div>
                {canScrollRight && !scrollHintDismissed && (
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-4">
                        <button
                            type="button"
                            onClick={scrollCategoriesRight}
                            aria-label="Показать следующие категории"
                            title="Показать следующие категории"
                            className="pointer-events-auto grid size-11 shrink-0 place-items-center text-[var(--btn-primary)] transition-transform active:scale-95"
                        >
                            <ChevronRight
                                size={32}
                                strokeWidth={3.5}
                                aria-hidden="true"
                                className="motion-safe:animate-pulse"
                            />
                        </button>
                    </div>
                )}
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
