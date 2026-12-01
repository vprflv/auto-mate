'use client';

import { FormEvent, useState } from 'react';
import { useAuth } from '@/features/auth/components/AuthProvider';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { guestModeDescription } from '../lib/guestModeCopy';
import { minPasswordLength } from '../lib/passwordPolicy';
import { Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { captureGuestGarage, requestGuestGarageTransfer } from '@/features/garage/lib/guestGarageTransfer';
import { brand } from '@/features/lib/brand';
import { systemStore } from '@/features/admin/lib/systemStore';

export default function HomeAuthForm({ initialMode = 'login' }: { initialMode?: 'login' | 'register' }) {
    const router = useRouter();
    const { signIn, signUp, user, loading } = useAuth();

    const [isLogin, setIsLogin] = useState(initialMode === 'login');
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const onSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (submitting || loading) return;
        setError(null);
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
            router.push('/garage');
        } catch {
            setError('Сервис входа пока недоступен. Можно продолжить как гость.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <section className="min-h-screen flex items-center justify-center px-6">
            <div className="max-w-md w-full">
                <div className="text-center mb-10">
                    <h1 className="text-5xl font-bold mb-3 drop-shadow-[0_0_15px_rgba(57,255,20,0.3)]">
                        {brand.name}
                    </h1>
                    <p className="text-[#A3A3A3] text-lg mb-4">
                        Персональный помощник по твоему автомобилю
                    </p>
                </div>

                <div className="flex bg-[#161616]/70 backdrop-blur-md rounded-2xl p-1 mb-8 border border-[#2A2A2A]">
                    <button
                        type="button"
                        onClick={() => {
                            setIsLogin(true);
                            setError(null);
                        }}
                        className={`flex-1 py-3 rounded-xl font-medium transition ${
                            isLogin
                                ? 'bg-[#39FF14] text-black'
                                : 'text-[#A3A3A3] hover:text-[#F5F5F5]'
                        }`}
                    >
                        Вход
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setIsLogin(false);
                            setError(null);
                        }}
                        className={`flex-1 py-3 rounded-xl font-medium transition ${
                            !isLogin
                                ? 'bg-[#39FF14] text-black'
                                : 'text-[#A3A3A3] hover:text-[#F5F5F5]'
                        }`}
                    >
                        Регистрация
                    </button>
                </div>

                <form className="space-y-5" onSubmit={onSubmit}>
                    {!isLogin && (
                        <div>
                            <label htmlFor="auth-name" className="block text-sm text-[#A3A3A3] mb-2">Имя</label>
                            <input
                                id="auth-name"
                                type="text"
                                autoComplete="name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Как тебя зовут"
                                className="w-full bg-[#161616]/70 backdrop-blur-md border border-[#2A2A2A] rounded-2xl px-5 py-4 text-[#F5F5F5] placeholder:text-[#666666] focus:outline-none focus:border-[#39FF14] transition"
                            />
                        </div>
                    )}

                    <div>
                        <label htmlFor="auth-email" className="block text-sm text-[#A3A3A3] mb-2">Email</label>
                        <input
                            id="auth-email"
                            type="email"
                            autoComplete="username"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="hannah.h@example.com"
                            className="w-full bg-[#161616]/70 backdrop-blur-md border border-[#2A2A2A] rounded-2xl px-5 py-4 text-[#F5F5F5] placeholder:text-[#666666] focus:outline-none focus:border-[#39FF14] transition"
                        />
                    </div>

                    <div>
                        <label htmlFor="auth-password" className="block text-sm text-[#A3A3A3] mb-2">Пароль</label>
                        <div className="relative">
                            <input
                                id="auth-password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete={isLogin ? 'current-password' : 'new-password'}
                                required
                                minLength={isLogin ? undefined : minPasswordLength}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="••••••••"
                                className="w-full bg-[#161616]/70 backdrop-blur-md border border-[#2A2A2A] rounded-2xl px-5 py-4 pr-12 text-[#F5F5F5] placeholder:text-[#666666] focus:outline-none focus:border-[#39FF14] transition"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                                className="absolute right-4 top-1/2 -translate-y-1/2 text-[#666666] hover:text-[#39FF14] transition"
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
                    {!isLogin && <p className="text-sm text-[#A3A3A3]">При регистрации машины и записи ТО из гостевого гаража автоматически переносятся в аккаунт. Фотографии остаются в этом браузере.</p>}

                    <button
                        type="submit"
                        disabled={submitting || loading}
                        className="w-full bg-[#39FF14] text-black font-medium py-4 rounded-2xl hover:bg-[#57FF3A] transition disabled:opacity-60 shadow-[0_0_20px_rgba(57,255,20,0.3)]"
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

                <p className="text-center text-[#A3A3A3] text-sm mt-6">
                    {isLogin ? 'Нет аккаунта? ' : 'Уже есть аккаунт? '}
                    <button
                        type="button"
                        onClick={() => {
                            setIsLogin(!isLogin);
                            setError(null);
                        }}
                        className="text-[#39FF14] underline hover:text-[#57FF3A] transition"
                    >
                        {isLogin ? 'Зарегистрироваться' : 'Войти'}
                    </button>
                </p>

                {!loading && !user && <aside aria-label="Вход без регистрации" className="mt-5 space-y-2 rounded-2xl border border-[#2A2A2A] bg-[#161616]/70 px-4 py-3 text-sm">
                    <p className="text-[#A3A3A3]">{guestModeDescription}</p>
                    <Link href="/garage" className="inline-block font-medium text-[#F5F5F5] underline hover:text-[#39FF14]">
                        Продолжить как гость →
                    </Link>
                </aside>}
            </div>
        </section>
    );
}