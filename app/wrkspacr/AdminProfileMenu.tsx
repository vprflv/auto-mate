'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CarFront, ChevronDown, LogOut, UserRound } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { signOut } from '@/features/auth/hooks/useAuth';

export type AdminProfile = { id: string; name: string; accountNumber?: number | null };

const itemClass = 'flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm outline-none data-[highlighted]:bg-[var(--bg-elevated)] data-[disabled]:opacity-50';

export default function AdminProfileMenu({ user }: { user: AdminProfile }) {
    const [signingOut, setSigningOut] = useState(false);
    const name = user.name.trim() || 'Администратор';
    const initial = Array.from(name)[0]?.toUpperCase() ?? 'A';

    async function leaveAdmin() {
        setSigningOut(true);
        if (await signOut()) {
            window.location.replace('/login?next=wrkspacr');
            return;
        }
        setSigningOut(false);
    }

    return (
        <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
                <button type="button" aria-label="Меню профиля администратора"
                    className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-2 py-1.5 outline-none hover:bg-[var(--bg-elevated)] focus-visible:ring-2 focus-visible:ring-[var(--link)] sm:pr-3">
                    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--btn-primary)] text-sm font-bold text-[var(--btn-primary-text)]">
                        {initial}
                    </span>
                    <span className="hidden max-w-36 truncate text-sm font-semibold text-[var(--text)] sm:block">{name}</span>
                    <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-[var(--text-muted)]" />
                </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content align="end" sideOffset={8} collisionPadding={12}
                    className="z-50 w-64 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-xl">
                    <DropdownMenu.Label className="space-y-0.5 px-4 py-3">
                        <div className="break-words text-sm font-semibold text-[var(--text)]">{name}</div>
                        {typeof user.accountNumber === 'number' && (
                            <div className="text-xs text-[var(--text-muted)]">ID {user.accountNumber}</div>
                        )}
                        <div className="pt-1 text-xs text-[var(--text-muted)]">Администратор</div>
                    </DropdownMenu.Label>
                    <DropdownMenu.Separator className="h-px bg-[var(--border)]" />
                    <DropdownMenu.Group className="p-1.5 text-[var(--text)]">
                        <DropdownMenu.Item asChild className={itemClass}>
                            <Link href={'/wrkspacr/users/' + encodeURIComponent(user.id)}>
                                <UserRound aria-hidden="true" className="size-4 shrink-0" />
                                Мой профиль
                            </Link>
                        </DropdownMenu.Item>
                        <DropdownMenu.Item asChild className={itemClass}>
                            <Link href="/garage">
                                <CarFront aria-hidden="true" className="size-4 shrink-0" />
                                Мой гараж
                            </Link>
                        </DropdownMenu.Item>
                    </DropdownMenu.Group>
                    <DropdownMenu.Separator className="h-px bg-[var(--border)]" />
                    <DropdownMenu.Group className="p-1.5">
                        <DropdownMenu.Item disabled={signingOut} onSelect={event => {
                            event.preventDefault();
                            void leaveAdmin();
                        }} className={`${itemClass} font-medium text-[var(--danger)]`}>
                            <LogOut aria-hidden="true" className="size-4 shrink-0" />
                            {signingOut ? 'Выходим…' : 'Выйти'}
                        </DropdownMenu.Item>
                    </DropdownMenu.Group>
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}
