import { toast } from 'sonner';
import { consumeBrowserQuota } from '@/features/garage/lib/browserQuota';
import { getGarageAccountId } from '@/features/garage/lib/accountGarage';

const windowMs = 10 * 60 * 1000;
const ticketLimit = 10;
export const moderationLimitMessage = 'Лимит новых заявок на модерацию. Попробуйте через несколько минут.';

export class ModerationLimitError extends Error {
    constructor() { super(moderationLimitMessage); }
}

export function ensureModerationQuota(kind: 'car' | 'part') {
    const owner = getGarageAccountId() ?? 'guest';
    if (!consumeBrowserQuota(`moderation:${kind}:${owner}`, ticketLimit, windowMs)) throw new ModerationLimitError();
}

export function showModerationLimit() {
    toast.warning(moderationLimitMessage, { id: 'moderation-limit' });
}
