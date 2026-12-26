'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { formatFluidVolume } from '@/features/garage/add/lib/formatFluidVolume';
import { useMileageDecreaseConfirmation } from '@/features/garage/hooks/useMileageDecreaseConfirmation';
import MileageConfirmationDialog from '@/features/garage/components/MileageConfirmationDialog';
import { getGarageCars, getServiceRecords } from '@/features/garage/add/lib/storage';
import { hasAutomaticServicePartName, suggestServicePartName } from '@/features/garage/add/lib/suggestServicePartName';
import { getLatestServiceRecord } from '@/features/garage/lib/syncCurrentMileageFromLatestService';

import { ServiceRecord, ServicePart, Car } from '@/types';
import ServiceMainFields from '@/features/garage/add/components/ServiceMainFields';
import ServicePartsSection from '@/features/garage/add/components/ServicePartsSection';
import {
    PartForm,
    createEmptyPart,
} from '@/features/garage/add/types/serviceForm';
import ServicePhotosSection from '@/features/garage/add/components/ServicePhotosSection';

import { systemStore } from '@/features/admin/lib/systemStore';

type Props = {
    record: ServiceRecord | null;
    open: boolean;
    onClose: () => void;
    onSave: (record: ServiceRecord) => Promise<void>;
    onDelete?: (id: string) => void;
};

function partsToForm(parts: ServicePart[]): PartForm[] {
    return parts.map((p) => ({
        id: p.id,
        axle: p.axle ?? '',
        side: p.side ?? '',
        name: p.name || '',
        brand: p.brand || '',
        oemNumber: p.oemNumber || '',
        quantity: String(p.quantity ?? 1),
        volume: p.volume ?? '',
        fillCapacity: p.fillCapacity ?? '',
        spec: p.spec ?? '',
        itemType: p.itemType,
        fluidCategory: p.fluidCategory || 'engineOil',
        partCategory: p.partCategory || 'filters',
        subcategory: p.subcategory || '',
    }));
}

function formToParts(parts: PartForm[]): ServicePart[] {
    return parts
        .filter((p) => p.name.trim())
        .map((p) => ({
            id: p.id,
            name: p.name.trim(),
            brand: p.brand.trim() || undefined,
            oemNumber: p.oemNumber.trim() || undefined,
            quantity: parseInt(p.quantity, 10) || 1,
            volume: p.itemType === 'fluid' ? formatFluidVolume(p.volume) || undefined : undefined,
            fillCapacity: p.itemType === 'fluid' ? formatFluidVolume(p.fillCapacity) || undefined : undefined,
            spec: p.itemType === 'fluid' ? p.spec?.trim() || undefined : undefined,
            itemType: p.itemType,
            fluidCategory:
                p.itemType === 'fluid'
                    ? p.fluidCategory
                    : undefined,
            partCategory:
                p.itemType === 'part'
                    ? p.partCategory
                    : undefined,
            subcategory:
                p.subcategory.trim() || undefined,
            axle: p.itemType === 'part'
                ? p.axle || undefined
                : undefined,

            side: p.itemType === 'part'
                ? p.side || undefined
                : undefined,
        }));
}

export default function EditServiceModal({
                                             record,
                                             open,
                                             onClose,
                                             onSave,
                                             onDelete,
                                         }: Props) {
    const [title, setTitle] = useState('');
    const [saving, setSaving] = useState(false);
    const editDialogRef = useRef<HTMLDivElement>(null);
    const mileagePrompt = useMileageDecreaseConfirmation();
    const confirmingMileage = mileagePrompt.confirmation !== null;
    const [date, setDate] = useState('');
    const [mileage, setMileage] = useState('');
    const [description, setDescription] = useState('');
    const [cost, setCost] = useState('');
    const [parts, setParts] = useState<PartForm[]>([]);
    const manuallyNamedPartIds = useRef(new Set<string>());
    const [photos, setPhotos] = useState<string[]>([]);

    useEffect(() => {
        if (!open || !record) return;

        setPhotos(record.photos || []);
        setTitle(record.title || '');
        setDate(
            record.date ||
            new Date().toISOString().slice(0, 10)
        );
        setMileage(
            record.mileage == null ? '' : String(record.mileage)
        );
        setDescription(record.description || '');
        setCost(
            record.cost !== undefined
                ? String(record.cost)
                : ''
        );
        manuallyNamedPartIds.current.clear();
        setParts(partsToForm(record.parts || []));
    }, [open, record]);

    useEffect(() => {
        if (!open) return;

        const originalOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !confirmingMileage && !event.defaultPrevented) {
                onClose();
            }
        };

        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.body.style.overflow = originalOverflow;
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [open, onClose, confirmingMileage]);

    if (!open || !record) return null;

    const addPart = () => {
        setParts((prev) => [...prev, createEmptyPart()]);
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

        const manuallyNamed = manuallyNamedPartIds.current.has(id);
        setParts(previous => previous.map(part => {
            if (part.id !== id) return part;

            const updated: PartForm = { ...part, [field]: value };
            const fluidSelectionChanged = (field === 'itemType' || field === 'fluidCategory') &&
                (part.itemType === 'fluid' || updated.itemType === 'fluid');

            if (!fluidSelectionChanged || manuallyNamed || !hasAutomaticServicePartName(part)) {
                return updated;
            }

            return { ...updated, name: suggestServicePartName(updated) };
        }));
    };

    const removePart = (id: string) => {
        manuallyNamedPartIds.current.delete(id);
        setParts((prev) =>
            prev.filter((p) => p.id !== id)
        );
    };

    const handleSave = async () => {
        if (saving || confirmingMileage) return;
        if (!title.trim()) {
            toast.error('Укажите название работы');
            return;
        }

        const validParts = formToParts(parts);
        const parsedMileage = mileage ? parseInt(mileage, 10) : undefined;

        const updated: ServiceRecord = {
            ...record,
            title: title.trim(),
            date,
            mileage: parsedMileage,
            photos: photos.length ? photos : undefined,
            description: description.trim() || undefined,
            cost: cost ? parseFloat(cost) : undefined,
            parts: validParts,
        };

        if (parsedMileage !== undefined && !await mileagePrompt.requestConfirmation(parsedMileage, () => {
            const records = getServiceRecords();
            const previous = records.find(item => item.id === record.id) ?? record;
            const latest = getLatestServiceRecord(
                records.map(item => item.id === updated.id ? updated : item),
                updated.carId,
            );
            const carMileage = latest?.id === updated.id
                ? getGarageCars().find(item => item.id === updated.carId)?.currentMileage
                : undefined;
            return Math.max(previous.mileage ?? 0, carMileage ?? 0);
        })) return;

        setSaving(true);
        try {
            await onSave(updated);
        } catch {
            setSaving(false);
            return;
        }

        // Отправка телеметрии в админку с извлечением паспорта авто
        try {
            const adminState = systemStore.getState();

            const garageCar = getGarageCars().find(car => car.id === record.carId);

            // Ищем авто в админском сторе
            const adminCar = adminState.cars.find(
                (c) => c.id === record.carId || (garageCar?.vin && c.vin === garageCar.vin)
            );

            // 3. Собираем паспортные данные
            const effectiveVin =
                garageCar?.vin ||
                (garageCar as any)?.carVin ||
                (garageCar as any)?.specs?.vin ||
                adminCar?.vin ||
                '';

            const effectiveBrand =
                garageCar?.make ||
                (garageCar as any)?.brand ||
                adminCar?.brand ||
                'Автомобиль';

            const effectiveModel =
                garageCar?.model ||
                adminCar?.model ||
                '';

            const effectiveYear =
                Number(garageCar?.year) ||
                adminCar?.year ||
                new Date().getFullYear();

            const effectiveEngine =
                (garageCar as any)?.engine ||
                (garageCar as any)?.engineCode ||
                (garageCar as any)?.specs?.engine ||
                adminCar?.engine ||
                '';

            const effectiveEngineCode =
                (garageCar as any)?.engineCode ||
                (garageCar as any)?.specs?.engineCode ||
                adminCar?.engineCode ||
                '';

            const effectiveTransmission =
                (garageCar as any)?.transmission ||
                (garageCar as any)?.gearbox ||
                (garageCar as any)?.transmissionType ||
                (garageCar as any)?.specs?.transmission ||
                (garageCar as any)?.specs?.gearbox ||
                (garageCar as any)?.specs?.transmissionType ||
                adminCar?.transmission ||
                '';

            const effectiveDrivetrain =
                (garageCar as any)?.drivetrain ||
                (garageCar as any)?.driveType ||
                (garageCar as any)?.drive ||
                (garageCar as any)?.specs?.drivetrain ||
                (garageCar as any)?.specs?.driveType ||
                (garageCar as any)?.specs?.drive ||
                (adminCar as any)?.drivetrain ||
                '';

            const effectiveCarSpecs = {
                ...((garageCar as any)?.carSpecs || (garageCar as any)?.specs || adminCar?.carSpecs || {}),
                transmission: effectiveTransmission,
                drivetrain: effectiveDrivetrain,
            };

            // 4. Отправляем каждую деталь
            validParts.forEach((sp) => {
                const brandLower = (sp.brand || '').trim().toLowerCase();
                const isCarBrand =
                    brandLower === effectiveBrand.toLowerCase() ||
                    brandLower === 'oem' ||
                    brandLower === 'оригинал';

                const calculatedIsOem = Boolean(sp.oemNumber && (!sp.brand || isCarBrand));

                systemStore.addUserPart({
                    carId: record.carId,
                    carBrand: effectiveBrand,
                    carModel: effectiveModel,
                    carYear: effectiveYear,
                    carVin: effectiveVin,
                    axle: sp.axle,
                    side: sp.side,
                    engine: effectiveEngine,
                    engineCode: effectiveEngineCode,
                    transmission: effectiveTransmission,
                    drivetrain: effectiveDrivetrain,
                    carSpecs: effectiveCarSpecs,
                    partName: sp.name,
                    partBrand: sp.brand || (calculatedIsOem ? 'OEM' : 'Не указан'),
                    partArticle: sp.oemNumber,
                    isOem: calculatedIsOem,
                    itemType: sp.itemType === 'fluid' ? 'Техническая жидкость' : 'Запчасть / Расходник',
                    category: sp.partCategory || sp.fluidCategory,
                    subcategory: sp.subcategory,
                    quantity: sp.quantity,
                    mileage: parsedMileage,
                    source: 'user_service',
                    note: `Редактирование ТО: "${title.trim()}"`,
                });
            });
        } catch (err) {
            console.error('[EditServiceModal] Ошибка синхронизации с админкой:', err);
        }

        setSaving(false);
        onClose();
    };

    return (
        <div data-lock-page-scroll className="fixed inset-0 z-[200] flex items-center justify-center px-4 pb-4 pt-[calc(var(--app-header-height,0px)+1rem)] sm:px-6 sm:pb-6">
            {/* Overlay */}
            <div
                className="absolute inset-0 z-0 bg-black/50 backdrop-blur-[2px]"
                onClick={onClose}
            />

            {/* Modal */}
            <div
                ref={editDialogRef}
                className="relative z-10 flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[var(--border)]/30 bg-[var(--card)] shadow-[0_20px_60px_rgba(0,0,0,0.25)]"
                onClick={(event) => event.stopPropagation()}
            >
                {/* Header */}
                <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)]/20 px-5 py-4">
                    <h3 className="text-lg font-semibold text-[var(--text)]">
                        Редактировать ТО
                    </h3>

                    <button
                        type="button"
                        onClick={(event) => {
                            event.stopPropagation();
                            onClose();
                        }}
                        className="relative z-20 rounded-lg px-3 py-2 text-sm text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text)] active:scale-95"
                    >
                        Закрыть
                    </button>
                </div>

                {/* Scrollable content */}
                <div className="min-h-0 flex-1 overflow-y-auto p-5">
                    <div className="space-y-5">
                        <ServiceMainFields
                            title={title}
                            date={date}
                            mileage={mileage}
                            description={description}
                            cost={cost}
                            onTitleChange={setTitle}
                            onDateChange={setDate}
                            onMileageChange={setMileage}
                            onDescriptionChange={setDescription}
                            onCostChange={setCost}
                        />

                        <ServicePartsSection
                            carId={record.carId}
                            serviceDate={date}
                            excludedRecordId={record.id}
                            parts={parts}
                            onAdd={addPart}
                            onChange={updatePart}
                            onRemove={removePart}
                        />

                        <ServicePhotosSection
                            photos={photos}
                            onChange={setPhotos}
                        />
                    </div>
                </div>

                {/* Footer */}
                <div className="flex shrink-0 gap-3 border-t border-[var(--border)]/20 bg-[var(--card)] px-5 py-4">
                    {onDelete && (
                        <button
                            type="button"
                            onClick={() => {
                                if (!record) return;
                                onDelete(record.id);
                                onClose();
                            }}
                            className="rounded-2xl border border-[var(--danger)]/30 px-4 py-3 text-sm text-[var(--danger)] transition hover:bg-[var(--danger)]/10 active:scale-[0.98]"
                        >
                            Удалить
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 rounded-2xl bg-[var(--bg-elevated)] py-3 text-sm font-medium text-[var(--text-muted)] transition hover:text-[var(--text)] active:scale-[0.98]"
                    >
                        Отмена
                    </button>

                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={saving || confirmingMileage}
                        className="flex-1 rounded-2xl bg-[var(--btn-primary)] py-3 text-sm font-medium text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)] active:scale-[0.98]"
                    >
                        Сохранить
                    </button>
                </div>
            </div>
            <MileageConfirmationDialog confirmation={mileagePrompt.confirmation}
                onCancel={() => mileagePrompt.resolveConfirmation(false)}
                onConfirm={() => mileagePrompt.resolveConfirmation(true)}
                onReturnToMileage={() => editDialogRef.current?.querySelector<HTMLInputElement>('[name="mileage"]')?.focus()} />
        </div>
    );
}
