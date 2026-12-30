'use client';

import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { CarFluidItem } from '@/types/oil';
import { createClientId } from '@/lib/createClientId';

type UseEditFluidModalProps = {
    item: CarFluidItem;
    onClose: () => void;
    onSave: (item: CarFluidItem) => boolean | void;
};

const MAX_PHOTOS = 5;

function getInitialPhotos(item: CarFluidItem): string[] {
    if (Array.isArray(item.photos)) {
        return item.photos.filter(Boolean).slice(0, MAX_PHOTOS);
    }
    const legacyPhoto = (item as CarFluidItem & { photo?: string }).photo;
    return legacyPhoto ? [legacyPhoto] : [];
}

async function compressImage(file: File): Promise<string> {
    const maxSize = 1000;
    const quality = 0.8;

    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => {
            const image = new Image();

            image.onload = () => {
                let { width, height } = image;

                if (width > maxSize || height > maxSize) {
                    const scale = Math.min(
                        maxSize / width,
                        maxSize / height
                    );

                    width = Math.round(width * scale);
                    height = Math.round(height * scale);
                }

                const canvas = document.createElement('canvas');

                canvas.width = width;
                canvas.height = height;

                const context = canvas.getContext('2d');

                if (!context) {
                    reject(new Error('Не удалось создать canvas'));
                    return;
                }

                context.drawImage(
                    image,
                    0,
                    0,
                    width,
                    height
                );

                resolve(
                    canvas.toDataURL('image/jpeg', quality)
                );
            };

            image.onerror = () => {
                reject(
                    new Error('Не удалось загрузить изображение')
                );
            };

            image.src = String(reader.result);
        };

        reader.onerror = () => {
            reject(
                new Error('Не удалось прочитать файл')
            );
        };

        reader.readAsDataURL(file);
    });
}

export function useEditFluidModal({
                                      item,
                                      onClose,
                                      onSave,
                                  }: UseEditFluidModalProps) {
    const [name, setName] = useState(item.name);
    const [brand, setBrand] = useState(item.brand || '');
    const [oemNumber, setOemNumber] = useState(item.oemNumber || '');
    const [spec, setSpec] = useState(item.spec || '');
    const [volume, setVolume] = useState(item.volume || '');

    const [sectionId, setSectionId] = useState(item.sectionId || '');

    const [photos, setPhotos] = useState<string[]>(() => getInitialPhotos(item));
    const [activePhotoIndex, setActivePhotoIndex] =
        useState(0);

    const [isProcessingPhoto, setIsProcessingPhoto] =
        useState(false);

    const handlePhotoChange = async (
        event: ChangeEvent<HTMLInputElement>
    ) => {
        const file = event.target.files?.[0];

        if (!file) {
            return;
        }

        if (!file.type.startsWith('image/')) {
            event.target.value = '';
            return;
        }

        if (photos.length >= MAX_PHOTOS) {
            event.target.value = '';
            return;
        }

        try {
            setIsProcessingPhoto(true);

            const compressedPhoto =
                await compressImage(file);

            setPhotos((prev) => {
                if (prev.length >= MAX_PHOTOS) {
                    return prev;
                }

                const next = [...prev, compressedPhoto];

                setActivePhotoIndex(next.length - 1);

                return next;
            });
        } catch {
            // Оставляем текущие фотографии без изменений.
        } finally {
            setIsProcessingPhoto(false);
            event.target.value = '';
        }
    };

    const selectPhoto = (index: number) => {
        setActivePhotoIndex(index);
    };

    const removePhoto = (index: number) => {
        setPhotos((prev) => {
            const next = prev.filter(
                (_, photoIndex) => photoIndex !== index
            );

            setActivePhotoIndex((currentIndex) => {
                if (next.length === 0) {
                    return 0;
                }

                if (index < currentIndex) {
                    return currentIndex - 1;
                }

                if (currentIndex >= next.length) {
                    return next.length - 1;
                }

                return currentIndex;
            });

            return next;
        });
    };

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();

        if (!name.trim()) return;

        const saved = onSave({
            id: item?.id || createClientId(),
            category: item?.category || 'otherFluid',
            sectionId,
            name: name.trim(),
            brand: brand.trim() || undefined,
            oemNumber: oemNumber.trim() || undefined,
            spec: spec.trim() || undefined,
            volume: volume.trim() || undefined,
            photos: photos.length ? photos : undefined,
        });

        if (saved === false) return;

        onClose();
    };

    return {
        name,
        setName,

        brand,
        setBrand,

        oemNumber,
        setOemNumber,

        spec,
        setSpec,

        volume,
        setVolume,

        sectionId,
        setSectionId,

        photos,
        activePhotoIndex,
        selectPhoto,
        handlePhotoChange,
        removePhoto,
        isProcessingPhoto,

        handleSubmit,
    };
}
