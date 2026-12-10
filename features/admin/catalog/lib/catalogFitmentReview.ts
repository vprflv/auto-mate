import type { StoredCatalogNode, StoredPartItem, SystemState } from '@/features/admin/lib/system-store/types';
import { getCatalogCategoryLabel } from '@/features/admin/lib/system-store/categoryLabels';
import { catalogProductKey, normalizeArticle } from '@/features/admin/lib/system-store/normalizeArticle';
import { getOemCrosses } from '@/features/admin/lib/system-store/oemCrosses';
import { buildOemCatalog, type CatalogReviewGroup } from '@/features/catalog/lib/buildOemCatalog';
import { catalogBranchAllowsModification } from '@/features/catalog/lib/catalogBranchApplicability';
import { getCatalogSection } from '@/features/catalog/lib/catalogSections';
import { fluidFillMethodLabels, getNodeFillOptions } from '@/features/catalog/lib/fluidFillCapacities';
import type { FluidFillMethod } from '@/types/oil';
import type { CatalogSection } from '@/types/catalog/catalog';
import type { CatalogVinMatch } from '@/features/garage/add/lib/catalogVinRules';

export function buildCatalogFitmentReview(
    state: SystemState, { model, modification }: CatalogVinMatch, since?: string | null, catalogSection?: CatalogSection,
) {
    // A null cutoff includes the entire journal in a changes-only report.
    const changesOnly = since !== undefined;
    const inScope = (category: string) => !catalogSection || getCatalogSection(category) === catalogSection;
    const pathFor = ({ category, title, assembly }: Pick<StoredCatalogNode, 'category' | 'title' | 'assembly'>) =>
        [getCatalogCategoryLabel(category, state.catalogCategoryLabels), title, assembly].filter(Boolean);
    const fluidFields = (part: StoredPartItem) => ({
        fluidSpec: part.fluidSpec,
        packageVolumeLiters: part.packageVolumeLiters,
        fluidAnalogDetached: part.fluidAnalogDetached,
    });
    const modificationId = modification.id;
    const isTargetModel = (entry: { brandSlug: string; modelSlug: string }) =>
        entry.brandSlug === model.brandSlug && entry.modelSlug === model.modelSlug;
    const modelModificationIds = [...new Set(model.modifications.map(({ id }) => id))];
    const placement = ({ node, part }: { node: StoredCatalogNode; part: StoredPartItem }) => {
        const declared = part.compatibleModifications ?? [];
        const appliesToAll = declared.includes('all');
        const modificationIds = modelModificationIds.filter(id =>
            (appliesToAll || declared.includes(id)) && catalogBranchAllowsModification(node, id));

        return {
            path: pathFor(node),
            appliesToAllModelModifications: modificationIds.length > 0 && modificationIds.length === modelModificationIds.length,
            modificationIds,
            installation: part.installation ? [part.installation] : part.installationsByModification?.[modificationId] ?? [],
        };
    };
    const toPart = ({ part, oemCrosses, direct, inheritedFrom, shownWithOem }: CatalogReviewGroup, section: CatalogSection) => ({
        section,
        brand: part.brand,
        article: part.article,
        name: part.name,
        isOem: part.isOem,
        verified: true,
        applicability: direct.length || inheritedFrom.length ? 'applicable' : 'related_only',
        directPlacements: direct.map(placement),
        inheritedFrom: inheritedFrom.map(({ part, entries }) => ({ brand: part.brand, article: part.article, placements: entries.map(placement) })),
        oemCrosses,
        shownWithOem,
        ...(section === 'fluids' && fluidFields(part)),
    });

    const parts: ReturnType<typeof toPart>[] = [];
    const sections = catalogSection ? [catalogSection] : ['parts', 'fluids'] as const;
    for (const section of sections) {
        buildOemCatalog(state, {
            section, carId: '', make: model.brandName, model: model.modelName, year: Number(modification.attributes.year) || 0,
        }, undefined, { review: { identity: { model, modification }, receive: groups => parts.push(...groups.map(group => toPart(group, section))) } });
    }

    const needsReview = state.catalogNodes.filter(node => inScope(node.category) && isTargetModel(node) && catalogBranchAllowsModification(node, modificationId))
        .flatMap(node => node.items.flatMap(part => {
            const ids = part.compatibleModifications ?? [];
            const explicitlyAssigned = ids.includes('all') || ids.includes(modificationId);
            if (ids.length && (!explicitlyAssigned || (part.isVerified === true && model.verified))) return [];
            return [{
                section: getCatalogSection(node.category), brand: part.brand, article: part.article, name: part.name, isOem: part.isOem,
                verified: part.isVerified === true && model.verified,
                reason: explicitlyAssigned ? 'unverified' : 'no_declared_fitment',
                placement: placement({ node, part }), oemCrosses: getOemCrosses(part),
                ...(getCatalogSection(node.category) === 'fluids' && fluidFields(part)),
            }];
        }));

    const key = (item: { brand: string; article: string; isOem: boolean; section?: string; category?: string }) =>
        JSON.stringify([item.section ?? getCatalogSection(item.category ?? ''), item.isOem, catalogProductKey(item.brand, item.article)]);
    const originalKey = (section: string, number: string) => JSON.stringify([section, normalizeArticle(number)]);
    const history = (state.catalogPartHistory ?? []).filter(change =>
        (!since || change.at >= since) &&
        [change.before, change.after].some(part => part && inScope(part.category)));
    const directlyAssigned = new Set<string>();
    const reviewedKeys = new Set(parts.map(key));
    for (const part of parts) {
        if (part.isOem && part.directPlacements.length) directlyAssigned.add(originalKey(part.section, part.article));
    }
    for (const { before, after } of history) {
        for (const part of [before, after]) {
            if (part?.isOem && inScope(part.category) && isTargetModel(part) && part.modificationIds.includes(modificationId)) {
                directlyAssigned.add(originalKey(getCatalogSection(part.category), part.article));
            }
        }
    }
    const changes = history.filter(({ before, after }) => [before, after].some(part => {
        if (!part || !inScope(part.category)) return false;
        const hasDirectChange = isTargetModel(part) && (!part.declaredApplicability?.length || part.modificationIds.includes(modificationId));
        const hasRelevantCross = !part.isOem && part.oemCrosses.some(number =>
            directlyAssigned.has(originalKey(getCatalogSection(part.category), number)));
        return hasDirectChange || reviewedKeys.has(key(part)) || hasRelevantCross;
    }));
    const changedKeys = new Set(changes.flatMap(({ before, after }) => [before, after].filter(item => item !== undefined).map(key)));
    const contextNumbers = new Set<string>();
    for (const part of parts) {
        if (!changedKeys.has(key(part))) continue;
        for (const number of [...part.oemCrosses, ...part.shownWithOem]) contextNumbers.add(originalKey(part.section, number));
    }
    const selectedParts = changesOnly ? parts.filter(part => {
        if (changedKeys.has(key(part))) return true;
        if (part.isOem) return contextNumbers.has(originalKey(part.section, part.article));
        return part.inheritedFrom.some(original => changedKeys.has(key({ ...original, isOem: true, section: part.section })));
    }) : parts;

    const includeFluids = catalogSection !== 'parts';
    const describeMethod = (method: FluidFillMethod = 'unspecified') => ({ method, methodLabel: fluidFillMethodLabels[method] });
    const fillCapacities = includeFluids ? state.catalogNodes.flatMap(node => {
        if (getCatalogSection(node.category) !== 'fluids' || !isTargetModel(node) ||
            !catalogBranchAllowsModification(node, modificationId)) return [];
        return getNodeFillOptions(node, modification).map(({ method, liters }) => ({
            path: pathFor(node), liters, ...describeMethod(method),
        }));
    }) : [];
    const fillCapacityChanges = includeFluids ? (state.catalogFluidCapacityHistory ?? []).filter(change =>
        (!since || change.at >= since) && [change.before, change.after].some(capacity =>
            capacity && isTargetModel(capacity) && capacity.modificationId === modificationId),
    ).map(({ before, after, ...change }) => ({
        ...change,
        before: before && { ...before, ...describeMethod(before.method) },
        after: after && { ...after, ...describeMethod(after.method) },
    })) : [];
    const partReviewTask = 'Проверьте применимость артикулов к указанной модификации. Для расхождений укажите причину и источник. Если данных недостаточно, отметьте это. modificationIds в привязке учитывает ограничения ветки. related_only означает связь в интерфейсе без подтверждённой применимости. needsReview содержит неподтверждённые позиции или позиции без указанной применимости.';
    const fluidReviewTask = ' Сверьте также вязкость, допуск производителя, объём упаковки и заправочные объёмы в литрах по веткам. При проверке заправочного объёма уточните способ замены. Отличайте объём упаковки от объёма заправки. Для самостоятельной жидкости проверьте применимость по допускам.';
    return {
        schemaVersion: 1,
        ...(catalogSection && { catalogSection }),
        exportedAt: new Date().toISOString(),
        scope: changesOnly ? { mode: 'changes', since } : { mode: 'full' },
        modification: {
            brandSlug: model.brandSlug, modelSlug: model.modelSlug, make: model.brandName, model: model.modelName,
            id: modificationId, name: modification.name, attributes: modification.attributes,
        },
        reviewTask: partReviewTask + (includeFluids ? fluidReviewTask : ''),
        parts: selectedParts.map(part => ({ ...part, ...(changesOnly && !changedKeys.has(key(part)) ? { context: true } : {}) })),
        needsReview: changesOnly ? needsReview.filter(part => changedKeys.has(key(part))) : needsReview,
        changes,
        ...(includeFluids && { fillCapacities, fillCapacityChanges }),
    };
}
