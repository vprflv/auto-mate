import { catalogProductKey, normalizeArticle } from '@/features/admin/lib/system-store/normalizeArticle';
import { findNodePath } from '@/features/catalog/lib/findNodeName';
import { getNodeFluidCategory } from '@/features/catalog/lib/fluidFillCapacities';
import { detectCategory } from '@/features/catalog/lib/saveToPersonalCatalog';
import type { CarPartItem, ServiceRecord } from '@/types';
import type { CatalogSection, VehicleCatalog } from '@/types/catalog/catalog';
import type { PartForm } from '../types/serviceForm';

type ArticleDetails = Pick<PartForm, 'oemNumber' | 'name' | 'brand' | 'itemType'> &
    Partial<Pick<PartForm, 'partCategory' | 'subcategory' | 'fluidCategory' | 'spec'>>;

export type ServiceArticleMatch = ArticleDetails & { key: string; number: string };

export function collectServiceArticles(
    personalParts: readonly CarPartItem[],
    records: readonly ServiceRecord[],
    catalogs: Record<CatalogSection, VehicleCatalog | undefined>,
    excludedRecordId?: string,
): ServiceArticleMatch[] {
    const matches = new Map<string, ServiceArticleMatch>();
    const add = (details: ArticleDetails) => {
        const number = normalizeArticle(details.oemNumber);
        if (!number || !details.name.trim()) return;

        const key = JSON.stringify([details.itemType, catalogProductKey(details.brand, number)]);
        if (!matches.has(key)) matches.set(key, { ...details, key, number });
    };

    for (const record of [...records].sort((a, b) => b.date.localeCompare(a.date))) {
        if (record.id === excludedRecordId) continue;
        for (const part of record.parts) {
            add({
                oemNumber: part.oemNumber ?? '', name: part.name, brand: part.brand ?? '', itemType: part.itemType,
                partCategory: part.partCategory, subcategory: part.subcategory, fluidCategory: part.fluidCategory, spec: part.spec,
            });
        }
    }

    for (const part of personalParts) {
        for (const oemNumber of [part.oemNumber, part.analogNumber]) {
            if (!oemNumber) continue;
            add({
                oemNumber, name: part.name, brand: part.brand ?? '', itemType: 'part',
                partCategory: part.category, subcategory: part.subcategory,
            });
        }
    }

    for (const section of ['parts', 'fluids'] as const) {
        const catalog = catalogs[section];
        if (!catalog) continue;
        const paths = new Map<string, string[]>();
        for (const group of catalog.articles) {
            for (const article of [group, ...(group.variants ?? [])]) {
                if (article.canSave === false || article.nodeIds?.length === 0 || article.appliesToCurrentCar === false) continue;

                const nodeId = article.nodeIds?.[0] ?? article.nodeId;
                let path = paths.get(nodeId);
                if (!path) {
                    path = findNodePath(catalog.nodes, nodeId);
                    paths.set(nodeId, path);
                }

                const details = { oemNumber: article.oem, name: article.name, brand: article.brand ?? '' };
                if (section === 'parts') {
                    add({ ...details, itemType: 'part', partCategory: detectCategory(article, path.join(' ')) });
                } else {
                    const fluidCategory = path.map(title => getNodeFluidCategory({ title })).find(Boolean);
                    add({ ...details, itemType: 'fluid', fluidCategory: fluidCategory || 'otherFluid', spec: article.fluidSpec });
                }
            }
        }
    }

    return [...matches.values()];
}

export function findServiceArticles(articles: readonly ServiceArticleMatch[], input: string, type: PartForm['itemType']) {
    const query = normalizeArticle(input);
    if (!query) return [];

    return articles.filter(article => article.number === query || (query.length >= 2 && article.number.startsWith(query)))
        .sort((a, b) =>
            Number(b.number === query) - Number(a.number === query) ||
            Number(b.itemType === type) - Number(a.itemType === type) ||
            a.number.localeCompare(b.number) ||
            a.brand.localeCompare(b.brand))
        .slice(0, 5);
}
