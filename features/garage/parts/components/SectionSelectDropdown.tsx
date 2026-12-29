'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';

export type SectionSelectOption = {
    id: string;
    label: string;
    menuLabel?: string;
    fullLabel?: string;
    depth?: number;
};

type Props = {
    id?: string;
    label?: string;
    ariaLabel?: string;
    value: string;
    options: readonly SectionSelectOption[];
    onChange: (value: string) => void;
    onCreate?: () => void;
    createLabel?: string;
    searchable?: boolean;
    searchPlaceholder?: string;
    multiline?: boolean;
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
                                                  searchable = false,
                                                  searchPlaceholder = 'Поиск раздела',
                                                  multiline = false,
                                                  className = '',
                                              }: Props) {
    const generatedId = useId();
    const selectId = id ?? generatedId;
    const labelId = `${selectId}-label`;
    const valueId = `${selectId}-value`;
    const selected = options.find(option => option.id === value);
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const searchInputRef = useRef<HTMLInputElement>(null);
    const searchTokens = search.trim().toLocaleLowerCase('ru').split(/\s+/).filter(Boolean);
    const visibleOptions = searchable && searchTokens.length > 0
        ? options.filter(option => {
            const searchText = (option.fullLabel ?? option.label).toLocaleLowerCase('ru');
            return searchTokens.every(token => searchText.includes(token));
        })
        : options;

    const handleOpenChange = (nextOpen: boolean) => {
        setOpen(nextOpen);
        if (!nextOpen) setSearch('');
    };

    useEffect(() => {
        if (!open || !searchable) return;
        const frame = window.requestAnimationFrame(() => searchInputRef.current?.focus());
        return () => window.cancelAnimationFrame(frame);
    }, [open, searchable]);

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

            <DropdownMenu.Root modal={false} open={open} onOpenChange={handleOpenChange}>
                <DropdownMenu.Trigger
                    id={selectId}
                    aria-label={label ? undefined : ariaLabel}
                    aria-labelledby={label ? `${labelId} ${selectId} ${valueId}` : undefined}
                    className="group flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2.5 text-left text-sm text-[var(--text)] outline-none transition-colors hover:border-[var(--link)]/50 focus-visible:border-[var(--link)] data-[state=open]:border-[var(--link)]"
                >
                    <span
                        id={valueId}
                        title={selected?.fullLabel ?? selected?.label}
                        className={multiline
                            ? 'min-w-0 text-left leading-snug wrap-anywhere'
                            : 'min-w-0 truncate'}
                    >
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
                        {searchable && (
                            <div className="sticky top-0 z-10 -mx-1.5 -mt-1.5 mb-1.5 border-b border-[var(--border)] bg-[var(--bg-elevated)] p-1.5">
                                <div className="relative">
                                    <Search
                                        size={15}
                                        aria-hidden="true"
                                        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-dim)]"
                                    />
                                    <input
                                        ref={searchInputRef}
                                        type="search"
                                        aria-label={searchPlaceholder}
                                        value={search}
                                        onChange={event => setSearch(event.target.value)}
                                        onKeyDown={event => {
                                            if (event.key.length === 1 || ['Backspace', 'Delete', 'Enter'].includes(event.key)) {
                                                event.stopPropagation();
                                            }
                                            if (event.key === 'Enter') event.preventDefault();
                                        }}
                                        placeholder={searchPlaceholder}
                                        autoComplete="off"
                                        className="min-h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] py-2 pl-8 pr-2.5 text-sm text-[var(--text)] outline-none transition-colors placeholder:text-[var(--text-dim)] focus:border-[var(--link)]"
                                    />
                                </div>
                            </div>
                        )}

                        <DropdownMenu.RadioGroup value={value} onValueChange={onChange}>
                            {visibleOptions.map(option => {
                                const depth = Math.min(option.depth ?? 0, 4);
                                return (
                                    <DropdownMenu.RadioItem
                                        key={option.id}
                                        value={option.id}
                                        title={option.fullLabel ?? option.label}
                                        style={depth > 0 ? { paddingLeft: `${12 + depth * 14}px` } : undefined}
                                        className={optionClass}
                                    >
                                        <span className="min-w-0 wrap-anywhere">
                                            {option.menuLabel ?? option.label}
                                        </span>
                                        <DropdownMenu.ItemIndicator>
                                            <Check size={15} aria-hidden="true" />
                                        </DropdownMenu.ItemIndicator>
                                    </DropdownMenu.RadioItem>
                                );
                            })}
                        </DropdownMenu.RadioGroup>

                        {searchable && visibleOptions.length === 0 && (
                            <p className="px-3 py-4 text-center text-sm text-[var(--text-muted)]">
                                Ничего не найдено
                            </p>
                        )}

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
