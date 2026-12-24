import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import type { CarCatalogPreference } from '@/types';
import type { CatalogSection } from '@/types/catalog/catalog';
import { publishedCatalogKey, type CatalogContent, type PublishedModel } from './publishedCatalogTypes';
import { withPopulatedCatalogTree } from './withPopulatedCatalogTree';

export const publishedCatalogRoot = resolve(process.env.AUTO_MATE_CATALOG_DIR || join(process.cwd(), 'data', 'catalog', 'published'));
const archiveRoot = resolve(process.cwd(), 'data', 'catalog', 'archive');
const decompress = promisify(gunzip);
const revisionPattern = /^[a-f0-9]{32}$/;
const brandPattern = /^[a-zа-я0-9]+(?:-[a-zа-я0-9]+)*$/;
const sectionCacheLimit = 64;
const sectionCacheByteLimit = 16 * 1024 * 1024;
type SectionData = { confirmed: CatalogContent; selected: CatalogContent };
type Release = {
    revision: string;
    directory: string;
    compression?: 'gzip';
    models: PublishedModel[];
    keys: Set<string>;
    sections: Map<string, { data: SectionData; size: number }>;
    loadingSections: Map<string, Promise<SectionData>>;
    sectionBytes: number;
};
const releaseCache = new Map<string, { modified: bigint; data: Promise<Release> }>();

async function readCatalogFile(file: string, compression?: 'gzip'): Promise<Buffer> {
    const raw = await readFile(compression === 'gzip' ? file + '.gz' : file);
    return compression === 'gzip' ? decompress(raw) : raw;
}

async function loadRelease(directoryRoot: string, manifestPath: string): Promise<Release> {
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as {
        schemaVersion: number; revision: string; brands: string[]; compression?: 'gzip';
    };
    if (manifest.schemaVersion !== 1 || typeof manifest.revision !== 'string' || !revisionPattern.test(manifest.revision) ||
        (manifest.compression !== undefined && manifest.compression !== 'gzip') ||
        !Array.isArray(manifest.brands) || !manifest.brands.every(brand => typeof brand === 'string' && brandPattern.test(brand))) {
        throw new Error('Invalid catalog manifest');
    }
    const directory = join(directoryRoot, 'versions', manifest.revision);
    const models = (await Promise.all(manifest.brands.map(async brand => {
        const bytes = await readCatalogFile(join(directory, 'brands', brand + '.json'), manifest.compression);
        const index = JSON.parse(bytes.toString('utf8')) as { masterModels: PublishedModel[] };
        return index.masterModels;
    }))).flat();
    const keys = new Set(models.filter(model => model.verified).flatMap(model => model.modifications.map(({ id }) =>
        publishedCatalogKey({ brandSlug: model.brandSlug, modelSlug: model.modelSlug, modificationId: id }))));
    return { revision: manifest.revision, directory, compression: manifest.compression, models, keys,
        sections: new Map(), loadingSections: new Map(), sectionBytes: 0 };
}

async function getCatalogRelease(directoryRoot: string): Promise<Release | undefined> {
    const manifestPath = join(directoryRoot, 'current.json');
    let modified: bigint;
    try {
        modified = (await stat(manifestPath, { bigint: true })).mtimeNs;
    } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return undefined;
        throw error;
    }
    const cached = releaseCache.get(directoryRoot);
    if (cached?.modified === modified) return cached.data;
    const entry = { modified, data: loadRelease(directoryRoot, manifestPath) };
    releaseCache.set(directoryRoot, entry);
    try {
        return await entry.data;
    } catch (error) {
        if (releaseCache.get(directoryRoot) === entry) releaseCache.delete(directoryRoot);
        throw error;
    }
}

export function getPublishedCatalog() {
    return getCatalogRelease(publishedCatalogRoot);
}

export function getCatalogArchive() {
    return getCatalogRelease(archiveRoot);
}

export function publishedCatalogFileKey(preference: CarCatalogPreference) {
    return createHash('sha256').update(publishedCatalogKey(preference)).digest('hex');
}

export async function readPublishedCatalogSection(
    release: Release, preference: CarCatalogPreference, section: CatalogSection, selected: boolean,
): Promise<CatalogContent | undefined> {
    if (!release.keys.has(publishedCatalogKey(preference))) return undefined;
    const file = join(release.directory, 'modifications', publishedCatalogFileKey(preference), section + '.json');
    const cachedSection = release.sections.get(file);
    if (cachedSection) {
        release.sections.delete(file);
        release.sections.set(file, cachedSection);
        return selected ? cachedSection.data.selected : cachedSection.data.confirmed;
    }

    let loading = release.loadingSections.get(file);
    if (!loading) {
        loading = readCatalogFile(file, release.compression).then(raw => {
            const data = JSON.parse(raw.toString('utf8')) as SectionData;
            if (!Array.isArray(data?.confirmed?.nodes) || !Array.isArray(data.confirmed.articles) ||
                !Array.isArray(data?.selected?.nodes) || !Array.isArray(data.selected.articles)) {
                throw new Error('Invalid published catalog section');
            }
            data.confirmed = withPopulatedCatalogTree(data.confirmed);
            data.selected = withPopulatedCatalogTree(data.selected);
            if (raw.length <= sectionCacheByteLimit) {
                release.sections.set(file, { data, size: raw.length });
                release.sectionBytes += raw.length;
                for (const [oldest, entry] of release.sections) {
                    if (release.sections.size <= sectionCacheLimit && release.sectionBytes <= sectionCacheByteLimit) break;
                    release.sections.delete(oldest);
                    release.sectionBytes -= entry.size;
                }
            }
            return data;
        }).finally(() => release.loadingSections.delete(file));
        release.loadingSections.set(file, loading);
    }
    const data = await loading;
    return selected ? data.selected : data.confirmed;
}
