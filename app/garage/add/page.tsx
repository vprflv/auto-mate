'use client';

import AddCarForm from '@/features/garage/add/components/AddCarForm';
import { GarageCapacityNotice } from '@/features/garage/components/GarageCapacityNotice';
import { useGarage } from '@/features/garage/hooks/useGarage';

export default function AddCarPage() {
    const { cars, loading, carLimit } = useGarage();
    return (
        <div className="min-h-screen bg-[var(--bg)] px-6 py-12 text-[var(--text)]">
            {loading ? <p role="status" className="mx-auto max-w-xl text-[var(--text-muted)]">Загрузка гаража…</p>
                : cars.length >= carLimit ? <div className="mx-auto max-w-xl"><GarageCapacityNotice limit={carLimit} showGarageLink /></div>
                : <AddCarForm />}
        </div>
    );
}