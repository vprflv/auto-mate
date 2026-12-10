'use client';

import { useId } from 'react';
import { ScanLine } from 'lucide-react';
import { getIdentifierCyrillicWarning, isValidVin, normalizeIdentifierLetters, normalizeVinInput, VIN_LENGTH } from '../lib/config/vin';
import { canEnterVehicleIdentifier, getFrameCode, normalizeVehicleIdentifierInput } from '../lib/catalogFrameRules';

interface Props {
    value: string;
    onChange: (value: string) => void;
    onBlur?: () => void;
    mode?: 'vin' | 'frame' | 'combined';
}

export function CarVinField({ value, onChange, onBlur, mode = 'vin' }: Props) {
    const id = useId();
    const combined = mode === 'combined';
    const frame = mode === 'frame';
    const identifiedAs = combined && !getIdentifierCyrillicWarning(value)
        ? isValidVin(value) ? 'VIN' : getFrameCode(value) ? 'номер кузова (Frame)' : undefined
        : undefined;
    const cyrillicWarning = getIdentifierCyrillicWarning(value);

    return (
        <section className="space-y-3 rounded-3xl border border-[var(--link)]/30 bg-[var(--bg-elevated)] p-6">
            <label
                htmlFor={id}
                className="flex items-center gap-2 text-lg font-semibold text-[var(--text)]"
            >
                <ScanLine className="h-5 w-5 text-[var(--link)]" />
                {combined ? 'VIN или номер кузова (Frame)' : frame ? 'Номер кузова (Frame)' : 'VIN автомобиля'}
            </label>

            <input
                id={id}
                type="text"
                value={value}
                onBlur={onBlur}
                aria-invalid={Boolean(cyrillicWarning)}
                aria-describedby={cyrillicWarning ? `${id}-warning` : `${id}-help`}
                autoComplete="off"
                spellCheck={false}
                placeholder={combined || frame ? 'Например, NZE141-1234567' : 'Введите VIN'}
                onChange={event => {
                    if (combined) {
                        const value = normalizeVehicleIdentifierInput(event.target.value);
                        if (canEnterVehicleIdentifier(value)) onChange(value);
                        return;
                    }

                    const value = frame ? normalizeIdentifierLetters(event.target.value) : normalizeVinInput(event.target.value);
                    if (frame || value.length <= VIN_LENGTH && /^[A-Z0-9\p{Script=Cyrillic}]*$/u.test(value)) onChange(value);
                }}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 font-mono text-lg tracking-widest text-[var(--text)] outline-none transition focus:border-[var(--link)]"
            />

            {cyrillicWarning && <p id={id + '-warning'} role="alert" className="text-sm text-[var(--danger)]">{cyrillicWarning}</p>}

            <p id={`${id}-help`} className="text-xs text-[var(--text-muted)]">
                {combined ? 'Введите VIN из 17 символов или полный номер кузова с дефисом. Поле можно оставить пустым.' : 'Поле можно оставить пустым.'}
            </p>
            {identifiedAs && <p role="status" className="text-sm font-medium text-[var(--link)]">Распознано: {identifiedAs}</p>}
        </section>
    );
}
