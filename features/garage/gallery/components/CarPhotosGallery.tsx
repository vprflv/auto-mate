'use client';

import { useRef } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, Image as ImageIcon, Maximize, Plus, Trash2, X } from 'lucide-react';
import { useCarPhotosGallery } from '@/features/garage/gallery/hooks/useCarPhotosGallery';
import styles from './CarPhotosGallery.module.css';

type Props = {
    photos: string[];
    onUpdatePhotos: (photos: string[]) => void;
};

type PhotoArrowsProps = {
    activeIndex: number;
    count: number;
    onPrevious: () => void;
    onNext: () => void;
};

const overlayButton = 'grid size-10 shrink-0 place-items-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/85';

function PhotoArrows({ activeIndex, count, onPrevious, onNext }: PhotoArrowsProps) {
    if (count < 2) return null;

    const first = activeIndex === 0;
    const last = activeIndex === count - 1;
    const arrow = `${overlayButton} absolute top-1/2 -translate-y-1/2 aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-black/60`;

    return (
        <>
            <button
                type="button"
                onClick={onPrevious}
                aria-disabled={first}
                tabIndex={first ? -1 : undefined}
                aria-label="Предыдущее фото"
                className={`${arrow} left-3`}
            >
                <ChevronLeft size={22} />
            </button>
            <button
                type="button"
                onClick={onNext}
                aria-disabled={last}
                tabIndex={last ? -1 : undefined}
                aria-label="Следующее фото"
                className={`${arrow} right-3`}
            >
                <ChevronRight size={22} />
            </button>
        </>
    );
}

export default function CarPhotosGallery({ photos, onUpdatePhotos }: Props) {
    const viewerRef = useRef<HTMLDialogElement>(null);
    const {
        activeIndex,
        setActiveIndex,
        addPhoto,
        confirmRemovePhoto,
        setAsMain,
        prev,
        next,
    } = useCarPhotosGallery({ photos, onUpdatePhotos });

    if (photos.length === 0) {
        return (
            <section className="bg-[var(--card)] border border-[var(--border)]/20 rounded-3xl overflow-hidden transition-colors duration-200">
                <div className="aspect-[16/9] bg-[var(--bg-elevated)] flex flex-col items-center justify-center gap-4">
                    <ImageIcon className="w-16 h-16 text-[var(--text-dim)]" strokeWidth={1.5} />

                    <label className="cursor-pointer bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] text-sm px-5 py-2.5 rounded-xl transition-all duration-200 flex items-center gap-2 active:scale-95 [html[data-theme=dark]_&]:shadow-[0_0_12px_rgba(57,255,20,0.25)]">
                        <Plus size={16} />
                        Добавить фото
                        <input type="file" accept="image/*" className="hidden" onChange={addPhoto} />
                    </label>
                </div>
            </section>
        );
    }

    const photo = photos[activeIndex];
    const photoLabel = `Фото ${activeIndex + 1}`;
    const arrows = <PhotoArrows activeIndex={activeIndex} count={photos.length} onPrevious={prev} onNext={next} />;
    const counter = `${activeIndex + 1} / ${photos.length}`;

    return (
        <section className="bg-[var(--card)] border border-[var(--border)]/20 rounded-3xl overflow-hidden transition-colors duration-200">
            <div className="relative aspect-[16/9] bg-black">
                <button
                    type="button"
                    aria-label="Открыть фото на весь экран"
                    aria-haspopup="dialog"
                    onClick={() => viewerRef.current?.showModal()}
                    className="absolute inset-0 w-full"
                >
                    <Image src={photo} alt={photoLabel} fill unoptimized className="object-cover" />
                    <span className={`${overlayButton} absolute left-3 top-3`}>
                        <Maximize size={18} />
                    </span>
                </button>

                {arrows}

                <div className="absolute right-3 top-3 flex items-center gap-2">
                    {activeIndex !== 0 && (
                        <button
                            type="button"
                            onClick={() => setAsMain(activeIndex)}
                            className="rounded-lg bg-black/60 px-3 py-1.5 text-xs text-white transition-colors hover:bg-black/85"
                        >
                            Сделать главным
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => confirmRemovePhoto(activeIndex)}
                        aria-label="Удалить фото"
                        className="grid size-8 place-items-center rounded-lg bg-[var(--danger)] text-white transition-opacity hover:opacity-90"
                    >
                        <Trash2 size={15} />
                    </button>
                </div>

                <div className="absolute bottom-3 left-3 rounded-lg bg-black/60 px-2.5 py-1 text-xs font-medium text-white" aria-live="polite">
                    {counter}
                </div>
            </div>

            <div className="p-4 border-t border-[var(--border)]/20 bg-transparent">
                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                    {photos.map((item, index) => {
                        const isActive = index === activeIndex;

                        return (
                            <button
                                key={index}
                                type="button"
                                aria-label={`Фото ${index + 1}`}
                                aria-current={isActive ? 'true' : undefined}
                                onClick={() => setActiveIndex(index)}
                                className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition duration-200 ${
                                    isActive
                                        ? 'border-[var(--btn-primary)] opacity-100'
                                        : 'border-transparent opacity-60 hover:opacity-100'
                                }`}
                            >
                                <Image src={item} alt="" fill unoptimized className="object-cover" />
                                {index === 0 && (
                                    <span className="absolute bottom-0.5 left-0.5 rounded bg-[var(--btn-primary)] px-1 text-[9px] font-bold text-[var(--btn-primary-text)] shadow-sm">
                                        Глав
                                    </span>
                                )}
                            </button>
                        );
                    })}

                    <label className="flex h-14 w-20 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-[var(--text-dim)]/50 text-[var(--text-dim)] transition-all duration-200 hover:border-[var(--btn-primary)] hover:text-[var(--btn-primary)] active:scale-95">
                        <Plus size={20} />
                        <input type="file" accept="image/*" aria-label="Добавить фото" className="hidden" onChange={addPhoto} />
                    </label>
                </div>
            </div>

            <dialog
                ref={viewerRef}
                aria-label="Полноэкранный просмотр фото автомобиля"
                className={`${styles.viewer} fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-black p-0 text-white`}
                onKeyDown={event => {
                    if (event.key === 'ArrowLeft') {
                        event.preventDefault();
                        prev();
                    }

                    if (event.key === 'ArrowRight') {
                        event.preventDefault();
                        next();
                    }
                }}
            >
                <div className="relative h-full w-full">
                    <Image src={photo} alt={photoLabel} fill unoptimized className="object-contain" />

                    <button
                        type="button"
                        autoFocus
                        aria-label="Закрыть полноэкранный просмотр"
                        onClick={() => viewerRef.current?.close()}
                        className={`${overlayButton} absolute right-3 top-3`}
                    >
                        <X size={22} />
                    </button>

                    {arrows}

                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1.5 text-sm" aria-live="polite">
                        {counter}
                    </div>
                </div>
            </dialog>
        </section>
    );
}
