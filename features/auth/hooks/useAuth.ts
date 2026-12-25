'use client';

import { createAuthClient } from 'better-auth/react';
import { inferAdditionalFields } from 'better-auth/client/plugins';
import { toast } from 'sonner';
import type { getAuth } from '../lib/authServer';
import { minPasswordLength, predictablePasswordMessage, requiredPasswordSymbolMessage } from '../lib/passwordPolicy';

const authClient = createAuthClient({
    plugins: [inferAdditionalFields<NonNullable<ReturnType<typeof getAuth>>>()],
});

type AuthUser = { id: string; name: string; email: string; accountNumber?: number | null };
type AuthResult = { user: AuthUser; error?: undefined } | { user?: undefined; error: string };

const authErrors: Record<string, string> = {
    ACCOUNT_BLOCKED: 'Аккаунт заблокирован. Обратитесь к администратору.',
    AUTH_UNAVAILABLE: 'Сервис входа пока недоступен. Можно продолжить как гость.',
    INVALID_TOKEN: 'Ссылка недействительна или устарела. Запросите новую.',
    RESET_PASSWORD_DISABLED: 'Восстановление пароля пока недоступно.',
    INVALID_EMAIL: 'Проверьте адрес электронной почты.',
    INVALID_EMAIL_OR_PASSWORD: 'Неверный email или пароль.',
    PASSWORD_TOO_SHORT: `Пароль должен содержать минимум ${minPasswordLength} символов.`,
    PASSWORD_TOO_LONG: 'Пароль слишком длинный.',
    PASSWORD_TOO_PREDICTABLE: predictablePasswordMessage,
    PASSWORD_SYMBOL_REQUIRED: requiredPasswordSymbolMessage,
    TOO_MANY_REQUESTS: 'Слишком много попыток. Попробуйте чуть позже.',
    USER_ALREADY_EXISTS: 'Аккаунт с таким email уже есть. Войдите в него.',
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Аккаунт с таким email уже есть. Войдите в него.',
};

type AuthState = {
    user: AuthUser | null;
    loading: boolean;
    signIn: (email: string, password: string) => Promise<AuthResult>;
    signUp: (email: string, password: string, name?: string) => Promise<AuthResult>;
    signOut: () => Promise<boolean>;
};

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

export async function requestPasswordReset(email: string): Promise<string | undefined> {
    const { error } = await authClient.requestPasswordReset({ email: email.trim().toLowerCase(), redirectTo: '/reset-password' });
    if (error) return authErrors[error.code ?? ''] ?? 'Не удалось отправить запрос. Попробуйте позже.';
}

export async function resetPassword(token: string, newPassword: string): Promise<string | undefined> {
    const { error } = await authClient.resetPassword({ token, newPassword });
    if (error) return authErrors[error.code ?? ''] ?? 'Не удалось изменить пароль. Попробуйте ещё раз.';
    authClient.$store.notify('$sessionSignal');
}

export async function signOut(): Promise<boolean> {
    try {
        const { error } = await authClient.signOut();
        if (!error) return true;
    } catch {
        // Keep the current session when the server cannot confirm sign-out.
    }
    toast.error('Не удалось выйти из аккаунта. Попробуйте ещё раз.');
    return false;
}

export function useAuth(): AuthState {
    const { data, isPending } = authClient.useSession();
    return { user: data?.user ?? null, loading: isPending, signIn, signUp, signOut };
}
