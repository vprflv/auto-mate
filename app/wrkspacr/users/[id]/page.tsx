'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { LockKeyhole } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ConfirmDeleteDialog } from '@/components/ui/ConfirmDeleteDialog';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { AdminAccountCarList } from '@/features/admin/components/AdminAccountCarList';
import { fetchAdminAccount, formatAdminAccountDate, type AdminAccount } from '@/features/admin/lib/adminAccountClient';

type AccountProfile = AdminAccount & {
    activeSessions: number;
    isCurrentAccount: boolean;
};
type Action = { action: 'rename'; name: string } | { action: 'revoke-sessions' | 'block' | 'unblock' };
const actionMessage = {
    rename: 'Имя сохранено',
    'revoke-sessions': 'Сеансы завершены',
    block: 'Аккаунт заблокирован',
    unblock: 'Аккаунт разблокирован',
};
const button = 'rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] disabled:opacity-50';

function AccountActions({ account, viewerId }: { account: AccountProfile; viewerId: string }) {
    const [name, setName] = useState<string>();
    const queryClient = useQueryClient();
    const router = useRouter();
    const change = useMutation({
        mutationFn: (action: Action) => fetchAdminAccount('/' + encodeURIComponent(account.id), {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action),
        }),
        async onSuccess(_, action) {
            setName(undefined);
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['admin-user', viewerId, account.id] }),
                queryClient.invalidateQueries({ queryKey: ['admin-users', viewerId] }),
            ]);
            if (account.isCurrentAccount && action.action === 'rename') router.refresh();
            toast.success(actionMessage[action.action]);
        },
        onError(error) { toast.error(error.message); },
    });
    async function copy(value: string) {
        try {
            await navigator.clipboard.writeText(value);
            toast.success('Скопировано');
        } catch {
            toast.error('Не удалось скопировать');
        }
    }
    function rename(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (name?.trim() && !change.isPending) change.mutate({ action: 'rename', name });
    }

    return (
        <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
            <h2 className="font-semibold">Действия с аккаунтом</h2>
            <div className="flex flex-wrap gap-2">
                <button type="button" className={button} disabled={change.isPending} onClick={() => setName(account.name)}>Изменить имя</button>
                <button type="button" className={button} onClick={() => void copy(account.email)}>Скопировать email</button>
                <button type="button" className={button} onClick={() => void copy(account.id)}>Скопировать ID</button>
                {!account.isCurrentAccount && (account.blockedAt
                    ? <button type="button" className={button} disabled={change.isPending}
                        onClick={() => change.mutate({ action: 'unblock' })}>Разблокировать</button>
                    : <ConfirmDeleteDialog title="Заблокировать аккаунт?"
                        description="Активные сеансы завершатся. Пользователь сможет войти после разблокировки."
                        confirmLabel="Заблокировать" icon={<LockKeyhole className="h-6 w-6" aria-hidden="true" />}
                        onConfirm={() => {
                            if (change.isPending) return false;
                            change.mutate({ action: 'block' });
                            return true;
                        }}>
                        <button type="button" disabled={change.isPending} className={button}>Заблокировать</button>
                    </ConfirmDeleteDialog>)}
                {!account.isCurrentAccount && <ConfirmDeleteDialog title="Завершить все сеансы?"
                    description="Пользователю потребуется снова войти на своих устройствах."
                    confirmLabel="Завершить сеансы"
                    onConfirm={() => {
                        if (change.isPending) return false;
                        change.mutate({ action: 'revoke-sessions' });
                        return true;
                    }}>
                    <button type="button" disabled={!account.activeSessions || change.isPending} className={button}>Завершить все сеансы</button>
                </ConfirmDeleteDialog>}
            </div>
            {name !== undefined && <form onSubmit={rename} className="flex flex-wrap items-end gap-3">
                <label className="grid gap-1 text-sm">
                    Новое имя
                    <input required value={name} onChange={event => setName(event.target.value)} maxLength={100}
                        className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2" />
                </label>
                <button type="submit" disabled={!name.trim() || name.trim() === account.name || change.isPending} className={button}>Сохранить</button>
                <button type="button" disabled={change.isPending} className={button} onClick={() => setName(undefined)}>Отмена</button>
            </form>}
        </section>
    );
}

export default function AdminUserDetailPage() {
    const { id } = useParams<{ id: string }>();
    const { user, loading } = useAuth();
    const query = useQuery({
        queryKey: ['admin-user', user?.id ?? null, id],
        enabled: Boolean(user && id),
        retry: false,
        queryFn: ({ signal }) => fetchAdminAccount<AccountProfile>('/' + encodeURIComponent(id), { signal }),
    });
    const account = query.data;
    return (
        <div className="space-y-5">
            <Link href="/wrkspacr/users" className="text-sm text-[var(--link)] hover:underline">← Пользователи</Link>
            {loading || (user && query.isPending) ? <p role="status">Загрузка профиля…</p>
                : !user ? <Link href="/login" className="text-[var(--link)] hover:underline">Войдите, чтобы открыть профиль</Link>
                    : query.isError ? <p role="alert" className="text-[var(--danger)]">{query.error.message}</p>
                        : account && <>
                            <section className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
                                <h1 className="break-words text-2xl font-bold">{account.name}</h1>
                                <p className="break-all text-sm text-[var(--text-muted)]">{account.email}</p>
                                <p className="text-sm text-[var(--text-muted)]">Регистрация · <time dateTime={account.createdAt}>{formatAdminAccountDate(account.createdAt)}</time></p>
                                {account.blockedAt ? <p className="text-sm text-[var(--danger)]">Заблокирован · <time dateTime={account.blockedAt}>{formatAdminAccountDate(account.blockedAt)}</time></p>
                                    : <p className="text-sm text-[var(--text-muted)]">Активен</p>}
                                <p className="text-sm text-[var(--text-muted)]">Активные сеансы · {account.activeSessions}</p>
                            </section>
                            <AccountActions key={account.id} account={account} viewerId={user.id} />
                            <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
                                <h2 className="font-semibold">Автомобили в гараже ({account.cars.length})</h2>
                                <AdminAccountCarList cars={account.cars} />
                            </section>
                        </>}
        </div>
    );
}
