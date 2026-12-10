'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { AdminAccountCarList } from '@/features/admin/components/AdminAccountCarList';
import { fetchAdminAccount, formatAdminAccountDate, type AdminAccount } from '@/features/admin/lib/adminAccountClient';

type UserList = { users: (AdminAccount & { carsCount: number })[]; hasNext: boolean };

export default function AdminUsersPage() {
    const { user, loading } = useAuth();
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const query = useQuery({
        queryKey: ['admin-users', user?.id ?? null, search.trim(), page],
        enabled: Boolean(user),
        retry: false,
        queryFn: ({ signal }) => fetchAdminAccount<UserList>('?' + new URLSearchParams({ search: search.trim(), page: String(page) }), { signal }),
    });

    return (
        <div className="space-y-5">
            <h1 className="text-2xl font-bold">Пользователи</h1>
            <label className="block max-w-lg">
                <span className="sr-only">Поиск пользователей</span>
                <input type="search" value={search} maxLength={200} placeholder="Имя, email или ID"
                    onChange={event => { setSearch(event.target.value); setPage(1); }}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-sm" />
            </label>
            {loading || (user && query.isPending) ? <p role="status">Загрузка пользователей…</p>
                : !user ? <Link href="/login" className="text-[var(--link)] hover:underline">Войдите, чтобы открыть аккаунты</Link>
                    : query.isError ? <p role="alert" className="text-sm text-[var(--danger)]">{query.error.message}</p>
                        : query.data && <>
                            <ul className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--card)]">
                                {query.data.users.map(account => (
                                    <li key={account.id} className="px-4 py-3">
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <Link href={'/wrkspacr/users/' + encodeURIComponent(account.id)} className="min-w-0 hover:underline">
                                                <span className="block font-medium">{account.name}</span>
                                                <span className="block break-all text-sm text-[var(--text-muted)]">{account.email}</span>
                                            </Link>
                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--text-muted)]">
                                                <span>Регистрация · <time dateTime={account.createdAt}>{formatAdminAccountDate(account.createdAt)}</time></span>
                                                {account.blockedAt ? <span className="text-[var(--danger)]">Заблокирован</span> : <span>Активен</span>}
                                            </div>
                                        </div>
                                        <details className="group mt-2">
                                            <summary className="flex w-fit cursor-pointer list-none items-center gap-1 rounded px-1 py-1 text-sm text-[var(--link)] [&::-webkit-details-marker]:hidden">
                                                <ChevronDown aria-hidden="true" size={16} className="-rotate-90 group-open:rotate-0" />
                                                Автомобили ({account.carsCount})
                                            </summary>
                                            <div className="mt-1 border-t border-[var(--border)]">
                                                <AdminAccountCarList cars={account.cars} />
                                            </div>
                                        </details>
                                    </li>
                                ))}
                            </ul>
                            {!query.data.users.length && <p className="text-sm text-[var(--text-muted)]">Пользователи не найдены.</p>}
                            {(page > 1 || query.data.hasNext) && (
                                <div className="flex items-center gap-4 text-sm">
                                    <button type="button" disabled={page === 1} onClick={() => setPage(current => current - 1)}
                                        className="text-[var(--link)] disabled:opacity-50">Назад</button>
                                    <span>Страница {page}</span>
                                    <button type="button" disabled={!query.data.hasNext} onClick={() => setPage(current => current + 1)}
                                        className="text-[var(--link)] disabled:opacity-50">Далее</button>
                                </div>
                            )}
                        </>}
        </div>
    );
}
