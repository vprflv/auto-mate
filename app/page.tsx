'use client';

import FaqSection from '@/features/home/FaqSection';
import { useGarage } from '@/features/garage/hooks/useGarage';
import { GarageLoadError } from '@/features/garage/components/GarageAccountBoundary';
import GarageEmpty from '@/features/garage/components/GarageEmpty';
import HomeCarCard from '@/features/home/HomeCarCard';
import HomeBrandName from '@/features/home/HomeBrandName';
import { brand } from '@/features/lib/brand';
import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import styles from './home.module.css';

export default function Home() {
    const { cars, loading, error, retry, carLimit } = useGarage();
    const [swipeHintSeen, setSwipeHintSeen] = useState(false);
    const showSwipeHint = cars.length > 1 && !swipeHintSeen;

    const scrollToFaq = () => {
        document.getElementById('faq')?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
        });
    };

    return (
        <div data-carr-light-palette className={`${styles.root} min-h-screen bg-[var(--bg)] text-[var(--text)] relative w-full overflow-x-hidden`}>
            <div className={`${styles.darkBackdrop} fixed inset-0 z-0 [html[data-theme=light]_&]:hidden pointer-events-none`} aria-hidden="true">
                <div
                    className={`${styles.darkBackdropImage} absolute inset-0 bg-cover bg-center bg-no-repeat`}
                    style={{ backgroundImage: "url('/images/head_green.jpg')", backgroundPosition: 'center top' }}
                />
                <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/55 to-[#0A0A0A]" />
            </div>

            <main className={`${styles.main} relative z-10 max-w-5xl mx-auto px-6 py-12 bg-transparent`}>
                <div className={styles.hero}>
                    <p className={`${styles.aboutIntro} text-[var(--text-muted)] text-lg mb-10 max-w-xl`}>
                        <button
                            type="button"
                            onClick={scrollToFaq}
                            className="mt-5 inline-flex items-center gap-2 text-sm text-[var(--text)] border border-[var(--border)] rounded-full px-4 py-1.5 transition hover:border-[var(--accent)] hover:bg-[var(--input)]"
                        >
                            <span>Что такое <HomeBrandName />?</span>
                        </button>
                    </p>
                    <h1 className="text-4xl sm:text-5xl font-bold [html[data-theme=dark]_&]:drop-shadow-[0_0_15px_rgba(57,255,20,0.25)]">
                        Твой гараж
                    </h1>
                    <p className={`${styles.subtitle} text-[var(--text-muted)] text-lg mt-3 max-w-xl`}>
                        Автомобили, каталог запчастей и&nbsp;история&nbsp;ТО&nbsp;— в одном месте.
                    </p>
                </div>

                {loading ? (
                    <p className="text-[var(--text-muted)]">Загрузка...</p>
                ) : error ? (
                    <GarageLoadError error={error} retry={retry} />
                ) : cars.length === 0 ? (
                    <div className={styles.empty}><GarageEmpty /></div>
                ) : (
                    <section>
                        <div className={styles.sectionHeading}>
                            <h2 className="text-2xl font-semibold mb-5 text-[var(--text)]">Добавленные авто</h2>
                            <Link href="/garage" className={styles.garageLink}>Весь гараж</Link>
                        </div>
                        <div
                            className={`${styles.carGrid} grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4`}
                            onScroll={showSwipeHint ? (event) => {
                                if (event.currentTarget.scrollLeft > 24) setSwipeHintSeen(true);
                            } : undefined}
                        >
                            {cars.map((car, index) => (
                                <HomeCarCard
                                    key={car.id}
                                    car={car}
                                    photoOverlay={index === 0 && showSwipeHint && (
                                        <div className={`${styles.swipeHint} pointer-events-none absolute inset-0 z-10 hidden items-center justify-center bg-black/65 px-4 text-white`}>
                                            <div className={`${styles.swipeArrows} flex items-center`} aria-hidden="true">
                                                <ChevronRight className="size-9" />
                                                <ChevronRight className="size-9" />
                                                <ChevronRight className="size-9" />
                                            </div>
                                            <span className="sr-only">Смахни влево, чтобы увидеть следующую машину</span>
                                        </div>
                                    )}
                                />
                            ))}
                            {cars.length < carLimit && <Link
                                href="/garage/add"
                                className={`${styles.addCard} group overflow-hidden rounded-2xl border-2 border-dashed border-[var(--border)] bg-transparent transition-colors hover:border-[var(--link)]/60`}
                            >
                                <div className="flex aspect-[16/10] items-center justify-center">
                                    <div className="flex flex-col items-center gap-2 text-[var(--text-muted)] transition-colors group-hover:text-[var(--link)]">
                                        <Plus className="h-8 w-8" />
                                        <span className="text-sm font-medium">Добавить автомобиль</span>
                                    </div>
                                </div>
                                <div className={`${styles.addCardCaption} px-4 py-3`}>
                                    <p className="text-sm font-medium text-[var(--text-muted)]">Новый автомобиль</p>
                                    <p className="mt-0.5 text-xs text-[var(--text-dim)]">Добавить в гараж</p>
                                </div>
                            </Link>}
                        </div>
                    </section>
                )}
            </main>

            <div id="faq" className={`${styles.faq} relative z-10 w-full mt-12 bg-transparent`}>
                <FaqSection />
            </div>
            <footer className={`${styles.footer} relative z-10 py-10 text-center text-[var(--text-dim)] text-sm bg-transparent`}>
                <HomeBrandName /> © 2026 — {brand.tagline}
            </footer>
        </div>
    );
}
