'use client';

import { useState, type ReactNode } from 'react';
import Image from 'next/image';

type Props = {
    src?: string;
    placeholder?: ReactNode;
    children?: ReactNode;
};

export default function PartCardPhoto({
    src,
    placeholder,
    children,
}: Props) {
    const [failed, setFailed] = useState(false);

    return (
        <span className="relative grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]">
            {src && !failed ? (
                <Image
                    src={src}
                    alt=""
                    fill
                    unoptimized
                    className="object-contain p-3"
                    onError={() => setFailed(true)}
                />
            ) : placeholder ?? (
                <span className="relative size-20 sm:size-24">
                    <Image src="/images/parts-photo-placeholder.webp" alt="" fill unoptimized className="object-contain" />
                </span>
            )}
            {children}
        </span>
    );
}
