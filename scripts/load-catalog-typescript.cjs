const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

function loadCatalogTypescript(root) {
    const projectRequire = createRequire(path.join(root, 'package.json'));
    const ts = projectRequire('typescript');
    const modules = new Map();

    function load(file) {
        if (modules.has(file)) return modules.get(file).exports;
        const module = { exports: {} };
        modules.set(file, module);
        const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
            compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
        });
        const localRequire = name => {
            if (!name.startsWith('@/') && !name.startsWith('.')) return projectRequire(name);
            const base = name.startsWith('@/') ? path.join(root, name.slice(2)) : path.resolve(path.dirname(file), name);
            if (path.extname(base) === '.json') return projectRequire(base);
            const candidate = [base + '.ts', path.join(base, 'index.ts')].find(fs.existsSync);
            if (!candidate) throw Error('Cannot resolve ' + name + ' from ' + file);
            return load(candidate);
        };
        new Function('require', 'module', 'exports', outputText)(localRequire, module, module.exports);
        return module.exports;
    }
    return file => load(path.join(root, file));
}

module.exports = { loadCatalogTypescript };
