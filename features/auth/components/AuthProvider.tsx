'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { createAuthClient } from 'better-auth/react';
import { toast } from 'sonner';
import { minPasswordLength } from '../lib/passwordPolicy';

const authClient = createAuthClient();

type AuthUser = { id: string; name: string; email: string };
type AuthResult = { user: AuthUser; error?: undefined } | { user?: undefined; error: string };

const authErrors: Record<string, string> = {
    AUTH_UNAVAILABLE: 'Сервис входа пока недоступен. Можно продолжить как гость.',
    INVALID_EMAIL: 'Проверьте адрес электронной почты.',
    INVALID_EMAIL_OR_PASSWORD: 'Неверный email или пароль.',
    PASSWORD_TOO_SHORT: `Пароль должен содержать минимум ${minPasswordLength} символов.`,
    PASSWORD_TOO_LONG: 'Пароль слишком длинный.',
    TOO_MANY_REQUESTS: 'Слишком много попыток. Попробуйте чуть позже.',
    USER_ALREADY_EXISTS: 'Аккаунт с таким email уже есть. Войдите в него.',
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Аккаунт с таким email уже есть. Войдите в него.',
};

type AuthContextValue = {
    user: AuthUser | null;
    loading: boolean;
    signIn: (email: string, password: string) => Promise<AuthResult>;
    signUp: (email: string, password: string, name?: string) => Promise<AuthResult>;
    signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function signIn(email: string, password: string): Promise<AuthResult> {
    const { data, error } = await authClient.signIn.email({ email: email.trim().toLowerCase(), password });
    if (error) return { error: authErrors[error.code ?? ''] ?? 'Не удалось войти. Попробуйте ещё раз.' };
    return { user: data.user };
}

async function signUp(email: string, password: string, name?: string): Promise<AuthResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const { data, error } = await authClient.signUp.email({
        email: normalizedEmail,
        password,
        name: name?.trim() || normalizedEmail.split('@')[0],
    });
    if (error) return { error: authErrors[error.code ?? ''] ?? 'Не удалось создать аккаунт. Попробуйте ещё раз.' };
    return { user: data.user };
}

async function signOut() {
    try {
        const { error } = await authClient.signOut();
        if (!error) return;
    } catch {
        // Keep the current session when the server cannot confirm sign-out.
    }
    toast.error('Не удалось выйти из аккаунта. Попробуйте ещё раз.');
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const { data, isPending } = authClient.useSession();
    return <AuthContext.Provider value={{ user: data?.user ?? null, loading: isPending, signIn, signUp, signOut }}>
        {children}
    </AuthContext.Provider>;
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
    return ctx;
}
