import type { Car, ServiceRecord } from '@/types';

export type GarageSnapshot = { cars: Car[]; records: ServiceRecord[] };
export type AccountGarageSnapshot = GarageSnapshot & { accountId: string; revision: number };
