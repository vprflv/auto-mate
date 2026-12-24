import type { CatalogNode } from '@/types/catalog/catalog';
import type { CatalogContent } from './publishedCatalogTypes';

export function withPopulatedCatalogTree<T extends CatalogContent>(catalog: T): T {
    const populated = new Set<string>();
    for (const article of catalog.articles) {
        for (const placement of [article, ...(article.variants ?? [])]) {
            for (const id of placement.nodeIds ?? [placement.nodeId]) populated.add(id);
        }
    }

    function keepPopulated(nodes: CatalogNode[]): CatalogNode[] {
        return nodes.flatMap(node => {
            const children = node.children && keepPopulated(node.children);
            return populated.has(node.id) || children?.length ? [{ ...node, children }] : [];
        });
    }

    return { ...catalog, nodes: keepPopulated(catalog.nodes) };
}
