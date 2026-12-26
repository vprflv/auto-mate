'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import type { CatalogOption } from './CatalogAutocompleteField';
import { rewindCatalogLevels, updateCarDetailsQuery } from '@/features/garage/lib/carDetailsHistory';

const fieldLabels = {
    brand: {
        title: 'Выберите марку',
        search: 'Поиск марки',
        list: 'Марки автомобилей',
        close: 'Закрыть список марок',
        clear: 'Очистить поиск марки',
        empty: 'Марки не найдены',
    },
    model: {
        title: 'Выберите модель',
        search: 'Поиск модели',
        list: 'Модели выбранной марки',
        close: 'Закрыть список моделей',
        clear: 'Очистить поиск модели',
        empty: 'Модели не найдены',
    },
    modification: {
        title: 'Выберите модификацию',
        search: 'Поиск модификации',
        list: 'Модификации выбранной модели',
        close: 'Закрыть список модификаций',
        clear: 'Очистить поиск модификации',
        empty: 'Модификации не найдены',
    },
};

type Props = {
    id: string;
    field: keyof typeof fieldLabels;
    disabled?: boolean;
    options: CatalogOption[];
    value: string;
    onChange: (value: string) => void;
};

function normalizeSearch(text: string) {
    return text.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
}

export default function CatalogSearchSelect({ id, field, disabled, options, value, onChange }: Props) {
    const labels = fieldLabels[field];
    const listId = useId();
    const searchRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const viewportRef = useRef<HTMLDivElement>(null);
    const titleRef = useRef<HTMLHeadingElement>(null);
    const closing = useRef(false);
    const activePanel = useSearchParams().get('catalogPanel');
    const open = activePanel === field && !disabled;
    const [query, setQuery] = useState('');
    const [activeIndex, setActiveIndex] = useState(-1);

    const selected = options.find(option => option.value === value);
    const searchTerms = query.split(/\s+/).map(normalizeSearch).filter(Boolean);
    const matches = searchTerms.length ? options.filter(option => {
        const label = normalizeSearch(option.label);
        const value = normalizeSearch(option.value);
        return searchTerms.every(term => label.includes(term) || value.includes(term));
    }) : options;

    useEffect(() => {
        const viewport = window.visualViewport;
        if (!open || !viewport) return;

        function fitToViewport() {
            if (!viewportRef.current || !viewport) return;
            viewportRef.current.style.top = `${viewport.offsetTop}px`;
            viewportRef.current.style.height = `${viewport.height}px`;
        }

        fitToViewport();
        viewport.addEventListener('resize', fitToViewport);
        viewport.addEventListener('scroll', fitToViewport);
        return () => {
            viewport.removeEventListener('resize', fitToViewport);
            viewport.removeEventListener('scroll', fitToViewport);
        };
    }, [open]);

    function closePanel(afterClose?: () => void) {
        const url = new URL(window.location.href);
        if (closing.current || url.searchParams.get('catalogPanel') !== field) return;
        url.searchParams.delete('catalogPanel');
        const pickerUrl = url.pathname + url.search + url.hash;

        if (window.history.state?.carrPreviousUrl === pickerUrl && window.history.state?.carrCatalogDepth > 0) {
            closing.current = true;
            rewindCatalogLevels(1, () => {
                closing.current = false;
                if (window.location.href === url.href) afterClose?.();
            });
        } else {
            updateCarDetailsQuery({ catalogPanel: null }, 'replace');
            afterClose?.();
        }
    }

    function updateOpen(next: boolean) {
        if (!next) {
            closePanel();
            return;
        }
        updateCarDetailsQuery({ catalogPanel: field }, activePanel ? 'replace' : 'catalog-level');
    }

    function choose(option: CatalogOption) {
        closePanel(() => {
            if (option.value !== value) onChange(option.value);
        });
    }

    function handleSearchKey(event: KeyboardEvent<HTMLInputElement>) {
        if (event.nativeEvent.isComposing || matches.length === 0) return;
        if (event.key === 'Enter' && matches[activeIndex]) {
            event.preventDefault();
            choose(matches[activeIndex]);
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;

        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const nextIndex = activeIndex < 0 && step < 0 ? matches.length - 1 : (activeIndex + step + matches.length) % matches.length;
        setActiveIndex(nextIndex);
        document.getElementById(`${listId}-${nextIndex}`)?.scrollIntoView({ block: 'nearest' });
    }

    return (
        <Dialog.Root open={open} onOpenChange={updateOpen}>
            <Dialog.Trigger asChild>
                <button
                    id={id}
                    type="button"
                    disabled={disabled}
                    className="flex min-h-12 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-left text-base transition-colors hover:border-[var(--link)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link)] data-[state=open]:border-[var(--link)] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-[var(--border)]"
                >
                    <span className={selected ? 'min-w-0 truncate' : 'min-w-0 truncate text-[var(--text-muted)]'}>
                        {selected?.label ?? labels.title}
                    </span>
                    <ChevronDown size={17} aria-hidden="true" className={`shrink-0 text-[var(--text-muted)] transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
            </Dialog.Trigger>
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-[100] bg-black/45" />
                <div ref={viewportRef} className="pointer-events-none fixed inset-x-0 top-0 z-[101] flex h-dvh items-center justify-center p-3 sm:p-5">
                    <Dialog.Content
                        aria-describedby={undefined}
                        onOpenAutoFocus={event => {
                            event.preventDefault();
                            setQuery('');
                            setActiveIndex(-1);
                            const focusTarget = window.matchMedia('(pointer: coarse)').matches ? titleRef : searchRef;
                            focusTarget.current?.focus({ preventScroll: true });
                        }}
                        className="pointer-events-auto flex max-h-[min(28rem,100%)] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-[var(--dropdown-border)] bg-[var(--card)] text-[var(--text)] shadow-xl outline-none"
                    >
                        <div className="flex shrink-0 items-center justify-between gap-2 pl-4 pr-2 pt-1">
                            <Dialog.Title ref={titleRef} tabIndex={-1} className="text-base font-semibold outline-none">
                                {labels.title}
                            </Dialog.Title>
                            <Dialog.Close asChild>
                                <button type="button" aria-label={labels.close}
                                    className="grid size-11 shrink-0 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--link)] focus-visible:outline-2 focus-visible:outline-[var(--link)]">
                                    <X size={18} aria-hidden="true" />
                                </button>
                            </Dialog.Close>
                        </div>
                        <div className="shrink-0 border-b border-[var(--border)] p-2">
                            <div className="relative">
                                <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                                <input
                                    ref={searchRef}
                                    type="text"
                                    role="combobox"
                                    aria-label={labels.search}
                                    aria-autocomplete="list"
                                    aria-expanded="true"
                                    aria-controls={listId}
                                    aria-activedescendant={matches[activeIndex] ? `${listId}-${activeIndex}` : undefined}
                                    autoComplete="off"
                                    spellCheck={false}
                                    placeholder={labels.search}
                                    value={query}
                                    onChange={event => {
                                        setQuery(event.target.value);
                                        setActiveIndex(0);
                                        listRef.current?.scrollTo({ top: 0 });
                                    }}
                                    onKeyDown={handleSearchKey}
                                    className="min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] py-2 pl-9 pr-10 text-base text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--link)] focus:outline-none"
                                />
                                {query && (
                                    <button
                                        type="button"
                                        aria-label={labels.clear}
                                        onClick={() => {
                                            setQuery('');
                                            setActiveIndex(-1);
                                            listRef.current?.scrollTo({ top: 0 });
                                            searchRef.current?.focus();
                                        }}
                                        className="absolute right-0 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-[var(--text-muted)] hover:text-[var(--link)]"
                                    >
                                        <X size={16} aria-hidden="true" />
                                    </button>
                                )}
                            </div>
                        </div>
                        <div ref={listRef} id={listId} role="listbox" aria-label={labels.list} className="min-h-0 overflow-y-auto overscroll-contain p-1.5">
                            {matches.map((option, index) => (
                                <div
                                    key={option.value}
                                    id={`${listId}-${index}`}
                                    role="option"
                                    aria-selected={option.value === value}
                                    data-active={index === activeIndex}
                                    onMouseDown={event => event.preventDefault()}
                                    onClick={() => choose(option)}
                                    className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm text-[var(--text)] hover:bg-[var(--bg-elevated)] data-[active=true]:bg-[var(--bg-elevated)] aria-selected:font-semibold aria-selected:text-[var(--link)]"
                                >
                                    <span className="min-w-0 wrap-anywhere">{option.label}</span>
                                    {option.value === value && <Check size={17} aria-hidden="true" className="shrink-0" />}
                                </div>
                            ))}
                        </div>
                        {matches.length === 0 && <p role="status" className="px-3 pb-3 text-sm text-[var(--text-muted)]">{labels.empty}</p>}
                    </Dialog.Content>
                </div>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
