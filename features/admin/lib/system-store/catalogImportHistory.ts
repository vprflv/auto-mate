export type CatalogImportKind = 'parts' | 'fluids' | 'identifiers';
export type CatalogImportEntry = { at: string; kind: CatalogImportKind; rows: number };
export type CatalogImportHistory = { total: number; recent: CatalogImportEntry[] };

export const importKindLabels: Record<CatalogImportKind, string> = {
    parts: 'Импорт запчастей',
    fluids: 'Импорт масел и жидкостей',
    identifiers: 'Заявки по VIN и Frame',
};

export function recordCatalogImport(history: CatalogImportHistory | undefined, kind: CatalogImportKind, rows: number): CatalogImportHistory {
    return {
        total: (history?.total ?? 0) + 1,
        recent: [{ at: new Date().toISOString(), kind, rows }, ...(history?.recent ?? [])].slice(0, 50),
    };
}
