import type { FluidProductVersion } from '@/types';
import type { StoredPartItem } from './types';

export function sameFluidProductVersion(a: FluidProductVersion, b: FluidProductVersion) {
    return a.name === b.name && a.fluidSpec === b.fluidSpec && a.packageVolumeLiters === b.packageVolumeLiters;
}

export function addFluidProductVersion(part: StoredPartItem, incoming: FluidProductVersion) {
    const stored = part.importedFluidVersions ?? [];
    const proposed = {
        name: incoming.name,
        fluidSpec: incoming.fluidSpec ?? part.fluidSpec,
        packageVolumeLiters: incoming.packageVolumeLiters ?? part.packageVolumeLiters,
    };
    if (sameFluidProductVersion(part, proposed) || stored.some(version => sameFluidProductVersion(version, proposed))) {
        return stored;
    }
    return [...stored, proposed];
}
