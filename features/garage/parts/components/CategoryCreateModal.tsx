
'use client';

import { useState } from 'react';
import { ArrowLeft, Check, FolderPlus, Plus, X } from 'lucide-react';

const SUGGESTED_CATEGORIES = [
    'Двигатель',
    'Трансмиссия',
    'Электрика',
    'Топливная система',
    'Ходовая часть',
    'Кузов',
    'Салон',
];

interface Props {
    open: boolean;
    existingCategories: string[];
    onClose: () => void;
    onCreate: (name: string) => void;
    onSelectExisting: (name: string) => void;
}

const normalizeName = (value: string): string =>
    value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru');

export default function CategoryCreateModal({ open, ...props }: Props) {
    if (!open) return null;
    return <CategoryCreateModalContent {...props} />;
}

function CategoryCreateModalContent({
                                                existingCategories,
                                                onClose,
                                                onCreate,
                                                onSelectExisting,
                                            }: Omit<Props, 'open'>) {
    const [isCustom, setIsCustom] = useState(false);
    const [name, setName] = useState('');

    const existingNames = new Set(
        existingCategories.map(normalizeName)
    );

    const isDuplicate = existingNames.has(normalizeName(name));

    const handleSelect = (value: string) => {
        const normalized = value.trim().replace(/\s+/g, ' ');

        if (!normalized) return;

        if (existingNames.has(normalizeName(normalized))) {
            onSelectExisting(normalized);
        } else {
            onCreate(normalized);
        }

        onClose();
    };

    return (
        <div data-lock-page-scroll className="fixed inset-0 z-[100] flex items-center justify-center p-4 max-md:pt-[calc(var(--app-header-height,0px)+1rem)]">
            <div
                className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                onClick={onClose}
            />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="category-create-title"
                className="relative flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-2xl"
            >
                <div className="mb-5 flex items-center justify-between">
                    <h3
                        id="category-create-title"
                        className="text-lg font-semibold text-[var(--text)] max-md:text-2xl"
                    >
                        Новая категория
                    </h3>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Закрыть"
                        className="rounded-lg p-2 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)]"
                    >
                        <X size={18} />
                    </button>
                </div>

                {!isCustom ? (
                    <div className="flex min-h-0 flex-1 flex-col space-y-2">
                        <p className="mb-4 text-sm text-[var(--text-muted)] max-md:text-base">
                            Выберите категорию или создайте свою.
                        </p>

                        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-1">
                            {SUGGESTED_CATEGORIES.map((suggestion) => {
                                const exists = existingNames.has(
                                    normalizeName(suggestion)
                                );

                                return (
                                    <button
                                        key={suggestion}
                                        type="button"
                                        onClick={() => handleSelect(suggestion)}
                                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 text-left text-sm font-medium text-[var(--text)] transition hover:border-[var(--btn-primary)] max-md:text-lg"
                                    >
                                        <span className="min-w-0 truncate">
                                            {suggestion}
                                        </span>

                                        {exists ? (
                                            <span className="flex shrink-0 items-center gap-1 text-[10px] font-medium text-[var(--text-muted)] max-md:text-sm">
                                                <Check size={13} />
                                                Уже есть
                                            </span>
                                        ) : (
                                            <Plus
                                                size={17}
                                                className="shrink-0 text-[var(--text-muted)]"
                                            />
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        <button
                            type="button"
                            onClick={() => setIsCustom(true)}
                            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--btn-primary)] px-4 py-3 text-sm font-semibold text-[var(--text-accent)] transition hover:bg-[var(--bg-elevated)] max-md:text-lg"
                        >
                            <FolderPlus size={17} aria-hidden="true" />
                            Создать свою категорию
                        </button>
                    </div>
                ) : (
                    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1">
                        <button
                            type="button"
                            onClick={() => setIsCustom(false)}
                            className="flex items-center gap-2 text-sm text-[var(--text-muted)] transition hover:text-[var(--text)] max-md:text-base"
                        >
                            <ArrowLeft size={16} />
                            К готовым категориям
                        </button>

                        <div>
                            <label
                                htmlFor="custom-category-name"
                                className="mb-2 block text-xs font-medium text-[var(--text-muted)] max-md:text-base"
                            >
                                Название категории
                            </label>

                            <input
                                id="custom-category-name"
                                autoFocus
                                value={name}
                                onChange={(event) => setName(event.target.value)}
                                onKeyDown={(event) => {
                                    if (event.key === 'Enter') {
                                        event.preventDefault();
                                        handleSelect(name);
                                    }

                                    if (event.key === 'Escape') {
                                        onClose();
                                    }
                                }}
                                placeholder="Например, Дополнительное оборудование"
                                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 text-sm text-[var(--text)] outline-none transition focus:border-[var(--btn-primary)] max-md:text-lg"
                            />

                            {isDuplicate && (
                                <p className="mt-2 text-xs text-amber-500 max-md:text-base">
                                    Такая категория уже существует.
                                    При выборе она будет открыта.
                                </p>
                            )}
                        </div>

                        <button
                            type="button"
                            disabled={!name.trim()}
                            onClick={() => handleSelect(name)}
                            className="w-full rounded-xl bg-[var(--btn-primary)] px-4 py-3 text-sm font-semibold text-[var(--btn-primary-text)] transition disabled:cursor-not-allowed disabled:opacity-40 max-md:text-lg"
                        >
                            {isDuplicate
                                ? 'Открыть категорию'
                                : 'Создать категорию'}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
