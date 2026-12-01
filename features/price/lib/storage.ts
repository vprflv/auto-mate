'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { emptySupplierCatalog, supplierCatalogSchema, type SupplierCatalog } from './catalog';

const storageKey = 'auto-mate-supplier-catalog-v1';
const updatedEvent = 'supplier-catalog-updated';

function readRaw() {
    return window.localStorage.getItem(storageKey);
}

function parseCatalog(raw: string | null): SupplierCatalog {
    return raw === null ? emptySupplierCatalog : supplierCatalogSchema.parse(JSON.parse(raw));
}

function subscribe(listener: () => void) {
    const onStorage = (event: StorageEvent) => {
        if (!event.key || event.key === storageKey) listener();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(updatedEvent, listener);
    return () => {
        window.removeEventListener('storage', onStorage);
        window.removeEventListener(updatedEvent, listener);
    };
}

function getSnapshot() {
    try {
        return readRaw();
    } catch {
        return undefined;
    }
}

export function useSupplierCatalog() {
    const raw = useSyncExternalStore(subscribe, getSnapshot, () => null);
    return useMemo(() => {
        try {
            return raw === undefined ? null : parseCatalog(raw);
        } catch {
            return null;
        }
    }, [raw]);
}

export function updateSupplierCatalog(update: (catalog: SupplierCatalog) => SupplierCatalog) {
    let current: SupplierCatalog;
    try {
        current = parseCatalog(readRaw());
    } catch {
        throw new Error('Не удалось прочитать каталог поставщиков в этом браузере.');
    }
    const next = update(current);
    window.localStorage.setItem(storageKey, JSON.stringify(next));
    window.dispatchEvent(new Event(updatedEvent));
}
