import Link from 'next/link';
import { toast } from 'sonner';
import { accountGarageLimitMessage, guestCarLimit, guestGarageLimitMessage } from '@/features/garage/lib/garageLimits';

const noticeId = 'garage-capacity';

export function showGarageCapacityNotice(limit: number) {
    const guest = limit === guestCarLimit;

    toast.warning('Гараж заполнен', {
        id: noticeId,
        description: guest ? guestGarageLimitMessage : accountGarageLimitMessage,
        action: guest ? (
            <Link href="/login?mode=register" className="font-semibold underline" onClick={() => toast.dismiss(noticeId)}>
                Зарегистрироваться
            </Link>
        ) : undefined,
    });
}
