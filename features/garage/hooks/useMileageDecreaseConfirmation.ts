'use client';

import { useEffect, useRef, useState } from 'react';
import { getMileageDecrease } from '@/features/garage/lib/confirmLowerMileage';

export function useMileageDecreaseConfirmation() {
    const [confirmation, setConfirmation] = useState<ReturnType<typeof getMileageDecrease>>(null);
    const pending = useRef<((accepted: boolean) => void) | null>(null);

    useEffect(() => () => pending.current?.(false), []);

    async function requestConfirmation(mileage: number | undefined, readPreviousMileage: () => number | undefined) {
        if (pending.current) return false;

        let decrease = getMileageDecrease(mileage, readPreviousMileage());
        while (decrease) {
            const accepted = await new Promise<boolean>(resolve => {
                pending.current = resolve;
                setConfirmation(decrease);
            });
            if (!accepted) return false;

            const latest = getMileageDecrease(mileage, readPreviousMileage());
            if (!latest || latest.previousMileage === decrease.previousMileage) return true;
            decrease = latest;
        }
        return true;
    }

    function resolveConfirmation(accepted: boolean) {
        const resolve = pending.current;
        pending.current = null;
        setConfirmation(null);
        resolve?.(accepted);
    }

    return { confirmation, requestConfirmation, resolveConfirmation };
}
