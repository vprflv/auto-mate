'use client';

import { useCallback, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Plus } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';

import type { CarPartAssembly, CarPartItem } from '@/types';
import { cleanPartAssembly, getPartAssemblies, partAssemblyKey } from '../utils/personalPartAssemblies';
import NamePromptModal from './NamePromptModal';

type Props = {
    items: readonly CarPartItem[];
    assemblies: readonly CarPartAssembly[];
    category: string;
    subcategory: string;
    value: string;
    onChange: (value: string) => void;
};

const optionClass = 'flex min-h-9 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm text-[var(--text-muted)] outline-none data-[highlighted]:bg-[var(--card)] data-[highlighted]:text-[var(--text)] data-[state=checked]:bg-[var(--btn-primary)] data-[state=checked]:font-semibold data-[state=checked]:text-[var(--btn-primary-text)]';

export default function PartAssemblyField({ items, assemblies, category, subcategory, value, onChange }: Props) {
    const id = useId();
    const [createOpen, setCreateOpen] = useState(false);
    const [portalContainer, setPortalContainer] = useState<HTMLDialogElement | null>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const findDialog = useCallback((element: HTMLDivElement | null) => {
        setPortalContainer(element?.closest('dialog') ?? null);
    }, []);

    const nodes = getPartAssemblies(
        items.filter(item => item.category === category && (item.subcategory || 'other') === subcategory),
        assemblies.filter(node => node.category === category && node.subcategory === subcategory),
    );
    const selected = partAssemblyKey(value);
    if (selected && !nodes.has(selected)) nodes.set(selected, cleanPartAssembly(value));
    const options = [['', 'Без узла'], ...[...nodes].sort((a, b) => a[1].localeCompare(b[1], 'ru'))];

    function closePrompt() {
        setCreateOpen(false);
        triggerRef.current?.focus();
    }

    return (
        <div ref={findDialog}>
            <label id={id + '-label'} htmlFor={id} className="mb-1 block text-xs text-[var(--text-muted)]">
                Узел (необязательно)
            </label>
            <DropdownMenu.Root modal={false}>
                <DropdownMenu.Trigger
                    id={id}
                    ref={triggerRef}
                    aria-labelledby={id + '-label ' + id + '-value'}
                    className="group flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-left text-sm text-[var(--text)] outline-none transition-colors hover:border-[var(--link)]/50 focus:border-[var(--link)]"
                >
                    <span id={id + '-value'} className="truncate">{nodes.get(selected) ?? 'Без узла'}</span>
                    <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-[var(--text-dim)] transition-transform group-data-[state=open]:rotate-180" />
                </DropdownMenu.Trigger>

                <DropdownMenu.Portal container={portalContainer}>
                    <DropdownMenu.Content
                        align="start"
                        sideOffset={4}
                        collisionPadding={12}
                        className="z-[55] max-h-[min(18rem,var(--radix-dropdown-menu-content-available-height))] w-[var(--radix-dropdown-menu-trigger-width)] space-y-0.5 overflow-y-auto rounded-xl border border-[var(--dropdown-border)] bg-[var(--bg-elevated)] p-1.5 shadow-xl"
                    >
                        <DropdownMenu.RadioGroup value={selected} onValueChange={key => onChange(nodes.get(key) ?? '')}>
                            {options.map(([key, name]) => (
                                <DropdownMenu.RadioItem key={key} value={key} className={optionClass}>
                                    <span className="truncate">{name}</span>
                                    <DropdownMenu.ItemIndicator>
                                        <Check size={14} aria-hidden="true" />
                                    </DropdownMenu.ItemIndicator>
                                </DropdownMenu.RadioItem>
                            ))}
                        </DropdownMenu.RadioGroup>

                        <DropdownMenu.Separator className="my-1 border-t border-[var(--border)]" />
                        <DropdownMenu.Item onSelect={() => setCreateOpen(true)}
                            className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-[var(--link)] outline-none data-[highlighted]:bg-[var(--card)]">
                            <Plus size={16} aria-hidden="true" />
                            Создать свой…
                        </DropdownMenu.Item>
                    </DropdownMenu.Content>
                </DropdownMenu.Portal>
            </DropdownMenu.Root>

            <NamePromptModal
                open={createOpen}
                title="Создать узел"
                placeholder="Например, ГБЦ"
                onClose={closePrompt}
                onSubmit={name => onChange(nodes.get(partAssemblyKey(name)) ?? cleanPartAssembly(name))}
            />
        </div>
    );
}
