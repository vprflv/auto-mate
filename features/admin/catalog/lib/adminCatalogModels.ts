import type { BrandCatalog, ModelEntry } from '@/app/wrkspacr/catalog/types';
import type { StoredCatalogNode, StoredMasterModel } from '@/features/admin/lib/system-store/types';
import { readCatalogSource } from '@/features/catalog/lib/catalogPublication';
import { getCatalogArchive, getPublishedCatalog } from '@/features/catalog/lib/publishedCatalogServer';

export type SavedCatalogModel = {
    model: StoredMasterModel;
    nodes: StoredCatalogNode[];
    source: 'archive' | 'published';
};

type Release = Awaited<ReturnType<typeof getCatalogArchive>>;
type ModelRecord = SavedCatalogModel & { partsCount: number | null; verifiedPercent: number | null };
type CatalogPage = { brands: BrandCatalog[]; letters: string[]; page: number; pages: number; total: number };

const pageSize = 24;
const sortNames = new Intl.Collator('ru', { sensitivity: 'base', numeric: true });
const modelKey = ({ brandSlug, modelSlug }: Pick<StoredMasterModel, 'brandSlug' | 'modelSlug'>) =>
    JSON.stringify([brandSlug, modelSlug]);
const firstLetter = (name: string) => Array.from(name.trim().toLocaleUpperCase('ru'))[0] ?? '';
const normalizeSearch = (value: string) => value.toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const sources = new Map<SavedCatalogModel['source'], { directory: string; records: Promise<ModelRecord[]> }>();

function readModelRecords(release: NonNullable<Release>, source: SavedCatalogModel['source']) {
    const cached = sources.get(source);
    if (cached?.directory === release.directory) return cached.records;
    const records = (async () => {
        const snapshot = await readCatalogSource(release.directory);
        const nodesByModel = new Map<string, StoredCatalogNode[]>();
        for (const node of snapshot?.catalogNodes ?? []) {
            const key = modelKey(node);
            const nodes = nodesByModel.get(key);
            if (nodes) nodes.push(node);
            else nodesByModel.set(key, [node]);
        }
        return (snapshot?.masterModels ?? release.models).map(model => {
            const nodes = nodesByModel.get(modelKey(model)) ?? [];
            const partsCount = snapshot ? nodes.reduce((sum, node) => sum + node.items.length, 0) : null;
            const verifiedParts = nodes.reduce((sum, node) => sum + node.items.filter(part => part.isVerified).length, 0);
            const verifiedPercent = partsCount === null ? null : partsCount ? Math.round(100 * verifiedParts / partsCount) : 0;
            return { model, nodes, source, partsCount, verifiedPercent };
        });
    })();
    const entry = { directory: release.directory, records };
    sources.set(source, entry);
    void records.catch(() => {
        if (sources.get(source) === entry) sources.delete(source);
    });
    return records;
}

async function getModels() {
    const [published, archive] = await Promise.all([getPublishedCatalog(), getCatalogArchive()]);
    const [workingRecords, archiveRecords] = await Promise.all([
        published ? readModelRecords(published, 'published') : [],
        archive ? readModelRecords(archive, 'archive') : [],
    ]);
    const models = new Map(archiveRecords.map(record => [modelKey(record.model), record]));
    for (const record of workingRecords) models.set(modelKey(record.model), record);
    return models;
}

export async function getSavedCatalogModel(brandSlug: string, modelSlug: string): Promise<SavedCatalogModel | undefined> {
    const record = (await getModels()).get(modelKey({ brandSlug, modelSlug }));
    if (!record) return undefined;
    const { model, nodes, source } = record;
    return { model, nodes, source };
}

export async function getAdminCatalogPage(query: string, selectedLetter: string, requestedPage: number): Promise<CatalogPage> {
    const records = [...(await getModels()).values()];
    const letters = [...new Set(records.map(({ model }) => firstLetter(model.brandName)).filter(Boolean))].sort(sortNames.compare);
    const words = normalizeSearch(query).split(' ').filter(Boolean);
    const matches = records.filter(({ model }) => {
        if (selectedLetter !== 'all' && firstLetter(model.brandName) !== selectedLetter) return false;
        const text = normalizeSearch([model.brandName, model.modelName, model.brandSlug, model.modelSlug].join(' '));
        return words.every(word => text.includes(word));
    });
    matches.sort((a, b) => sortNames.compare(a.model.brandName, b.model.brandName)
        || sortNames.compare(a.model.modelName, b.model.modelName) || modelKey(a.model).localeCompare(modelKey(b.model)));
    const total = matches.length;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, pages);
    const brands = new Map<string, BrandCatalog>();
    for (const { model, partsCount, verifiedPercent } of matches.slice((page - 1) * pageSize, page * pageSize)) {
        const brand = brands.get(model.brandSlug) ?? { brand: model.brandName, slug: model.brandSlug, models: [] };
        const item: ModelEntry = { slug: model.modelSlug, name: model.modelName, years: model.years, partsCount, verifiedPercent };
        brand.models.push(item);
        brands.set(brand.slug, brand);
    }
    return { brands: [...brands.values()], letters, page, pages, total };
}
