import { betterAuth } from 'better-auth';
import { prismaAdapter } from '@better-auth/prisma-adapter';
import { getDatabase } from './database';
import { minPasswordLength } from './passwordPolicy';

function createAuth(databaseUrl: string, baseURL: string, secret: string) {
    const db = getDatabase(databaseUrl);

    return betterAuth({
        appName: 'Auto-Mate',
        baseURL,
        secret,
        database: prismaAdapter(db, { provider: 'postgresql', transaction: true }),
        emailAndPassword: { enabled: true, minPasswordLength },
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
