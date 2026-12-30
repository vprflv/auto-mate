export type FluidFillMethod = 'unspecified' | 'partial' | 'full' | 'withFilter';
export type FluidFillAmounts = Partial<Record<FluidFillMethod, number>>;
export type StoredFluidFillAmount = number | FluidFillAmounts;
export type FluidFillOption = { method: FluidFillMethod; liters: number };

export type FluidCategory =
    | 'engineOil'
    | 'gearboxOil'
    | 'transferCaseOil'
    | 'differentialOil'
    | 'coolant'
    | 'brakeFluid'
    | 'powerSteeringFluid'
    | 'otherFluid';

export type FluidFillCapacities = Partial<Record<FluidCategory, number>>;

export type CarFluidItem = {
    categoryLabel?: string | undefined;
    id: string;
    /*
      ИСПРАВЛЕНО: Добавили | (string & {})
      Это умный трюк TypeScript: он сохраняет автодополнение системных категорий (engineOil и т.д.)
      в IDE, но при этом официально разрешает записывать сюда абсолютно любую кастомную строку!
    */
    category: FluidCategory | (string & {});
    sectionId?: string;
    name: string;
    brand?: string;
    oemNumber?: string;
    spec?: string;
    volume?: string;
    notes?: string;
    photos?: string[];
};

export type CarFluidSection = {
    id: string;
    parentId: string | null;
    name: string;
    sourceKey?: string;
    createdAt?: string;
};

export type CarFluids = {
    items: CarFluidItem[];
    sections?: CarFluidSection[];
};
