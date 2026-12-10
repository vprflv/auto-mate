import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { getAdministratorAccess } from '@/features/admin/lib/adminAccountAccess';
import AdminShell from './AdminShell';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
    const access = await getAdministratorAccess(await headers());
    if (access.status === 401) redirect('/login?next=wrkspacr');
    if (access.status !== 200) notFound();

    return <AdminShell user={access.profile}>{children}</AdminShell>;
}
