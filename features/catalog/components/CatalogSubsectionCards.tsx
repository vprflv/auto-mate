import CarPartsSectionCard from '@/features/garage/parts/components/CarPartsSectionCard';
import type { ComponentProps } from 'react';
import type { CatalogArticle, CatalogNode } from '@/types/catalog/catalog';
import styles from './CatalogPageView.module.css';

type Props = {
    node: CatalogNode;
    articles: CatalogArticle[];
    onOpen: (id: string) => void;
    iconVariant?: ComponentProps<typeof CarPartsSectionCard>['iconVariant'];
};

const positionPlural = new Intl.PluralRules('ru');
const positionLabels = { one: 'позиция', few: 'позиции', many: 'позиций', other: 'позиций', zero: 'позиций', two: 'позиции' };

function countPositions(nodes: CatalogNode[], articles: CatalogArticle[]) {
    const sectionByNode = new Map<string, string>();
    const counts = new Map<string, number>();

    function indexBranch(node: CatalogNode, sectionId: string) {
        sectionByNode.set(node.id, sectionId);
        node.children?.forEach(child => indexBranch(child, sectionId));
    }

    for (const node of nodes) indexBranch(node, node.id);
    for (const article of articles) {
        const sections = new Set((article.nodeIds ?? [article.nodeId]).map(id => sectionByNode.get(id)));
        for (const section of sections) {
            if (section) counts.set(section, (counts.get(section) ?? 0) + 1);
        }
    }
    return counts;
}

export default function CatalogSubsectionCards({ node, articles, onOpen, iconVariant }: Props) {
    const children = node.children ?? [];
    const counts = countPositions(children, articles);

    return (
        <section aria-label={`Подразделы категории «${node.name}»`} className="space-y-3 py-3">
            <h2 className="wrap-anywhere text-lg font-semibold">{node.name}</h2>
            <div className={`${styles.subsectionGrid} grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))]`}>
                {children.map(child => {
                    const count = counts.get(child.id) ?? 0;
                    return <CarPartsSectionCard
                        key={child.id}
                        name={child.name}
                        subcategoryId={child.id}
                        parentName={node.name}
                        countLabel={count ? `${count} ${positionLabels[positionPlural.select(count)]}` : 'Пусто'}
                        onOpen={() => onOpen(child.id)}
                        iconVariant={iconVariant}
                    />;
                })}
            </div>
        </section>
    );
}
