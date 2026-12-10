'use client';

import { useState } from 'react';
import { applyCatalogPartsClear, storage } from '@/features/admin/lib/system-store/storage';
import type { StoredMasterModel } from '@/features/admin/lib/system-store/types';

export function ClearModelPartsButton({ model }: { model: StoredMasterModel }) {
    const [pending, setPending] = useState(false);
    const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

    async function clearParts() {
        if (pending) return;

        const { brandSlug, modelSlug, brandName, modelName } = model;
        const confirmed = window.confirm(
            `Удалить все запчасти ${brandName} ${modelName} из каталога? ` +
            'Жидкости, ветки и модификации сохранятся.',
        );
        if (!confirmed) return;

        setPending(true);
        setNotice(null);

        try {
            const response = await fetch('/api/admin/catalog/parts/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'clear', brandSlug, modelSlug }),
            });
            const result = await response.json().catch(() => null);

            if (!response.ok || !result?.target) {
                throw new Error(result?.message || 'Не удалось очистить каталог запчастей.');
            }

            try {
                const state = storage.getState();
                storage.saveState(applyCatalogPartsClear(state, brandSlug, modelSlug));
                setNotice({ text: result.scope === 'local'
                    ? 'Запчасти модели удалены из каталога в этом браузере.'
                    : 'Каталог запчастей модели очищен.' });
            } catch {
                setNotice({
                    text: result.scope === 'local'
                        ? 'Не удалось очистить каталог запчастей в этом браузере.'
                        : 'Общий каталог очищен. Не удалось обновить редактор в этом браузере.',
                    error: true,
                });
            }
        } catch (error) {
            setNotice({
                text: error instanceof Error ? error.message : 'Не удалось очистить каталог запчастей.',
                error: true,
            });
        } finally {
            setPending(false);
        }
    }

    return (
        <div className="space-y-2">
            <button
                type="button"
                disabled={pending}
                onClick={clearParts}
                className="rounded-xl border border-red-500/30 px-4 py-2 text-sm font-semibold text-red-500 disabled:opacity-50"
            >
                {pending ? 'Очистка…' : 'Очистить каталог запчастей'}
            </button>
            {notice && (
                <p role={notice.error ? 'alert' : 'status'} className="text-sm text-[var(--text-muted)]">
                    {notice.text}
                </p>
            )}
        </div>
    );
}