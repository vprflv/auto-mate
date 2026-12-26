'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { formatFluidVolume } from '@/features/garage/add/lib/formatFluidVolume';
import { getMileageDecrease } from '@/features/garage/lib/confirmLowerMileage';
import { createClientId } from '@/lib/createClientId';
import { flushGarageChanges, getGarageCars, getServiceRecords, saveGarageCars, saveServiceRecords } from '@/features/garage/add/lib/storage';

import type {
    Car,
    ServiceRecord,
    ServicePart,
    ServicePreparationItem,
} from '@/types';
import { consumeServicePreparation, preparationPartForm } from '@/features/garage/lib/servicePreparation';

import {
    createEmptyPart,
} from '@/features/garage/add/types/serviceForm';

import type {
    PartForm,
} from '@/features/garage/add/types/serviceForm';

import {
    syncServicePartsToCar,
} from '@/features/garage/lib/syncServiceToCar';

import {
    systemStore,
} from '@/features/admin/lib/systemStore';

import {
    formatPartNameWithInstallation,
    hasAutomaticServicePartName,
    suggestServicePartName,
} from '../lib/suggestServicePartName';

function getAutomaticPartName(part: PartForm): string {
    const name = suggestServicePartName(part);
    return part.itemType === 'part'
        ? formatPartNameWithInstallation(name, { axle: part.axle || undefined, side: part.side || undefined })
        : name;
}

export function useAddService(carId: string) {
    const router = useRouter();

    const [car, setCar] = useState<Car | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [mileageConfirmation, setMileageConfirmation] = useState<{ mileage: number | undefined; previousMileage?: number } | null>(null);

    const [title, setTitle] = useState('');

    const [date, setDate] = useState(
        new Date().toISOString().slice(0, 10)
    );

    const [mileage, setMileage] = useState('');
    const mileageWasEdited = useRef(false);
    const [description, setDescription] = useState('');
    const [cost, setCost] = useState('');
    const [parts, setParts] = useState<PartForm[]>([]);
    const [photos, setPhotos] = useState<string[]>([]);

    const manuallyNamedPartIds = useRef(
        new Set<string>()
    );

    useEffect(() => {
        const found = getGarageCars().find(item => item.id === carId) ?? null;
        setCar(found);
        mileageWasEdited.current = false;
        setMileage(found?.currentMileage === undefined ? '' : String(found.currentMileage));
        setLoading(false);

        const refreshCar = () => setCar(getGarageCars().find(item => item.id === carId) ?? null);
        window.addEventListener('garage-updated', refreshCar);
        window.addEventListener('storage', refreshCar);
        return () => {
            window.removeEventListener('garage-updated', refreshCar);
            window.removeEventListener('storage', refreshCar);
        };
    }, [carId]);

    const importedIds = new Set(parts.map(part => part.preparationItemId));
    const availablePreparation = (car?.servicePreparation ?? []).filter(item => !importedIds.has(item.id));

    const addPreparedItems = (items: readonly ServicePreparationItem[]) => {
        const prepared = items.map(preparationPartForm);
        for (const part of prepared) manuallyNamedPartIds.current.add(part.id);
        setParts(previous => {
            const alreadyImported = new Set(previous.map(part => part.preparationItemId));
            return [...previous, ...prepared.filter(part => !alreadyImported.has(part.preparationItemId))];
        });
    };

    const updateMileage = (value: string) => {
        if (value !== mileage) mileageWasEdited.current = true;
        setMileage(value);
    };

    const addPart = () => {
        const part = createEmptyPart();

        setParts(previous => [
            ...previous,
            {
                ...part,
                name: getAutomaticPartName(part),
            },
        ]);
    };

    const updatePart = (
        id: string,
        field: keyof PartForm,
        value: string
    ) => {
        if (field === 'name') {
            if (value.trim()) manuallyNamedPartIds.current.add(id);
            else manuallyNamedPartIds.current.delete(id);
        }

        const classificationChanged = [
            'itemType',
            'partCategory',
            'subcategory',
            'fluidCategory',
            'axle',
            'side',
        ].includes(field);

        const manuallyNamed =
            manuallyNamedPartIds.current.has(id);

        setParts(previous =>
            previous.map(part => {
                if (part.id !== id) return part;

                const updated: PartForm = {
                    ...part,
                    [field]: value,
                };

                if ((field === 'axle' || field === 'side') && updated.itemType === 'part') {
                    return {
                        ...updated,
                        name: formatPartNameWithInstallation(part.name || suggestServicePartName(updated), {
                            axle: updated.axle || undefined,
                            side: updated.side || undefined,
                        }),
                    };
                }

                if (
                    !classificationChanged ||
                    manuallyNamed
                ) {
                    return updated;
                }

                if (!hasAutomaticServicePartName(part)) {
                    return updated;
                }

                return {
                    ...updated,
                    name: getAutomaticPartName(updated),
                };
            })
        );
    };

    const removePart = (id: string) => {
        manuallyNamedPartIds.current.delete(id);

        setParts(previous =>
            previous.filter(part => part.id !== id)
        );
    };

    const submit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!car || saving || mileageConfirmation) return;

        if (!title.trim()) {
            toast.error('Укажите название работы');
            return;
        }

        for (const part of parts) {
            if (!part.name.trim()) {
                toast.error(
                    'У каждого расходника должно быть название'
                );
                return;
            }
        }

        const parsedMileage = mileage
            ? parseInt(mileage, 10)
            : undefined;

        const savedCar = getGarageCars().find(item => item.id === carId);
        const decrease = getMileageDecrease(parsedMileage, savedCar?.currentMileage);
        if (decrease) {
            setMileageConfirmation(decrease);
            return;
        }

        if (!mileageWasEdited.current && parsedMileage === savedCar?.currentMileage) {
            setMileageConfirmation({ mileage: parsedMileage });
            return;
        }

        void saveService(parsedMileage);
    };

    const confirmMileage = async () => {
        if (!mileageConfirmation || saving) return;
        const { mileage } = mileageConfirmation;
        const currentMileage = getGarageCars().find(item => item.id === carId)?.currentMileage;
        const decrease = getMileageDecrease(mileage, currentMileage);
        if (decrease && decrease.previousMileage !== mileageConfirmation.previousMileage) {
            setMileageConfirmation(decrease);
            return;
        }

        setMileageConfirmation(null);
        await saveService(mileage);
    };

    const saveService = async (parsedMileage: number | undefined) => {
        if (!car || saving) return;
        setSaving(true);

        const serviceParts: ServicePart[] = parts.map(
            part => ({
                id: part.id,
                oemNumber:
                    part.oemNumber.trim() || undefined,
                brand:
                    part.brand.trim() || undefined,
                name: part.name.trim(),
                quantity:
                    parseInt(part.quantity, 10) || 1,

                volume: part.itemType === 'fluid' ? formatFluidVolume(part.volume) || undefined : undefined,
                fillCapacity: part.itemType === 'fluid' ? formatFluidVolume(part.fillCapacity) || undefined : undefined,
                spec: part.itemType === 'fluid' ? part.spec?.trim() || undefined : undefined,
                itemType: part.itemType,

                fluidCategory:
                    part.itemType === 'fluid'
                        ? part.fluidCategory
                        : undefined,

                partCategory:
                    part.itemType === 'part'
                        ? part.partCategory
                        : undefined,

                subcategory:
                    part.itemType === 'part'
                        ? part.subcategory
                        : undefined,

                axle:
                    part.itemType === 'part'
                        ? part.axle || undefined
                        : undefined,

                side:
                    part.itemType === 'part'
                        ? part.side || undefined
                        : undefined,
            })
        );

        const newRecord: ServiceRecord = {
            id: createClientId(),
            carId,
            date,
            mileage: parsedMileage,
            title: title.trim(),

            description:
                description.trim() || undefined,

            parts: serviceParts,

            cost: cost
                ? parseFloat(cost)
                : undefined,

            photos: photos.length
                ? photos
                : undefined,

            createdAt: new Date().toISOString(),
        };

        let finalCar: Car;
        try {
            const updatedCar = syncServicePartsToCar(carId, serviceParts);
            if (!updatedCar) throw new Error('Не удалось обновить автомобиль.');
            const withMileage = parsedMileage === undefined ? updatedCar : {
                ...updatedCar, currentMileage: parsedMileage, updatedAt: new Date().toISOString(),
            };
            const usedIds = new Set(parts.flatMap(part => part.preparationItemId ? [part.preparationItemId] : []));
            finalCar = consumeServicePreparation(withMileage, usedIds);
            saveServiceRecords([...getServiceRecords(), newRecord]);
            if (finalCar !== updatedCar) saveGarageCars(getGarageCars().map(item => item.id === carId ? finalCar : item));
            await flushGarageChanges();
        } catch {
            setSaving(false);
            toast.error('Не удалось сохранить запись ТО.');
            return;
        }

        // Передаём расходники и предложенное расположение
        // в общую систему.
        try {
            const adminState = systemStore.getState();
            const rawCar = car as Car & Record<string, any>;

            const effectiveVin =
                car.vin ||
                rawCar.carVin ||
                rawCar.specs?.vin ||
                '';

            const effectiveBrand =
                car.make ||
                rawCar.brand ||
                'Автомобиль';

            const effectiveModel = car.model || '';

            const effectiveYear =
                Number(car.year) ||
                new Date().getFullYear();

            const effectiveEngine =
                car.engine ||
                rawCar.engineCode ||
                rawCar.specs?.engine ||
                '';

            const effectiveEngineCode =
                rawCar.engineCode ||
                rawCar.specs?.engineCode ||
                '';

            const effectiveTransmission =
                car.transmission ||
                rawCar.gearbox ||
                rawCar.transmissionType ||
                rawCar.specs?.transmission ||
                rawCar.specs?.gearbox ||
                rawCar.specs?.transmissionType ||
                '';

            const effectiveDrivetrain =
                rawCar.drivetrain ||
                car.driveType ||
                rawCar.drive ||
                rawCar.specs?.drivetrain ||
                rawCar.specs?.driveType ||
                rawCar.specs?.drive ||
                '';

            const effectiveCarSpecs = {
                ...(
                    rawCar.carSpecs ||
                    rawCar.specs ||
                    {}
                ),

                bodyClass: car.bodyClass,
                displacementL: car.displacementL,
                fuel: car.fuel,
                trim: car.trim,
                transmission: effectiveTransmission,
                drivetrain: effectiveDrivetrain,
                driveType: effectiveDrivetrain,
            };

            let adminCar = adminState.cars.find(
                item =>
                    item.id === carId ||
                    (
                        effectiveVin &&
                        effectiveVin !== 'UNKNOWN' &&
                        item.vin === effectiveVin
                    )
            );

            if (!adminCar) {
                let user = adminState.users[0];

                if (!user) {
                    user = systemStore.createUser(
                        'Пользователь',
                        'user@auto.ru'
                    );
                }

                adminCar = systemStore.addCar({
                    garageCarId: carId,
                    userId: user.id,
                    brand: effectiveBrand,
                    model: effectiveModel,
                    year: effectiveYear,
                    vin: effectiveVin,
                    mileage: parsedMileage ?? 0,
                    engine: effectiveEngine,
                    engineCode: effectiveEngineCode,
                    transmission: effectiveTransmission,
                    driveType: effectiveDrivetrain,
                    bodyClass: car.bodyClass,
                    displacementL: car.displacementL,
                    fuel: car.fuel,
                    color: car.color,
                    carSpecs: {
                        trim: car.trim,
                    },
                });
            }

            serviceParts.forEach(part => {
                const brandLower = (part.brand || '')
                    .trim()
                    .toLowerCase();

                const isCarBrand =
                    brandLower ===
                    effectiveBrand.toLowerCase() ||
                    brandLower === 'oem' ||
                    brandLower === 'оригинал';

                const calculatedIsOem = Boolean(
                    part.oemNumber &&
                    (!part.brand || isCarBrand)
                );

                systemStore.addUserPart({
                    // Нужен ID личной машины для связи
                    // с выбранной модификацией.
                    carId,

                    carBrand: effectiveBrand,
                    carModel: effectiveModel,
                    carYear: effectiveYear,
                    carVin: effectiveVin,

                    engine: effectiveEngine,
                    engineCode: effectiveEngineCode,
                    transmission: effectiveTransmission,
                    drivetrain: effectiveDrivetrain,
                    carSpecs: effectiveCarSpecs,

                    partName: part.name,

                    partBrand:
                        part.brand ||
                        (
                            calculatedIsOem
                                ? 'OEM'
                                : 'Не указан'
                        ),

                    partArticle: part.oemNumber,
                    isOem: calculatedIsOem,

                    itemType:
                        part.itemType === 'fluid'
                            ? 'Техническая жидкость'
                            : 'Запчасть / Расходник',

                    category:
                        part.partCategory ||
                        part.fluidCategory,

                    subcategory: part.subcategory,

                    axle: part.axle,
                    side: part.side,

                    quantity: part.quantity,
                    mileage: parsedMileage,
                    source: 'user_service',

                    note:
                        `Запись ТО: "${title.trim()}"`,
                });
            });
        } catch (error) {
            console.error(
                '[useAddService] Ошибка синхронизации с админкой:',
                error
            );
        }

        setCar(finalCar);
        setSaving(false);

        toast.success('Запись ТО добавлена');
        router.push(`/garage/${carId}`);
    };

    return {
        car,
        loading,
        saving,

        title,
        setTitle,

        date,
        setDate,

        mileage,
        setMileage: updateMileage,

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
        cancelMileageConfirmation: () => setMileageConfirmation(null),

        photos,
        setPhotos,
    };
}
