import {StoredCatalogNode, StoredPartItem, SystemState} from './types';
import { addCompatibleFluidFamily, fillFluidAnalogBranches, fluidProductKey } from './fluidAnalogFamily';
import { compactFluidFillAmounts, fluidFillAmounts, isValidFluidFillAmount, isValidFluidLiters, nodeFillAmountsByModification } from '@/features/catalog/lib/fluidFillCapacities';
import { FLUID_CATALOG_CATEGORY } from '@/features/catalog/lib/catalogSections';
import { STORAGE_KEY, initialDefaultState, initialDefaultMasterModels, initialDefaultNodes } from './defaults';
import {catalogProductKey, formatArticle, normalizeArticle} from "@/features/admin/lib/system-store/normalizeArticle";
import { formatPartBrand } from './formatPartBrand';
import {getAmbiguousOemNumbers, getOemCrosses, uniqueOemCrosses} from "@/features/admin/lib/system-store/oemCrosses";
import {PartInstallationMap} from "@/types/partInstallation";
import {installationKey, uniqueInstallations} from "@/features/catalog/lib/partInstallations";
import type { CatalogBranch, CatalogPartPayload } from '@/types';
import { catalogBranchKey, catalogBranchPath, getCatalogBranches, getCatalogPartPlacements, normalizeCatalogBranches } from './catalogBranches';
import { getGarageCars } from '@/features/garage/add/lib/storage';
import { refreshCatalogRegistrationCounts } from '@/features/catalog/lib/carCatalogIdentity';
import { updateCatalogFluidCapacityHistory, updateCatalogPartHistory } from './catalogPartHistory';
import { recordCatalogImport } from './catalogImportHistory';
import { reconcileSharedSs11CarReviews } from './belgeeCarReview';
import { addFluidProductVersion } from './fluidProductVersions';

function refreshRegistrationCounts(state: SystemState, reconcileInbox = false): SystemState {
    let cars;
    try {
        cars = getGarageCars();
    } catch {
        return state;
    }
    if (Array.isArray(cars)) {
        refreshCatalogRegistrationCounts(state.masterModels, cars);
        if (reconcileInbox && Array.isArray(state.inbox)) {
            const inbox = reconcileSharedSs11CarReviews(state.inbox, state.masterModels, cars);
            if (inbox !== state.inbox) return { ...state, inbox };
        }
    }
    return state;
}

function addPartToCatalogBranch(
    state: SystemState,
    brandSlug: string,
    modelSlug: string,
    node: CatalogBranch,
    payload: CatalogPartPayload,
    installationIncrement: number,
): StoredCatalogNode[] {
    const { part, compatibleModifications } = payload;
    const score = part.compatibilityScore;
    if (score !== undefined && (!Number.isInteger(score) || score < 0 || score > 100)) {
        throw new Error('Индекс доверия должен быть целым числом от 0 до 100.');
    }

    if (!node.category.trim() || !node.title.trim()) {
        throw new Error('Укажите категорию и подкатегорию.');
    }

    const normalizedPartArticle = normalizeArticle(
        part.article
    );

    if (
        !part.brand.trim() ||
        !normalizedPartArticle ||
        !part.name.trim()
    ) {
        throw new Error(
            'Укажите производителя, артикул и название детали.'
        );
    }

    const masterModel = state.masterModels.find(
        model =>
            model.brandSlug === brandSlug &&
            model.modelSlug === modelSlug
    );

    if (!masterModel) {
        throw new Error(
            'Сначала добавьте модель автомобиля в эталонный каталог.'
        );
    }

    const selectedModIds = Array.from(
        new Set(
            compatibleModifications
                .map(id => id.trim())
                .filter(Boolean)
        )
    );

    if (selectedModIds.length === 0) {
        throw new Error(
            'Выберите хотя бы одну модификацию или подтвердите применимость ко всем.'
        );
    }

    const appliesToAll = selectedModIds.includes('all');

    if (appliesToAll && selectedModIds.length > 1) {
        throw new Error(
            'Выберите либо все модификации, либо конкретные.'
        );
    }

    const modifications = Array.isArray(
        masterModel.modifications
    )
        ? masterModel.modifications
        : [];

    const availableModIds = new Set(
        modifications.map(modification => modification.id)
    );

    if (
        !appliesToAll &&
        selectedModIds.some(id => !availableModIds.has(id))
    ) {
        throw new Error(
            'Некоторые выбранные модификации не найдены у этой модели.'
        );
    }

    const confirmedModIds = appliesToAll
        ? ['all']
        : selectedModIds;

    const reviewedInstallations: PartInstallationMap = {};

    for (
        const [modificationId, positions]
        of Object.entries(
        payload.installationsByModification ?? {}
    )
        ) {
        if (
            !availableModIds.has(modificationId) ||
            (
                !appliesToAll &&
                !selectedModIds.includes(modificationId)
            )
        ) {
            throw new Error(
                'Расположение указано для невыбранной модификации.'
            );
        }

        if (!Array.isArray(positions)) {
            throw new Error(
                'Некорректный список расположений.'
            );
        }

        reviewedInstallations[modificationId] =
            uniqueInstallations(positions);
    }

    const formattedPartArticle = formatArticle(
        part.article
    );

    const incomingOemCrosses = part.isOem
        ? []
        : getOemCrosses(part);

    const standaloneFluid = part.fluidAnalogDetached === true;
    const capacities = Object.entries(payload.fillCapacitiesByModification ?? {});
    if (node.category !== FLUID_CATALOG_CATEGORY && (standaloneFluid || capacities.length || part.fluidSpec !== undefined || part.packageVolumeLiters !== undefined)) {
        throw new Error('Поля жидкости допустимы только в разделе масел и жидкостей.');
    }
    if (standaloneFluid && (part.isOem || incomingOemCrosses.length)) throw new Error('У самостоятельной жидкости не должно быть OEM-кроссов.');
    if (part.packageVolumeLiters !== undefined && !isValidFluidLiters(part.packageVolumeLiters)) throw new Error('Некорректный объём упаковки.');
    const fluidFields = {
        ...(part.fluidSpec !== undefined && { fluidSpec: part.fluidSpec }),
        ...(part.packageVolumeLiters !== undefined && { packageVolumeLiters: part.packageVolumeLiters }),
    };
    if (!part.isOem && incomingOemCrosses.length === 0 && !standaloneFluid) {
        throw new Error('Укажите хотя бы один OEM-номер для аналога.');
    }

    const targetTitle =
        node.title.trim() || part.name.trim();

    const existingNodeIndex = state.catalogNodes.findIndex(
        item =>
            item.brandSlug === brandSlug &&
            item.modelSlug === modelSlug &&
            catalogBranchKey(item) === catalogBranchKey({ ...node, title: targetTitle })
    );

    const newNodes = [...state.catalogNodes];

    let targetNode: StoredCatalogNode;

    if (existingNodeIndex >= 0) {
        const existingNode = newNodes[existingNodeIndex];

        targetNode = {
            ...existingNode,
            items: [...existingNode.items]
        };
    } else {
        targetNode = {
            id: `node_${crypto.randomUUID()}`,
            brandSlug,
            modelSlug,
            title: targetTitle,
            category: node.category,
            assembly: node.assembly,
            path: catalogBranchPath(node),
            compatibleModifications: [],
            items: [],
        };
    }

    if (capacities.length) {
        if (normalizeCatalogBranches(payload.nodes).length !== 1 || capacities.some(([id, amount]) => !availableModIds.has(id) ||
            (!appliesToAll && !selectedModIds.includes(id)) || (targetNode.allowedModificationIds && !targetNode.allowedModificationIds.includes(id)) || !isValidFluidFillAmount(amount))) {
            throw new Error('Проверьте ветку, модификацию и заправочный объём.');
        }
        const next = { ...nodeFillAmountsByModification(targetNode, modifications) };
        for (const [id, amount] of capacities) {
            const merged = compactFluidFillAmounts({ ...fluidFillAmounts(next[id]), ...fluidFillAmounts(amount) });
            if (merged !== undefined) next[id] = merged;
        }
        targetNode.fillCapacitiesByModification = next;
    }

    const productKey = catalogProductKey(part.brand, part.article);
    const existingPartIndex = targetNode.items.findIndex(
        item => catalogProductKey(item.brand, item.article) === productKey
    );



    if (existingPartIndex >= 0) {


        const existingPart =
            targetNode.items[existingPartIndex];

        const mergedOemCrosses = uniqueOemCrosses([
            ...getOemCrosses(existingPart),
            ...incomingOemCrosses
        ]);

        if (existingPart.isOem !== part.isOem) {
            const existingStatus = existingPart.isOem ? 'оригинал' : 'аналог';
            const incomingStatus = part.isOem ? 'оригинал' : 'аналог';

            throw new Error(
                `В каталоге эта деталь отмечена как «${existingStatus}», ` +
                `а в заявке — как «${incomingStatus}». ` +
                'Проверьте отметку «Это оригинальная деталь (OEM)» перед одобрением.'
            );
        }

        if (existingPart.installation) {
            const commonKey = installationKey(existingPart.installation);

            const hasConflictingPosition = Object.values(reviewedInstallations).some(
                positions =>
                    positions.length > 1 ||
                    installationKey(positions[0]) !== commonKey
            );

            if (hasConflictingPosition) {
                throw new Error(
                    'У детали уже указано общее расположение. Чтобы изменить ось или сторону, откройте её карточку в каталоге.'
                );
            }
        }

        if (standaloneFluid && mergedOemCrosses.length) throw new Error('У существующей жидкости уже указаны OEM-кроссы.');


        // Берём применимость только самой детали.
        // Старую общую применимость узла сюда не переносим.
        const existingModIds =
            existingPart.compatibleModifications ?? [];

        const mergedModIds =
            existingModIds.includes('all') ||
            confirmedModIds.includes('all')
                ? ['all']
                : Array.from(
                    new Set([
                        ...existingModIds,
                        ...confirmedModIds
                    ])
                );

        targetNode.items[existingPartIndex] = {
            ...existingPart,
            ...(payload.keepFluidVersion && targetNode.category === FLUID_CATALOG_CATEGORY
                ? { importedFluidVersions: addFluidProductVersion(existingPart, { name: part.name.trim(), ...fluidFields }) }
                : { name: part.name.trim(), ...fluidFields }),
            isOem: part.isOem,

            oemCrosses: mergedOemCrosses,
            oemCross: mergedOemCrosses[0] ?? '',
            fluidAnalogDetached: mergedOemCrosses.length ? undefined : standaloneFluid || existingPart.fluidAnalogDetached,

            compatibleModifications: mergedModIds,

            installationsByModification: {
                ...existingPart.installationsByModification,
                ...Object.fromEntries(
                    Object.entries(reviewedInstallations).map(([modificationId, positions]) => [
                        modificationId,
                        uniqueInstallations([
                            ...(existingPart.installationsByModification?.[modificationId] ?? []),
                            ...positions,
                        ]),
                    ])
                ),
            },

            isVerified: true,
            installationsCount:
                (existingPart.installationsCount ?? 0) + installationIncrement,
            compatibilityScore: score ?? existingPart.compatibilityScore ?? 100
        };
    } else {
        targetNode.items.push({
            id: `part_${crypto.randomUUID()}`,
            brand: formatPartBrand(part.brand),
            article: formattedPartArticle,
            name: part.name.trim(),
            isOem: part.isOem,
            ...fluidFields,
            ...(standaloneFluid && { fluidAnalogDetached: true }),
            oemCrosses: incomingOemCrosses,
            oemCross: incomingOemCrosses[0] ?? '',
            compatibleModifications: [...confirmedModIds],
            installationsByModification: reviewedInstallations,
            isVerified: true,
            installationsCount: installationIncrement,
            compatibilityScore: score ?? 100,
        });
    }

    // У узла остаётся сводка для навигации по каталогу.
    // Она не назначает применимость другим деталям.
    const hasUniversalPart = targetNode.items.some(
        item =>
            item.compatibleModifications?.includes('all')
    );

    targetNode.compatibleModifications = hasUniversalPart
        ? ['all']
        : Array.from(
            new Set(
                targetNode.items.flatMap(
                    item =>
                        item.compatibleModifications ?? []
                )
            )
        );

    if (existingNodeIndex >= 0) {
        newNodes[existingNodeIndex] = targetNode;
    } else {
        newNodes.push(targetNode);
    }

    if (targetNode.category === FLUID_CATALOG_CATEGORY) {
        const saved = targetNode.items[existingPartIndex >= 0 ? existingPartIndex : targetNode.items.length - 1];
        targetNode.excludedFluidProducts = targetNode.excludedFluidProducts?.filter(key => key !== fluidProductKey(saved));
        const updated = addCompatibleFluidFamily(newNodes, targetNode, saved, confirmedModIds);
        newNodes[existingNodeIndex >= 0 ? existingNodeIndex : newNodes.length - 1] = updated;
    }

    return newNodes;
}

function applyPartOemCrosses(state: SystemState, nodeId: string, partId: string, values: string[]): boolean {
    const node: StoredCatalogNode | undefined =
        state.catalogNodes.find(
            item => item.id === nodeId
        );

    if (!node) return false;

    const part: StoredPartItem | undefined =
        node.items.find(
            (item: StoredPartItem) => item.id === partId
        );

    if (!part) return false;

    const numbers = uniqueOemCrosses(values).filter(
        value =>
            !part.isOem ||
            normalizeArticle(value) !==
            normalizeArticle(part.article)
    );

    if (!part.isOem && numbers.length === 0 && !part.fluidAnalogDetached) {
        throw new Error(
            'У аналога должен оставаться хотя бы один OEM-номер.'
        );
    }

    if (part.isOem && part.isVerified === true) {
        const previousNumbers = new Set(
            [part.article, ...getOemCrosses(part)]
                .map(normalizeArticle)
                .filter(Boolean)
        );
        const addedNumbers = numbers.filter(
            value => !previousNumbers.has(normalizeArticle(value))
        );

        if (addedNumbers.length && !part.fluidAnalogDetached) {
            const isFluid = node.category === FLUID_CATALOG_CATEGORY;
            const sectionNodes = state.catalogNodes.filter(item => (item.category === FLUID_CATALOG_CATEGORY) === isFluid);
            const ambiguous = getAmbiguousOemNumbers(sectionNodes.flatMap(item => item.items));

            // A number shared by multiple originals is not a safe label for updating analogs.
            if (!ambiguous.has(normalizeArticle(part.article))) {
                const safeNumbers = addedNumbers.filter(number => !ambiguous.has(normalizeArticle(number)));
                for (const catalogNode of safeNumbers.length ? sectionNodes : []) {
                    for (const analog of catalogNode.items) {
                        if (analog.isOem || analog.fluidAnalogDetached) continue;

                        const crosses = getOemCrosses(analog);
                        const hasUnambiguousLink = crosses.some(value => {
                            const number = normalizeArticle(value);
                            return previousNumbers.has(number) && !ambiguous.has(number);
                        });
                        if (!hasUnambiguousLink) continue;

                        const merged = uniqueOemCrosses([...crosses, ...safeNumbers]);
                        analog.oemCrosses = merged;
                        analog.oemCross = merged[0] ?? '';
                    }
                }
            }
        }
    }

    const placements = getCatalogPartPlacements(state.catalogNodes, node, part);
    for (const { part: placement } of placements) {
        if (placement !== part && (part.fluidAnalogDetached || placement.fluidAnalogDetached)) continue;
        placement.oemCrosses = numbers;
        placement.oemCross = numbers[0] ?? '';
        if (numbers.length > 0) delete placement.fluidAnalogDetached;
    }
    return true;
}

export function applyCatalogPartsClear(
    current: SystemState,
    brandSlug: string,
    modelSlug: string,
): SystemState {
    const removedBranches = new Set<string>();
    const catalogNodes = current.catalogNodes.filter(node => {
        if (node.brandSlug !== brandSlug || node.modelSlug !== modelSlug || node.category === FLUID_CATALOG_CATEGORY) {
            return true;
        }
        removedBranches.add(catalogBranchKey(node));
        return false;
    });
    const remainingBranches = new Set(catalogNodes.map(catalogBranchKey));

    return {
        ...current,
        catalogNodes,
        catalogBranches: current.catalogBranches?.filter(branch => {
            const key = catalogBranchKey(branch);
            return !removedBranches.has(key) || remainingBranches.has(key);
        }),
    };
}

export function applyCatalogPartsImport(
    current: SystemState,
    brandSlug: string,
    modelSlug: string,
    rows: { catalogPartPayload: CatalogPartPayload; oemCrossesToAdd?: string[] }[],
): SystemState {
    if (!rows.length) throw new Error('Партия не содержит запчастей.');

    const state = {
        ...current,
        catalogNodes: structuredClone(current.catalogNodes),
    };
    const prepared = rows.map(row => ({
        ...row,
        branches: normalizeCatalogBranches(row.catalogPartPayload.nodes),
    }));
    const categories = new Set<string>();

    for (const { branches, catalogPartPayload } of prepared) {
        for (const branch of branches) {
            state.catalogNodes = addPartToCatalogBranch(
                state,
                brandSlug,
                modelSlug,
                branch,
                catalogPartPayload,
                0,
            );
            categories.add(branch.category);
        }
    }

    // Сначала создаём все карточки партии, затем добавляем OEM-связи.
    for (const { branches, catalogPartPayload: { part }, oemCrossesToAdd } of prepared) {
        if (!part.isOem || !oemCrossesToAdd?.length) continue;

        const productKey = catalogProductKey(part.brand, part.article);
        for (const branch of branches) {
            const node = state.catalogNodes.find(item =>
                item.brandSlug === brandSlug &&
                item.modelSlug === modelSlug &&
                catalogBranchKey(item) === catalogBranchKey(branch)
            );
            const stored = node?.items.find(item =>
                item.isOem && catalogProductKey(item.brand, item.article) === productKey
            );
            if (!node || !stored) {
                throw new Error('Не удалось найти оригинал ' + part.article + '.');
            }

            const existingCrosses = getCatalogPartPlacements(state.catalogNodes, node, stored)
                .filter(({ part }) => !part.fluidAnalogDetached)
                .flatMap(({ part }) => getOemCrosses(part));

            applyPartOemCrosses(state, node.id, stored.id, [
                ...existingCrosses,
                ...oemCrossesToAdd,
            ]);
        }
    }

    const kind = categories.size === 1 && categories.has(FLUID_CATALOG_CATEGORY)
        ? 'fluids'
        : 'parts';

    return {
        ...state,
        hiddenCatalogCategories: state.hiddenCatalogCategories?.filter(key => !categories.has(key)),
        catalogImportHistory: recordCatalogImport(state.catalogImportHistory, kind, rows.length),
    };
}




export const storage = {
    getState(): SystemState {
        if (typeof window === 'undefined') return initialDefaultState;
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(initialDefaultState));
            return initialDefaultState;
        }
        try {
            const parsed = JSON.parse(raw);
            if (!parsed.masterModels || parsed.masterModels.length === 0) {
                parsed.masterModels = initialDefaultMasterModels;
            }
            if (!Array.isArray(parsed.catalogNodes)) {
                parsed.catalogNodes = initialDefaultNodes;
            }
            const catalogNodes = fillFluidAnalogBranches(parsed.catalogNodes);
            const catalogBranches = getCatalogBranches({ ...parsed, catalogNodes });
            const state = refreshRegistrationCounts({ ...parsed, catalogNodes, catalogBranches }, true);
            if (state.inbox !== parsed.inbox || catalogNodes !== parsed.catalogNodes || catalogBranches.length !== parsed.catalogBranches?.length) {
                try {
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
                } catch {
                    return state;
                }
            }
            return state;
        } catch {
            return initialDefaultState;
        }
    },

    saveState(state: SystemState) {
        if (typeof window === 'undefined') return;
        const catalogNodes = fillFluidAnalogBranches(state.catalogNodes);
        const catalogBranches = getCatalogBranches({ ...state, catalogNodes });
        const raw = localStorage.getItem(STORAGE_KEY);
        let previous: SystemState | undefined;
        try { previous = raw ? JSON.parse(raw) : undefined; } catch { /* A fresh state replaces invalid storage. */ }
        const next = { ...state, catalogNodes, catalogBranches };
        if (previous && Array.isArray(previous.catalogNodes) && Array.isArray(previous.masterModels)) {
            const at = new Date().toISOString();
            next.catalogPartHistory = updateCatalogPartHistory(previous, next, previous.catalogPartHistory ?? [], at);
            next.catalogFluidCapacityHistory = updateCatalogFluidCapacityHistory(previous, next, previous.catalogFluidCapacityHistory ?? [], at);
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(refreshRegistrationCounts(next)));
        window.dispatchEvent(new Event('system-store-updated'));
    },

    updatePartOemCrosses(
        nodeId: string,
        partId: string,
        values: string[]
    ): boolean {
        const state = this.getState();

        if (!applyPartOemCrosses(state, nodeId, partId, values)) return false;
        this.saveState(state);

        return true;
    },

    // --- ДОБАВЛЯЕМ ЭКШЕНЫ ПРЯМО СЮДА ---

    updatePartConfidence(nodeId: string, partId: string, score: number): void {
        if (!Number.isInteger(score) || score < 0 || score > 100) {
            throw new Error('Индекс доверия должен быть целым числом от 0 до 100.');
        }
        const state = this.getState();
        const part = state.catalogNodes.find(node => node.id === nodeId)
            ?.items.find(item => item.id === partId);
        if (!part) throw new Error('Запчасть больше не найдена в каталоге.');
        part.compatibilityScore = score;
        this.saveState(state);
    },

    approvePartTicket(ticketId: string, payload: CatalogPartPayload) {
        const ticket = this.getState().inbox.find(
            item => item.id === ticketId
        );

        if (!ticket) {
            throw new Error('Заявка не найдена.');
        }

        const brandSlug = ticket.carBrand
            .trim()
            .toLowerCase()
            .replace(/\s+/g, '-');

        const modelSlug = ticket.carModel
            .trim()
            .toLowerCase()
            .replace(/\s+/g, '-');

        this.addCatalogPart(brandSlug, modelSlug, payload, ticketId);
    },

    addCatalogPart(
        brandSlug: string,
        modelSlug: string,
        payload: CatalogPartPayload,
        ticketId?: string
    ) {
        const state = this.getState();
        const branches = normalizeCatalogBranches(payload.nodes);
        let catalogNodes = state.catalogNodes;
        for (const [index, node] of branches.entries()) {
            const installationIncrement = ticketId !== undefined && index === 0 ? 1 : 0;
            catalogNodes = addPartToCatalogBranch({ ...state, catalogNodes }, brandSlug, modelSlug, node, payload, installationIncrement);
        }

        this.saveState({
            ...state,
            catalogNodes,
            hiddenCatalogCategories: state.hiddenCatalogCategories?.filter(key => !branches.some(branch => branch.category === key)),
            inbox: ticketId === undefined ? state.inbox : state.inbox.filter(item => item.id !== ticketId),
        });
    },

    importCatalogParts(
        brandSlug: string,
        modelSlug: string,
        rows: { catalogPartPayload: CatalogPartPayload; oemCrossesToAdd?: string[] }[],
    ) {
        this.saveState(
            applyCatalogPartsImport(this.getState(), brandSlug, modelSlug, rows),
        );
    },

    rejectTicket(ticketId: string) {
        const state = this.getState();
        const newInbox = state.inbox.filter(t => t.id !== ticketId);
        this.saveState({
            ...state,
            inbox: newInbox
        });
    }
};
