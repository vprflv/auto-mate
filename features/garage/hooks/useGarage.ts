'use client';

import { useEffect, useState } from 'react';
import type { Car } from '@/types';
import { flushGarageChanges, getGarageCarLimit, getGarageCars, removeGarageCar } from '@/features/garage/add/lib/storage';
import { useGarageAccountStatus } from '@/features/garage/components/GarageAccountBoundary';
import { STORAGE_KEYS } from '@/features/garage/add/lib/config/storage';

function pluralCars(count: number): string {
    if (count === 0) return 'Пока пусто';
    if (count === 1) return '1 автомобиль';
    if (count >= 2 && count <= 4) return `${count} автомобиля`;
    return `${count} автомобилей`;
}

export function useGarage() {
    const { loading, error, scopeKey, retry } = useGarageAccountStatus();
    const [data, setData] = useState<{ scopeKey: string; cars: Car[] } | null>(null);

    useEffect(() => {
        if (loading || error) return;
        const reload = () => setData({ scopeKey, cars: getGarageCars() });
        const onStorage = (event: StorageEvent) => { if (!event.key || event.key === STORAGE_KEYS.garage) reload(); };
        reload();
        window.addEventListener('garage-updated', reload);
        window.addEventListener('storage', onStorage);
        window.addEventListener('pageshow', reload);
        return () => {
            window.removeEventListener('garage-updated', reload);
            window.removeEventListener('storage', onStorage);
            window.removeEventListener('pageshow', reload);
        };
    }, [loading, error, scopeKey]);

    const removeCar = async (id: string) => {
        removeGarageCar(id);
        await flushGarageChanges();
    };
    const current = data?.scopeKey === scopeKey ? data : null;
    const visibleCars = loading || error ? [] : current?.cars ?? [];
    return { cars: visibleCars, loading: loading || (!error && !current), error, retry, removeCar, carLimit: getGarageCarLimit(), carsLabel: pluralCars(visibleCars.length) };
}
