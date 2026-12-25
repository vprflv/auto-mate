import AddServiceForm from '@/features/garage/add/components/AddServiceForm';

export default async function AddServicePage({ params, searchParams }: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ preparation?: string | string[] }>;
}) {
    const [{ id }, { preparation }] = await Promise.all([params, searchParams]);
    return <AddServiceForm carId={id} openPreparation={preparation === '1'} />;
}
