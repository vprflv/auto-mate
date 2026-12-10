'use client';

import { useQuery } from '@tanstack/react-query';
import type { AccountCarReviewPage } from '@/features/admin/lib/accountCarReviewTypes';

export const accountCarReviewQuery = ['admin-account-car-reviews'] as const;

export function useAccountCarReviews(page = 1) {
    return useQuery({
        queryKey: [...accountCarReviewQuery, page],
        queryFn: async ({ signal }): Promise<AccountCarReviewPage> => {
            const response = await fetch('/api/admin/catalog/car-reviews?' + new URLSearchParams({ page: String(page) }), { signal });
            if (!response.ok) throw new Error('Не удалось загрузить заявки на автомобили.');
            return response.json();
        },
        staleTime: 0,
        refetchInterval: 20_000,
        retry: false,
    });
}
