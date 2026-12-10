import type { CarCatalogPreference } from '@/types';
import type { InboxItem } from './system-store/types';
import type { AccountCarReviewField, AccountCarReviewFields } from './accountCarReviewFields';

export type AccountCarReview = {
    id: string;
    version: string;
    title: string;
    year: number;
    owner: string;
    fields: AccountCarReviewFields;
    changes: { field: AccountCarReviewField | 'catalogModification'; before: string; after: string }[] | null;
    openCatalog?: { label: string; differences: string[] };
    options: {
        preference: CarCatalogPreference;
        label: string;
        conflicts: string[];
        yearConflicts: string[];
    }[];
    proposedModificationId?: string;
    ticket: InboxItem;
};

export type AccountCarReviewPage = { items: AccountCarReview[]; total: number; pageSize: number };

export type AccountCarReviewDecision = { version: string } & (
    { action: 'close' | 'reject' } |
    { action: 'edit-car'; fields: AccountCarReviewFields } |
    { action: 'save-catalog'; brandName: string; modelName: string; years: string;
        existingModificationId?: string; approveYearMismatch?: boolean;
        modification?: { id: string; name: string; attributes: Record<string, string | undefined> } } |
    { action: 'approve'; preference: CarCatalogPreference; approveYearMismatch: boolean }
);
