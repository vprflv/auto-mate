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
        /*
          ИСПРАВЛЕНО 1: Убрали рамку border-b и матовую подложку.
          Делаем шапку полностью прозрачной bg-transparent, чтобы она сливалась с фоном страницы
        */
            <header ref={measureHeader} data-app-header className="sticky top-0 z-40 w-full bg-[var(--bg)]/95 backdrop-blur-md">
                <div className="mx-auto flex max-w-5xl items-center justify-between gap-x-2 gap-y-2 px-3 py-3 max-[380px]:flex-wrap sm:gap-4 sm:px-6 sm:py-4">

                {/* Логотип */}
                <Link
                    href="/"
                    className="flex shrink-0 flex-col items-center text-[var(--text)] transition-colors hover:text-[var(--link)] active:scale-95"
                    aria-label={brand.name + ' — ' + brand.tagline}
                >
                    <Image
                        src="/images/carr-light-cyan.png"
                        width={432}
                        height={161}
                        alt=""
                        loading="eager"
                        unoptimized
                        className="h-9 w-[106px] object-contain [html[data-theme=dark]_&]:hidden sm:h-12 sm:w-36"
                    />
                    <span aria-hidden="true" className="hidden h-9 items-center text-[28px] leading-none font-black tracking-tight italic [html[data-theme=dark]_&]:flex sm:h-12 sm:text-4xl">
                        {brand.name}
                    </span>
                    <span aria-hidden="true" className="text-[9px] leading-tight font-medium whitespace-nowrap text-[var(--text-muted)] sm:text-[11px]">
                        {brand.tagline}
                    </span>
                </Link>

                {/* ИНТЕРФЕЙС ГОСТЯ */}
                {!loading && !user && (
                    <nav aria-label="Основная навигация" className="flex items-center gap-2 text-xs max-[380px]:w-full max-[380px]:justify-between sm:gap-5 sm:text-sm">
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

                        {/* ВНЕДРЕНИЕ: Ставим кнопку переключения тем прямо перед входом */}
                        <ThemeToggle />

                        {/*
                          ИСПРАВЛЕНО 2: Заменили bg-[var(--accent)] на универсальный токен --btn-primary.
                          Теперь кнопка сочно-оранжевая в светлой теме и неоново-зелёная в тёмной!
                        */}
                        <Link
                            href="/login"
                            className="bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] font-bold px-2.5 py-2 sm:px-4 rounded-xl transition-all duration-200 active:scale-95 shadow-sm [html[data-theme=dark]_&]:shadow-[0_0_12px_rgba(57,255,20,0.15)]"
                        >
                            Войти
                        </Link>
                    </nav>
                )}

                {/* ИНТЕРФЕЙС АВТОРИЗОВАННОГО ПОЛЬЗОВАТЕЛЯ */}
                {!loading && user && (
                    <div className="flex items-center gap-4 relative" ref={menuRef}>

                        {/* Кнопка переключения тем для авторизованного пользователя */}
                        <ThemeToggle />

                        <button
                            type="button"
                            onClick={() => setOpenPath(open ? null : pathname)}
                            /* Круглая аватарка использует токен главного акцента активной темы */
                            className="w-9 h-9 rounded-full bg-[var(--btn-primary)] text-[var(--btn-primary-text)] font-bold flex items-center justify-center hover:opacity-90 transition-all duration-200 cursor-pointer active:scale-95"
                            title={user.name || 'Аккаунт'}
                            aria-expanded={open}
                        >
                            {initials}
                        </button>

                        {/* Выпадающее меню дропдауна */}
                        {open && (
                            <div className="absolute right-0 top-full z-10 mt-3 w-56 rounded-2xl border border-[var(--border)]/30 bg-[var(--card)] shadow-xl overflow-hidden transition-all duration-200">
                                <div className="px-4 py-3 border-b border-[var(--border)]/20 bg-[var(--bg-elevated)]/40">
                                    <p className="text-sm font-bold text-[var(--text)] truncate">
                                        {user.name || 'Аккаунт'}
                                    </p>
                                    {typeof user.accountNumber === 'number' && (
                                        <button type="button" className="mt-0.5 text-xs text-[var(--link)] hover:underline"
                                            aria-label={`Скопировать номер аккаунта ${user.accountNumber}`}
                                            onClick={async () => {
                                                try {
                                                    await navigator.clipboard.writeText(String(user.accountNumber));
                                                    toast.success('Номер аккаунта скопирован');
                                                } catch {
                                                    toast.error('Не удалось скопировать номер аккаунта');
                                                }
                                            }}>
                                            ID {user.accountNumber}
                                        </button>
                                    )}
                                </div>

                                <nav className="p-2 space-y-0.5 bg-transparent">
                                    {nav.map((item) => (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            /* ИСПРАВЛЕНО 3: Перевели ховер ссылок меню на мягкий var(--bg-elevated) */
                                            className={`block px-3 py-2 rounded-xl text-sm font-medium transition-colors duration-150 ${
                                                isActive(item.href)
                                                    ? 'text-[var(--link)] bg-[var(--bg-elevated)]/60 font-semibold'
                                                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text)]'
                                            }`}
                                        >
                                            {item.label}
                                        </Link>
                                    ))}
                                </nav>

                                <div className="p-2 border-t border-[var(--border)]/20">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setOpenPath(null);
                                            signOut();
                                        }}
                                        /* ИСПРАВЛЕНО 4: Кнопка выхода аккуратно подсвечивается мягким красным */
                                        className="w-full text-left px-3 py-2 rounded-xl text-sm text-[var(--danger)] font-semibold hover:bg-[var(--danger)]/10 transition-colors duration-150 cursor-pointer active:scale-95"
                                    >
                                        Выйти
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
                <div className="mx-auto h-px w-1/3 scale-y-50 bg-[var(--light-accent-cyan)] [html[data-theme=dark]_&]:bg-[var(--btn-primary)]" />
        </header>
    );
}
