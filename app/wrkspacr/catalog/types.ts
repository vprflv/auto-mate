export interface ModelEntry {
    slug: string;
    name: string;
    years: string;
    partsCount: number | null;
    verifiedPercent: number | null;
}

export interface BrandCatalog {
    brand: string;
    slug: string;
    models: ModelEntry[];
}