'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import { requestPasswordReset, resetPassword } from '@/features/auth/hooks/useAuth';
import { getNewPasswordError, minPasswordLength, requiredPasswordSymbolMessage } from '../lib/passwordPolicy';

type Props = { mode: 'request' } | { mode: 'reset'; token?: string };

export function PasswordRecoveryForm(props: Props) {
    const [value, setValue] = useState('');
    const [error, setError] = useState<string>();
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const requesting = props.mode === 'request';
    const invalidLink = props.mode === 'reset' && !props.token;
    const heading = requesting ? 'Восстановление пароля' : 'Новый пароль';

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        setError(undefined);
        if (props.mode === 'reset') {
            if (!props.token) return;
            const issue = getNewPasswordError(value);
            if (issue) {
                setError(issue);
                return;
            }
        }
        setBusy(true);
        try {
            const failure = props.mode === 'request'
                ? await requestPasswordReset(value)
                : await resetPassword(props.token ?? '', value);
            if (failure) setError(failure);
            else {
                setValue('');
                setDone(true);
            }
        } catch {
            setError('Сервис восстановления пока недоступен. Попробуйте позже.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <main className="mx-auto max-w-md px-5 py-12">
            <section className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6">
                <h1 className="text-2xl font-semibold">{heading}</h1>
                {invalidLink ? (
                    <p role="alert" className="text-sm text-[var(--text-muted)]">Ссылка недействительна или устарела.</p>
                ) : done ? (
                    <p role="status" className="text-sm text-[var(--text-muted)]">
                        {requesting ? 'Если аккаунт с таким email существует, на него придёт письмо со ссылкой для сброса пароля.'
                            : 'Пароль изменён. Теперь можно войти с новым паролем.'}
                    </p>
                ) : (
                    <form className="space-y-4" onSubmit={submit}>
                        <div className="space-y-1.5">
                            <label htmlFor="recovery-input" className="block text-sm font-medium">{requesting ? 'Email' : 'Новый пароль'}</label>
                            <div className="relative">
                                <input id="recovery-input" required value={value}
                                    onChange={event => { setValue(event.target.value); setError(undefined); }}
                                    type={requesting ? 'email' : showPassword ? 'text' : 'password'}
                                    autoComplete={requesting ? 'email' : 'new-password'}
                                    aria-describedby={requesting ? undefined : 'recovery-password-hint'}
                                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 pr-12"
                                />
                                {!requesting && <button type="button" onClick={() => setShowPassword(previous => !previous)}
                                    aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                                    className="absolute inset-y-0 right-0 px-4 text-[var(--text-muted)]">
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>}
                            </div>
                            {!requesting && <p id="recovery-password-hint" className="text-xs text-[var(--text-muted)]">
                                Минимум {minPasswordLength} символов. {requiredPasswordSymbolMessage}
                            </p>}
                        </div>
                        {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
                        <button type="submit" disabled={busy}
                            className="w-full rounded-xl bg-[var(--btn-primary)] px-4 py-3 font-semibold text-[var(--btn-primary-text)] disabled:opacity-60">
                            {busy ? 'Подождите…' : requesting ? 'Отправить ссылку' : 'Сохранить пароль'}
                        </button>
                    </form>
                )}
                <div className="flex flex-wrap gap-4 text-sm">
                    <Link href="/login" className="text-[var(--link)] hover:underline">Вернуться ко входу</Link>
                    {!requesting && !done && <Link href="/forgot-password" className="text-[var(--link)] hover:underline">Запросить новую ссылку</Link>}
                </div>
            </section>
        </main>
    );
}
