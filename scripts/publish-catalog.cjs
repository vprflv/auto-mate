const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { loadCatalogTypescript } = require('./load-catalog-typescript.cjs');

async function main() {
    const { gzipSync } = await import('node:zlib');
    const [input, output, mode, ...extra] = process.argv.slice(2);
    if (!input || extra.length || (mode !== undefined && (mode !== '--archive' || !output))) {
        throw Error('Usage: node scripts/publish-catalog.cjs <catalog-export.json> [catalog-dir] [--archive]');
    }
    const root = path.resolve(output || process.env.AUTO_MATE_CATALOG_DIR || 'data/catalog/published');
    const load = loadCatalogTypescript(path.resolve(__dirname, '..'));
    const { parseCatalogSnapshot } = load('features/admin/catalog/lib/parseCatalogSnapshot.ts');
    const { buildOemCatalog } = load('features/catalog/lib/buildOemCatalog.ts');
    const { getServiceFillCapacities } = load('features/catalog/lib/fluidFillCapacities.ts');
    const { modificationValues } = load('features/catalog/lib/carCatalogIdentity.ts');
    const { fillFluidAnalogBranches } = load('features/admin/lib/system-store/fluidAnalogFamily.ts');
    const { publishedCatalogFileKey } = load('features/catalog/lib/publishedCatalogServer.ts');
    const { publishedCatalogSections } = load('features/catalog/lib/publishedCatalogTypes.ts');
    const { snapshot } = parseCatalogSnapshot(await fs.readFile(input, 'utf8'));
    const revision = randomUUID().replace(/-/g, '');
    const directory = path.join(root, 'versions', revision);
    const brands = new Map();
    const state = { ...snapshot, catalogNodes: fillFluidAnalogBranches(snapshot.catalogNodes) };
    const writeGzip = (file, data) => fs.writeFile(file, gzipSync(JSON.stringify(data)), { flag: 'wx' });
    const brandDirectory = path.join(directory, 'brands');
    const build = (section, car) => {
        const { nodes, articles } = buildOemCatalog(state, {
            section, carId: '', make: car.make, model: car.model, year: car.year,
        }, car, { allowSelection: true });
        return { nodes, articles };
    };

    await fs.mkdir(brandDirectory, { recursive: true });
    for (const model of snapshot.masterModels.filter(model => model.verified)) {
        const { brandSlug, brandName, modelSlug, modelName, years } = model;
        if (!/^[a-zа-я0-9]+(?:-[a-zа-я0-9]+)*$/.test(brandSlug)) throw Error('Некорректный идентификатор марки.');
        const modifications = model.modifications.map(mod => ({
            ...mod, registeredCount: 0, serviceFillOptions: getServiceFillCapacities(state.catalogNodes, model, mod),
        }));
        const indexes = brands.get(brandSlug) ?? [];
        indexes.push({ brandSlug, brandName, modelSlug, modelName, years, verified: true, registeredCount: 0, modifications });
        brands.set(brandSlug, indexes);
        for (const modification of modifications) {
            const preference = { brandSlug, modelSlug, modificationId: modification.id };
            const car = {
                ...modificationValues(modification),
                id: '', vin: '', make: brandName, model: modelName, year: Number(modification.attributes.year) || 0,
                bodyCode: modification.attributes.bodyCode, catalogBrandSlug: brandSlug, catalogModelSlug: modelSlug,
                catalogModificationId: modification.id,
            };
            const target = path.join(directory, 'modifications', publishedCatalogFileKey(preference));
            await fs.mkdir(target, { recursive: true });
            for (const section of publishedCatalogSections) {
                await writeGzip(path.join(target, section + '.json.gz'), {
                    confirmed: build(section, car),
                    selected: build(section, { ...car, catalogPreference: preference }),
                });
            }
        }
    }
    if (!brands.size) throw Error('В выгрузке нет опубликованных марок.');
    for (const [brand, masterModels] of brands) {
        await writeGzip(path.join(brandDirectory, brand + '.json.gz'), { schemaVersion: 1, masterModels });
    }

    await fs.writeFile(
        path.join(directory, 'source.json'),
        JSON.stringify(snapshot),
        { flag: 'wx' },
    );


    const manifest = { schemaVersion: 1, compression: 'gzip', revision, brands: [...brands.keys()].sort() };
    const pending = path.join(root, 'current.' + revision + '.json');
    await fs.writeFile(pending, JSON.stringify(manifest), { flag: 'wx' });
    await fs.rename(pending, path.join(root, 'current.json'));
    console.log(JSON.stringify({ revision, directory, brands: brands.size, modifications: [...brands.values()].flat().reduce((sum, model) => sum + model.modifications.length, 0) }));
}

main().catch(error => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
