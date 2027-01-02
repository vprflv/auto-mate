'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { UIEvent } from 'react';

export function useHorizontalScrollIndicator<T extends HTMLElement>(
    resetKey?: unknown,
) {
    const hideScrollbarTimer = useRef<number | null>(null);
    const viewportRef = useRef<T>(null);
    const [horizontalScrolling, setHorizontalScrolling] = useState(false);
    const [scrollbar, setScrollbar] = useState({ width: 100, left: 0 });
    const [canScrollRight, setCanScrollRight] = useState(false);
    const [scrollHintDismissed, setScrollHintDismissed] = useState(false);

    const syncScrollState = useCallback((viewport: T) => {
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
    }, [resetKey, syncScrollState]);

    function handleHorizontalScroll(event: UIEvent<T>) {
        const viewport = event.currentTarget;
        const maxScroll = viewport.scrollWidth - viewport.clientWidth;
        setScrollHintDismissed(true);
        syncScrollState(viewport);
        if (maxScroll <= 0) return;

        setHorizontalScrolling(true);
        if (hideScrollbarTimer.current !== null) window.clearTimeout(hideScrollbarTimer.current);
        hideScrollbarTimer.current = window.setTimeout(() => setHorizontalScrolling(false), 650);
    }

    function scrollRight() {
        const viewport = viewportRef.current;
        if (!viewport) return;

        setScrollHintDismissed(true);
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        viewport.scrollBy({
            left: Math.max(160, viewport.clientWidth * 0.75),
            behavior: reduceMotion ? 'auto' : 'smooth',
        });
    }

    return {
        viewportRef,
        horizontalScrolling,
        scrollbar,
        canScrollRight,
        scrollHintDismissed,
        handleHorizontalScroll,
        scrollRight,
    };
}
