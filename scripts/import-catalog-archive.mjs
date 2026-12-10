import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, promisify } from 'node:util';
import { loadCatalogTypescript } from './load-catalog-typescript.cjs';

const project = fileURLToPath(new URL('../', import.meta.url));
const load = loadCatalogTypescript(project);
const { parseCatalogSnapshot } = load('features/admin/catalog/lib/parseCatalogSnapshot.ts');
const { catalogBranchKey, getCatalogBranches } = load('features/admin/lib/system-store/catalogBranches.ts');
const { fluidProductKey } = load('features/admin/lib/system-store/fluidAnalogFamily.ts');
const { getOemCrosses, uniqueOemCrosses } = load('features/admin/lib/system-store/oemCrosses.ts');
const { vinRuleKey } = load('features/garage/add/lib/catalogVinRules.ts');
const { uniqueFrameRules } = load('features/garage/add/lib/catalogFrameRules.ts');
const { restrictCatalogBranchModifications } = load('features/catalog/lib/catalogBranchApplicability.ts');

const run = promisify(execFile);
const modelKey = ({ brandSlug, modelSlug }) => JSON.stringify([brandSlug, modelSlug]);
const branchKey = node => JSON.stringify([modelKey(node), catalogBranchKey(node)]);
const partKey = part => JSON.stringify([fluidProductKey(part), Boolean(part.fluidAnalogDetached)]);
const union = (previous = [], incoming = []) => [...new Set([...previous, ...incoming])];

function mergeByKey(previous, incoming, keyOf, combine) {
    const entries = new Map(previous.map(item => [keyOf(item), item]));
    for (const item of incoming) {
        const key = keyOf(item);
        const existing = entries.get(key);
        entries.set(key, existing ? combine(existing, item) : item);
    }
    return [...entries.values()];
}

function mergeModification(previous, incoming) {
    const result = {
        ...previous,
        ...incoming,
        attributes: { ...previous.attributes, ...incoming.attributes },
    };
    if (previous.vinRules || incoming.vinRules) {
        const keyOf = rule => JSON.stringify([vinRuleKey(rule), rule.modelYear]);
        result.vinRules = mergeByKey(previous.vinRules ?? [], incoming.vinRules ?? [], keyOf, (_, rule) => rule);
    }
    if (previous.vinExceptions || incoming.vinExceptions) {
        result.vinExceptions = union(previous.vinExceptions, incoming.vinExceptions);
    }
    if (previous.frameRules || incoming.frameRules) {
        result.frameRules = uniqueFrameRules([...(previous.frameRules ?? []), ...(incoming.frameRules ?? [])]);
    }
    return result;
}

function mergePart(previous, incoming) {
    const result = { ...previous, ...incoming, id: previous.id };
    if (previous.compatibleModifications || incoming.compatibleModifications) {
        result.compatibleModifications = union(previous.compatibleModifications, incoming.compatibleModifications);
    }
    if (previous.installationsByModification || incoming.installationsByModification) {
        result.installationsByModification = { ...previous.installationsByModification, ...incoming.installationsByModification };
    }
    if (previous.compatibilityScoresByModification || incoming.compatibilityScoresByModification) {
        result.compatibilityScoresByModification = {
            ...previous.compatibilityScoresByModification, ...incoming.compatibilityScoresByModification,
        };
    }
    const crosses = uniqueOemCrosses([...getOemCrosses(previous), ...getOemCrosses(incoming)]);
    if (crosses.length) result.oemCrosses = crosses;
    return result;
}

function mergeNode(previous, incoming) {
    // When branches have different scopes, capture each part's original scope before combining them.
    const sameScope = isDeepStrictEqual(previous.allowedModificationIds, incoming.allowedModificationIds);
    const scopedItems = node => node.items.map(part => part.compatibleModifications
        ? { ...part, compatibleModifications: restrictCatalogBranchModifications(node, part.compatibleModifications) }
        : part);
    const previousItems = sameScope ? previous.items : scopedItems(previous);
    const incomingItems = sameScope ? incoming.items : scopedItems(incoming);
    const result = {
        ...previous,
        ...incoming,
        id: previous.id,
        compatibleModifications: union(previous.compatibleModifications, incoming.compatibleModifications),
        items: mergeByKey(previousItems, incomingItems, partKey, mergePart),
        allowedModificationIds: previous.allowedModificationIds && incoming.allowedModificationIds
            ? union(previous.allowedModificationIds, incoming.allowedModificationIds)
            : undefined,
    };
    if (previous.fillCapacitiesByModification || incoming.fillCapacitiesByModification) {
        result.fillCapacitiesByModification = {
            ...previous.fillCapacitiesByModification, ...incoming.fillCapacitiesByModification,
        };
    }
    return result;
}

function mergeSnapshots(previous, incoming, mergeExistingModification) {
    const masterModels = mergeByKey(previous.masterModels, incoming.masterModels, modelKey, (before, after) => ({
        ...before,
        ...after,
        modifications: mergeByKey(before.modifications, after.modifications, modification => modification.id, mergeExistingModification),
    }));
    const catalogNodes = mergeByKey(previous.catalogNodes, incoming.catalogNodes, branchKey, mergeNode);
    const catalogBranches = getCatalogBranches({
        catalogBranches: [...(previous.catalogBranches ?? []), ...(incoming.catalogBranches ?? [])],
        catalogNodes,
    });
    const merged = { ...previous, masterModels, catalogNodes, catalogBranches };
    if (previous.catalogCategoryLabels || incoming.catalogCategoryLabels) {
        merged.catalogCategoryLabels = { ...previous.catalogCategoryLabels, ...incoming.catalogCategoryLabels };
    }
    if (previous.catalogCategoryOrder || incoming.catalogCategoryOrder) {
        merged.catalogCategoryOrder = union(previous.catalogCategoryOrder, incoming.catalogCategoryOrder);
    }
    if (previous.hiddenCatalogCategories || incoming.hiddenCatalogCategories) {
        merged.hiddenCatalogCategories = union(previous.hiddenCatalogCategories, incoming.hiddenCatalogCategories);
    }
    return merged;
}

async function readArchive(root) {
    const raw = await readFile(join(root, 'current.json'), 'utf8').catch(error => {
        if (error.code === 'ENOENT') return undefined;
        throw error;
    });
    if (raw === undefined) return undefined;
    const { schemaVersion, revision } = JSON.parse(raw);
    if (schemaVersion !== 1 || typeof revision !== 'string' || !/^[a-f0-9]{32}$/.test(revision)) {
        throw new Error('Некорректный индекс файлового архива.');
    }
    const { snapshot } = parseCatalogSnapshot(await readFile(join(root, 'versions', revision, 'source.json'), 'utf8'));
    return { revision, snapshot };
}

async function main() {
    const [input, mode, ...extra] = process.argv.slice(2);
    if (!input || extra.length || (mode !== undefined && mode !== '--editor')) {
        throw new Error('Usage: node scripts/import-catalog-archive.mjs <catalog-export.json> [--editor]');
    }
    const fromEditor = mode === '--editor';
    const root = resolve('data/catalog/archive');
    if (process.env.AUTO_MATE_CATALOG_DIR && root === resolve(process.env.AUTO_MATE_CATALOG_DIR)) {
        throw new Error('Файловый архив и рабочий каталог должны находиться в разных папках.');
    }

    const { snapshot: incoming } = parseCatalogSnapshot(await readFile(input, 'utf8'));
    if (!incoming.masterModels.some(model => model.verified && (fromEditor || model.modifications.length))) {
        throw new Error('В выгрузке нужна хотя бы одна эталонная модель с модификацией.');
    }

    await mkdir(root, { recursive: true });
    const lockPath = join(root, 'import.lock');
    const lock = await open(lockPath, 'wx').catch(error => {
        if (error.code === 'EEXIST') throw new Error('Дождитесь завершения импорта файлового архива.');
        throw error;
    });
    const pending = join(root, `import-${randomUUID()}.json`);
    try {
        const current = await readArchive(root);
        const base = current?.snapshot ?? { schemaVersion: 1, exportedAt: incoming.exportedAt, masterModels: [], catalogNodes: [] };
        const merged = mergeSnapshots(base, incoming,
            fromEditor ? (_, updated) => updated : mergeModification);
        const normalized = parseCatalogSnapshot(JSON.stringify(merged)).snapshot;
        if (current && isDeepStrictEqual(normalized, current.snapshot)) {
            console.log(JSON.stringify({ revision: current.revision, directory: root, changed: false }));
            return;
        }

        await writeFile(pending, JSON.stringify({ ...normalized, exportedAt: new Date().toISOString() }), { flag: 'wx' });
        const { stdout } = await run(process.execPath, [
            join(project, 'scripts', 'publish-catalog.cjs'), pending, root, '--archive',
        ], { cwd: project });
        console.log(stdout.trim());
    } finally {
        try {
            await unlink(pending).catch(error => {
                if (error.code !== 'ENOENT') throw error;
            });
        } finally {
            await lock.close();
            await unlink(lockPath);
        }
    }
}

main().catch(error => {
    console.error(error.stderr?.trim() || error.message);
    process.exitCode = 1;
});
