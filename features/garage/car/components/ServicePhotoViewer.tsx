import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

export default function ServicePhotoViewer({ photos }: { photos: string[] }) {
    const [activeIndex, setActiveIndex] = useState<number | null>(null);
    const dialogRef = useRef<HTMLDialogElement>(null);
    const activePhoto = activeIndex === null ? undefined : photos[activeIndex];
    const isOpen = Boolean(activePhoto);

    useEffect(() => {
        if (!isOpen) return;
        const dialog = dialogRef.current;
        if (!dialog) return;
        dialog.showModal();
        return () => dialog.close();
    }, [isOpen]);

    function close() {
        setActiveIndex(null);
    }

    function move(offset: number) {
        setActiveIndex(index => index === null ? null : (index + offset + photos.length) % photos.length);
    }

    if (photos.length === 0) return null;

    return (
        <div className="mt-4 border-t border-[var(--border)]/20 pt-4">
            <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-medium text-[var(--text-muted)]">Фото</p>
                <span className="text-xs text-[var(--text-dim)]">{photos.length} фото</span>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {photos.map((photo, index) => (
                    <button
                        key={index}
                        type="button"
                        onClick={() => setActiveIndex(index)}
                        aria-haspopup="dialog"
                        className="group relative aspect-square overflow-hidden rounded-xl border border-[var(--border)]/30 bg-[var(--bg-elevated)] transition-all hover:border-[var(--link)]/50 hover:shadow-md active:scale-[0.98]"
                    >
                        <Image src={photo} alt={`Фото ${index + 1}`} fill unoptimized
                            className="object-cover transition-transform group-hover:scale-105" />
                    </button>
                ))}
            </div>

            <dialog
                ref={dialogRef}
                aria-label="Фото обслуживания"
                onCancel={event => {
                    event.preventDefault();
                    event.stopPropagation();
                    close();
                }}
                onKeyDown={event => {
                    if (photos.length < 2) return;
                    if (event.key === 'ArrowLeft') move(-1);
                    if (event.key === 'ArrowRight') move(1);
                }}
                onClick={event => {
                    if (event.target === event.currentTarget) close();
                }}
                className="fixed inset-0 m-auto h-[calc(100dvh-2rem)] max-h-none w-[calc(100vw-2rem)] max-w-none overflow-hidden bg-transparent p-0 text-white backdrop:bg-black/80 backdrop:backdrop-blur-sm sm:h-[calc(100dvh-4rem)] sm:w-[calc(100vw-4rem)]"
            >
                {activePhoto && activeIndex !== null && (
                    <Image src={activePhoto} alt={`Фото ${activeIndex + 1}`} fill unoptimized className="pointer-events-none object-contain" />
                )}
                <button type="button" onClick={close} aria-label="Закрыть галерею" autoFocus
                    className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-black/60 hover:bg-black/80">
                    <X size={20} aria-hidden="true" />
                </button>
                {photos.length > 1 && activeIndex !== null && (
                    <>
                        <button type="button" onClick={() => move(-1)} aria-label="Предыдущее фото"
                            className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/60 hover:bg-black/80">
                            <ChevronLeft size={24} aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => move(1)} aria-label="Следующее фото"
                            className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/60 hover:bg-black/80">
                            <ChevronRight size={24} aria-hidden="true" />
                        </button>
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1.5 text-xs">
                            {activeIndex + 1} / {photos.length}
                        </div>
                    </>
                )}
            </dialog>
        </div>
    );
}
