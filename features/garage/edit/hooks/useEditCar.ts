'use client';

import { effectiveCatalogModels, loadVehicleCatalogIndex } from '@/features/catalog/lib/publishedCatalogClient';
import { storedCatalogTarget } from '@/features/catalog/lib/publishedCatalogTypes';
import { catalogReviewVersion } from '@/features/catalog/lib/catalogVehicleSelection';
import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';

import type { Car } from '@/types';
import { isCompactFrameCandidate, splitVehicleIdentifier } from '@/features/garage/add/lib/catalogFrameRules';
import { isValidVin, normalizeVin } from '@/features/garage/add/lib/config/vin';
import { useMileageDecreaseConfirmation } from '@/features/garage/hooks/useMileageDecreaseConfirmation';
import {
    flushGarageChanges,
    getGarageCars,
    saveGarageCars,
} from '@/features/garage/add/lib/storage';
import {
    createEmptyManualForm,
    getManualFormError,
    isEngineDisplacementInput,
    mapDecodedToManualForm,
    mapManualFormToCar,
} from '@/features/garage/add/lib/manualForm';
import type {
    EditCarField,
    EditCarFormValues,
} from '../types';
import { getCarReviewSpecs, submitCarCatalogReview } from '@/features/admin/lib/system-store/carCatalogReview';
import { storage } from '@/features/admin/lib/system-store/storage';
import {
    carReviewVersion,
    linkMatchingCatalogModification,
    resolveCarCatalogIdentity,
} from '@/features/catalog/lib/carCatalogIdentity';

function createEmptyEditForm(): EditCarFormValues {
    return {
        ...createEmptyManualForm(),
        currentMileage: '',
        notes: '',
    };
}

export function useEditCar() {
    const params = useParams();
    const router = useRouter();
    const mileagePrompt = useMileageDecreaseConfirmation();

    const id = typeof params.id === 'string'
        ? params.id
        : '';

    const [car, setCar] = useState<Car | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const [form, setForm] = useState<EditCarFormValues>(
        createEmptyEditForm
    );

    useEffect(() => {
        setLoading(true);
        setError('');

        try {
            const found = getGarageCars().find(
                candidate => candidate.id === id
            );

            if (!found) {
                setCar(null);
                setForm(createEmptyEditForm());
                return;
            }

            setCar(found);

            setForm({
                ...mapDecodedToManualForm(found),
                catalogBrandSlug: found.catalogBrandSlug ?? '',
                catalogModelSlug: found.catalogModelSlug ?? '',
                catalogModificationId:
                    found.catalogModificationId ?? '',
                modificationName: found.modificationName ?? '',
                color: found.color ?? '',
                nickname: found.nickname ?? '',
                currentMileage:
                    found.currentMileage !== undefined
                        ? String(found.currentMileage)
                        : '',
                notes: found.notes ?? '',
            });
        } catch {
            setCar(null);
            setError('Не удалось загрузить автомобиль.');
        } finally {
            setLoading(false);
        }
    }, [id]);

    const updateField = (
        field: EditCarField,
        value: string
    ) => {
        if (field === 'year' && !/^\d{0,4}$/.test(value)) {
            return;
        }

        if (
            field === 'currentMileage' &&
            !/^\d*$/.test(value)
        ) {
            return;
        }

        if (
            field === 'displacementL' &&
            !isEngineDisplacementInput(value)
        ) {
            return;
        }

        setForm(previous => ({
            ...previous,
            ...(['make', 'model', 'year', 'bodyCode', 'engine', 'transmission', 'driveType',
                'trim', 'displacementL', 'fuel', 'bodyClass'].includes(field) &&
                previous[field] !== value
                ? { catalogModificationId: '', modificationName: '' }
                : {}),
            [field]: value,
        }));

        setError('');
    };

    const updateIdentifier = (value: string) => {
        const vin = isValidVin(value) ? normalizeVin(value) : '';
        const frameNumber = !vin && (value.includes('-') || isCompactFrameCandidate(value)) ? value : '';
        setForm(previous => ({ ...previous, vin: frameNumber ? '' : vin || value, frameNumber }));
        setError('');
    };

    const handleChange = (
        event: ChangeEvent<
            HTMLInputElement |
            HTMLTextAreaElement |
            HTMLSelectElement
        >
    ) => {
        const { name, value } = event.target;

        if (!Object.prototype.hasOwnProperty.call(form, name)) {
            return;
        }

        updateField(name as EditCarField, value);
    };

    const handleSave = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!car || saving) return;

        const resolvedFrame = isCompactFrameCandidate(form.frameNumber)
            ? splitVehicleIdentifier(form.frameNumber, effectiveCatalogModels(storage.getState().masterModels)).frameNumber
            : '';
        const editedForm = resolvedFrame ? { ...form, frameNumber: resolvedFrame } : form;
        const validationError = getManualFormError(editedForm);

        if (validationError) {
            setError(validationError);
            return;
        }

        const mileageText = form.currentMileage.trim();
        const mileage = mileageText
            ? Number(mileageText)
            : undefined;

        if (
            mileage !== undefined &&
            (
                !/^\d+$/.test(mileageText) ||
                !Number.isSafeInteger(mileage) ||
                mileage < 0
            )
        ) {
            setError('Пробег должен быть целым числом от нуля.');
            return;
        }

        setSaving(true);
        setError('');

        try {
            if (!await mileagePrompt.requestConfirmation(mileage, () =>
                getGarageCars().find(candidate => candidate.id === id)?.currentMileage
            )) return;

            const cars = getGarageCars();
            const existingCar = cars.find(candidate => candidate.id === id);

            if (!existingCar) {
                setError('Автомобиль больше не найден в гараже.');
                return;
            }

            const manualValues = mapManualFormToCar(editedForm);

            const candidate: Car = {
                ...existingCar,
                ...manualValues,
                id: existingCar.id,
                addedAt: existingCar.addedAt,
                catalogBrandSlug:
                    form.catalogBrandSlug?.trim() || undefined,
                catalogModelSlug:
                    form.catalogModelSlug?.trim() || undefined,
                catalogModificationId:
                    form.catalogModificationId?.trim() ||
                    undefined,
                modificationName:
                    form.modificationName?.trim() || undefined,
                currentMileage: mileage,
                notes: form.notes.trim() || undefined,
                updatedAt: new Date().toISOString(),
            };

            const index = await loadVehicleCatalogIndex(storedCatalogTarget(candidate));
            const masterModels = effectiveCatalogModels(storage.getState().masterModels, index.models);
            const keepsApprovedLink = Boolean(existingCar.catalogModificationId) &&
                existingCar.catalogModificationId === candidate.catalogModificationId &&
                existingCar.catalogBrandSlug === candidate.catalogBrandSlug &&
                existingCar.catalogModelSlug === candidate.catalogModelSlug &&
                carReviewVersion(existingCar) === carReviewVersion(candidate) &&
                Boolean(resolveCarCatalogIdentity(candidate, masterModels));
            const updatedCar = keepsApprovedLink
                ? candidate
                : linkMatchingCatalogModification({ ...candidate, catalogYearApproval: undefined }, masterModels);

            if (updatedCar.catalogModificationId && !resolveCarCatalogIdentity(updatedCar, masterModels)) {
                setError('Характеристики не соответствуют выбранной модификации. Выберите её повторно или укажите свой вариант.');
                return;
            }

            saveGarageCars(
                cars.map(candidate =>
                    candidate.id === id
                        ? updatedCar
                        : candidate
                )
            );

            await flushGarageChanges();
            setCar(updatedCar);

            try {
                if (catalogReviewVersion(existingCar) !== catalogReviewVersion(updatedCar)) {
                    submitCarCatalogReview({
                        garageCarId: updatedCar.id,
                        brand: updatedCar.make,
                        model: updatedCar.model,
                        year: updatedCar.year,
                        engine: updatedCar.engine ?? '',
                        carSpecs: getCarReviewSpecs(updatedCar),
                    });
                    await flushGarageChanges();
                }
            } catch {
                setError(
                    'Автомобиль сохранён, но отправить характеристики на модерацию не удалось. Попробуйте сохранить ещё раз.'
                );

                return;
            }

            router.push(`/garage/${id}`);

        } catch {
            setError(
                'Не удалось сохранить изменения. Попробуйте ещё раз.'
            );
        } finally {
            setSaving(false);
        }
    };

    return {
        car,
        loading,
        saving,
        error,
        form,
        updateField,
        updateIdentifier,
        handleChange,
        handleSave,
        mileagePrompt,
    };
}
