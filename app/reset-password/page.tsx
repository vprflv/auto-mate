import type { Metadata } from 'next';
import { PasswordRecoveryForm } from '@/features/auth/components/PasswordRecoveryForm';

export const metadata: Metadata = {
    title: 'Новый пароль',
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
};

export default async function ResetPasswordPage({ searchParams }: {
    searchParams: Promise<{ token?: string | string[]; error?: string | string[] }>;
}) {
    const { token, error } = await searchParams;
    return <PasswordRecoveryForm mode="reset" token={!error && typeof token === 'string' && token ? token : undefined} />;
}
