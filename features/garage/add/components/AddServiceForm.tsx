'use client';

import { useRef } from 'react';
import MileageConfirmationDialog from '@/features/garage/components/MileageConfirmationDialog';
import Link from 'next/link';
import LoadingScreen from '@/components/layout/LoadingScreen';

import ServiceFormHeader from './ServiceFormHeader';
import ServiceMainFields from './ServiceMainFields';
import ServicePartsSection from './ServicePartsSection';
import ServicePreparationPicker from './ServicePreparationPicker';

import { useAddService } from '@/features/garage/add/hooks/useAddService';

import ServicePhotosSection from '@/features/garage/add/components/ServicePhotosSection';
import styles from './AddService.module.css';

type Props = {
    carId: string;
    openPreparation?: boolean;
};

export default function AddServiceForm({
                                           carId,
                                           openPreparation = false,
                                       }: Props) {
    const {
        car,
        loading,
        saving,
        title,
        setTitle,
        date,
        setDate,
        mileage,
        setMileage,
        description,
        setDescription,
        cost,
        setCost,
        parts,
        addPart,
        availablePreparation,
        addPreparedItems,
        updatePart,
        removePart,
        submit,
        mileageConfirmation,
        confirmMileage,
        cancelMileageConfirmation,
        photos,
        setPhotos,
    } = useAddService(carId);
    const formRef = useRef<HTMLFormElement>(null);


    if (loading) return <LoadingScreen message="Загрузка…" />;

    if (!car) {
        return (
            <div data-carr-light-palette className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
                <p className="text-[var(--text-muted)]">
                    Автомобиль не найден
                </p>

                <Link
                    href="/garage"
                    className="text-[var(--link)] underline transition-colors hover:text-[var(--btn-primary-hover)]"
                >
                    Вернуться в гараж
                </Link>
            </div>
        );
    }

    return (
        <div data-carr-light-palette className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
            <ServiceFormHeader carId={carId} />

            <main className={`${styles.content} mx-auto max-w-2xl px-6 py-10`}>
                <h1 className="mb-2 text-3xl font-bold text-[var(--text)]">
                    Добавить ТО
                </h1>

                <p className={`${styles.intro} mb-8 text-[var(--text-muted)]`}>
                    {car.make} {car.model} • {car.year}
                </p>

                <form
                    ref={formRef}
                    onSubmit={submit}
                    className={`${styles.form} space-y-6`}
                >
                    <ServiceMainFields
                        calendarClassName={styles.calendar}
                        title={title}
                        date={date}
                        mileage={mileage}
                        description={description}
                        cost={cost}
                        onTitleChange={setTitle}
                        onDateChange={setDate}
                        onMileageChange={setMileage}
                        onDescriptionChange={
                            setDescription
                        }
                        onCostChange={setCost}
                    />

                    <ServicePartsSection
                        carId={carId}
                        serviceDate={date}
                        parts={parts}
                        onAdd={addPart}
                        preparationPicker={
                            <ServicePreparationPicker items={availablePreparation} onAdd={addPreparedItems}
                                disabled={saving} initiallyOpen={openPreparation} />
                        }
                        onChange={updatePart}
                        onRemove={removePart}
                    />

                    <ServicePhotosSection
                        photos={photos}
                        onChange={setPhotos}
                    />

                    <div className={`${styles.actions} flex gap-4 pt-2`}>
                        <button
                            type="submit"
                            disabled={saving}
                            className="flex-1 rounded-2xl bg-[var(--btn-primary)] py-4 font-medium text-[var(--btn-primary-text)] transition-colors hover:bg-[var(--btn-primary-hover)] disabled:opacity-50"
                        >
                            {saving
                                ? 'Сохраняем...'
                                : 'Сохранить запись'}
                        </button>

                        <Link
                            href={`/garage/${carId}`}
                            className="flex-1 rounded-2xl bg-[var(--bg-elevated)] py-4 text-center font-medium text-[var(--text)] transition-colors hover:border-[var(--border)] hover:bg-[var(--border)]"
                        >
                            Отмена
                        </Link>
                    </div>
                </form>
            </main>

            <MileageConfirmationDialog confirmation={mileageConfirmation}
                onCancel={cancelMileageConfirmation} onConfirm={confirmMileage}
                onReturnToMileage={() => formRef.current?.querySelector<HTMLInputElement>('[name="mileage"]')?.focus()} />
        </div>
    );
}
