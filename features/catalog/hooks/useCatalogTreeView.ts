'use client';

import { useEffect, useState } from 'react';
import type { CatalogTreeExpansions } from '../components/CatalogTree';

type TreeView = { selectedId: string | null; expansions: CatalogTreeExpansions };

function loadTreeView(key: string): TreeView {
    try {
        const saved: Partial<TreeView> | null = JSON.parse(sessionStorage.getItem(key) ?? 'null');
        if (saved && typeof saved === 'object') {
            return {
                selectedId: typeof saved.selectedId === 'string' ? saved.selectedId : null,
                expansions: saved.expansions && typeof saved.expansions === 'object' ? saved.expansions : {},
            };
        }
    } catch {
        // The catalog remains usable when session storage is unavailable.
    }
    return { selectedId: null, expansions: {} };
}

export function useCatalogTreeView(key: string) {
    const [treeView, setTreeView] = useState(() => loadTreeView(key));
    useEffect(() => {
        try {
            sessionStorage.setItem(key, JSON.stringify(treeView));
        } catch {
            // Expansion still works for the current page.
        }
    }, [key, treeView]);
    return [treeView, setTreeView] as const;
}
