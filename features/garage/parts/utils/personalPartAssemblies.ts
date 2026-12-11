import type { CarPartAssembly, CarPartItem } from '@/types';

export function cleanPartAssembly(value?: string): string {
    return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

export function partAssemblyKey(value?: string): string {
    return cleanPartAssembly(value).toLocaleLowerCase('ru');
}

export function getPartAssemblies(
    items: readonly CarPartItem[],
    savedAssemblies: readonly CarPartAssembly[] = [],
): Map<string, string> {
    const assemblies = new Map<string, string>();
    for (const value of [...savedAssemblies.map(node => node.name), ...items.map(item => item.assembly)]) {
        const label = cleanPartAssembly(value);
        const key = partAssemblyKey(label);
        if (key && !assemblies.has(key)) assemblies.set(key, label);
    }
    return assemblies;
}
