'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Info } from 'lucide-react';
import { Dialog } from 'radix-ui';

import { useAuth } from '@/features/auth/hooks/useAuth';
import styles from './CatalogPageView.module.css';

const rulesTitle = 'Правила пользования каталогом';
const agreementVersion = 'v3';

export function CatalogRulesGate({ carId, children }: { carId: string; children: ReactNode }) {
    const { user, loading } = useAuth();
    const storageKey = `carr:catalog-rules:${agreementVersion}:${user ? `account:${user.id}` : 'guest'}:car:${carId}`;
    const [agreement, setAgreement] = useState<{ key: string; accepted: boolean } | null>(null);

    useEffect(() => {
        if (loading) return;
        const frame = window.requestAnimationFrame(() => {
            let accepted = false;
            try {
                accepted = localStorage.getItem(storageKey) === '1';
            } catch {
                // The user can still accept for the current visit.
            }
            setAgreement({ key: storageKey, accepted });
        });
        return () => window.cancelAnimationFrame(frame);
    }, [loading, storageKey]);

    function accept() {
        try {
            localStorage.setItem(storageKey, '1');
        } catch {
            // Keep the agreement in memory for the current visit.
        }
        setAgreement({ key: storageKey, accepted: true });
    }

    if (!loading && agreement?.key === storageKey && agreement.accepted) return children;

    return (
        <div data-carr-light-palette className="min-h-screen bg-[var(--bg)]">
            {!loading && agreement?.key === storageKey && (
                <CatalogPurchaseNotice key={storageKey} carId={carId} onAccept={accept} />
            )}
        </div>
    );
}

export default function CatalogPurchaseNotice({
    carId,
    automated,
    onAccept,
}: {
    carId: string;
    automated?: boolean;
    onAccept?: () => void;
}) {
    const router = useRouter();
    const garageUrl = `/garage/${carId}`;
    const [open, setOpen] = useState(false);
    const [checked, setChecked] = useState(false);
    const [read, setRead] = useState(false);
    const [reachedEnd, setReachedEnd] = useState(false);

    const checkRulesEnd = useCallback((container: HTMLDivElement) => {
        if (container.clientHeight && container.scrollHeight - container.clientHeight - container.scrollTop <= 1) {
            setReachedEnd(true);
        }
    }, []);

    const observeRules = useCallback((container: HTMLDivElement | null) => {
        if (!container) return;
        const observer = new ResizeObserver(() => checkRulesEnd(container));
        observer.observe(container);
        return () => observer.disconnect();
    }, [checkRulesEnd]);

    function changeOpen(nextOpen: boolean) {
        if (!nextOpen && onAccept) {
            router.replace(garageUrl);
            return;
        }
        if (nextOpen) {
            setChecked(false);
            setReachedEnd(false);
        }
        setOpen(nextOpen);
    }

    return (
        <Dialog.Root open={Boolean(onAccept) || open} onOpenChange={changeOpen}>
            {!onAccept && (
                <Dialog.Trigger asChild>
                    <button
                        type="button"
                        aria-label={read ? rulesTitle : rulesTitle + ' — непрочитанное уведомление'}
                        title={rulesTitle}
                        className={`${styles.refresh} relative text-[var(--link)] transition-colors hover:border-[var(--link)]`}
                    >
                        <Info size={18} aria-hidden="true" />
                        {!read && (
                            <span aria-hidden="true" className="absolute right-1.5 top-1.5 size-2 rounded-full bg-[var(--link)] ring-2 ring-[var(--card)]" />
                        )}
                    </button>
                </Dialog.Trigger>
            )}

            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
                <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[85dvh] w-[calc(100%_-_2rem)] flex max-w-4xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 text-[var(--text)] shadow-xl sm:p-8">
                    <div className="mb-3 flex items-center gap-2.5">
                        <Info size={20} aria-hidden="true" className="shrink-0 text-[var(--link)]" />
                        <Dialog.Title className="text-lg font-semibold sm:text-3xl">{rulesTitle}</Dialog.Title>
                    </div>
                    <div
                        ref={observeRules}
                        role="region"
                        aria-label="Текст правил пользования каталогом"
                        tabIndex={0}
                        onScroll={event => checkRulesEnd(event.currentTarget)}
                        className="min-h-16 max-h-40 overflow-y-auto overscroll-contain rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link)] sm:max-h-56 sm:px-6 sm:py-5"
                    >
                        <ol className="list-decimal space-y-3 pl-4 text-sm leading-relaxed text-[var(--text-muted)] sm:text-lg sm:leading-relaxed">
                            <li>
                                <Dialog.Description>
                                    Каталог Carr содержит <strong className="font-semibold text-[var(--link)]">справочную информацию о применимости деталей, масел и технических жидкостей для вашего авто</strong>.
                                    В данных возможны ошибки и неточности.
                                </Dialog.Description>
                            </li>
                            <li>
                                Ошибки возможны при внесении и проверке данных. Например, пользователь может указать неверный артикул, а модератор может ошибиться при проверке совместимости.
                            </li>
                            <li className="font-semibold text-[var(--link)]">
                                Перед покупкой, а также перед установкой детали или заменой масла либо технической жидкости рекомендуем сверить у продавца применимость выбранной позиции к вашему автомобилю по VIN или номеру кузова (Frame).
                            </li>
                            <li>
                                Carr не продаёт запчасти. Решение об использовании сведений из каталога вы принимаете самостоятельно.
                            </li>
                        </ol>
                    </div>
                    {automated && (
                        <p className="mt-2 text-sm text-[var(--text-muted)]">Для этого автомобиля подбор выполнен автоматически.</p>
                    )}
                    <form className="mt-3 shrink-0 space-y-3" onSubmit={event => {
                        event.preventDefault();
                        if (!reachedEnd || !checked) return;
                        onAccept?.();
                        setRead(true);
                        setOpen(false);
                    }}>
                        <p className="text-xs text-[var(--text-muted)]" hidden={reachedEnd}>
                            Прокрутите правила до конца, чтобы отметить согласие.
                        </p>
                        <label className={`flex items-start gap-2.5 text-sm ${reachedEnd ? 'cursor-pointer' : 'text-[var(--text-muted)]'}`}>
                            <input
                                type="checkbox"
                                required
                                disabled={!reachedEnd}
                                checked={checked}
                                onChange={event => setChecked(event.target.checked)}
                                className="mt-0.5 size-4 shrink-0 accent-[var(--link)]"
                            />
                            <span className="font-semibold text-[var(--link)]">Я прочитал (а) правила пользования каталогом и согласен (на) с ними.</span>
                        </label>
                        <div className="flex items-center justify-between gap-2">
                            <button type="submit" disabled={!reachedEnd || !checked}
                                className="rounded-xl bg-[var(--btn-primary)] px-3 py-2 text-sm font-semibold text-[var(--btn-primary-text)] transition-colors hover:bg-[var(--btn-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50 sm:px-4">
                                Я понимаю
                            </button>
                            <Link replace href={garageUrl} className="rounded-xl border border-[var(--danger)] bg-[var(--danger)]/10 px-3 py-2 text-right text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger)]/20 sm:px-4">
                                Закрыть каталог
                            </Link>
                        </div>
                    </form>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
