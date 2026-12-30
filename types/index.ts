import {CarFluidSection, CarFluids, FluidCategory} from "@/types/oil";
import {PartInstallation, PartInstallationMap} from "@/types/partInstallation";



export type CarCatalogSelection = {
    bodyCode?: string;
    // Выбранные записи эталонного каталога.
    catalogBrandSlug?: string;
    catalogModelSlug?: string;
    catalogModificationId?: string;

    // Название выбранной или предложенной модификации.
    modificationName?: string;
};

export type CatalogBranch = { category: string; assembly?: string; title: string; path?: string[] };

export type FluidProductVersion = {
    name: string;
    fluidSpec?: string;
    packageVolumeLiters?: number;
};

export type CatalogPartPayload = {
    part: {
        brand: string;
        article: string;
        name: string;
        isOem: boolean;
        oemCross?: string;
        oemCrosses?: string[];
        compatibilityScore?: number;
        fluidSpec?: string;
        packageVolumeLiters?: number;
        fluidAnalogDetached?: boolean;
    };
    nodes: CatalogBranch[];
    compatibleModifications: string[];
    keepFluidVersion?: boolean;
    installationsByModification?: PartInstallationMap;
    fillCapacitiesByModification?: Record<string, import('@/types/oil').StoredFluidFillAmount>;
};




export type CarCatalogPreference = { brandSlug: string; modelSlug: string; modificationId: string };

export type Car = CarCatalogSelection & {
    catalogPreference?: CarCatalogPreference;
    catalogAwaitingReview?: string;
    catalogYearApproval?: string;
    catalogProposedModificationId?: string;
    catalogModeratorApproval?: true;
    initialPartCategories?: { id: string; label: string }[];
    id: string;
    vin: string;
    frameNumber?: string;
    make: string;
    model: string;
    year: number;
    trim?: string; // <-- ДОБАВЛЕНО (Комплектация)
    fluids?: CarFluids;
    bodyClass?: string;
    facelift?: string;
    engine?: string;
    partsCatalog?: CarParts;
    // Серверная схема гаража пока сохраняет только items/assemblies внутри partsCatalog.
    partsCatalogSections?: CarPartSection[];
    fluidsCatalogSections?: CarFluidSection[];
    servicePreparation?: ServicePreparationItem[];
    displacementL?: string;
    cylinders?: string;
    fuel?: string;
    driveType?: string;
    transmission?: string;
    doors?: string;
    plantCountry?: string;
    color?: string;
    nickname?: string;
    currentMileage?: number;
    notes?: string;
    addedAt: string;
    updatedAt?: string;
    photos?: string[];
};


export type DecodedCar = {
    bodyCode?: string;
    vin: string;
    frameNumber?: string;
    make: string;
    model: string;
    year: number;
    trim?: string; // <-- ДОБАВЛЕНО
    bodyClass?: string;
    facelift?: string;
    engine?: string;
    displacementL?: string;
    cylinders?: string;
    fuel?: string;
    driveType?: string;
    transmission?: string;
    doors?: string;
    plantCountry?: string;
};

export type ManualCarForm = CarCatalogSelection & {
    vin: string;
    frameNumber: string;
    make: string;
    model: string;
    year: string;
    trim: string;
    bodyClass: string;
    facelift: string;
    displacementL: string;
    cylinders: string;
    engine: string;
    fuel: string;
    driveType: string;
    transmission: string;
    doors: string;
    plantCountry: string;
    color: string;
    nickname: string;
};

export type PartCategory =
    | 'maintenance'
    | 'engine'
    | 'transmission'
    | 'suspension'
    | 'brakes'
    | 'filters'
    | 'electrical'
    | 'body'
    | 'other';



export type ServicePart = PartInstallation & {
    id: string;
    name: string;
    brand?: string;
    oemNumber?: string;
    quantity: number;
    volume?: string;
    fillCapacity?: string;
    spec?: string;
    partCategory?: PartCategory;
    subcategory?: string;
    itemType: 'fluid' | 'part';
    fluidCategory?: FluidCategory;
};


// export type FluidItem = {
//     id: string;
//     name: string;
//     spec?: string;
//     brand?: string;
//     volume?: string;
//     notes?: string;
// };




// export type CarFluids = {
//     engineOil?: FluidItem;
//     gearboxOil?: FluidItem;
//     transferCaseOil?: FluidItem;
//     differentialOil?: FluidItem;
//     coolant?: FluidItem;
//     brakeFluid?: FluidItem;
//     powerSteeringFluid?: FluidItem;
//     other?: FluidItem[];
// };

export type ServicePreparationItem = Omit<ServicePart, 'fillCapacity'> & {
    catalogItemId: string;
};

export type CarPartItem = PartInstallation & {
    id: string;
    category: PartCategory;
    subcategory?: string;
    assembly?: string;
    sectionId?: string;
    name: string;
    brand?: string;
    oemNumber?: string;
    analogNumber?: string;
    quantity?: number;
    notes?: string;
    photo?: string;
};

export type CarPartAssembly = {
    category: PartCategory;
    subcategory: string;
    name: string;
};

export type CarPartSection = {
    id: string;
    parentId: string | null;
    name: string;
    sourceKey?: string;
    createdAt?: string;
};

export type CarParts = {
    items: CarPartItem[];
    assemblies?: CarPartAssembly[];
    sections?: CarPartSection[];
};

export type ServiceRecord = {
    id: string;
    carId: string;
    date: string;
    mileage?: number;
    title: string;
    description?: string;
    parts: ServicePart[];
    photos?: string[];
    cost?: number;
    createdAt: string;
};

export type UserSubcategory = {
    id: string;
    category: PartCategory;
    name: string;
    key: string;
    keywords: string[];
    createdAt: string;
};
