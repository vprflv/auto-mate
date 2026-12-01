import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import { getAuth } from '@/features/auth/lib/authServer';
import { getDatabase } from '@/features/auth/lib/database';
import { accountLookupLimit, guestLookupLimit, lookupWindowMs } from './lookupPolicy';

const sharedGuestLimit = 120;
type Bucket = { count: number; expiresAt: number };
const runtime = globalThis as typeof globalThis & { autoMateVinQuota?: Map<string, Bucket> };
const fallback = runtime.autoMateVinQuota ??= new Map();
let nextCleanup = 0;

function allowInProcess(key: string, limit: number, now: number, reset: number) {
    if (fallback.size >= 1000) {
        for (const [id, bucket] of fallback) if (bucket.expiresAt <= now) fallback.delete(id);
        if (fallback.size >= 1000 && !fallback.has(key)) return false;
    }
    const old = fallback.get(key);
    const count = old && old.expiresAt > now ? old.count : 0;
    if (count >= limit) return false;
    fallback.set(key, { count: count + 1, expiresAt: reset });
    return true;
}

export async function consumeVinQuota(request: Request) {
    const now = Date.now();
    const reset = (Math.floor(now / lookupWindowMs) + 1) * lookupWindowMs;
    const retryAfter = Math.max(1, Math.ceil((reset - now) / 1000));
    const connectionString = process.env.DATABASE_URL;
    const configuredHeader = process.env.AUTO_MATE_CLIENT_IP_HEADER;
    const ip = configuredHeader ? request.headers.get(configuredHeader)?.trim() ?? '' : '';
    const hasClientIp = Boolean(isIP(ip));
    let key = hasClientIp ? `guest:${createHash('sha256').update(ip).digest('hex')}` : 'guest:shared';
    let limit = hasClientIp ? guestLookupLimit : sharedGuestLimit;

    if (connectionString) {
        try {
            if (request.headers.get('cookie')?.includes('session_token=')) {
                const auth = getAuth();
                const session = await auth?.api.getSession({ headers: request.headers });
                if (session) { key = `account:${session.user.id}`; limit = accountLookupLimit; }
            }
            const db = getDatabase(connectionString);
            if (now >= nextCleanup) {
                nextCleanup = now + lookupWindowMs;
                await db.$executeRaw`DELETE FROM "vin_lookup_quotas" WHERE "expiresAt" <= ${new Date(now)}`.catch(() => {});
            }
            const updated = await db.$queryRaw<{ key: string }[]>`
                INSERT INTO "vin_lookup_quotas" ("key", "count", "expiresAt")
                VALUES (${key}, 1, ${new Date(reset)})
                ON CONFLICT ("key") DO UPDATE
                SET "count" = CASE WHEN "vin_lookup_quotas"."expiresAt" <= ${new Date(now)}
                    THEN 1 ELSE "vin_lookup_quotas"."count" + 1 END,
                    "expiresAt" = EXCLUDED."expiresAt"
                WHERE "vin_lookup_quotas"."expiresAt" <= ${new Date(now)} OR "vin_lookup_quotas"."count" < ${limit}
                RETURNING "key"
            `;
            return updated.length ? null : retryAfter;
        } catch {
            // Local development can still decode VIN while PostgreSQL is offline.
        }
    }
    return allowInProcess(key, limit, now, reset) ? null : retryAfter;
}
