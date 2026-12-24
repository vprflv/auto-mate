import type { CatalogBranch } from '@/types';
import type { CatalogNode } from '@/types/catalog/catalog';
import { catalogBranchAtPath, catalogBranchKey, catalogBranchPath } from '@/features/admin/lib/system-store/catalogBranches';
import { getCatalogCategoryLabel, sortCatalogCategoryKeys } from '@/features/admin/lib/system-store/categoryLabels';
import type { StoredCatalogNode } from '@/features/admin/lib/system-store/types';

type ModelTreeNode = CatalogNode & { branch: CatalogBranch; entry?: StoredCatalogNode; children: ModelTreeNode[] };

export function modelTreeId(branch: CatalogBranch): string {
    const path = catalogBranchPath(branch);
    if (!path.length) return `category:${branch.category}`;
    return `${path.length === 1 ? 'subcategory' : 'section'}:${catalogBranchKey(branch)}`;
}

export function buildModelCatalogTree(
    nodesByCategory: Record<string, StoredCatalogNode[]>, hideEmpty: boolean,
    order?: string[], labels?: Record<string, string>,
) {
    const selections = new Map<string, ModelTreeNode>();
    const legacyIds = new Map<string, string>();
    const categories = sortCatalogCategoryKeys(Object.keys(nodesByCategory), order, labels);
    const tree = categories.flatMap(category => {
        const nodes = nodesByCategory[category].filter(node => !hideEmpty || node.items.length > 0);
        if (!nodes.length) return [];

        const branch = catalogBranchAtPath(category, []);
        const root: ModelTreeNode = { id: modelTreeId(branch), name: getCatalogCategoryLabel(category, labels), branch, children: [] };
        selections.set(root.id, root);

        for (const entry of nodes) {
            const path = catalogBranchPath(entry);
            let parent = root;
            for (let index = 0; index < path.length; index++) {
                const branch = catalogBranchAtPath(category, path.slice(0, index + 1));
                const id = modelTreeId(branch);
                let child = selections.get(id);
                if (!child) {
                    child = { id, parentId: parent.id, name: path[index], branch, children: [] };
                    parent.children.push(child);
                    selections.set(id, child);
                }
                parent = child;
            }
            parent.entry = entry;
            legacyIds.set(`branch:${entry.id}`, parent.id);
        }
        return [root];
    });
    return { tree, selections, legacyIds };
}
