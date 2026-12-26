import type { ReactNode } from 'react';
import { CatalogRulesGate } from '@/features/catalog/components/CatalogPurchaseNotice';

export default async function CatalogLayout({ children, params }: {
    children: ReactNode;
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    return <CatalogRulesGate carId={id}>{children}</CatalogRulesGate>;
}
