'use client';

import { useId } from 'react';
import type { CarPartAssembly, CarPartItem } from '@/types';
import { getPartAssemblies } from '../utils/personalPartAssemblies';

type Props = {
    items: readonly CarPartItem[];
    assemblies: readonly CarPartAssembly[];
    category: string;
    subcategory: string;
    value: string;
    onChange: (value: string) => void;
};

export default function PartAssemblyField({ items, assemblies, category, subcategory, value, onChange }: Props) {
    const id = useId();
    const names = [...getPartAssemblies(
        items.filter(item => item.category === category && (item.subcategory || 'other') === subcategory),
        assemblies.filter(node => node.category === category && node.subcategory === subcategory),
    ).values()].sort((a, b) => a.localeCompare(b, 'ru'));

    return (
        <div>
            <label htmlFor={id} className="mb-1 block text-xs text-[var(--text-muted)]">Узел (необязательно)</label>
            <input
                id={id}
                value={value}
                onChange={event => onChange(event.target.value)}
                list={names.length ? id + '-options' : undefined}
                placeholder="Например, ГБЦ"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text)] outline-none transition focus:border-[var(--link)]"
            />
            {names.length > 0 && (
                <datalist id={id + '-options'}>
                    {names.map(name => <option key={name} value={name} />)}
                </datalist>
            )}
        </div>
    );
}
