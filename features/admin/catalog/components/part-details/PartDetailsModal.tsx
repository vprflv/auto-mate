'use client';

import * as React from 'react';
import { FLUID_CATALOG_CATEGORY } from '@/features/catalog/lib/catalogSections';
import { sameFluidProductVersion } from '@/features/admin/lib/system-store/fluidProductVersions';

import type {
    StoredPartItem,
    StoredCatalogNode
} from '@/features/admin/lib/system-store/types';
import {usePartDetails} from "@/features/admin/catalog/hooks/usePartDetails";
import {PartDetailsHeader} from "@/features/admin/catalog/components/part-details/PartDetailsHeader";
import {PartIdentity} from "@/features/admin/catalog/components/part-details/PartIdentity";
import { PartOriginalityEditor } from './PartOriginalityEditor';
import {OemCrossEditor} from "@/features/admin/catalog/components/OemCrossEditor";
import {PartRelations} from "@/features/admin/catalog/components/part-details/PartRelations";
import {PartStats} from "@/features/admin/catalog/components/part-details/PartStats";
import {PartCompatibility} from "@/features/admin/catalog/components/part-details/PartCompatibility";
import {DeleteCatalogPartButton} from "@/features/admin/catalog/components/part-details/DeleteCatalogPartButton";
import { CatalogPartBranchesForm } from './CatalogPartBranchesForm';
import {renameCatalogPart} from "@/features/admin/lib/system-store/actions/renameCatalogPart";
import {EditPartInstallationForm} from "@/features/admin/catalog/components/part-details/EditPartInstallationForm";



interface Props {
    isOpen: boolean;
    onClose: () => void;
    part: StoredPartItem | null;
    node: StoredCatalogNode | null;

}

export function PartDetailsModal({
                                     isOpen,
                                     onClose,
                                     part,
                                     node,
                                 }: Props) {
    const titleId = React.useId();

    const [isEditingInstallation, setIsEditingInstallation] = React.useState(false);
    const [nameDraft, setNameDraft] = React.useState<string | null>(null);
    const [renameError, setRenameError] = React.useState('');

    const closeDetails = () => {
        setIsEditingInstallation(false);
        onClose();
    };

    const details = usePartDetails({
        isOpen,
        part,
        node
    });

    if (!isOpen || !part || !node) return null;

    const versions = part.importedFluidVersions?.filter(version => !sameFluidProductVersion(part, version)) ?? [];

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm sm:p-6">
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[var(--border)]/40 bg-[var(--card)] shadow-2xl"
            >
                <PartDetailsHeader
                    part={part}
                    onClose={closeDetails}
                    titleId={titleId}
                />

                <div className="custom-scrollbar flex-1 space-y-6 overflow-y-auto p-6">
                    <PartIdentity part={part} />
                    {versions.length > 0 && (
                        <section aria-label="Версии из импорта" className="space-y-2 rounded-2xl border border-[var(--border)]/40 p-4 text-sm">
                            <h3 className="font-semibold">Версии из импорта</h3>
                            <ul className="space-y-3">
                                {versions.map(version => (
                                    <li key={JSON.stringify([version.name, version.fluidSpec, version.packageVolumeLiters])}>
                                        <p className="break-words font-medium">{version.name}</p>
                                        {version.fluidSpec && <p className="text-[var(--text-muted)]">Вязкость или допуск · {version.fluidSpec}</p>}
                                        {version.packageVolumeLiters !== undefined &&
                                            <p className="text-[var(--text-muted)]">Упаковка · {version.packageVolumeLiters} л</p>}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                    <PartOriginalityEditor key={part.id} nodeId={node.id} part={part} />

                    {nameDraft === null ? (
                        <button
                            type="button"
                            onClick={() => {
                                setNameDraft(part.name);
                                setRenameError('');
                            }}
                            className="text-sm font-semibold text-[var(--link)] hover:underline"
                        >
                            Изменить название
                        </button>
                    ) : (
                        <form
                            className="space-y-3"
                            onSubmit={event => {
                                event.preventDefault();

                                const name = nameDraft?.trim();
                                if (!node || !part || !name) return;

                                try {
                                    renameCatalogPart({
                                        nodeId: node.id,
                                        partId: part.id,
                                        name,
                                    });
                                    setNameDraft(null);
                                    setRenameError('');
                                } catch (error) {
                                    setRenameError(
                                        error instanceof Error
                                            ? error.message
                                            : 'Не удалось сохранить название.'
                                    );
                                }
                            }}
                        >
                            <label className="block space-y-1 text-sm">
                                <span>Название запчасти</span>
                                <input
                                    value={nameDraft}
                                    onChange={event => {
                                        setNameDraft(event.target.value);
                                        setRenameError('');
                                    }}
                                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2"
                                />
                            </label>

                            {renameError && (
                                <p role="alert" className="text-sm text-[var(--danger)]">
                                    {renameError}
                                </p>
                            )}

                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setNameDraft(null);
                                        setRenameError('');
                                    }}
                                    className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm"
                                >
                                    Отмена
                                </button>
                                <button
                                    type="submit"
                                    disabled={!nameDraft.trim()}
                                    className="rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-text)] disabled:opacity-50"
                                >
                                    Сохранить название
                                </button>
                            </div>
                        </form>
                    )}

                    <OemCrossEditor
                        key={details.editorKey}
                        part={part}
                        nodeId={node.id}
                    />

                    <PartRelations
                        targetNumbers={details.targetNumbers}
                        relatedParts={details.relatedParts}
                    />

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">


                        <PartStats key={part.id} part={part} nodeId={node.id} />

                        <PartCompatibility
                            key={JSON.stringify([
                                node.id,
                                part.id,
                                part.compatibleModifications ?? []
                            ])}
                            part={part}
                            node={node}
                        />
                    </div>
                    {node.category !== FLUID_CATALOG_CATEGORY && (isEditingInstallation ? (
                        <EditPartInstallationForm
                            key={`${node.id}:${part.id}`}
                            part={part}
                            node={node}
                            onClose={() => setIsEditingInstallation(false)}
                        />
                    ) : (
                        <button
                            type="button"
                            onClick={() => setIsEditingInstallation(true)}
                            className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--link)] hover:text-[var(--link)]"
                        >
                            Изменить расположение
                        </button>
                    ))}

                    <CatalogPartBranchesForm
                        key={`${node.id}:${part.id}`}
                        node={node}
                        part={part}
                        onSaved={sourceRemoved => { if (sourceRemoved) closeDetails(); }}
                    />

                    <DeleteCatalogPartButton
                        part={part}
                        node={node}
                        onDeleted={closeDetails}
                    />

                </div>
            </div>
        </div>
    );
}
