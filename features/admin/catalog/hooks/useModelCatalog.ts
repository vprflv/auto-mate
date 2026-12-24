'use client';

import { useEffect, useState } from 'react';
import { getCatalogSection } from '@/features/catalog/lib/catalogSections';
import { catalogBranchAllowsModification } from '@/features/catalog/lib/catalogBranchApplicability';
import { storage } from '@/features/admin/lib/system-store/storage';
import type { StoredCatalogNode, StoredMasterModel } from '@/features/admin/lib/system-store/types';
import type { CatalogSection } from '@/types/catalog/catalog';
import { matchesCatalogFilters, readCatalogFilters, type CatalogSearchParams } from '../lib/catalogFilters';

type ModelSnapshot = {
    brandSlug: string;
    modelSlug: string;
    masterModel: StoredMasterModel | null;
    catalogNodes: StoredCatalogNode[];
};

export function useModelCatalog(brandSlug: string, modelSlug: string, query: CatalogSearchParams) {
    const [snapshot, setSnapshot] = useState<ModelSnapshot | null>(null);
    const modelPath = `/wrkspacr/catalog/${encodeURIComponent(brandSlug)}/${encodeURIComponent(modelSlug)}`;

    useEffect(() => {
        function loadData() {
            const state = storage.getState();
            const belongsToModel = (record: { brandSlug: string; modelSlug: string }) =>
                record.brandSlug === brandSlug && record.modelSlug === modelSlug;
            setSnapshot({
                brandSlug,
                modelSlug,
                masterModel: state.masterModels.find(belongsToModel) ?? null,
                catalogNodes: state.catalogNodes.filter(belongsToModel),
            });
        }

        loadData();
        const events = ['garage-updated', 'storage', 'system-store-updated'];
        for (const event of events) window.addEventListener(event, loadData);
        return () => {
            for (const event of events) window.removeEventListener(event, loadData);
        };
    }, [brandSlug, modelSlug]);

    const current = snapshot?.brandSlug === brandSlug && snapshot.modelSlug === modelSlug ? snapshot : null;
    const masterModel = current?.masterModel ?? null;
    const section: CatalogSection = query.section === 'fluids' ? 'fluids' : 'parts';
    const filters = readCatalogFilters({ modificationId: query.modificationId });
    const requestedIds = filters.modificationIds ?? [];
    const modification = requestedIds.length === 1
        ? masterModel?.modifications.find(item => item.id === requestedIds[0])
        : undefined;
    const currentQuery = modification ? new URLSearchParams({ modificationId: modification.id }).toString() : '';
    const nodesByCategory: Record<string, StoredCatalogNode[]> = Object.create(null);
    let visiblePartsCount = 0;

    if (modification) {
        const nodes = current?.catalogNodes.filter(node => getCatalogSection(node.category) === section) ?? [];
        const applicableNodes = new Set(nodes.filter(node => catalogBranchAllowsModification(node, modification.id)));
        const modelParts = section === 'fluids' ? [] : [...applicableNodes].flatMap(node => node.items);
        const matchingIds = new Set([modification.id]);
        for (const node of nodes) {
            const items = applicableNodes.has(node)
                ? node.items.filter(part => matchesCatalogFilters(part, filters, matchingIds, modelParts))
                : [];
            visiblePartsCount += items.length;
            (nodesByCategory[node.category] ??= []).push({ ...node, items });
        }
    }

    return {
        loaded: current !== null,
        masterModel,
        modelPath,
        section,
        modification,
        needsNewSelection: requestedIds.length > 0 && !modification,
        currentQuery,
        nodesByCategory,
        visiblePartsCount,
    };
}
