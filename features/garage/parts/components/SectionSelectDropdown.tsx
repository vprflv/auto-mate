'use client';

import { useId } from 'react';
import { Check, ChevronDown, Plus } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';

type Option = {
    id: string;
    label: string;
};

type Props = {
    id?: string;
    label?: string;
    ariaLabel?: string;
    value: string;
    options: readonly Option[];
    onChange: (value: string) => void;
    onCreate?: () => void;
    createLabel?: string;
    className?: string;
};

const optionClass = 'flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm text-[var(--text-muted)] outline-none transition-colors data-[highlighted]:bg-[var(--card)] data-[highlighted]:text-[var(--text)] data-[state=checked]:bg-[var(--btn-primary)] data-[state=checked]:font-semibold data-[state=checked]:text-[var(--btn-primary-text)]';

export default function SectionSelectDropdown({
                                                  id,
                                                  label,
                                                  ariaLabel,
                                                  value,
                                                  options,
                                                  onChange,
                                                  onCreate,
                                                  createLabel = 'Создать новый раздел',
                                                  className = '',
                                              }: Props) {
    const generatedId = useId();
    const selectId = id ?? generatedId;
    const labelId = `${selectId}-label`;
    const valueId = `${selectId}-value`;
    const selected = options.find(option => option.id === value);

    return (
        <div className={className}>
            {label && (
                <label
                    id={labelId}
                    htmlFor={selectId}
                    className="mb-1.5 block text-sm font-medium text-[var(--text)]"
                >
                    {label}
                </label>
            )}

            <DropdownMenu.Root modal={false}>
                <DropdownMenu.Trigger
                    id={selectId}
                    aria-label={label ? undefined : ariaLabel}
                    aria-labelledby={label ? `${labelId} ${selectId} ${valueId}` : undefined}
                    className="group flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2.5 text-left text-sm text-[var(--text)] outline-none transition-colors hover:border-[var(--link)]/50 focus-visible:border-[var(--link)] data-[state=open]:border-[var(--link)]"
                >
                    <span id={valueId} className="min-w-0 truncate">
                        {selected?.label ?? 'Выберите раздел'}
                    </span>
                    <ChevronDown
                        size={17}
                        aria-hidden="true"
                        className="shrink-0 text-[var(--text-dim)] transition-transform duration-200 group-data-[state=open]:rotate-180"
                    />
                </DropdownMenu.Trigger>

                <DropdownMenu.Portal>
                    <DropdownMenu.Content
                        align="start"
                        sideOffset={4}
                        collisionPadding={12}
                        className="z-[220] max-h-[min(18rem,var(--radix-dropdown-menu-content-available-height))] w-[var(--radix-dropdown-menu-trigger-width)] space-y-0.5 overflow-y-auto overscroll-contain rounded-xl border border-[var(--dropdown-border)] bg-[var(--bg-elevated)] p-1.5 shadow-xl"
                    >
                        <DropdownMenu.RadioGroup value={value} onValueChange={onChange}>
                            {options.map(option => (
                                <DropdownMenu.RadioItem
                                    key={option.id}
                                    value={option.id}
                                    className={optionClass}
                                >
                                    <span className="min-w-0 wrap-anywhere">{option.label}</span>
                                    <DropdownMenu.ItemIndicator>
                                        <Check size={15} aria-hidden="true" />
                                    </DropdownMenu.ItemIndicator>
                                </DropdownMenu.RadioItem>
                            ))}
                        </DropdownMenu.RadioGroup>

                        {onCreate && (
                            <>
                                <DropdownMenu.Separator className="my-1 border-t border-[var(--border)]" />
                                <DropdownMenu.Item
                                    onSelect={onCreate}
                                    className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-[var(--link)] outline-none transition-colors data-[highlighted]:bg-[var(--card)]"
                                >
                                    <Plus size={16} aria-hidden="true" />
                                    {createLabel}
                                </DropdownMenu.Item>
                            </>
                        )}
                    </DropdownMenu.Content>
                </DropdownMenu.Portal>
            </DropdownMenu.Root>
        </div>
    );
}
