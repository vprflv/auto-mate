'use client';

import { useState } from 'react';
import type { CatalogBranch } from '@/types';
import type { CatalogSection } from '@/types/catalog/catalog';
import type { PartInstallation } from '@/types/partInstallation';
import type { CatalogVinMatch } from '@/features/garage/add/lib/catalogVinRules';
import { PartInstallationFields } from '@/features/garage/components/PartInstallationFields';
import { buildPartsImportTemplate, partsImportPresets } from '../lib/partsImportTemplates';

const actionClass = 'inline-flex min-h-10 items-center rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-medium hover:border-[var(--link)] disabled:opacity-50';

export function PartsImportTemplate({ section, selection, branch, disabled, onInsert }: {
    section: CatalogSection;
    selection: CatalogVinMatch;
    branch?: CatalogBranch;
    disabled: boolean;
    onInsert: (text: string) => void;
}) {
    const [presetId, setPresetId] = useState('');
    const [installation, setInstallation] = useState<PartInstallation>({});
    const presets = partsImportPresets.filter(candidate => candidate.section === section);
    const preset = presets.find(candidate => candidate.id === presetId);
    const canExport = !disabled && Boolean(preset || branch);

    function exportTemplate(action: 'insert' | 'download') {
        const { model, modification } = selection;
        const text = buildPartsImportTemplate(model, [modification.id], section, branch, installation, preset);
        if (action === 'insert') {
            onInsert(text);
            return;
        }

        const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = ['auto-mate', section, model.brandSlug, model.modelSlug, modification.id, presetId]
            .filter(Boolean).join('-') + '.json';
        document.body.appendChild(link);
        try {
            link.click();
        } finally {
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
    }

    return <div className="space-y-3 rounded-xl border border-[var(--border)] p-3">
        <fieldset disabled={disabled} className="space-y-3">
            <legend className="px-1 font-semibold">Шаблон JSON</legend>
            <select aria-label="Готовый шаблон JSON" value={presetId}
                className={actionClass + ' min-w-0 max-w-full bg-[var(--bg)]'}
                onChange={event => {
                    const id = event.currentTarget.value;
                    setPresetId(id);
                    setInstallation(presets.find(candidate => candidate.id === id)?.installation ?? {});
                }}>
                <option value="" disabled={!branch}>{branch ? 'По выбранному разделу' : 'Выберите готовый шаблон'}</option>
                {presets.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            {section === 'parts' && <PartInstallationFields partName="" value={installation}
                onChange={patch => setInstallation(previous => ({ ...previous, ...patch }))} />}
        </fieldset>
        <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!canExport} onClick={() => exportTemplate('insert')} className={actionClass}>Вставить пример</button>
            <button type="button" disabled={!canExport} onClick={() => exportTemplate('download')} className={actionClass}>Скачать JSON</button>
        </div>
    </div>;
}
