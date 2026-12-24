'use client';

import { useQuery } from '@tanstack/react-query';
import { useAdminUserId } from '@/features/admin/lib/adminSession';
import { useSupplierCatalog } from '@/features/price/lib/storage';
import { useCatalogImportHistory } from '@/features/admin/catalog/hooks/useCatalogImportHistory';
import { importKindLabels } from '@/features/admin/lib/system-store/catalogImportHistory';
import { fetchAdminData, formatAdminAccountDate } from '@/features/admin/lib/adminAccountClient';
import Link from 'next/link';
import {
    ArrowRight,
    CarFront,
    Building2,
    Upload,
    Users,
} from 'lucide-react';

type Overview = {
    usersCount: number;
    carsCount: number;
    users: { id: string; name: string; createdAt: string }[];
    cars: { id: string; make: string; model: string; year: number; addedAt: string }[];
};

const cards = [
    {
        label: 'Пользователи',
        key: 'users',
        icon: Users,
        href: '/wrkspacr/users',
    },
    {
        label: 'Автомобили',
        key: 'cars',
        icon: CarFront,
        href: '/wrkspacr/cars',
    },
    {
        label: 'Поставщики',
        key: 'suppliers',
        note: 'В этом браузере',
        icon: Building2,
        href: '/wrkspacr/suppliers',
    },
    {
        label: 'Импорты',
        key: 'imports',
        note: 'В этом браузере, с начала учёта',
        icon: Upload,
        href: '/wrkspacr/imports',
    },
] as const;

export default function AdminPage() {
    const userId = useAdminUserId();
    const suppliers = useSupplierCatalog();
    const imports = useCatalogImportHistory();
    const query = useQuery({
        queryKey: ['admin-overview', userId],
        networkMode: 'always',
        staleTime: 0,
        refetchOnWindowFocus: true,
        retry: false,
        queryFn: ({ signal }) => fetchAdminData<Overview>('/overview', signal, 'Не удалось загрузить показатели обзора.'),
    });
    const overview = query.data;
    const counts = { users: overview?.usersCount, cars: overview?.carsCount,
        suppliers: suppliers?.suppliers.length, imports: imports?.total };
    const events = [
        ...(overview?.users.map(item => ({ key: 'user:' + item.id, at: item.createdAt, text: 'Зарегистрирован аккаунт' })) ?? []),
        ...(overview?.cars.map(item => ({ key: 'car:' + item.id, at: item.addedAt, text: 'Добавлен автомобиль · ' + item.make + ' ' + item.model })) ?? []),
        ...(imports?.recent.map((item, index) => ({ key: 'import:' + index, at: item.at, text: importKindLabels[item.kind] + ' · ' + item.rows })) ?? []),
    ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-2xl font-bold text-[var(--text)]">
                    Обзор
                </h2>

                <p className="mt-1 text-sm text-[var(--text-muted)]">
                    Состояние системы и основные показатели
                </p>
            </div>

            {query.isPending && <p role="status" className="text-sm text-[var(--text-muted)]">Загрузка данных…</p>}
            {query.isError && <div className="flex flex-wrap items-center gap-3 text-sm">
                <p role="alert" className="text-[var(--text-muted)]">{query.error.message}</p>
                <button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}
                    className="rounded-lg border border-[var(--border)] px-3 py-1.5 font-medium text-[var(--link)] hover:border-[var(--link)] disabled:opacity-50">
                    Повторить загрузку
                </button>
            </div>}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {cards.map(({ label, key, icon: Icon, href, ...card }) => (
                    <Link
                        key={href}
                        href={href}
                        className="group rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 transition-all hover:border-[var(--border-strong,var(--text-dim))] hover:bg-[var(--card-hover,var(--card))]"
                    >
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <p className="text-sm font-medium text-[var(--text-muted)]">
                                    {label}
                                </p>

                                <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--text)]">
                                    {counts[key]?.toLocaleString('ru-RU') ?? '—'}
                                </p>
                                {'note' in card && <p className="mt-1 text-xs text-[var(--text-muted)]">{card.note}</p>}
                            </div>

                            <div className="rounded-xl bg-[var(--bg-elevated)] p-2.5 text-[var(--text-muted)] transition-colors group-hover:text-[var(--text)]">
                                <Icon className="h-5 w-5" />
                            </div>
                        </div>
                    </Link>
                ))}
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <DashboardSection
                    title="Последние пользователи"
                    href="/wrkspacr/users"
                >
                    {overview?.users.length ? <ul className="divide-y divide-[var(--border)]">
                        {overview.users.map(item => <li key={item.id} className="py-2 text-sm">
                            <Link href={'/wrkspacr/users/' + encodeURIComponent(item.id)} className="font-medium text-[var(--link)] hover:underline">{item.name}</Link>
                            <span className="ml-2 text-[var(--text-muted)]">{formatAdminAccountDate(item.createdAt)}</span>
                        </li>)}
                    </ul> : <EmptyState text={overview ? 'Пользователей пока нет' : 'Данные недоступны'} />}
                </DashboardSection>

                <DashboardSection
                    title="Последние автомобили"
                    href="/wrkspacr/cars"
                >
                    {overview?.cars.length ? <ul className="divide-y divide-[var(--border)]">
                        {overview.cars.map(item => <li key={item.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                            <span>{item.make} {item.model}, {item.year} г.</span>
                            <span className="text-[var(--text-muted)]">{formatAdminAccountDate(item.addedAt)}</span>
                        </li>)}
                    </ul> : <EmptyState text={overview ? 'Автомобилей пока нет' : 'Данные недоступны'} />}
                </DashboardSection>
            </div>

            <DashboardSection title="Последние события">
                {events.length ? <ul className="divide-y divide-[var(--border)]">
                    {events.map(item => <li key={item.key} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                        <span>{item.text}</span>
                        <span className="text-[var(--text-muted)]">{formatAdminAccountDate(item.at)}</span>
                    </li>)}
                </ul> : <EmptyState text="Нет доступных событий" />}
            </DashboardSection>
        </div>
    );
}

function DashboardSection({
                              title,
                              href,
                              children,
                          }: {
    title: string;
    href?: string;
    children: React.ReactNode;
}) {
    return (
        <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)]">
            <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
                <h3 className="font-semibold text-[var(--text)]">
                    {title}
                </h3>

                {href && (
                    <Link
                        href={href}
                        className="flex items-center gap-1 text-sm font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--link)]"
                    >
                        Все
                        <ArrowRight className="h-4 w-4" />
                    </Link>
                )}
            </div>

            <div className="p-5">
                {children}
            </div>
        </section>
    );
}

function EmptyState({ text }: { text: string }) {
    return (
        <div className="flex min-h-32 items-center justify-center rounded-xl bg-[var(--bg-elevated)]/50 border border-dashed border-[var(--border)]/60">
            <p className="text-sm text-[var(--text-dim)]">
                {text}
            </p>
        </div>
    );
}
