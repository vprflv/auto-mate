'use client';

import { FormEvent, useState } from 'react';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { guestModeDescription } from '../lib/guestModeCopy';
import { assessPassword, getNewPasswordError, minPasswordLength, requiredPasswordSymbolMessage } from '../lib/passwordPolicy';
import { Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { captureGuestGarage, requestGuestGarageTransfer } from '@/features/garage/lib/guestGarageTransfer';
import { brand } from '@/features/lib/brand';
import { systemStore } from '@/features/admin/lib/systemStore';
import styles from './HomeAuthForm.module.css';

const passwordLevels = ['', 'Низкая', 'Средняя', 'Высокая'];
const passwordBarColors = ['', 'bg-red-400', 'bg-amber-400', 'bg-[#39FF14] [html[data-theme=light]_&]:bg-[var(--accent)]'];

export default function HomeAuthForm({ initialMode = 'login', destination = '/garage' }: {
    initialMode?: 'login' | 'register';
    destination?: '/garage' | '/wrkspacr';
}) {
    const router = useRouter();
    const { signIn, signUp, user, loading } = useAuth();

    const [isLogin, setIsLogin] = useState(initialMode === 'login');
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [passwordChecked, setPasswordChecked] = useState(false);
    const passwordError = isLogin ? undefined : getNewPasswordError(password);
    const strength = isLogin ? null : assessPassword(password, passwordError);
    const showPasswordError = Boolean(passwordError && (password || passwordChecked));

    const onSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (submitting || loading) return;
        setError(null);
        if (passwordError) {
            setPasswordChecked(true);
            return;
        }
        setSubmitting(true);

        try {
            let guest: ReturnType<typeof captureGuestGarage> | undefined;
            if (!isLogin && !user) {
                try {
                    guest = captureGuestGarage();
                } catch {
                    toast.warning('Гостевой гараж не удалось прочитать. Регистрация продолжится.');
                }
            }
            const result = isLogin ? await signIn(email, password) : await signUp(email, password, name);
            if (!result.user) {
                setError(result.error);
                return;
            }

            try {
                const { id, name, email } = result.user;
                systemStore.createUser(name, email, id);
            } catch {
                // A browser storage failure must not interrupt a successful server sign-in.
            }
            if (guest) {
                try {
                    requestGuestGarageTransfer(result.user.id, guest);
                } catch {
                    toast.warning('Перенос пока не удалось начать. Гостевой гараж остался в этом браузере.');
                }
            }
            router.push(destination);
        } catch {
            setError('Сервис входа пока недоступен. Можно продолжить как гость.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <section className={`${styles.layout} min-h-screen flex items-center justify-center px-6`}>
            <div className={`${styles.panel} max-w-md w-full`}>
                <div className={`${styles.heading} text-center mb-10`}>
                    <h1 className="text-5xl font-bold mb-3 drop-shadow-[0_0_15px_rgba(57,255,20,0.3)]">
                        {brand.name}
                    </h1>
                    <p className="text-[var(--text-muted)] text-lg mb-4">
                        Персональный помощник по твоему автомобилю
                    </p>
                </div>

                <div className={`${styles.modePicker} flex bg-[#161616]/70 backdrop-blur-md rounded-2xl p-1 mb-8 border border-[#2A2A2A]`}>
                    <button
                        type="button"
                        aria-pressed={isLogin}
                        onClick={() => {
                            setIsLogin(true);
                            setError(null);
                        }}
                        className={`${styles.modeButton} flex-1 py-3 rounded-xl font-medium transition ${
                            isLogin
                                ? 'bg-[#39FF14] text-black'
                                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                        }`}
                    >
                        Вход
                    </button>
                    <button
                        type="button"
                        aria-pressed={!isLogin}
                        onClick={() => {
                            setIsLogin(false);
                            setError(null);
                        }}
                        className={`${styles.modeButton} flex-1 py-3 rounded-xl font-medium transition ${
                            !isLogin
                                ? 'bg-[#39FF14] text-black'
                                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                        }`}
                    >
                        Регистрация
                    </button>
                </div>

                <form className="space-y-5" onSubmit={onSubmit}>
                    {!isLogin && (
                        <div>
                            <label htmlFor="auth-name" className="block text-sm text-[var(--text-muted)] mb-2">Имя</label>
                            <input
                                id="auth-name"
                                type="text"
                                autoComplete="name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Как тебя зовут"
                                className={`${styles.field} w-full bg-[#161616]/70 backdrop-blur-md border border-[#2A2A2A] rounded-2xl px-5 py-4 text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[#39FF14] transition`}
                            />
                        </div>
                    )}

                    <div>
                        <label htmlFor="auth-email" className="block text-sm text-[var(--text-muted)] mb-2">Email</label>
                        <input
                            id="auth-email"
                            type="email"
                            autoComplete="username"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="hannah.h@example.com"
                            className={`${styles.field} w-full bg-[#161616]/70 backdrop-blur-md border border-[#2A2A2A] rounded-2xl px-5 py-4 text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[#39FF14] transition`}
                        />
                    </div>

                    <div>
                        <label htmlFor="auth-password" className="block text-sm text-[var(--text-muted)] mb-2">Пароль</label>
                        <div className="relative">
                            <input
                                id="auth-password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete={isLogin ? 'current-password' : 'new-password'}
                                required
                                minLength={isLogin ? undefined : minPasswordLength}
                                aria-describedby={isLogin ? undefined : 'auth-password-feedback'}
                                aria-invalid={showPasswordError || undefined}
                                onInvalid={() => { if (!isLogin) setPasswordChecked(true); }}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="••••••••"
                                className={`${styles.field} ${styles.passwordField} w-full bg-[#161616]/70 backdrop-blur-md border border-[#2A2A2A] rounded-2xl px-5 py-4 pr-12 text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[#39FF14] transition`}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                                className={`${styles.passwordToggle} absolute right-4 top-1/2 -translate-y-1/2 text-[var(--text-dim)] hover:text-[var(--link)] transition`}
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                        {isLogin && <div className="mt-2 text-right">
                            <Link href="/forgot-password" className="text-sm text-[var(--link)] hover:underline">Забыли пароль?</Link>
                        </div>}
                        {strength && <div id="auth-password-feedback" className="mt-2 space-y-1.5 text-xs">
                            {strength.level > 0 && (
                                <>
                                    <div className="flex gap-1" aria-hidden="true">
                                        {[1, 2, 3].map(segment => (
                                            <span key={segment} className={
                                                'h-1 flex-1 rounded-full ' +
                                                (segment <= strength.level ? passwordBarColors[strength.level] : 'bg-[#2A2A2A] [html[data-theme=light]_&]:bg-[var(--border)]')
                                            } />
                                        ))}
                                    </div>
                                    <p className="text-[var(--text-muted)]" aria-live="polite">
                                        Сложность пароля · {passwordLevels[strength.level]}
                                    </p>
                                </>
                            )}
                            {showPasswordError ? <p className="text-[var(--danger)]">{passwordError}</p>
                                : strength.hints.length > 0 ? <p className="text-[var(--text-muted)]">{strength.hints.join('. ')}.</p>
                                    : strength.level === 0 && <p className="text-[var(--text-muted)]">Минимум {minPasswordLength} символов. {requiredPasswordSymbolMessage}</p>}
                        </div>}
                    </div>

                    {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
                    {!isLogin && <p className="text-sm text-[var(--text-muted)]">При регистрации машины и записи ТО из гостевого гаража автоматически переносятся в аккаунт. Фотографии остаются в этом браузере.</p>}

                    <button
                        type="submit"
                        disabled={submitting || loading}
                        className={`${styles.submit} w-full bg-[var(--btn-primary)] text-[var(--btn-primary-text)] font-medium py-4 rounded-2xl hover:bg-[var(--btn-primary-hover)] transition disabled:opacity-60 shadow-[0_0_20px_rgba(57,255,20,0.3)]`}
                    >
                        {submitting
                            ? isLogin
                                ? 'Входим...'
                                : 'Создаём...'
                            : isLogin
                                ? 'Войти'
                                : 'Создать аккаунт'}
                    </button>
                </form>

                <p className="text-center text-[var(--text-muted)] text-sm mt-6">
                    {isLogin ? 'Нет аккаунта? ' : 'Уже есть аккаунт? '}
                    <button
                        type="button"
                        onClick={() => {
                            setIsLogin(!isLogin);
                            setError(null);
                        }}
                        className="text-[var(--link)] underline hover:text-[var(--btn-primary-hover)] [html[data-theme=light]_&]:hover:text-[var(--accent-hover)] transition"
                    >
                        {isLogin ? 'Зарегистрироваться' : 'Войти'}
                    </button>
                </p>

                {!loading && !user && <aside aria-label="Вход без регистрации" className={`${styles.guest} mt-5 space-y-2 rounded-2xl border border-[#2A2A2A] bg-[#161616]/70 px-4 py-3 text-sm`}>
                    <p className="text-[var(--text-muted)]">{guestModeDescription}</p>
                    <Link href="/garage" className="inline-block font-medium text-[var(--text)] underline hover:text-[var(--link)]">
                        Продолжить как гость →
                    </Link>
                </aside>}
            </div>
        </section>
    );
}