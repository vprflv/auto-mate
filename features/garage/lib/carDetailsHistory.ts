import type { CarSection } from '@/features/garage/car/types/types';

const sections: readonly CarSection[] = ['overview', 'catalog', 'ai-catalog', 'service', 'add-service', 'edit', 'danger'];

export const emptyPartPath = {
    partCategory: null,
    partSubcategory: null,
    partNode: null,
    partSection: null,
};

export function getCarSection(value: string | null): CarSection {
    return sections.find(section => section === value) ?? 'overview';
}

function currentCatalogHistory() {
    const state = window.history.state;
    // Entries from before a reload may restore another Next.js page.
    return state?.carrDocumentTime === window.performance.timeOrigin
        ? { previousEntry: state.carrPreviousUrl, depth: state.carrCatalogDepth ?? 0 }
        : { previousEntry: undefined, depth: 0 };
}

export function updateCarDetailsQuery(values: Record<string, string | null>, mode: 'push' | 'replace' | 'up' | 'catalog-level' = 'push') {
    const url = new URL(window.location.href);
    const previousUrl = url.pathname + url.search + url.hash;
    for (const [key, value] of Object.entries(values)) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
    }
    const nextUrl = url.pathname + url.search + url.hash;
    if (nextUrl === previousUrl) return;

    const { previousEntry, depth: catalogDepth } = currentCatalogHistory();
    if (mode === 'up' && previousEntry === nextUrl) {
        window.history.back();
    } else if (mode === 'push' || mode === 'catalog-level') {
        window.history.pushState({
            carrDocumentTime: window.performance.timeOrigin,
            carrPreviousUrl: previousUrl,
            carrCatalogDepth: mode === 'catalog-level' ? catalogDepth + 1 : 0,
        }, '', nextUrl);
    } else {
        window.history.replaceState({
            carrDocumentTime: window.performance.timeOrigin,
            carrPreviousUrl: previousEntry,
            carrCatalogDepth: catalogDepth,
        }, '', nextUrl);
    }
}

let pendingRootNavigation: (() => void) | undefined;

export function replaceCatalogRoot(navigate: () => void) {
    rewindCatalogLevels(currentCatalogHistory().depth, navigate);
}

export function rewindCatalogLevels(levels: number, navigate: () => void) {
    const depth = Math.min(levels, currentCatalogHistory().depth);
    if (!depth) {
        navigate();
        return;
    }

    const alreadyPending = Boolean(pendingRootNavigation);
    pendingRootNavigation = navigate;
    if (alreadyPending) return;

    const pathname = window.location.pathname;
    window.addEventListener('popstate', () => {
        const replaceRoot = pendingRootNavigation;
        pendingRootNavigation = undefined;
        if (window.location.pathname === pathname) replaceRoot?.();
    }, { once: true });
    window.history.go(-depth);
}
