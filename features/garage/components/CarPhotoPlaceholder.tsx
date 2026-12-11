import Image from 'next/image';
import { getCarPhotoPlaceholder } from '../lib/carPhotoPlaceholder';

export default function CarPhotoPlaceholder({ bodyClass }: { bodyClass?: string }) {
    const sketch = getCarPhotoPlaceholder(bodyClass);

    return (
        <div className="grid h-full grid-rows-[minmax(0,1fr)] place-items-center bg-[#edf4f6] px-3 py-2 [html[data-theme=dark]_&]:bg-[#172025]">
            <Image
                src={sketch.src}
                alt=""
                width={sketch.width}
                height={sketch.height}
                unoptimized
                className="h-full min-h-0 w-full max-w-sm object-contain opacity-80 [html[data-theme=dark]_&]:opacity-75 [html[data-theme=dark]_&]:invert"
            />
        </div>
    );
}
