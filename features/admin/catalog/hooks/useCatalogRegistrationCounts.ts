'use client';

import { useQuery } from '@tanstack/react-query';
import { useAdminUserId } from '@/features/admin/lib/adminSession';
import { fetchAdminData } from '@/features/admin/lib/adminAccountClient';

type Counts = { total: number; modifications: { id: string; count: number }[] };

export function useCatalogRegistrationCounts(brand: string, model: string) {
    const userId = useAdminUserId();
    const query = useQuery({
        queryKey: ['catalog-registration-counts', userId, brand, model],
        networkMode: 'always',
        staleTime: 0,
        refetchOnWindowFocus: true,
        retry: false,
        queryFn: ({ signal }) => fetchAdminData<Counts>(
            '/catalog/registration-counts?' + new URLSearchParams({ brand, model }),
            signal, 'Не удалось загрузить статистику гаражей.',
        ),
    });
    return {
        byModification: query.data && new Map(query.data.modifications.map(({ id, count }) => [id, count])),
        status: query.isPending ? 'Загрузка статистики…' : query.error?.message,
        refreshing: query.isFetching,
        refresh: () => { void query.refetch(); },
    };
}
