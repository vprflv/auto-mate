import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, open, readFile, unlink, writeFile, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { promisify } from 'node:util';
import type { CatalogSnapshot } from '@/features/admin/catalog/lib/catalogSnapshot';
import { parseCatalogSnapshot } from '@/features/admin/catalog/lib/parseCatalogSnapshot';
import { getCatalogBranches } from '@/features/admin/lib/system-store/catalogBranches';
import { publishedCatalogRoot } from './publishedCatalogServer';

const run = promisify(execFile);

export async function acquireCatalogPublication(signal: AbortSignal) {
    await mkdir(publishedCatalogRoot, { recursive: true });
    const path = join(publishedCatalogRoot, 'publication.lock');
    const deadline = Date.now() + 15_000;
    do {
        signal.throwIfAborted();
        const lock = await open(path, 'wx').catch(error => {
            if (error.code === 'EEXIST') return undefined;
            throw error;
        });
        if (lock) {
            return async () => {
                await lock.close();
                await unlink(path);
            };
        }
        await setTimeout(200, undefined, { signal });
    } while (Date.now() < deadline);
}

export async function readCatalogSource(directory: string) {
    const raw = await readFile(join(directory, 'source.json'), 'utf8').catch(error => {
        if (error.code === 'ENOENT') return undefined;
        throw error;
    });
    return raw === undefined ? undefined : parseCatalogSnapshot(raw).snapshot;
}

type CatalogChanges = Pick<CatalogSnapshot,
    'masterModels' | 'catalogNodes' | 'catalogBranches' | 'catalogCategoryLabels' | 'catalogCategoryOrder' | 'hiddenCatalogCategories'
>;

export async function publishCatalogSnapshot(snapshot: CatalogSnapshot, updated: CatalogChanges) {
    const directory = await mkdtemp(join(tmpdir(), 'auto-mate-catalog-'));
    const file = join(directory, 'catalog.json');
    try {
        await writeFile(file, JSON.stringify({
            ...snapshot,
            exportedAt: new Date().toISOString(),
            masterModels: updated.masterModels,
            catalogNodes: updated.catalogNodes,
            catalogBranches: getCatalogBranches(updated),
            hiddenCatalogCategories: updated.hiddenCatalogCategories,
            catalogCategoryLabels: updated.catalogCategoryLabels,
            catalogCategoryOrder: updated.catalogCategoryOrder,
        }), 'utf8');
        await run(process.execPath, [
            join(process.cwd(), 'scripts', 'publish-catalog.cjs'), file, publishedCatalogRoot,
        ], { cwd: process.cwd(), timeout: 120_000, windowsHide: true });
    } finally {
        await unlink(file).catch(() => {});
        await rmdir(directory).catch(() => {});
    }
}
