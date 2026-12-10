import type { Metadata } from 'next';
import { PasswordRecoveryForm } from '@/features/auth/components/PasswordRecoveryForm';

export const metadata: Metadata = {
    title: 'Восстановление пароля',
    robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
    return <PasswordRecoveryForm mode="request" />;
}
