'use client';

import { Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';

import { useCar } from '@/features/garage/car/hooks/useCar';

import CarHeader from '@/features/garage/car/components/CarHeader';
import CarTitle from '@/features/garage/car/components/CarTitle';
import CarSectionNav from '@/features/garage/car/components/CarSectionNav';
import CarSectionContent from '@/features/garage/car/components/CarSectionContent';

import type { CarSection } from '@/features/garage/car/types/types';
import { emptyPartPath, getCarSection, updateCarDetailsQuery } from '@/features/garage/lib/carDetailsHistory';
import styles from '@/features/garage/car/components/CarDetails.module.css';

const CONTENT_ID = 'car-section-content';

function CarLoading() {
    return (
        <div data-carr-light-palette className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[var(--text)]">
            <p className="animate-pulse text-lg font-medium text-[var(--text-muted)]">Загрузка...</p>
        </div>
    );
}

export default function CarPage() {
    return <Suspense fallback={<CarLoading />}><CarDetails /></Suspense>;
}

function CarDetails() {
    const { id } = useParams<{ id: string }>();
    const section = getCarSection(useSearchParams().get('section'));
    const openSection = (nextSection: CarSection) => {
        if (nextSection === section) return;
        updateCarDetailsQuery({ ...emptyPartPath, catalogTab: null, section: nextSection === 'overview' ? null : nextSection });
    };

    const {
        car,
        records,
        loading,
        deleteCar,
        updateCar,
        deleteRecord,
        updateRecord,
    } = useCar(id);

    if (loading) return <CarLoading />;

    if (!car) {
        return (
            <div data-carr-light-palette className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--bg)] text-[var(--text)]">
                <p className="text-lg text-[var(--text-muted)]">
                    Автомобиль не найден
                </p>

                <Link
                    href="/garage"
                    className="font-semibold text-[var(--link)] underline underline-offset-4"
                >
                    Вернуться в гараж
                </Link>
            </div>
        );
    }

    return (
        <div data-carr-light-palette className={`${styles.page} relative min-h-screen w-full bg-[var(--bg)] text-[var(--text)] transition-colors duration-200`}>
            <CarHeader />

            <main className={`${styles.main} relative z-10 mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8`}>
                <div className="mb-4 sm:mb-6">
                    <CarTitle car={car} />
                </div>

                <CarSectionNav
                    section={section}
                    onChange={openSection}
                    contentId={CONTENT_ID}
                />

                <div
                    id={CONTENT_ID}
                    role="tabpanel"
                    aria-labelledby={`${CONTENT_ID}-tab-${section}`}
                    className={`${styles.panel} mt-4 min-w-0 sm:mt-6`}
                >
                    <CarSectionContent
                        section={section}
                        car={car}
                        records={records}
                        onUpdateCar={updateCar}
                        onUpdateRecord={updateRecord}
                        onDeleteRecord={deleteRecord}
                        onDeleteCar={deleteCar}
                    />
                </div>
            </main>
        </div>
    );
}