'use client';

import { useRef, useState } from 'react';
import {
    ChevronRight,
    ChevronDown,
} from 'lucide-react';

import { CatalogNode } from '@/types/catalog/catalog';
import styles from './CatalogPageView.module.css';

type Expansion = { selectedId: string | null; open: boolean };
export type CatalogTreeExpansions = Record<string, Expansion | undefined>;

type TreeSelectionProps = {
    expansionControl?: {
        values: CatalogTreeExpansions;
        onChange: (id: string, value: Expansion) => void;
    };
    selectedPathIds?: ReadonlySet<string>;
    selectedNodeId: string | null;
    onSelect: (nodeId: string | null) => void;
};

type Props = TreeSelectionProps & { nodes: CatalogNode[] };

type TreeNodeProps = TreeSelectionProps & {
    node: CatalogNode;
    level: number;
    isRepeatedClick: (id: string) => boolean;
};

function TreeNode({
                      node,
                      level,
                      expansionControl,
                      selectedPathIds,
                      isRepeatedClick,
                      selectedNodeId,
                      onSelect,
                  }: TreeNodeProps) {
    const [expanded, setIsOpen] = useState<boolean>();
    const expansion = expansionControl?.values[node.id];
    const isOpen = selectedPathIds?.has(node.id) && expansion?.selectedId !== selectedNodeId
        ? true
        : (expansionControl ? expansion?.open : expanded) ?? (level === 0 || selectedNodeId === node.id);

    function setExpansion(open: boolean, selectedId: string | null) {
        if (expansionControl) expansionControl.onChange(node.id, { open, selectedId });
        else setIsOpen(open);
    }

    const hasChildren =
        node.children &&
        node.children.length > 0;

    const isSelected =
        selectedNodeId === node.id;

    return (
        <div>
            <div
                data-selected={isSelected || undefined}
                className={`${styles.treeItem} flex items-center gap-1 rounded-lg transition-colors ${
                    isSelected
                        ? 'bg-[var(--link)] text-[var(--btn-primary-text)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text)]'
                }`}
                style={{
                    paddingLeft:
                        8 + level * 14,
                }}
            >
                {/* Стрелка */}
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();

                        if (hasChildren) {
                            setExpansion(!isOpen, selectedNodeId);
                        }
                    }}
                    className={`flex h-8 w-6 shrink-0 items-center justify-center ${
                        hasChildren
                            ? 'opacity-100'
                            : 'pointer-events-none opacity-0'
                    }`}
                >
                    {isOpen ? (
                        <ChevronDown
                            size={16}
                        />
                    ) : (
                        <ChevronRight
                            size={16}
                        />
                    )}
                </button>

                {/* Название узла */}
                <button
                    type="button"
                    onClick={() => {
                        const toggle = expansionControl && isRepeatedClick(node.id) && isSelected;
                        if (hasChildren) setExpansion(!toggle || !isOpen, node.id);
                        onSelect(node.id);
                    }}
                    aria-expanded={hasChildren ? isOpen : undefined}
                    className="flex-1 truncate py-2 pr-3 text-left text-sm"
                >
                    {node.name}
                </button>
            </div>

            {/* Дети */}
            {hasChildren &&
                isOpen && (
                    <div>
                        {node.children!.map(
                            (child) => (
                                <TreeNode
                                    key={
                                        child.id
                                    }
                                    node={
                                        child
                                    }
                                    level={
                                        level +
                                        1
                                    }
                                    expansionControl={expansionControl}
                                    selectedPathIds={selectedPathIds}
                                    isRepeatedClick={isRepeatedClick}
                                    selectedNodeId={
                                        selectedNodeId
                                    }
                                    onSelect={
                                        onSelect
                                    }
                                />
                            )
                        )}
                    </div>
                )}
        </div>
    );
}

export default function CatalogTree({
                                        nodes,
                                        expansionControl,
                                        selectedPathIds,
                                        selectedNodeId,
                                        onSelect,
                                    }: Props) {
    const lastClickedNode = useRef<string | null>(null);

    function isRepeatedClick(id: string) {
        const repeated = lastClickedNode.current === id;
        lastClickedNode.current = id;
        return repeated;
    }

    return (
        <div className="space-y-0.5">
            {nodes.map((node) => (
                <TreeNode
                    key={node.id}
                    node={node}
                    level={0}
                    expansionControl={expansionControl}
                    selectedPathIds={selectedPathIds}
                    isRepeatedClick={isRepeatedClick}
                    selectedNodeId={
                        selectedNodeId
                    }
                    onSelect={onSelect}
                />
            ))}
        </div>
    );
}
