export type AdminAccount = {
    id: string;
    accountNumber: number;
    name: string;
    createdAt: string;
    blockedAt: string | null;
    cars: AdminAccountCar[];
};

export type AdminAccountCar = {
    id: string;
    make: string;
    model: string;
    year: number;
    nickname: string | null;
    addedAt: string;
    catalogLabel: string;
};

export async function fetchAdminAccount<T>(path: string, options?: RequestInit): Promise<T> {
    const response = await fetch('/api/admin/users' + path, options);
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.message ?? 'Не удалось выполнить запрос.');
    return data as T;
}

export async function fetchAdminData<T>(path: string, signal: AbortSignal, failureMessage: string): Promise<T> {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal.aborted) cancel();
    else signal.addEventListener('abort', cancel, { once: true });

    let timedOut = false;
    const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, 15_000);
    try {
        const response = await fetch('/api/admin' + path, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data?.message ?? failureMessage);
        return data as T;
    } catch (error) {
        if (timedOut) throw new Error('Сервер не ответил вовремя. Повторите загрузку.');
        if (signal.aborted) throw error;
        if (error instanceof TypeError || error instanceof SyntaxError) throw new Error(failureMessage, { cause: error });
        throw error;
    } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', cancel);
    }
}

export function formatAdminAccountDate(value: string) {
    return new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium' }).format(new Date(value));
}
