import { normalizeArticle } from '@/features/admin/lib/system-store/normalizeArticle';

function normalizeText(value: string) {
    return value.toLocaleLowerCase('ru').replaceAll('ё', 'е');
}

export function createPersonalCatalogMatcher(query: string) {
    const tokens = normalizeText(query.trim()).split(/\s+/);
    const articleQuery = normalizeArticle(query);

    return (fields: (string | undefined)[], articles: (string | undefined)[]) => {
        const text = normalizeText([...fields, ...articles].join(' '));
        const numbers = articles.map(normalizeArticle);
        const matchesArticle = (value: string) =>
            Boolean(value) && numbers.some(number => number.includes(value));

        return matchesArticle(articleQuery) || tokens.every(token =>
            text.includes(token) || matchesArticle(normalizeArticle(token))
        );
    };
}
