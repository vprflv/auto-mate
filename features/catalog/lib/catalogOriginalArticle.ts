import type { CatalogArticle } from '@/types/catalog/catalog';

export function catalogOriginalArticle(article: CatalogArticle, number: string): CatalogArticle {
    if (article.isOem && article.canSave !== false && number === article.oem) return article;

    return {
        id: `${article.id}:oem:${number}`,
        oem: number,
        name: article.name,
        nodeId: article.nodeId,
        isOem: true,
    };
}
