import Link from 'next/link';
import { formatAdminAccountDate, type AdminAccountCar } from '@/features/admin/lib/adminAccountClient';

export function AdminAccountCarList({ cars }: { cars: AdminAccountCar[] }) {
    if (!cars.length) return <p className="py-2 text-sm text-[var(--text-muted)]">В гараже пока нет автомобилей.</p>;
    return (
        <ul className="divide-y divide-[var(--border)]">
            {cars.map(car => <li key={car.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm">
                <div className="min-w-0">
                    <Link href={'/wrkspacr/cars/' + encodeURIComponent(car.id)} className="break-words font-medium text-[var(--link)] hover:underline">
                        {car.make} {car.model}, {car.year} г.{car.nickname && <> · {car.nickname}</>}
                    </Link>
                    <p className="break-words text-[var(--text-muted)]">{car.catalogLabel}</p>
                </div>
                <span className="text-[var(--text-muted)]">Добавлен <time dateTime={car.addedAt}>{formatAdminAccountDate(car.addedAt)}</time></span>
            </li>)}
        </ul>
    );
}
