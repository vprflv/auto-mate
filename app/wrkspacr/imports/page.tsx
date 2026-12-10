'use client';

import Link from 'next/link';
import { useCatalogImportHistory } from '@/features/admin/catalog/hooks/useCatalogImportHistory';
import { importKindLabels } from '@/features/admin/lib/system-store/catalogImportHistory';
import { formatAdminAccountDate } from '@/features/admin/lib/adminAccountClient';

export default function AdminImportsPage() {
    const history = useCatalogImportHistory();
    return <div className="space-y-5">
        <h1 className="text-2xl font-bold">Импорты</h1>
        <Link href="/wrkspacr/catalog" className="text-sm text-[var(--link)] hover:underline">Открыть формы импорта в каталоге</Link>
        <p className="text-sm text-[var(--text-muted)]">Журнал этого браузера.</p>
        {history?.recent.length ? <ul className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4">
            {history.recent.map((item, index) => <li key={index} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <span>{importKindLabels[item.kind]} · строк {item.rows}</span>
                <span className="text-[var(--text-muted)]">{formatAdminAccountDate(item.at)}</span>
            </li>)}
        </ul> : <p className="text-sm text-[var(--text-muted)]">{history ? 'Импортов в журнале пока нет.' : 'Журнал недоступен.'}</p>}
    </div>;
}
