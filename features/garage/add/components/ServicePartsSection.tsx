
'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Car, ServiceRecord } from '@/types';
import { useVehicleCatalog } from '@/features/catalog/hooks/useVehicleCatalog';
import { collectServiceArticles } from '../lib/serviceArticleMatches';
import { getRecommendedFillCapacity } from '@/features/garage/add/lib/getRecommendedFillCapacity';
import ServicePartCard from './ServicePartCard';
import { PartForm } from '@/features/garage/add/types/serviceForm';

import { storage } from '@/features/admin/lib/system-store/storage';
import { getGarageCars, getServiceRecords } from '@/features/garage/add/lib/storage';
import { catalogPreferenceFor, catalogReviewVersion, resolveCatalogPreference } from '@/features/catalog/lib/catalogVehicleSelection';
import { effectiveCatalogModels, getPublishedServiceFillOptions, loadVehicleCatalogIndex } from '@/features/catalog/lib/publishedCatalogClient';
import { storedCatalogTarget } from '@/features/catalog/lib/publishedCatalogTypes';
import { resolveCarCatalogIdentity } from '@/features/catalog/lib/carCatalogIdentity';
import { getServiceFillCapacities, type ServiceFluidFillOptions } from '@/features/catalog/lib/fluidFillCapacities';

function getReferenceFillCapacities(part: PartForm, capacities?: ServiceFluidFillOptions) {
    if (part.itemType === 'fluid') {
        const options = capacities?.[part.fluidCategory];
        return options?.length ? options : undefined;
    }
}

type Props = {
    carId: string;
    serviceDate: string;
    excludedRecordId?: string;
    preparationPicker?: ReactNode;
    parts: PartForm[];
    onAdd: () => void;
    onChange: (
        id: string,
        field: keyof PartForm,
        value: string
    ) => void;
    onRemove: (id: string) => void;
};

export default function ServicePartsSection({
                                                carId,
    serviceDate,
    excludedRecordId,
    preparationPicker,
    parts,
    onAdd,
    onChange,
    onRemove,
}: Props) {
    const [history, setHistory] = useState<{ carId: string; records: ServiceRecord[]; car?: Car } | null>(null);

    useEffect(() => {
        const loadHistory = () => {
            try {
                const records = getServiceRecords().filter(record => record.carId === carId);
                const car = getGarageCars().find(item => item.id === carId);
                setHistory({ carId, records, car });
            } catch {
                setHistory(null);
            }
        };
        loadHistory();
        window.addEventListener('garage-updated', loadHistory);
        window.addEventListener('storage', loadHistory);
        return () => {
            window.removeEventListener('garage-updated', loadHistory);
            window.removeEventListener('storage', loadHistory);
        };
    }, [carId]);

    const [reference, setReference] = useState<{ carId: string; capacities?: ServiceFluidFillOptions } | null>(null);

    useEffect(() => {
        let cancelled = false;
        const loadReference = async () => {
            try {
                const car = getGarageCars().find(item => item.id === carId);
                const target = car && (car.catalogPreference ?? storedCatalogTarget(car));
                const index = await loadVehicleCatalogIndex(target);
                if (cancelled) return;
                const state = storage.getState();
                const models = effectiveCatalogModels(state.masterModels, index.models);
                const identity = car && (car.catalogPreference
                    ? resolveCatalogPreference(car.catalogPreference, models) : resolveCarCatalogIdentity(car, models));
                setReference({
                    carId,
                    capacities: identity ? getPublishedServiceFillOptions(catalogPreferenceFor(identity), index) ??
                        getServiceFillCapacities(state.catalogNodes, identity.model, identity.modification) : undefined,
                });
            } catch {
                setReference(null);
            }
        };

        loadReference();
        window.addEventListener('system-store-updated', loadReference);
        window.addEventListener('garage-updated', loadReference);
        window.addEventListener('storage', loadReference);
        return () => {
            cancelled = true;
            window.removeEventListener('system-store-updated', loadReference);
            window.removeEventListener('garage-updated', loadReference);
            window.removeEventListener('storage', loadReference);
        };
    }, [carId]);

    const saved = history?.carId === carId ? history : null;
    const records = saved?.records ?? [];
    const car = saved?.car;
    const catalogParams = {
        carId,
        make: car?.make ?? '',
        model: car?.model ?? '',
        year: car?.year ?? 0,
        vin: car?.vin,
        catalogRevision: car ? catalogReviewVersion(car) : undefined,
        enabled: Boolean(car && parts.length),
    };
    const { catalog: partsCatalog } = useVehicleCatalog({ ...catalogParams, section: 'parts' });
    const { catalog: fluidsCatalog } = useVehicleCatalog({ ...catalogParams, section: 'fluids' });
    const articles = useMemo(() => collectServiceArticles(
        saved?.car?.partsCatalog?.items ?? [],
        saved?.records ?? [],
        { parts: partsCatalog, fluids: fluidsCatalog },
        excludedRecordId,
    ), [saved, partsCatalog, fluidsCatalog, excludedRecordId]);
    const capacities = reference?.carId === carId ? reference.capacities : undefined;

    return (
        <div className="rounded-3xl border border-[var(--border)]/30 bg-[var(--card)] p-5 transition-colors duration-200 sm:p-6">
            <div className="mb-5 flex items-center justify-between gap-4">
                <h2 className="text-lg font-semibold text-[var(--text)]">
                    Расходники
                </h2>

                <button
                    type="button"
                    onClick={onAdd}
                    className="shrink-0 rounded-xl border border-[var(--border)]/40 bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium text-[var(--text)] transition-all duration-200 hover:border-[var(--border)]/60 hover:bg-[var(--bg-elevated)]/80 hover:text-[var(--link)] active:scale-95"
                >
                    + Добавить
                </button>
            </div>

            {preparationPicker}

            {parts.length === 0 && (
                <div className="rounded-2xl border border-dashed border-[var(--border)]/30 bg-[var(--bg-elevated)]/30 px-5 py-8 text-center">
                    <p className="text-sm text-[var(--text-muted)]">
                        Пока нет расходников
                    </p>

                    <p className="mt-1 text-xs text-[var(--text-dim)]">
                        Нажми «+ Добавить», чтобы добавить масло,
                        фильтр, колодки и т.д.
                    </p>
                </div>
            )}

            <div className="space-y-4">
                {parts.map((part, index) => (
                    <ServicePartCard
                        carId={carId}
                        key={part.id}
                        part={part}
                        articles={articles}
                        index={index}
                        referenceFillCapacities={getReferenceFillCapacities(part, capacities)}
                        recommendedFillCapacity={getRecommendedFillCapacity(part, records, serviceDate, excludedRecordId)}
                        onChange={onChange}
                        onRemove={onRemove}
                    />
                ))}
            </div>
        </div>
    );
}

