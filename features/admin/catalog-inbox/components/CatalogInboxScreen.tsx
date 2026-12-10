'use client';

import * as React from 'react';
import { systemStore, InboxItem, StoredMasterModel } from '@/features/admin/lib/systemStore';
import { InboxHeader } from './InboxHeader';
import { CarInboxCard } from './CarInboxCard';
import { VinTrainingInboxCard } from './VinTrainingInboxCard';
import { PartInboxCard } from './PartInboxCard';
import { InboxEmptyState } from './InboxEmptyState';
import { AccountCarReviewCard } from './AccountCarReviewCard';
import { useAccountCarReviews } from '../hooks/useAccountCarReviews';

export function CatalogInboxScreen() {
    const [items, setItems] = React.useState<InboxItem[]>([]);
    const [models, setModels] = React.useState<StoredMasterModel[]>([]);
    const [activeTab, setActiveTab] = React.useState<'all' | 'cars' | 'parts'>('all');
    const [page, setPage] = React.useState(1);
    const accountReviews = useAccountCarReviews(page);
    const serverItems = activeTab === 'parts' ? [] : accountReviews.data?.items ?? [];
    const serverCount = accountReviews.data?.total ?? 0;

    const loadInbox = React.useCallback(() => {
        const state = systemStore.getState();
        setItems(state.inbox);
        setModels(state.masterModels);
    }, []);

    React.useEffect(() => {
        loadInbox();

        const onLocalUpdate = () => loadInbox();
        window.addEventListener('system-store-updated', onLocalUpdate);

        const onStorageUpdate = (e: StorageEvent) => {
            if (e.key === 'bm_shared_system_state_v1') {
                loadInbox();
            }
        };
        window.addEventListener('storage', onStorageUpdate);

        return () => {
            window.removeEventListener('system-store-updated', onLocalUpdate);
            window.removeEventListener('storage', onStorageUpdate);
        };
    }, [loadInbox]);

    const handleApprove = (id: string, payload?: any) => {
        systemStore.approveInboxItem(id, payload);
    };

    const handleReject = (id: string) => {
        systemStore.resolveInboxItem(id);
    };

    const serverCarIds = new Set(accountReviews.data?.items.map(item => item.id));
    const localItems = items.filter(item => Object.keys(item.garageCarVersions ?? {}).every(id => !serverCarIds.has(id)));
    const filteredItems = localItems.filter((item) => {
        if (activeTab === 'cars') return item.type === 'car_model';
        if (activeTab === 'parts') return item.type !== 'car_model';
        return true;
    });

    const carTicketsCount = localItems.filter((i) => i.type === 'car_model').length + serverCount;
    const partTicketsCount = localItems.filter((i) => i.type !== 'car_model').length;

    return (
        <div className="space-y-6">
            <InboxHeader
                activeTab={activeTab}
                totalCount={carTicketsCount + partTicketsCount}
                carCount={carTicketsCount}
                partCount={partTicketsCount}
                onSelectTab={setActiveTab}
            />

            <div className="space-y-4">
                {activeTab !== 'parts' && accountReviews.isPending && <p role="status" className="text-sm">Загрузка заявок на автомобили…</p>}
                {activeTab !== 'parts' && accountReviews.isError && <div className="flex gap-2 text-sm">
                    <p role="alert">{accountReviews.error.message}</p>
                    <button type="button" className="text-[var(--link)] hover:underline" onClick={() => void accountReviews.refetch()}>Повторить</button>
                </div>}
                {filteredItems.length > 0 || serverItems.length > 0 ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {serverItems.map(item => <AccountCarReviewCard key={item.id} item={item} />)}
                        {filteredItems.map((item) =>
                            item.vinTraining ? (
                                <VinTrainingInboxCard
                                    key={item.id}
                                    item={item}
                                    models={models}
                                    onReject={handleReject}
                                />
                            ) : item.type === 'car_model' ? (
                                <CarInboxCard
                                    key={item.id}
                                    item={item}
                                    onApprove={handleApprove}
                                    onReject={handleReject}
                                />
                            ) : (
                                <PartInboxCard key={item.id} item={item} />
                            )
                        )}
                    </div>
                ) : (
                    (activeTab === 'parts' || (!accountReviews.isPending && !accountReviews.isError && page === 1)) && <InboxEmptyState />
                )}
                {activeTab !== 'parts' && (page > 1 || (accountReviews.data && page * accountReviews.data.pageSize < serverCount)) &&
                    <div className="flex items-center gap-4 text-sm">
                        <button type="button" disabled={page === 1} className="text-[var(--link)] disabled:opacity-50"
                            onClick={() => setPage(current => current - 1)}>Назад</button>
                        <span>Страница {page}</span>
                        <button type="button" disabled={!accountReviews.data || page * accountReviews.data.pageSize >= serverCount}
                            className="text-[var(--link)] disabled:opacity-50" onClick={() => setPage(current => current + 1)}>Далее</button>
                    </div>}
            </div>
        </div>
    );
}
