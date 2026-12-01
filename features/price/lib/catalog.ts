import { z } from 'zod';
import { catalogProductKey, normalizeArticle } from '@/features/admin/lib/system-store/normalizeArticle';

const requiredText = z.string().trim().min(1, 'Заполните обязательные поля.');
const articleSchema = requiredText.refine(value => {
    const article = normalizeArticle(value);
    return Boolean(article && article !== 'УТОЧНИТЬ');
}, 'Укажите артикул детали.');
const supplierSchema = z.object({ id: requiredText, name: requiredText, active: z.boolean() });
const offerSchema = z.object({
    id: requiredText,
    supplierId: requiredText,
    brand: requiredText,
    article: articleSchema,
    price: z.number().positive('Укажите цену больше нуля.'),
    url: requiredText.refine(value => {
        try {
            const url = new URL(value);
            return url.protocol === 'https:' && !url.username && !url.password;
        } catch {
            return false;
        }
    }, 'Укажите прямую HTTPS-ссылку на товар.'),
    city: z.string().trim(),
    shipsNationwide: z.boolean(),
    inStock: z.boolean(),
}).refine(offer => offer.city || offer.shipsNationwide, 'Укажите город самовывоза или доставку по России.');

export const supplierCatalogSchema = z.object({
    suppliers: z.array(supplierSchema),
    offers: z.array(offerSchema),
});

export type SupplierCatalog = z.infer<typeof supplierCatalogSchema>;
export type Supplier = z.infer<typeof supplierSchema>;
export type SupplierOffer = z.infer<typeof offerSchema>;
export type SupplierOfferQuery = { brand: string; article: string; city: string };

export const emptySupplierCatalog: SupplierCatalog = { suppliers: [], offers: [] };

function textKey(value: string) {
    return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function saveSupplier(catalog: SupplierCatalog, value: Supplier): SupplierCatalog {
    const supplier = supplierSchema.parse(value);
    if (catalog.suppliers.some(item => item.id !== supplier.id && textKey(item.name) === textKey(supplier.name))) {
        throw new Error('Поставщик с таким названием уже есть.');
    }
    return { ...catalog, suppliers: [...catalog.suppliers.filter(item => item.id !== supplier.id), supplier] };
}

export function saveSupplierOffer(catalog: SupplierCatalog, value: SupplierOffer): SupplierCatalog {
    const offer = offerSchema.parse(value);
    if (!catalog.suppliers.some(item => item.id === offer.supplierId)) {
        throw new Error('Выберите поставщика.');
    }
    const product = catalogProductKey(offer.brand, offer.article);
    if (catalog.offers.some(item => item.id !== offer.id && item.supplierId === offer.supplierId &&
        textKey(item.city) === textKey(offer.city) && catalogProductKey(item.brand, item.article) === product)) {
        throw new Error('У этого поставщика уже есть предложение на этот артикул для указанного города.');
    }
    return { ...catalog, offers: [...catalog.offers.filter(item => item.id !== offer.id), offer] };
}

export function searchSupplierOffers(catalog: SupplierCatalog, query: SupplierOfferQuery) {
    if (!query.brand.trim() || !articleSchema.safeParse(query.article).success) return [];
    const product = catalogProductKey(query.brand, query.article);
    const city = textKey(query.city);
    const suppliers = new Map(catalog.suppliers.map(supplier => [supplier.id, supplier]));
    return catalog.offers.flatMap(offer => {
        const supplier = suppliers.get(offer.supplierId);
        if (!supplier?.active || catalogProductKey(offer.brand, offer.article) !== product) return [];
        if (city && !offer.shipsNationwide && textKey(offer.city) !== city) return [];
        return [{ ...offer, supplierName: supplier.name }];
    }).sort((first, second) => Number(second.inStock) - Number(first.inStock) || first.price - second.price);
}
