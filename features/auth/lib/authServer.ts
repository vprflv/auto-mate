import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { after } from 'next/server';
import { brand } from '@/features/lib/brand';
import { getPasswordResetSender, resetPasswordTokenLifetime } from './passwordResetMail';
import { prismaAdapter } from '@better-auth/prisma-adapter';
import { getDatabase } from './database';
import { getNewPasswordError, maxPasswordLength, minPasswordLength, requiredPasswordSymbolMessage } from './passwordPolicy';

function createAuth(databaseUrl: string, baseURL: string, secret: string) {
    const db = getDatabase(databaseUrl);
    const sendResetLink = getPasswordResetSender(baseURL);
    const isBlocked = async (id: string) => Boolean((await db.user.findUnique({
        where: { id }, select: { blockedAt: true },
    }))?.blockedAt);
    const blockedAccountError = () => APIError.from('FORBIDDEN', {
        code: 'ACCOUNT_BLOCKED', message: 'Аккаунт заблокирован.',
    });

    return betterAuth({
        appName: brand.name,
        baseURL,
        secret,
        database: prismaAdapter(db, { provider: 'postgresql', transaction: true }),
        user: {
            additionalFields: {
                accountNumber: { type: 'number', required: false, input: false },
            },
        },
        databaseHooks: {
            session: {
                create: {
                    async before(session) {
                        if (await isBlocked(session.userId)) throw blockedAccountError();
                    },
                    async after(session) {
                        // A block can commit while sign-in is creating its session.
                        if (await isBlocked(session.userId)) {
                            await db.session.deleteMany({ where: { id: session.id } });
                            throw blockedAccountError();
                        }
                    },
                },
            },
        },
        emailAndPassword: {
            enabled: true,
            minPasswordLength,
            maxPasswordLength,
            resetPasswordTokenExpiresIn: resetPasswordTokenLifetime,
            revokeSessionsOnPasswordReset: true,
            sendResetPassword: sendResetLink ? async ({ user, url }) => {
                after(async () => {
                    try {
                        await sendResetLink(user.email, url);
                    } catch {
                        console.error('Не удалось отправить письмо для сброса пароля.');
                    }
                });
            } : undefined,
        },
        hooks: {
            before: createAuthMiddleware(async context => {
                const password = context.path === '/sign-up/email' ? context.body?.password
                    : context.path === '/reset-password' ? context.body?.newPassword : undefined;
                if (typeof password !== 'string') return;
                const message = getNewPasswordError(password);
                if (!message) return;
                const length = password.length;
                const code = length < minPasswordLength ? 'PASSWORD_TOO_SHORT'
                    : length > maxPasswordLength ? 'PASSWORD_TOO_LONG'
                        : message === requiredPasswordSymbolMessage ? 'PASSWORD_SYMBOL_REQUIRED'
                            : 'PASSWORD_TOO_PREDICTABLE';
                throw new APIError('BAD_REQUEST', { code, message });
            }),
        },
    });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
    const databaseUrl = process.env.DATABASE_URL;
    const baseURL = process.env.BETTER_AUTH_URL;
    const secret = process.env.BETTER_AUTH_SECRET;
    if (!databaseUrl || !baseURL || !secret || secret.length < 32) return null;

    auth ??= createAuth(databaseUrl, baseURL, secret);
    return auth;
}
