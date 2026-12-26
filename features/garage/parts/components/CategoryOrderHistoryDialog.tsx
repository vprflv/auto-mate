'use client';

import type { ComponentProps } from 'react';
import { useSearchParams } from 'next/navigation';
import { CategoryOrderDialog } from '@/components/ui/CategoryOrderDialog';
import { updateCarDetailsQuery } from '@/features/garage/lib/carDetailsHistory';

const historyParam = 'categoryOrder';

type Props = Omit<ComponentProps<typeof CategoryOrderDialog>, 'open' | 'onOpenChange'>;

export default function CategoryOrderHistoryDialog(props: Props) {
    const open = useSearchParams().get(historyParam) === 'open';

    function changeOpen(nextOpen: boolean) {
        if (nextOpen === open) return;
        updateCarDetailsQuery(
            { [historyParam]: nextOpen ? 'open' : null },
            nextOpen ? 'catalog-level' : 'up',
        );
    }

    return <CategoryOrderDialog {...props} open={open} onOpenChange={changeOpen} />;
}
