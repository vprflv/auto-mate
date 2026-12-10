'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import LoadingScreen from '@/components/layout/LoadingScreen';
import AddCarForm from '@/features/garage/add/components/AddCarForm';
import styles from '@/features/garage/add/components/AddCar.module.css';
import { showGarageCapacityNotice } from '@/features/garage/components/GarageCapacityNotice';
import { useGarage } from '@/features/garage/hooks/useGarage';

export default function AddCarPage() {
    const router = useRouter();
    const { cars, loading, carLimit } = useGarage();
    const isFull = !loading && cars.length >= carLimit;

    useEffect(() => {
        if (!isFull) return;

        showGarageCapacityNotice(carLimit);
        router.replace('/garage');
    }, [carLimit, isFull, router]);

    if (isFull) return null;
    if (loading) return <LoadingScreen message="Загрузка гаража…" />;

    return (
        <main data-carr-light-palette className={`${styles.page} min-h-screen bg-[var(--bg)] px-6 py-12 text-[var(--text)]`}>
            <AddCarForm />
        </main>
    );
}
