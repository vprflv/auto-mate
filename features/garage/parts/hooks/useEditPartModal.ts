'use client';

import { useRef, useState } from 'react';
import { CarPartItem } from '@/types';
import { cleanPartAssembly } from '../utils/personalPartAssemblies';
import { formatPartNameWithInstallation, stripPartInstallationFromName, suggestServicePartName } from '@/features/garage/add/lib/suggestServicePartName';

type Props = {
    item: CarPartItem;
    onSave: (item: CarPartItem) => void;
    onClose: () => void;
};


function getAutomaticPartName(item: CarPartItem): string {
    const baseName = suggestServicePartName({
        itemType: 'part',
        partCategory: item.category,
        subcategory: item.subcategory || 'other',
        fluidCategory: 'engineOil',
    });

    return formatPartNameWithInstallation(baseName, item);
}

function createInitialForm(item: CarPartItem): CarPartItem {
    const cloned = structuredClone(item);
    const initialForm: CarPartItem = {
        ...cloned,
        category: cloned.category || 'maintenance',
        subcategory: cloned.subcategory || 'other',
    };

    return {
        ...initialForm,
        name: initialForm.name.trim()
            ? initialForm.name
            : getAutomaticPartName(initialForm),
    };
}

export function useEditPartModal({
                                     item,
                                     onSave,
                                     onClose,
                                 }: Props) {
    const [form, setForm] = useState<CarPartItem>(() => createInitialForm(item));
    const nameEditedManually = useRef(false);

    const set = (patch: Partial<CarPartItem>) => {
        if ('name' in patch) {
            nameEditedManually.current = true;
        }

        const canUpdateName = !nameEditedManually.current;
        const classificationChanged =
            'sectionId' in patch ||
            'axle' in patch ||
            'side' in patch;

        setForm(previous => {
            if (!previous) return previous;

            const updated = { ...previous, ...patch };
            if ('axle' in patch || 'side' in patch) {
                return {
                    ...updated,
                    name: formatPartNameWithInstallation(previous.name || getAutomaticPartName(updated), updated),
                };
            }

            if (!canUpdateName || !classificationChanged) {
                return updated;
            }

            const previousSuggestion =
                getAutomaticPartName(previous);

            if (
                previous.name.trim() &&
                stripPartInstallationFromName(previous.name) !== stripPartInstallationFromName(previousSuggestion)
            ) {
                return updated;
            }

            return {
                ...updated,
                name: getAutomaticPartName(updated),
            };
        });
    };

    const handleSave = () => {
        if (!form) return;

        if (!form.name.trim()) return;

        onSave({
            ...form,
            name: form.name.trim(),
            brand: form.brand?.trim() || undefined,
            oemNumber: form.oemNumber?.trim() || undefined,
            analogNumber: form.analogNumber?.trim() || undefined,
            assembly: cleanPartAssembly(form.assembly) || undefined,
            notes: form.notes?.trim() || undefined,
            quantity:
                form.quantity && form.quantity > 0
                    ? form.quantity
                    : 1,
            subcategory: 'other',
        });

        onClose();
    };

    const handlePhotoChange = (file: File) => {
        const reader = new FileReader();

        reader.onload = () => {
            set({
                photo: reader.result as string,
            });
        };

        reader.readAsDataURL(file);
    };

    const removePhoto = () => {
        set({ photo: undefined });
    };

    return {
        form,
        set,
        handleSave,
        handlePhotoChange,
        removePhoto,
    };
}
