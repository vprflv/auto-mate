'use client';

import LoadingScreen from '@/components/layout/LoadingScreen';
import { useGarage } from '@/features/garage/hooks/useGarage';
import GarageTitle from '@/features/garage/components/GarageTitle';
import GarageEmpty from '@/features/garage/components/GarageEmpty';
import CarCard from '@/features/garage/components/CarCard';
import styles from './garage.module.css';

export default function GaragePage() {
    const { cars, loading, removeCar, carsLabel, carLimit } = useGarage();

    if (loading) return <LoadingScreen message="Загрузка гаража…" />;

    return (
        <div data-carr-light-palette className="min-h-screen bg-[var(--bg)] text-[var(--text)] relative w-full overflow-x-hidden transition-colors duration-200">
            <main className={`${styles.main} relative z-10 max-w-5xl mx-auto px-6 py-10`}>
                <div className={`${styles.heading} ${cars.length === 0 ? styles.emptyHeading : ''} mb-10`}>
                    <GarageTitle carsLabel={carsLabel} carCount={cars.length} carLimit={carLimit} />
                </div>

                {cars.length === 0 ? (
                    <div className={styles.empty}>
                        <GarageEmpty />
                    </div>
                ) : (
                    <div className={`${styles.grid} grid gap-6 grid-cols-1 sm:grid-cols-2`}>
                        {cars.map((car) => (
                            <CarCard key={car.id} car={car} onRemove={removeCar} />
                        ))}
                    </div>
                )}
            </main>
        </div>
    );
}
