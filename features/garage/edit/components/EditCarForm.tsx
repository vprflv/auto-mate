'use client';

import Link from 'next/link';
import { useRef } from 'react';
import MileageConfirmationDialog from '@/features/garage/components/MileageConfirmationDialog';

import { useEditCar } from '../hooks/useEditCar';
import { useCatalogCarSelection } from '@/features/garage/add/hooks/useCatalogCarSelection';
import { CarVinField } from '@/features/garage/add/components/CarVinField';
import { CarCatalogFields } from '@/features/garage/add/components/CarCatalogFields';
import { CarBasicsFields } from '@/features/garage/add/components/CarBasicsFields';
import { CarSpecificationFields } from '@/features/garage/add/components/CarSpecificationFields';
import styles from '@/features/garage/add/components/AddCar.module.css';

export default function EditCarForm() {
    const {
        car,
        loading,
        saving,
        error,
        form,
        updateField,
        updateIdentifier,
        handleSave,
        mileagePrompt,
    } = useEditCar();
    const mileageRef = useRef<HTMLInputElement>(null);

    const selection = useCatalogCarSelection({
        form,
        onChange: updateField,
    });

    if (loading) {
        return (
            <div className="flex min-h-[60vh] items-center justify-center">
                <p className="text-[var(--text-muted)]">
                    Загрузка...
                </p>
            </div>
        );
    }

    if (!car) {
        return (
            <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
                <p className="text-[var(--text-muted)]">
                    {error || 'Автомобиль не найден'}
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
        <main className={`${styles.page} ${styles.content} mx-auto max-w-3xl px-6 py-10`}>
            <h1 className="mb-2 text-3xl font-bold text-[var(--text)]">
                Редактировать автомобиль
            </h1>

            <p className={`${styles.intro} mb-8 text-[var(--text-muted)]`}>
                {car.make} {car.model} · {car.year}
            </p>

            <form
                onSubmit={event => {
                    if (!selection.loaded) {
                        event.preventDefault();
                        return;
                    }

                    handleSave(event);
                }}
                className={`${styles.manual} space-y-6`}
            >
                <fieldset
                    disabled={saving}
                    className="min-w-0 space-y-6"
                >
                    <label className="block space-y-2 rounded-3xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6">
                        <span className="block text-sm font-medium text-[var(--text)]">
                            Текущий пробег, км
                        </span>
                        <input
                            id="current-mileage"
                            ref={mileageRef}
                            name="currentMileage"
                            type="text"
                            inputMode="numeric"
                            value={form.currentMileage}
                            onChange={event => updateField('currentMileage', event.target.value)}
                            placeholder="Например, 125000"
                            className="w-full scroll-mt-24 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[var(--text)] placeholder:text-[var(--text-dim)] focus:border-[var(--link)] focus:outline-none"
                        />
                    </label>

                    <CarVinField mode="combined" value={form.vin || form.frameNumber} onChange={updateIdentifier} />

                    <CarCatalogFields selection={selection} styledSelects selectsDisabled={saving} />

                    <CarBasicsFields
                        form={form}
                        onChange={updateField}
                    />

                    <fieldset disabled={!!form.catalogModificationId} className="min-w-0">
                        <CarSpecificationFields form={form} onChange={updateField} styledSelects selectsDisabled={saving || Boolean(form.catalogModificationId)} />
                    </fieldset>

                    {error && (
                        <p
                            role="alert"
                            className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger)]/10 px-4 py-3 text-sm text-[var(--danger)]"
                        >
                            {error}
                        </p>
                    )}

                    <div className={`${styles.formActions} flex gap-4`}>
                        <button
                            type="submit"
                            disabled={saving || !selection.loaded}
                            className="flex-1 rounded-2xl bg-[var(--btn-primary)] py-4 font-medium text-[var(--btn-primary-text)] transition-colors hover:bg-[var(--btn-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {saving
                                ? 'Сохраняем...'
                                : 'Сохранить изменения'}
                        </button>

                        <Link
                            href="/garage"
                            className="flex-1 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] py-4 text-center font-medium text-[var(--text)] transition-colors hover:border-[var(--text-muted)] hover:bg-[var(--border)]"
                        >
                            Отмена
                        </Link>
                    </div>
                </fieldset>
            </form>
            <MileageConfirmationDialog confirmation={mileagePrompt.confirmation}
                onCancel={() => mileagePrompt.resolveConfirmation(false)}
                onConfirm={() => mileagePrompt.resolveConfirmation(true)}
                onReturnToMileage={() => mileageRef.current?.focus()} />
        </main>
    );
}
