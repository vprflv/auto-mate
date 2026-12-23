import type { CatalogArticle, CatalogSection } from '@/types/catalog/catalog';

export function compactArticleNumber(number: string): string {
    return number.replace(/[\s/_.\p{Dash_Punctuation}]/gu, '').toUpperCase();
}

export function compactAnalogArticleNumber(article: CatalogArticle, section: CatalogSection): string | undefined {
    if (section !== 'parts' || article.isOem || article.canSave === false) return undefined;
    return compactArticleNumber(article.oem) || undefined;
}
