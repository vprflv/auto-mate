import type { MouseEvent } from 'react';

export function openDetailsFromCard(event: MouseEvent<HTMLElement>, onOpen: () => void) {
    const { target, currentTarget } = event;
    if (!(target instanceof Element) || target.closest('a, button, details, input, select, textarea, [role="button"]')) return;

    const selection = window.getSelection();
    if (selection?.type === 'Range' && currentTarget.contains(selection.anchorNode)) return;

    currentTarget.querySelector<HTMLButtonElement>('[data-catalog-details-trigger]')?.focus({ preventScroll: true });
    onOpen();
}

export function CatalogArticleDetailsTrigger({ name, onOpen }: { name: string; onOpen: () => void }) {
    return (
        <button
            type="button"
            data-catalog-details-trigger
            aria-haspopup="dialog"
            onClick={onOpen}
            className="max-w-full wrap-anywhere rounded-sm text-left hover:text-[var(--link)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link)]"
        >
            {name}
        </button>
    );
}
