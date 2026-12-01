'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/features/auth/components/AuthProvider';
import { loadPublishedCatalogIndex } from '@/features/catalog/lib/publishedCatalogClient';
import { openGarageScope } from '@/features/garage/lib/accountGarage';
import { guestGarageTransferRequested } from '@/features/garage/lib/guestGarageTransfer';
import { linkTransferredGarageCars } from '@/features/admin/lib/system-store/actions/cars';

type Status = { loading: boolean; error: string; scopeKey: string; retry: () => void };
const GarageAccountContext = createContext<Status>({ loading: true, error: '', scopeKey: '', retry: () => {} });

export function useGarageAccountStatus() {
    return useContext(GarageAccountContext);
}

export function GarageLoadError({ error, retry }: Pick<Status, 'error' | 'retry'>) {
    return <div className="mx-auto max-w-5xl space-y-3 px-6 py-6 text-sm">
        <p role="alert" className="text-[var(--danger)]">{error}</p>
        <button type="button" onClick={retry} className="rounded-xl bg-[var(--btn-primary)] px-4 py-2 font-semibold text-[var(--btn-primary-text)]">Повторить</button>
    </div>;
}

export function GarageAccountBoundary({ children }: { children: ReactNode }) {
    const { user, loading: authLoading } = useAuth();
    const pathname = usePathname();
    const accountId = user?.id ?? null;
    const ownerName = user?.name ?? '';
    const ownerEmail = user?.email ?? '';
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<{ accountId: string | null; attempt: number; error: string } | null>(null);

    useEffect(() => {
        const reload = () => setAttempt(value => value + 1);
        window.addEventListener(guestGarageTransferRequested, reload);
        return () => window.removeEventListener(guestGarageTransferRequested, reload);
    }, []);

    useEffect(() => {
        if (authLoading) return;
        const controller = new AbortController();
        const onTransfer = accountId ? async (cars: Parameters<typeof linkTransferredGarageCars>[0]) => {
            await loadPublishedCatalogIndex();
            if (!controller.signal.aborted) linkTransferredGarageCars(cars, { id: accountId, name: ownerName, email: ownerEmail });
        } : undefined;
        void openGarageScope(accountId, controller.signal, onTransfer).then(() => {
            if (!controller.signal.aborted) setResult({ accountId, attempt, error: '' });
        }, error => {
            if (!controller.signal.aborted) setResult({ accountId, attempt, error: error instanceof Error ? error.message : 'Не удалось открыть гараж.' });
        });
        return () => controller.abort();
    }, [accountId, authLoading, attempt, ownerName, ownerEmail]);

    const matches = result?.accountId === accountId && result.attempt === attempt;
    const loading = authLoading || !matches;
    const error = !loading ? result.error : '';
    const retry = () => setAttempt(value => value + 1);
    const garage = pathname === '/garage' || pathname.startsWith('/garage/');

    return <GarageAccountContext.Provider value={{ loading, error, scopeKey: JSON.stringify([accountId, attempt]), retry }}>
        {garage && loading ? <p role="status" className="mx-auto max-w-5xl px-6 py-10 text-[var(--text-muted)]">Загрузка гаража…</p>
            : garage && error ? <GarageLoadError error={error} retry={retry} />
            : children}
    </GarageAccountContext.Provider>;
}
