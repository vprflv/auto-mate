'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Car, ServiceRecord } from '@/types';
import { flushGarageChanges, getGarageCars, getServiceRecords, removeGarageCar, saveGarageCars, saveServiceRecords } from '@/features/garage/add/lib/storage';
import { STORAGE_KEYS } from '@/features/garage/add/lib/config/storage';
import { syncServicePartsToCar } from '@/features/garage/lib/syncServiceToCar';
import { syncCurrentMileageFromLatestService } from '@/features/garage/lib/syncCurrentMileageFromLatestService';

export function useCar(id: string) {
    const router = useRouter();
    const [car, setCar] = useState<Car | null>(null);
    const [records, setRecords] = useState<ServiceRecord[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const reload = () => {
            setCar(getGarageCars().find(item => item.id === id) ?? null);
            setRecords(getServiceRecords().filter(record => record.carId === id));
            setLoading(false);
        };
        const onStorage = (event: StorageEvent) => { if (!event.key || event.key === STORAGE_KEYS.garage || event.key === STORAGE_KEYS.service) reload(); };
        reload();
        window.addEventListener('garage-updated', reload);
        window.addEventListener('automate:garage-updated', reload);
        window.addEventListener('storage', onStorage);
        window.addEventListener('pageshow', reload);
        return () => {
            window.removeEventListener('garage-updated', reload);
            window.removeEventListener('automate:garage-updated', reload);
            window.removeEventListener('storage', onStorage);
            window.removeEventListener('pageshow', reload);
        };
    }, [id]);

    const updateCar = (updated: Car) => {
        saveGarageCars(getGarageCars().map(item => item.id === updated.id ? updated : item));
    };

    const deleteCar = async () => {
        if (!car) return;
        removeGarageCar(id);
        await flushGarageChanges();
        router.push('/garage');
    };

    const updateRecord = async (updated: ServiceRecord) => {
        saveServiceRecords(getServiceRecords().map(record => record.id === updated.id ? updated : record));
        syncServicePartsToCar(updated.carId, updated.parts);
        syncCurrentMileageFromLatestService(updated.carId, updated.id);
        await flushGarageChanges();
    };

    const deleteRecord = async (recordId: string) => {
        saveServiceRecords(getServiceRecords().filter(record => record.id !== recordId));
        await flushGarageChanges();
    };

    return { car, records, loading, updateCar, deleteCar, updateRecord, deleteRecord };
}
