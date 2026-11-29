import type { StoredPartItem } from './types';
import { catalogProductKey, formatArticle, normalizeArticle } from './normalizeArticle';

/** Убираем пустые номера и повторы, сохраняя формат отображения. */
export function uniqueOemCrosses(values: string[]): string[] {
    const numbers = new Map<string, string>();

    for (const value of values) {
        const key = normalizeArticle(value);

        if (key && !numbers.has(key)) {
            numbers.set(key, formatArticle(value));
        }
    }

    return Array.from(numbers.values());
}

/** Читаем новый список или старое поле с одним номером. */
export function getOemCrosses(
    part: Pick<StoredPartItem, 'oemCross' | 'oemCrosses'>
): string[] {
    return uniqueOemCrosses([
        ...(part.oemCrosses ?? []),
        part.oemCross ?? '',
    ]);
}

export function getAmbiguousOemNumbers(parts: Iterable<StoredPartItem>): Set<string> {
    const firstProduct = new Map<string, string>();
    const ambiguous = new Set<string>();
    for (const part of parts) {
        if (!part.isOem || part.fluidAnalogDetached) continue;
        const number = normalizeArticle(part.article);
        if (!number) continue;
        const product = catalogProductKey(part.brand, part.article);
        const first = firstProduct.get(number);
        if (first === undefined) firstProduct.set(number, product);
        else if (first !== product) ambiguous.add(number);
    }
    return ambiguous;
}

export function uniqueRelatedProducts(part: StoredPartItem, relatedParts: StoredPartItem[]): StoredPartItem[] {
    const ownKey = catalogProductKey(part.brand, part.article);
    const unique = new Map<string, StoredPartItem>();

    for (const related of relatedParts) {
        const key = catalogProductKey(related.brand, related.article);
        if (key === ownKey) continue;

        const previous = unique.get(key);
        if (!previous || (related.installationsCount ?? 0) > (previous.installationsCount ?? 0)) {
            unique.set(key, related);
        }
    }

    return [...unique.values()];
}

/** Расширяем поиск по связям, заданным на подтверждённых оригиналах. */
export function getRelatedParts(
    part: StoredPartItem,
    candidates: StoredPartItem[]
): StoredPartItem[] {
    const getNumbers = (item: StoredPartItem): string[] =>
        item.isOem
            ? [item.article, ...getOemCrosses(item)]
            : getOemCrosses(item);

    const targets = new Set(
        getNumbers(part)
            .map(normalizeArticle)
            .filter(Boolean)
    );

    const originalLinks = candidates
        .filter(candidate => candidate.isOem && candidate.isVerified === true)
        .map(candidate => getNumbers(candidate).map(normalizeArticle).filter(Boolean));

    let previousSize: number;
    do {
        previousSize = targets.size;
        for (const numbers of originalLinks) {
            if (numbers.some(number => targets.has(number))) {
                for (const number of numbers) targets.add(number);
            }
        }
    } while (targets.size > previousSize);

    return candidates.filter(candidate =>
        candidate.id !== part.id &&
        getNumbers(candidate).some(article =>
            targets.has(normalizeArticle(article))
        )
    );
}
