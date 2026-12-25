import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { getAdministratorAccess } from '@/features/admin/lib/adminAccountAccess';
import { publishedModificationHref } from '@/features/admin/catalog/lib/publishedModificationHref';
import { adminAccountCarSelect, getAdminAccountCarCatalog, getAdminCatalogModels, readAdminAccountCar } from '@/features/admin/lib/adminAccountCars';
import { formatAdminAccountDate } from '@/features/admin/lib/adminAccountClient';
import { catalogPreferenceFor, getCatalogChoiceDifferences } from '@/features/catalog/lib/catalogVehicleSelection';
import { formatFacelift } from '@/features/catalog/lib/facelift';
import { formatTransmission } from '@/features/garage/add/lib/config/robotTransmission';

export default async function AdminCarPage({ params }: { params: Promise<{ id: string }> }) {
    const access = await getAdministratorAccess(await headers());
    if (access.status === 401) redirect('/login?next=wrkspacr');
    if (access.status !== 200) notFound();

    const { id } = await params;
    const row = await access.db.car.findUnique({
        where: { id },
        select: { ...adminAccountCarSelect, currentMileage: true,
            user: { select: { id: true, accountNumber: true, name: true } }, _count: { select: { serviceRecords: true } } },
    });
    if (!row) notFound();

    const car = readAdminAccountCar(row);
    const models = await getAdminCatalogModels();
    const catalog = getAdminAccountCarCatalog(car, models);
    const differences = catalog.choice && models ? getCatalogChoiceDifferences(car, catalog.choice, models) : [];
    const details = [
        ['VIN', car.vin], ['Номер кузова (Frame)', car.frameNumber], ['Код кузова', car.bodyCode],
        ['Тип кузова', car.bodyClass], ['Версия кузова', car.facelift && formatFacelift(car.facelift)],
        ['Двигатель', car.engine], ['Объём двигателя', car.displacementL && car.displacementL + ' л'],
        ['Цилиндры', car.cylinders], ['Топливо', car.fuel], ['КПП', formatTransmission(car.transmission)],
        ['Привод', car.driveType], ['Комплектация', car.trim], ['Цвет', car.color],
        ['Количество дверей', car.doors], ['Страна сборки', car.plantCountry],
        ['Пробег', row.currentMileage === null ? undefined : row.currentMileage.toLocaleString('ru-RU') + ' км'],
        ['Записи ТО', String(row._count.serviceRecords)],
    ].filter(([, value]) => value);

    return (
        <div className="space-y-5">
            <Link href={'/wrkspacr/users/' + encodeURIComponent(row.user.id)} className="text-sm text-[var(--link)] hover:underline">← Профиль владельца</Link>
            <header>
                <h1 className="break-words text-2xl font-bold">{car.make} {car.model}, {car.year} г.</h1>
                {car.nickname && <p className="break-words text-[var(--text-muted)]">{car.nickname}</p>}
                <p className="mt-1 break-words text-sm text-[var(--text-muted)]">{row.user.name} · ID {row.user.accountNumber}</p>
                <p className="text-sm text-[var(--text-muted)]">Добавлен <time dateTime={car.addedAt}>{formatAdminAccountDate(car.addedAt)}</time></p>
            </header>
            <section className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
                <h2 className="font-semibold">Модификация в общем каталоге</h2>
                {catalog.choice ? <>
                    <Link href={publishedModificationHref(catalogPreferenceFor(catalog.choice), catalog.isManual)}
                        className="block w-fit break-words font-medium text-[var(--link)] underline underline-offset-4">
                        {catalog.choice.model.brandName} {catalog.choice.model.modelName} · {catalog.choice.modification.name}
                    </Link>
                    <p className="text-sm text-[var(--text-muted)]">{car.catalogModeratorApproval ? 'Подтверждена модератором' : catalog.isManual ? 'Выбрана пользователем' : 'Подтверждена по данным автомобиля'}</p>
                </> : <>
                    <p className="text-sm text-[var(--text-muted)]">{catalog.label}</p>
                    {car.modificationName && <p className="break-words text-sm">Сохранённое название · {car.modificationName}</p>}
                </>}
                {differences.length > 0 && <div className="space-y-1">
                    <h3 className="font-medium">Расхождения</h3>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--text-muted)]">
                        {differences.map(difference => <li key={difference}>{difference}</li>)}
                    </ul>
                </div>}
            </section>
            <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
                <h2 className="font-semibold">Данные автомобиля</h2>
                <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                    {details.map(([label, value]) => <div key={label} className="min-w-0 text-sm">
                        <dt className="text-[var(--text-muted)]">{label}</dt>
                        <dd className="break-words">{value}</dd>
                    </div>)}
                </dl>
            </section>
        </div>
    );
}
