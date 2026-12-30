import { toast } from 'sonner';
import { restoreGarageMedia, splitGarageMedia } from './media';
import type { AccountGarageSnapshot, GarageSnapshot } from './garageTypes';
import { confirmedGuestGarage, finishGuestGarageTransfer, getPendingGuestGarage, guestGarageTransferRequested, mergeGuestGarage } from './guestGarageTransfer';

type Scope = { accountId: string; revision: number; saved: GarageSnapshot; current: GarageSnapshot; pending?: Promise<void> };
let scope: Scope | null = null;
const endpoint = '/api/garage';
const mediaKey = (id: string) => `automate-garage-media:${id}`;

export function notifyGarageUpdated() {
    window.dispatchEvent(new Event('garage-updated'));
    window.dispatchEvent(new Event('automate:garage-updated'));
}

async function loadAccount(accountId: string, signal?: AbortSignal) {
    const response = await fetch(endpoint, { signal, cache: 'no-store' });
    if (!response.ok) throw new Error('Не удалось открыть гараж аккаунта.');
    const data: AccountGarageSnapshot = await response.json();
    if (data.accountId !== accountId) throw new Error('Сменился аккаунт. Обновите страницу.');
    const { cars, records, revision } = data;
    let snapshot = { cars, records };
    try {
        const media = localStorage.getItem(mediaKey(accountId));
        if (media) snapshot = restoreGarageMedia(snapshot, JSON.parse(media));
    } catch {
        // A damaged photo cache does not prevent opening the garage.
    }
    return { snapshot, revision };
}

async function saveAccount(accountId: string, revision: number, snapshot: GarageSnapshot) {
    const cars = snapshot.cars.map(car => {
        const partsCatalogSections = car.partsCatalog?.sections ?? car.partsCatalogSections;
        const fluidsCatalogSections = car.fluids?.sections ?? car.fluidsCatalogSections;
        if (partsCatalogSections === undefined && fluidsCatalogSections === undefined) return car;
        return {
            ...car,
            ...(partsCatalogSections !== undefined ? { partsCatalogSections } : {}),
            ...(fluidsCatalogSections !== undefined ? { fluidsCatalogSections } : {}),
        };
    });
    const response = await fetch(endpoint, { method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId, revision, ...snapshot, cars }) });
    return { response, result: await response.json() };
}

async function transferGuestGarage(accountId: string, current: Awaited<ReturnType<typeof loadAccount>>, guest: GarageSnapshot, signal: AbortSignal) {
    for (let attempt = 0; attempt < 3; attempt++) {
        signal.throwIfAborted();
        const merged = mergeGuestGarage(current.snapshot, guest);
        const { media: guestMedia } = splitGarageMedia(guest);
        const { snapshot, media } = splitGarageMedia(merged);
        if (merged.cars.length !== current.snapshot.cars.length || merged.records.length !== current.snapshot.records.length) {
            const { response, result } = await saveAccount(accountId, current.revision, snapshot);
            if (response.status === 409) {
                if (attempt === 2) break;
                current = await loadAccount(accountId, signal);
                continue;
            }
            if (!response.ok) throw new Error('Не удалось сохранить гостевой гараж.');
            current = { snapshot: merged, revision: result.revision };
        }
        signal.throwIfAborted();
        const attachments = { ...guestMedia, ...media };
        if (Object.keys(attachments).length) {
            localStorage.setItem(mediaKey(accountId), JSON.stringify(attachments));
        }
        return { ...current, snapshot: restoreGarageMedia(current.snapshot, attachments) };
    }
    throw new Error('Гараж изменился в другом окне.');
}

export async function openGarageScope(accountId: string | null, signal: AbortSignal, onTransfer?: (cars: GarageSnapshot['cars']) => void | Promise<void>) {
    scope = null;
    if (accountId) {
        let current = await loadAccount(accountId, signal);
        signal.throwIfAborted();
        try {
            const guest = getPendingGuestGarage(accountId);
            if (guest) {
                current = await transferGuestGarage(accountId, current, guest, signal);
                signal.throwIfAborted();
                scope = { accountId, revision: current.revision, saved: current.snapshot, current: current.snapshot };
                const ids = new Set(guest.cars.map(car => car.id));
                await onTransfer?.(current.snapshot.cars.filter(car => ids.has(car.id)));
                if (signal.aborted) return;
                const confirmed = confirmedGuestGarage(current.snapshot, guest);
                const keptChanges = finishGuestGarageTransfer(accountId, confirmed) ||
                    confirmed.cars.length !== guest.cars.length || confirmed.records.length !== guest.records.length;
                if (confirmed.cars.length || confirmed.records.length) toast.success('Гостевой гараж перенесён в ваш аккаунт.');
                if (keptChanges) toast.info('Некоторые изменения остались в гостевом гараже этого браузера.');
            }
        } catch {
            signal.throwIfAborted();
            current = await loadAccount(accountId, signal);
            toast.warning('Перенос ещё не завершён. Гостевые данные остались в этом браузере.', {
                action: { label: 'Повторить', onClick: () => window.dispatchEvent(new Event(guestGarageTransferRequested)) },
            });
        }
        signal.throwIfAborted();
        scope = { accountId, revision: current.revision, saved: current.snapshot, current: current.snapshot };
    }
    notifyGarageUpdated();
}

export async function refreshAccountGarage(accountId: string, signal: AbortSignal) {
    const current = scope;
    if (!current || current.accountId !== accountId || current.pending || current.saved !== current.current) return;
    const revision = current.revision;
    const latest = await loadAccount(accountId, signal);
    if (signal.aborted || scope !== current || current.pending || current.saved !== current.current ||
        current.revision !== revision || latest.revision <= revision) return;
    current.revision = latest.revision;
    current.saved = latest.snapshot;
    current.current = latest.snapshot;
    notifyGarageUpdated();
}

export function getGarageAccountId() {
    return scope?.accountId ?? null;
}

export function readAccountGarage() {
    return scope ? structuredClone(scope.current) : null;
}

export function writeAccountGarage(changes: Partial<GarageSnapshot>) {
    if (!scope) return false;
    const current = scope;
    current.current = { ...current.current, ...changes };
    notifyGarageUpdated();
    // Collect synchronous updates to the car and its service record in a single save.
    queueMicrotask(() => {
        if (scope === current) void flushGarageChanges()?.catch(() => {});
    });
    return true;
}

async function saveChanges(current: Scope) {
    try {
        while (scope === current && current.saved !== current.current) {
            const draft = current.current;
            const { snapshot, media } = splitGarageMedia(draft);
            const savedSnapshot = splitGarageMedia(current.saved).snapshot;
            if (JSON.stringify(snapshot) !== JSON.stringify(savedSnapshot)) {
                const { response, result } = await saveAccount(current.accountId, current.revision, snapshot);
                if (!response.ok) {
                    if (response.status === 409 && scope === current) {
                        const latest = await loadAccount(current.accountId).catch(() => null);
                        if (latest) { current.saved = latest.snapshot; current.revision = latest.revision; }
                    }
                    throw new Error(result.message || 'Не удалось сохранить гараж.');
                }
                current.revision = result.revision;
            }
            current.saved = draft;
            try {
                localStorage.setItem(mediaKey(current.accountId), JSON.stringify(media));
            } catch {
                if (scope === current) toast.error('Гараж сохранён. В браузере не хватило места для фото.');
            }
        }
    } catch (error) {
        if (scope === current) {
            current.current = current.saved;
            notifyGarageUpdated();
            toast.error(error instanceof Error ? error.message : 'Не удалось сохранить гараж.');
        }
        throw error;
    }
}

export function flushGarageChanges(): Promise<void> | undefined {
    const current = scope;
    if (!current || current.saved === current.current) return current?.pending;
    current.pending ??= saveChanges(current).finally(() => { current.pending = undefined; });
    return current.pending;
}
