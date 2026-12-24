import {PartInstallation, PartInstallationMap} from "@/types/partInstallation";

import type { CatalogBranch, FluidProductVersion } from '@/types';
import type { FluidCategory, FluidFillCapacities } from '@/types/oil';

export interface AppUser {
    id: string;
    name: string;
    email: string;
    carsCount: number;
    createdAt: string;
    status: 'active' | 'blocked' | 'pending';
}

export interface CarSpecs {
    vin?: string;
    frameNumber?: string;
    bodyCode?: string;
    bodyClass?: string;
    facelift?: string;
    cylinders?: string;
    doors?: string;
    plantCountry?: string;
    displacementL?: string;
    fuel?: string;
    transmission?: string;
    driveType?: string;
    engineCode?: string;
    color?: string;
    trim?: string;
}

export interface AppCar {
    id: string;
    userId: string;
    ownerName: string;
    brand: string;
    model: string;
    title: string;
    year: number;
    vin: string;
    plateNumber?: string;
    mileage: number;
    engine: string;
    engineCode?: string;
    transmission?: string;
    drivetrain?: string;
    carSpecs?: CarSpecs;
    createdAt: string;
}

export interface AppServiceItem {
    name: string;
    brand: string;
    article: string;
    isOem?: boolean;
    quantity: number;
    price?: number;
}

export interface AppServiceRecord {
    id: string;
    carId: string;
    title: string;
    date: string;
    mileage: number;
    items: AppServiceItem[];
}

interface VinReviewModification {
    name: string;
    transmission?: string;
}

export interface InboxItem {
    /** Личные машины, ожидающие это решение; значение — снимок характеристик. */
    garageCarVersions?: Record<string, string>;
    proposedModificationId?: string;
    catalogCheck?: { name: string; differences: string[] };
    vinMismatch?: {
        selected: VinReviewModification;
        matches: VinReviewModification[];
        catalogOpen: boolean;
        selectedModificationId?: string;
    };
    vinTraining?: VinTrainingDraft;
    id: string;
    type: 'part' | 'car_model';
    source?: 'user_manual' | 'user_service';
    carBrand: string;
    carModel: string;
    carYear?: number;
    carVin?: string;
    engine?: string;
    engineCode?: string;
    drivetrain?: string;
    transmission?: string;
    carSpecs?: CarSpecs | Record<string, any>;
    partSpecs?: {
        brand?: string;
        article?: string;
        name?: string;
        isOem?: boolean;
        [key: string]: any;
    };
    nodeTitle?: string;
    partBrand?: string;
    proposedInstallation?: PartInstallation;
    catalogModificationId?: string;
    partArticle?: string;
    partName?: string;
    isOem?: boolean;
    itemType?: string;
    category?: string;
    subcategory?: string;
    quantity?: number;
    price?: number;
    mileage?: number;
    suggestedScore?: number;
    occurrencesCount?: number;
    submittedBy?: string;
    submittedAt?: string;
    note?: string;
    adminCategory?: string;
    adminCategoryLabel?: string;
    adminNodeTitle?: string;
}

// --- ЭТАЛОННЫЙ КАТАЛОГ (MASTER CATALOG) ---

export interface CatalogVinRule {
    sample: string;
    positions: number[];
    modelYear?: number;
    source?: string;
}

export interface CatalogFrameRule {
    sample: string;
    positionBasis?: 'serial' | 'sample';
    positions: number[];
    modelYear?: number;
}

export interface VinTrainingDraft {
    source?: string;
    name?: string;
    attributes: CatalogModification['attributes'] & { year: string; yearEnd: string; bodyCode: string };
    vinRules: CatalogVinRule[];
    frameRules?: (CatalogFrameRule | string)[];
}

export interface CatalogModification {
    id: string;
    name: string;
    registeredCount: number;
    fluidFillCapacities?: FluidFillCapacities;
    catalogLayout?: { categoryOrder: string[]; categoryLabels: Record<string, string>; branchOrder: string[] };
    vinRules?: CatalogVinRule[];
    vinExceptions?: string[];
    frameRules?: (CatalogFrameRule | string)[];
    attributes: {
        trim?: string;
        engine?: string;
        transmission?: string;
        drivetrain?: string;
        [key: string]: string | undefined;
    };
}

export interface StoredPartItem {
    id: string;
    brand: string;
    article: string;
    name: string;
    installation?: PartInstallation;
    installationsByModification?: PartInstallationMap;

    isOem: boolean;

    // Связанные OEM-номера.
    oemCross?: string;
    oemCrosses?: string[];

    /**
     * Применимость этой детали внутри модели автомобиля:
     * ['all'] — подтверждена для всех модификаций модели;
     * ['mod_id_1', 'mod_id_2'] — конкретные модификации;
     * undefined или [] — применимость пока не уточнена.
     */
    compatibleModifications?: string[];

    isVerified?: boolean;
    fluidAnalogDetached?: boolean;
    fluidSpec?: string;
    packageVolumeLiters?: number;
    importedFluidVersions?: FluidProductVersion[];
    installationsCount: number;
    compatibilityScore: number;
    compatibilityScoresByModification?: Record<string, number>;
    priceRange?: string;
    note?: string;
}

export interface StoredCatalogNode {
    id: string;
    brandSlug: string;
    modelSlug: string;
    title: string;
    category: 'service' | 'brakes' | 'suspension' | 'ignition' | 'fluids' | string;
    assembly?: string;
    path?: string[];
    compatibleModifications: string[]; // Массив ID модификаций (['mod_cf4_sir']) или ['all']
    items: StoredPartItem[];
    fluidCategory?: FluidCategory | null;
    excludedFluidProducts?: string[];
    fillCapacitiesByModification?: Record<string, import('@/types/oil').StoredFluidFillAmount>;
    allowedModificationIds?: string[];
}

export interface StoredMasterModel {
    brandSlug: string;
    brandName: string;
    modelSlug: string;
    modelName: string;
    years: string;
    verified: boolean;
    registeredCount: number; // Счетчик кузова
    modifications: CatalogModification[]; // Админ пополняет этот список
}

export interface SystemState {
    catalogImportHistory?: import('./catalogImportHistory').CatalogImportHistory;
    catalogPartHistory?: import('./catalogPartHistory').CatalogPartChange[];
    catalogFluidCapacityHistory?: import('./catalogPartHistory').CatalogFluidCapacityChange[];
    users: AppUser[];
    cars: AppCar[];
    serviceRecords: AppServiceRecord[];
    inbox: InboxItem[];
    catalogNodes: StoredCatalogNode[];
    masterModels: StoredMasterModel[];
    reviewedCatalogVersions?: Record<string, string>;
    catalogBranches?: CatalogBranch[];
    catalogCategoryLabels?: Record<string, string>;
    catalogCategoryOrder?: string[];
    hiddenCatalogCategories?: string[];
}
