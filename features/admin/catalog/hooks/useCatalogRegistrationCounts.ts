'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/useAuth';

type Counts = { total: number; modifications: { id: string; count: number }[] };

export function useCatalogRegistrationCounts(brand: string, model: string) {
    const { user, loading } = useAuth();
    const query = useQuery({
        queryKey: ['catalog-registration-counts', user?.id ?? null, brand, model],
        enabled: Boolean(user),
        staleTime: 0,
        refetchOnWindowFocus: true,
        retry: false,
        queryFn: async ({ signal }): Promise<Counts> => {
            const response = await fetch('/api/admin/catalog/registration-counts?' + new URLSearchParams({ brand, model }), { signal });
            const data = await response.json();
            if (!response.ok) throw new Error(data.message ?? 'Не удалось загрузить статистику гаражей.');
            return data as Counts;
        },
    });
    return {
        byModification: query.data && new Map(query.data.modifications.map(({ id, count }) => [id, count])),
        status: loading || (user && query.isPending) ? 'Загрузка статистики…'
            : !user ? 'Войдите, чтобы увидеть статистику.' : query.error?.message,
        refreshing: query.isFetching,
        refresh: user ? () => { void query.refetch(); } : undefined,
    };
}
