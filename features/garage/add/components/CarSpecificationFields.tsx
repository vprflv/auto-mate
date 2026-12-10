'use client';

import * as React from 'react';

import type { ManualCarForm } from '@/types';
import { useCarSpecificationOptions } from '../hooks/useCarSpecificationOptions';
import { CatalogChoiceField } from './CatalogChoiceField';
import { CatalogAutocompleteField } from './CatalogAutocompleteField';
import { formatTransmission } from '../lib/config/robotTransmission';

interface Props {
    form: ManualCarForm;
    styledSelects?: boolean;
    selectsDisabled?: boolean;
    onChange: (
        field: keyof ManualCarForm,
        value: string
    ) => void;
}

type ChoiceField =
    | 'bodyClass'
    | 'fuel'
    | 'transmission'
    | 'driveType';

const choiceFields: {
    key: ChoiceField;
    label: string;
}[] = [
    { key: 'bodyClass', label: 'Тип кузова' },
    { key: 'fuel', label: 'Тип топлива' },
    { key: 'transmission', label: 'КПП' },
    { key: 'driveType', label: 'Привод' },
];

export function CarSpecificationFields({
                                           form,
                                           onChange,
                                           styledSelects,
                                           selectsDisabled,
                                       }: Props) {
    const options = useCarSpecificationOptions(form);

    const [customFields, setCustomFields] = React.useState<
        Partial<Record<ChoiceField, boolean>>
    >({});

    function setCustomMode(
        field: ChoiceField,
        enabled: boolean
    ) {
        setCustomFields(previous => ({
            ...previous,
            [field]: enabled,
        }));
    }

    const inputClassName =
        'w-full rounded-xl border border-[var(--border)] ' +
        'bg-[var(--card)] px-4 py-3 text-[var(--text)] ' +
        'outline-none transition-colors focus:border-[var(--link)]';

    return (
        <section className="space-y-4">
            <div>
                <h2 className="text-sm font-bold text-[var(--text)]">
                    Характеристики автомобиля
                </h2>

                <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Выберите вариант из списка или укажите свой.
                </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
                {choiceFields.map(field => {
                    const value = form[field.key];
                    const optionValue = field.key === 'transmission'
                        ? formatTransmission(value)
                        : value;
                    const values = options[field.key];

                    const isKnownValue = values.includes(optionValue);

                    const isCustom =
                        Boolean(customFields[field.key]) ||
                        Boolean(value && !isKnownValue);

                    return (
                        <CatalogChoiceField
                            key={field.key}
                            styledSelect={styledSelects}
                            disabled={selectsDisabled}
                            label={field.label}
                            options={values.map(option => ({
                                value: option,
                                label: option,
                            }))}
                            selectedValue={
                                isKnownValue ? optionValue : ''
                            }
                            customValue={value}
                            isCustom={isCustom}
                            placeholder="Выберите вариант"
                            customOptionLabel="Добавить свой"
                            customPlaceholder="Введите свой вариант"
                            onSelect={selected => {
                                setCustomMode(field.key, false);
                                onChange(field.key, selected);
                            }}
                            onCustomMode={() => {
                                setCustomMode(field.key, true);
                            }}
                            onCustomChange={text => {
                                onChange(field.key, text);
                            }}
                        />
                    );
                })}

                <label className="block space-y-2">
                    <span className="block text-sm font-medium text-[var(--text)]">
                        Объём двигателя, л
                    </span>

                    <input
                        type="text"
                        inputMode="decimal"
                        value={form.displacementL}
                        onChange={event => onChange('displacementL', event.target.value)}
                        placeholder="Например, 1,6"
                        className={inputClassName}
                    />
                </label>

                <CatalogAutocompleteField
                    label="Комплектация"
                    value={form.trim ?? ''}
                    options={options.trim.map(value => ({ value, label: value }))}
                    onChange={value => onChange('trim', value)}
                    onSelect={value => onChange('trim', value)}
                    placeholder="Например, Comfort"
                    showOnEmpty
                />
            </div>
        </section>
    );
}
