import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';

const runtime = globalThis as typeof globalThis & { autoMatePrisma?: PrismaClient };
let client: PrismaClient | undefined;

export function getDatabase(connectionString: string) {
    client ??= runtime.autoMatePrisma ?? new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
    if (process.env.NODE_ENV === 'development') runtime.autoMatePrisma = client;
    return client;
}
