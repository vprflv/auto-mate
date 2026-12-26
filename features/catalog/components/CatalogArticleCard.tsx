'use client';

import type { CatalogArticle, CatalogSection } from '@/types/catalog/catalog';
import { catalogOriginalArticle } from '@/features/catalog/lib/catalogOriginalArticle';
import { CatalogPartRow } from './article-card/CatalogPartRow';

type Props = {
    section: CatalogSection;
    article: CatalogArticle;
    onShowDetails: (items: CatalogArticle[]) => void;
    onAdd: (article: CatalogArticle) => void;
    onRemove: (article: CatalogArticle) => void;
    isAlreadyAdded: (article: CatalogArticle) => boolean;
};

export default function CatalogArticleCard({ section, article, onShowDetails, onAdd, onRemove, isAlreadyAdded }: Props) {
    const numbers = [...new Set([
        ...(article.isOem && article.oem ? [article.oem] : []),
        ...(article.originalNumbers ?? []),
    ])];
    const items = numbers.map(number => catalogOriginalArticle(article, number));
    const [primary = article] = items;

    return (
        <CatalogPartRow
            article={{ ...article, oem: numbers[0] ?? (article.canSave === false ? '' : primary.oem), brand: primary.brand, isOem: true }}
            section={section}
            onShowDetails={() => onShowDetails(items)}
            originalNumber=""
            alreadyAdded={isAlreadyAdded(primary)}
            onAdd={() => onAdd(primary)}
            onRemove={() => onRemove(primary)}
            showPersonalAction={items.length > 0 || article.canSave !== false}
            analogCount={article.variants?.length ?? 0}
            showAllOem={items.length > 0}
        />
    );
}
