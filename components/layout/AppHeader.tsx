'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { brand } from '@/features/lib/brand';
import ThemeToggle from '@/components/layout/ThemeToggle'; // Импортируем наш тоггл тем

const nav = [
    { href: '/', label: 'Главная' },
    { href: '/garage', label: 'Гараж' },
    { href: '/garage/add', label: 'Добавить авто' },
];


    export default function AppHeader() {
        const pathname = usePathname();
        const { user, loading, signOut } = useAuth();
        const [openPath, setOpenPath] = useState<string | null>(null);
        const open = openPath === pathname;
        if (openPath !== null && !open) setOpenPath(null);
        const menuRef = useRef<HTMLDivElement | null>(null);
        const measureHeader = useCallback((header: HTMLElement | null) => {
            if (!header) return;

            const root = document.documentElement;
            const updateHeight = () => {
                root.style.setProperty('--app-header-height', `${header.getBoundingClientRect().height}px`);
            };

            updateHeight();
            const observer = new ResizeObserver(updateHeight);
            observer.observe(header);

            return () => {
                observer.disconnect();
                root.style.removeProperty('--app-header-height');
            };
        }, []);

    const initials = (user?.name || 'A')
        .trim()
        .charAt(0)
        .toUpperCase();

    const isActive = (href: string) => {
        if (href === '/') return pathname === '/';

        if (href === '/garage/add') {
            return pathname === '/garage/add';
        }

        if (href === '/garage') {
            if (pathname === '/garage/add' || pathname.startsWith('/garage/add/')) {
                return false;
            }
            return pathname === '/garage' || pathname.startsWith('/garage/');
        }

        return pathname === href || pathname.startsWith(`${href}/`);
    };

        useEffect(() => {
            const onClickOutside = (e: MouseEvent) => {
                /*
                  ИСПРАВЛЕНО: Явно приводим e.target к типу Node через промежуточную переменную.
                  Теперь TypeScript на 100% уверен в безопасности типов, и любая ошибка исчезнет.
                */
                const target = e.target as Node;

                if (target && menuRef.current && !menuRef.current.contains(target)) {
                    setOpenPath(null);
                }
            };

            document.addEventListener('mousedown', onClickOutside);
            return () => document.removeEventListener('mousedown', onClickOutside);
        }, []);

        if (pathname === '/wrkspacr' || pathname.startsWith('/wrkspacr/')) {
            return null;
        }

        return (
            <header ref={measureHeader} data-app-header className="sticky top-0 z-40 w-full bg-[var(--bg)]/95 backdrop-blur-md">
                <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-3 py-3 sm:flex sm:justify-between sm:gap-4 sm:px-6 sm:py-4">
                    <Link
                        href="/"
                        className="flex shrink-0 flex-col items-center justify-self-start text-[var(--text)] transition-colors hover:text-[var(--link)] active:scale-95"
                        aria-label={brand.name + ' — ' + brand.tagline}
                    >
                        <Image
                            src="/images/carr-light-cyan.png"
                            width={432}
                            height={161}
                            alt=""
                            loading="eager"
                            unoptimized
                            className="h-auto w-[clamp(112px,34vw,136px)] object-contain [html[data-theme=dark]_&]:hidden sm:h-12 sm:w-36"
                        />
                        <span aria-hidden="true" className="hidden h-12 items-center text-4xl leading-none font-black tracking-tight italic [html[data-theme=dark]_&]:flex">
                            {brand.name}
                        </span>
                        <span aria-hidden="true" className="hidden text-[11px] leading-tight font-medium whitespace-nowrap text-[var(--text-muted)] sm:block">
                            {brand.tagline}
                        </span>
                    </Link>

                    {!loading && !user && (
                        <nav aria-label="Основная навигация" className="flex items-center gap-6 text-base max-sm:order-last max-sm:col-span-3 max-sm:*:py-2.5 sm:ml-auto sm:gap-5 sm:text-sm">
                            {nav.map((item) => (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    className={`transition-colors duration-200 font-semibold ${item.href === '/' ? 'hidden sm:block' : ''} ${
                                        isActive(item.href)
                                            ? 'text-[var(--link)]'
                                            : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                                    }`}
                                >
                                    {item.label}
                                </Link>
                            ))}
                        </nav>
                    )}

                    <div className="shrink-0 max-sm:*:h-[50px] max-sm:*:w-15 max-sm:*:justify-center max-sm:[&>button>span]:scale-125 sm:ml-auto sm:[nav+&]:ml-0">
                        <ThemeToggle />
                    </div>

                    <div className="relative flex shrink-0 justify-self-end text-sm" ref={menuRef}>
                        {!loading && (!user ? (
                            <Link
                                href="/login"
                                className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--btn-primary)] px-4 text-base font-bold text-[var(--btn-primary-text)] shadow-sm transition-all duration-200 hover:bg-[var(--btn-primary-hover)] active:scale-95 sm:min-h-0 sm:py-2 sm:text-sm [html[data-theme=dark]_&]:shadow-[0_0_12px_rgba(57,255,20,0.15)]"
                            >
                                Войти
                            </Link>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    onClick={() => setOpenPath(open ? null : pathname)}
                                    className="flex size-9 cursor-pointer items-center justify-center rounded-full bg-[var(--btn-primary)] font-bold text-[var(--btn-primary-text)] transition-all duration-200 hover:opacity-90 active:scale-95"
                                    title={user.name || 'Аккаунт'}
                                    aria-label="Меню аккаунта"
                                    aria-expanded={open}
                                >
                                    {initials}
                                </button>

                                {open && (
                                    <div className="absolute right-0 top-full z-10 mt-3 w-56 overflow-hidden rounded-2xl border border-[var(--border)]/30 bg-[var(--card)] shadow-xl transition-all duration-200">
                                        <div className="border-b border-[var(--border)]/20 bg-[var(--bg-elevated)]/40 px-4 py-3">
                                            <p className="truncate text-sm font-bold text-[var(--text)]">
                                                {user.name || 'Аккаунт'}
                                            </p>
                                            {typeof user.accountNumber === 'number' && (
                                                <button
                                                    type="button"
                                                    className="mt-0.5 text-xs text-[var(--link)] hover:underline"
                                                    aria-label={`Скопировать номер аккаунта ${user.accountNumber}`}
                                                    onClick={async () => {
                                                        try {
                                                            await navigator.clipboard.writeText(String(user.accountNumber));
                                                            toast.success('Номер аккаунта скопирован');
                                                        } catch {
                                                            toast.error('Не удалось скопировать номер аккаунта');
                                                        }
                                                    }}
                                                >
                                                    ID {user.accountNumber}
                                                </button>
                                            )}
                                        </div>

                                        <nav className="space-y-0.5 bg-transparent p-2">
                                            {nav.map((item) => (
                                                <Link
                                                    key={item.href}
                                                    href={item.href}
                                                    className={`block rounded-xl px-3 py-2 text-sm font-medium transition-colors duration-150 max-sm:py-3 max-sm:text-base ${
                                                        isActive(item.href)
                                                            ? 'bg-[var(--bg-elevated)]/60 font-semibold text-[var(--link)]'
                                                            : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text)]'
                                                    }`}
                                                >
                                                    {item.label}
                                                </Link>
                                            ))}
                                        </nav>

                                        <div className="border-t border-[var(--border)]/20 p-2">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setOpenPath(null);
                                                    signOut();
                                                }}
                                                className="w-full cursor-pointer rounded-xl px-3 py-2 text-left text-sm font-semibold text-[var(--danger)] transition-colors duration-150 hover:bg-[var(--danger)]/10 active:scale-95 max-sm:py-3 max-sm:text-base"
                                            >
                                                Выйти
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </>
                        ))}
                    </div>
                </div>
                <div className="mx-auto h-px w-1/3 scale-y-50 bg-[var(--light-accent-cyan)] [html[data-theme=dark]_&]:bg-[var(--btn-primary)]" />
            </header>
        );
}
