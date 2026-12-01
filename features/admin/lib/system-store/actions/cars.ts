import type { Car } from '@/types';
import type { AppCar, CarSpecs } from '../types';

import { storage } from '../storage';
import { getCarReviewSpecs, queueCarCatalogReview } from '../carCatalogReview';

import { getGarageCars } from '@/features/garage/add/lib/storage';
import { effectiveCatalogModels } from '@/features/catalog/lib/publishedCatalogClient';
import { resolveCarCatalogIdentity } from '@/features/catalog/lib/carCatalogIdentity';
import { getCatalogCandidates } from '@/features/catalog/lib/catalogVehicleSelection';
import { ModerationLimitError, showModerationLimit } from '../moderationQuota';

export interface AddCarParams {
    garageCarId?: string;
    proposedModificationId?: string;
    userId: string;
    brand: string;
    model: string;
    year: number;
    vin?: string;
    plateNumber?: string;
    mileage: number;
    engine: string;
    engineCode?: string;
    bodyClass?: string;
    displacementL?: string;
    fuel?: string;
    transmission?: string;
    driveType?: string;
    color?: string;
    carSpecs?: CarSpecs;
}

export function addCar(params: AddCarParams, restoringGuest = false): AppCar {
    const state = storage.getState();
    const models = effectiveCatalogModels(state.masterModels);

    // Одна личная машина — одна регистрация.
    // Повторный вызов с тем же ID не увеличивает счётчики.
    const existingCar = params.garageCarId
        ? state.cars.find(
            car => car.id === params.garageCarId
        )
        : undefined;

    if (existingCar) {
        return existingCar;
    }

    const garageCar = params.garageCarId
        ? getGarageCars().find(
            car => car.id === params.garageCarId
        )
        : undefined;

    const identity = garageCar
        ? resolveCarCatalogIdentity(
            garageCar,
            models
        )
        : null;

    if (
        garageCar?.catalogModificationId &&
        !identity && !restoringGuest
    ) {
        throw new Error(
            'Не удалось подтвердить выбранную модификацию. Выберите её повторно.'
        );
    }

    const user = state.users.find(
        candidate => candidate.id === params.userId
    );

    const brand = params.brand.trim();
    const model = params.model.trim();

    const carSpecs: CarSpecs = {
        ...params.carSpecs,
        vin: params.vin ?? params.carSpecs?.vin,
        bodyClass:
            params.bodyClass ?? params.carSpecs?.bodyClass,
        displacementL:
            params.displacementL ??
            params.carSpecs?.displacementL,
        fuel: params.fuel ?? params.carSpecs?.fuel,
        transmission:
            params.transmission ??
            params.carSpecs?.transmission,
        driveType:
            params.driveType ?? params.carSpecs?.driveType,
        engineCode:
            params.engineCode ?? params.carSpecs?.engineCode,
        color: params.color ?? params.carSpecs?.color,
    };

    const fallbackEngine = [
        carSpecs.displacementL
            ? `${carSpecs.displacementL} л`
            : '',
        carSpecs.fuel,
    ]
        .filter(Boolean)
        .join(' ');

    const newCar: AppCar = {
        id: params.garageCarId ?? `car_${crypto.randomUUID()}`,
        userId: params.userId,
        ownerName: user?.name || 'Пользователь',
        brand,
        model,
        title: `${brand} ${model}`,
        year: params.year,
        vin: params.vin || `VIN${Date.now().toString().slice(-6)}`,
        plateNumber: params.plateNumber,
        mileage: params.mileage,
        engine: params.engine.trim() || fallbackEngine,
        engineCode: carSpecs.engineCode,
        transmission: carSpecs.transmission,
        drivetrain: carSpecs.driveType,
        carSpecs,
        createdAt: new Date().toLocaleDateString('ru-RU'),
    };

    state.cars.unshift(newCar);

    if (user) {
        user.carsCount = (user.carsCount || 0) + 1;
    }

    const { garageCarId } = params;
    const existingReview = restoringGuest && garageCarId && state.inbox.some(item =>
        item.type === 'car_model' && Object.hasOwn(item.garageCarVersions ?? {}, garageCarId));
    const candidates = restoringGuest && garageCar ? getCatalogCandidates(garageCar, models) : undefined;
    if (!restoringGuest || (!candidates?.preferred && !candidates?.confirmed && !existingReview)) {
        try {
            queueCarCatalogReview(state, {
                garageCarId,
                proposedModificationId: params.proposedModificationId,
                userId: params.userId,
                brand,
                model,
                year: params.year,
                engine: params.engine,
                carSpecs,
            }, Boolean(garageCarId) && !restoringGuest);
        } catch (error) {
            if (!(error instanceof ModerationLimitError)) throw error;
            showModerationLimit();
        }
    }

    storage.saveState(state);

    return newCar;
}

export function linkTransferredGarageCars(cars: Car[], owner: { id: string; name: string; email: string }) {
    if (!cars.length) return;
    for (const car of cars) {
        addCar({ garageCarId: car.id, userId: owner.id, brand: car.make, model: car.model, year: car.year,
            vin: car.vin, mileage: car.currentMileage ?? 0, engine: car.engine ?? '', carSpecs: getCarReviewSpecs(car) }, true);
    }

    const state = storage.getState();
    const ids = new Set(cars.map(car => car.id));
    const affectedUsers = new Set([owner.id]);
    let changed = false;
    for (const car of state.cars) {
        if (!ids.has(car.id) || (car.userId === owner.id && car.ownerName === owner.name)) continue;
        affectedUsers.add(car.userId);
        car.userId = owner.id;
        car.ownerName = owner.name;
        changed = true;
    }
    for (const ticket of state.inbox) {
        const carIds = Object.keys(ticket.garageCarVersions ?? {});
        if (ticket.type !== 'car_model' || !carIds.length || !carIds.every(id => ids.has(id)) || ticket.submittedBy === owner.email) continue;
        ticket.submittedBy = owner.email;
        changed = true;
    }
    for (const user of state.users) {
        if (!affectedUsers.has(user.id)) continue;
        const count = state.cars.filter(car => car.userId === user.id).length;
        if (user.carsCount !== count) { user.carsCount = count; changed = true; }
    }
    if (changed) storage.saveState(state);
}
