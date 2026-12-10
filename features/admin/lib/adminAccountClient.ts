export type AdminAccount = {
    id: string;
    name: string;
    email: string;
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

export function formatAdminAccountDate(value: string) {
    return new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium' }).format(new Date(value));
}
