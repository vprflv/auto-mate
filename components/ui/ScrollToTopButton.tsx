'use client';

import { useSyncExternalStore } from 'react';
import { ArrowUp } from 'lucide-react';

function subscribeToScroll(onChange: () => void) {
    window.addEventListener('scroll', onChange, { passive: true });
    window.addEventListener('resize', onChange);
    return () => {
        window.removeEventListener('scroll', onChange);
        window.removeEventListener('resize', onChange);
    };
}

function isScrolledDown() {
    return window.scrollY >= window.innerHeight;
}

export default function ScrollToTopButton() {
    const visible = useSyncExternalStore(subscribeToScroll, isScrolledDown, () => false);

    if (!visible) return null;

    return (
        <button
            type="button"
            aria-label="Наверх страницы"
            title="Наверх страницы"
            onClick={() => window.scrollTo({
                top: 0,
                behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
            })}
            className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 z-30 grid size-11 place-items-center rounded-full border border-[var(--border)] bg-[var(--btn-primary)] text-[var(--btn-primary-text)] shadow-md transition-colors hover:bg-[var(--btn-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link)] sm:right-6"
        >
            <ArrowUp size={21} aria-hidden="true" />
        </button>
    );
}
