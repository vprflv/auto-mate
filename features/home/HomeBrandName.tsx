import { brand } from '@/features/lib/brand';

export default function HomeBrandName() {
    return <span className="[html[data-theme=dark]_&]:text-[var(--link)]">{brand.name}</span>;
}
