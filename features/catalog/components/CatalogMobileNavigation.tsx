import { ArrowLeft } from 'lucide-react';
import { MobilePartsCategories } from '@/features/garage/parts/components/CarPartsNavigation';
import type { CatalogNode } from '@/types/catalog/catalog';

type Props = {
    categories: CatalogNode[];
    path: CatalogNode[];
    categoryLabel: string;
    onOpen: (id: string) => void;
};

export default function CatalogMobileNavigation({ categories, path, categoryLabel, onOpen }: Props) {
    const current = path.at(-1);
    const parent = path.at(-2);

    return (
        <div className="md:hidden">
            <MobilePartsCategories
                categories={categories.map(node => ({ id: node.id, label: node.name }))}
                activeCategory={path[0]?.id ?? null}
                label={categoryLabel}
                className=""
                onOpenCategory={onOpen}
            />
            {parent && (
                <button type="button" onClick={() => onOpen(parent.id)} aria-label={`Назад к разделу «${parent.name}»`}
                    className="flex min-h-11 max-w-full items-center gap-2 text-left text-sm font-medium text-[var(--link)]">
                    <ArrowLeft size={17} className="shrink-0" aria-hidden="true" />
                    <span className="wrap-anywhere">{parent.name}</span>
                </button>
            )}
            {!current && categories.length > 0 && (
                <p className="py-5 text-center text-base font-medium">Выберите категорию</p>
            )}
        </div>
    );
}
