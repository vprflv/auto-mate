'use client';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import styles from './CatalogSelect.module.css';

type Props = {
    id: string;
    placeholder: string;
    options: { value: string; label: string; disabled?: boolean }[];
    value: string;
    onChange: (value: string) => void;
    nativeClassName: string;
    styled?: boolean;
    disabled?: boolean;
    required?: boolean;
    clearLabel?: string;
};

const optionPrefix = 'option:';

export function CatalogSelect({
    id, placeholder, options, value, onChange, nativeClassName,
    styled = false, disabled, required, clearLabel = 'Сбросить выбор',
}: Props) {
    if (!styled) {
        return (
            <select id={id} className={nativeClassName} value={value} disabled={disabled} required={required}
                onChange={event => onChange(event.target.value)}>
                <option value="">{placeholder}</option>
                {options.map(option => (
                    <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>
                ))}
            </select>
        );
    }

    return (
        <Select
            value={value ? optionPrefix + value : ''}
            onValueChange={next => onChange(next === 'clear' ? '' : next.slice(optionPrefix.length))}
            disabled={disabled}
            required={required}
        >
            <SelectTrigger id={id} className={styles.trigger}>
                <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent position="popper" align="start" sideOffset={4} className={styles.menu}>
                {value && <SelectItem value="clear" className={styles.option}>{clearLabel}</SelectItem>}
                {options.map(option => (
                    <SelectItem key={option.value} value={optionPrefix + option.value} disabled={option.disabled} className={styles.option}>
                        {option.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}
