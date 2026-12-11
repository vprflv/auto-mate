'use client';

import { useState } from 'react';
import { toast } from 'sonner';

type Params = {
    photos: string[];
    onUpdatePhotos: (photos: string[]) => void;
};

function clampPhotoIndex(index: number, count: number) {
    return Math.max(0, Math.min(index, count - 1));
}

export function useCarPhotosGallery({ photos, onUpdatePhotos }: Params) {
    const [selectedIndex, setActiveIndex] = useState(0);
    const activeIndex = clampPhotoIndex(selectedIndex, photos.length);

    const addPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = () => {
            const base64 = reader.result as string;
            const next = [...photos, base64];
            onUpdatePhotos(next);
            setActiveIndex(next.length - 1);
        };
        reader.readAsDataURL(file);
    };

    const removePhoto = (index: number) => {
        const next = photos.filter((_, i) => i !== index);
        onUpdatePhotos(next);

        setActiveIndex(current => clampPhotoIndex(current > index ? current - 1 : current, next.length));
    };

    const confirmRemovePhoto = (index: number) => {
        toast.warning('Удалить это фото?', {
            description: 'Фото будет убрано из галереи автомобиля.',
            duration: Infinity,
            action: {
                label: 'Удалить',
                onClick: () => {
                    removePhoto(index);
                    toast.success('Фото удалено');
                },
            },
            cancel: {
                label: 'Отмена',
                onClick: () => {},
            },
        });
    };

    const setAsMain = (index: number) => {
        if (index === 0) return;
        const next = [...photos];
        const [photo] = next.splice(index, 1);
        next.unshift(photo);
        onUpdatePhotos(next);
        setActiveIndex(0);
    };

    const prev = () => {
        setActiveIndex(current => clampPhotoIndex(clampPhotoIndex(current, photos.length) - 1, photos.length));
    };

    const next = () => {
        setActiveIndex(current => clampPhotoIndex(current + 1, photos.length));
    };

    return {
        activeIndex,
        setActiveIndex,
        addPhoto,
        confirmRemovePhoto,
        setAsMain,
        prev,
        next,
    };
}