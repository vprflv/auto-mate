'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { STORAGE_KEY } from '@/features/admin/lib/system-store/defaults';
import type { CatalogImportHistory } from '@/features/admin/lib/system-store/catalogImportHistory';

function subscribe(listener: () => void) {
    const onStorage = (event: StorageEvent) => { if (!event.key || event.key === STORAGE_KEY) listener(); };
    window.addEventListener('storage', onStorage);
    window.addEventListener('system-store-updated', listener);
    return () => {
        window.removeEventListener('storage', onStorage);
        window.removeEventListener('system-store-updated', listener);
    };
}

function snapshot() {
    try {
        return window.localStorage.getItem(STORAGE_KEY);
    } catch {
        return undefined;
    }
}

export function useCatalogImportHistory() {
    const raw = useSyncExternalStore(subscribe, snapshot, () => undefined);
    return useMemo((): CatalogImportHistory | undefined => {
        if (raw === undefined) return undefined;
        try {
            return (raw === null ? undefined : JSON.parse(raw).catalogImportHistory) ?? { total: 0, recent: [] };
        } catch {
            return undefined;
        }
    }, [raw]);
}
