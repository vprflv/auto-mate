'use client';

import { useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import type { CarCatalogPreference } from '@/types';
import { requestCarCatalogReview, saveCarCatalogPreference } from '@/features/admin/lib/system-store/carCatalogReview';
import { CatalogModificationPicker } from '@/features/garage/add/components/CatalogModificationPicker';
import { useCarCatalog } from '@/features/garage/add/hooks/useCarCatalog';
import { catalogPreferenceFor, catalogReviewVersion } from '../lib/catalogVehicleSelection';
import type { CatalogArticle, CatalogNode, CatalogSection } from '@/types/catalog/catalog';
import type { PartSectionIconProps } from '@/features/garage/parts/components/CarPartsSectionCard';
import { FLUID_FILL_CAPACITY_NOTICE, getNodeFluidCategory } from '../lib/fluidFillCapacities';
import { findNodePath } from '../lib/findNodeName';
import { CatalogSectionLinks } from './CatalogSectionLinks';
import FillCapacityDetails, { FillCapacityRows } from './FillCapacityDetails';
import CatalogSubsectionCards from './CatalogSubsectionCards';
import { useCatalogArticleDialog } from '../hooks/useCatalogArticleDialog';
import { CatalogArticleDialog } from './article-card/CatalogArticleDialog';
import CatalogTree from '@/features/catalog/components/CatalogTree';
import CatalogHeader from './CatalogHeader';
import CatalogArticlesHeader from './CatalogArticlesHeader';
import CatalogEmpty from './CatalogEmpty';
import CatalogArticleCard from './CatalogArticleCard';
import { CatalogPartRow } from './article-card/CatalogPartRow';
import { useCatalogPage } from '@/features/catalog/hooks/useCatalogPage';
import SaveToCatalogModal from "@/features/catalog/components/SaveToCatalogModal";
import Link from "next/link";
import styles from './CatalogPageView.module.css';

type Props = {
    carId: string;
    section?: CatalogSection;
};

export default function CatalogPageView({ carId, section = 'parts' }: Props) {
    return <VehicleCatalogView key={JSON.stringify([carId, section])} carId={carId} section={section} />;
}

function VehicleCatalogView({ carId, section }: Required<Props>) {
    const isFluids = section === 'fluids';
    const catalogPath = `/garage/${carId}/catalog`;
    const {
        car,
        catalog,
        error,
        isLoading,
        isFetching,
        refresh,
        search,
        setSearch,
        selectedNodeId,
        selectedPathIds,
        expansionControl,
        setSelectedNodeId,
        filteredArticles,
        selectedNode,
        isAlreadyAdded,
        addToPersonal,
        removeFromPersonal,
        partToSave,
        closeSaveModal,
        finishSavingPart,
    } = useCatalogPage(carId, section);
    const [choiceMode, setChoiceMode] = useState<'list' | 'all' | null>(null);
    const [choiceError, setChoiceError] = useState('');
    const { models, loaded: catalogLoaded } = useCarCatalog();
    const readyModels = models.filter(model => model.verified && model.modifications?.length);

    function openChoice(mode: 'list' | 'all' | null) {
        setChoiceError('');
        setChoiceMode(mode);
    }

    async function choose(preference: CarCatalogPreference) {
        try {
            if (!await saveCarCatalogPreference(carId, preference)) {
                toast.warning('Модификация сохранена. Отправить заявку на проверку не удалось. Повторите выбор этой карточки, чтобы отправить её снова.');
            }
            setSearch('');
            setSelectedNodeId(null);
            openChoice(null);
        } catch (error) {
            setChoiceError(error instanceof Error ? error.message : 'Не удалось сохранить выбор.');
        }
    }

    async function waitForReview() {
        if (!car) return;
        try {
            await requestCarCatalogReview(car.id);
            setChoiceError('');
            setChoiceMode(null);
        } catch (error) {
            setChoiceError(error instanceof Error ? error.message : 'Не удалось отправить данные на модерацию.');
        }
    }
    const [selectedArticle, setSelectedArticle] = useState<{ article: CatalogArticle; oemItems?: CatalogArticle[] } | null>(null);
    const articleDialog = useCatalogArticleDialog();

    function showArticle(article: CatalogArticle, oemItems?: CatalogArticle[]) {
        setSelectedArticle({ article, oemItems });
        articleDialog.open();
    }

    const selectedModification = catalog?.selectedModification;
    const options = catalog?.modificationOptions ?? [];
    const waiting = Boolean(car?.catalogAwaitingReview && car.catalogAwaitingReview === catalogReviewVersion(car));
    const selectedYears = [...new Set([selectedModification?.year, selectedModification?.yearEnd].filter(Boolean))].join('–');
    const oemCards = filteredArticles.filter(article =>
        article.isOem || article.canSave === false
    );
    const otherParts = new Map(
        filteredArticles
            .flatMap(article => [
                ...(!article.isOem && article.canSave !== false ? [article] : []),
                ...(article.variants ?? []),
            ])
            .map(article => [article.id, article] as const)
    );

    if (!car) {
        return (
            <div data-carr-light-palette className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[var(--text-muted)]">
                Машина не найдена
            </div>
        );
    }

    if (isLoading || !catalogLoaded) {
        return (
            <div data-carr-light-palette className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[var(--text-muted)]">
                Загружаем каталог...
            </div>
        );
    }

    if (choiceMode === 'all') {
        return (
            <div data-carr-light-palette className="p-6">
                {choiceError && <p role="alert" className="mx-auto mb-4 max-w-3xl text-sm text-[var(--danger)]">{choiceError}</p>}
                <CatalogModificationPicker models={readyModels} reason="skip" backLabel="Вернуться к общему каталогу"
                    onBack={() => openChoice(null)} onChoose={match => choose(catalogPreferenceFor(match))}
                    onNoMatch={catalog?.source === 'master' || catalog?.source === 'master-selected' ? undefined : waitForReview} />
            </div>
        );
    }

    if (choiceMode === 'list' || (!waiting && catalog?.source === 'master-choice')) {
        return (
            <div data-carr-light-palette className={`${styles.state} mx-auto max-w-2xl space-y-5 p-6 text-[var(--text)]`}>
                <h1 className="text-2xl font-semibold">Выберите модификацию для общего каталога</h1>
                <p className="text-sm text-[var(--text-muted)]">Выбор сохранится для этого автомобиля. Сверьте двигатель, КПП и годы выпуска.</p>
                {choiceError && <p role="alert" className="text-sm text-[var(--danger)]">{choiceError}</p>}
                <ul className="space-y-2">
                    {options.map(option => {
                        const years = [...new Set([option.year, option.yearEnd].filter(Boolean))].join('–');
                        const details = [years, option.bodyCode, option.engine, option.transmission].filter(Boolean).join(' · ');
                        return (
                            <li key={option.value}>
                                <button type="button" onClick={() => choose(option.preference)}
                                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 text-left hover:border-[var(--link)]">
                                    <span className="block font-medium">{option.modelName} · {option.name}</span>
                                    {details && <span className="text-sm text-[var(--text-muted)]">{details}</span>}
                                </button>
                            </li>
                        );
                    })}
                </ul>
                <div className="flex flex-wrap items-center gap-4">
                    <button type="button" onClick={() => openChoice('all')} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium hover:border-[var(--link)]">
                        Выбрать из всего каталога
                    </button>
                    {choiceMode === 'list' && <button type="button" onClick={() => openChoice(null)} className="text-sm text-[var(--link)]">Отмена</button>}
                    <Link href={`/garage/${carId}`} className="text-sm text-[var(--link)]">Вернуться к автомобилю</Link>
                </div>
            </div>
        );
    }

    if (catalog?.source === 'master-pending' || (waiting && catalog?.source === 'master-choice')) {
        return (
            <div data-carr-light-palette className={`${styles.state} mx-auto max-w-xl space-y-4 p-6 text-[var(--text)]`}>
                <h1 className="text-2xl font-semibold">{waiting || !readyModels.length ? 'Подходящей модификации пока нет' : 'Выберите модификацию для общего каталога'}</h1>
                <p className="text-[var(--text-muted)]">
                    {waiting || !readyModels.length
                        ? 'Подбор совместимых деталей появится, когда модератор добавит подходящую карточку или свяжет автомобиль с существующей.'
                        : 'Для данных автомобиля нет подходящих вариантов. Проверьте, есть ли нужная карточка в общем каталоге.'}
                </p>
                {choiceError && <p role="alert" className="text-sm text-[var(--danger)]">{choiceError}</p>}
                {readyModels.length > 0 && <button type="button" onClick={() => openChoice('all')} className="block rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium hover:border-[var(--link)]">Выбрать из всего каталога</button>}
                <Link href={`/garage/${carId}`} className="block text-[var(--link)]">Вернуться к автомобилю</Link>
            </div>
        );
    }

    if (!catalog) {
        return (
            <div data-carr-light-palette className={`${styles.state} mx-auto max-w-xl space-y-4 p-6 text-[var(--text)]`}>
                <h1 className="text-xl font-semibold">
                    Не удалось загрузить каталог
                </h1>

                <p className="break-words text-sm text-[var(--text-muted)]">
                    {error instanceof Error
                        ? error.message
                        : 'Данные каталога не получены.'}
                </p>

                <button
                    type="button"
                    onClick={() => void refresh()}
                    disabled={isFetching}
                    className="rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-sm text-[var(--btn-primary-text)] disabled:opacity-50"
                >
                    {isFetching ? 'Загружаем…' : 'Повторить'}
                </button>
            </div>
        );
    }

    const sectionIcons = new Map<string, PartSectionIconProps>();
    function indexSectionIcons(nodes: CatalogNode[], parentName?: string) {
        for (const node of nodes) {
            sectionIcons.set(node.id, { name: node.name, subcategoryId: node.id, parentName });
            if (node.children?.length) indexSectionIcons(node.children, node.name);
        }
    }
    if (otherParts.size) indexSectionIcons(catalog.nodes);

    function sectionIconFor(part: CatalogArticle) {
        const placements = part.nodeIds?.length ? part.nodeIds : [part.nodeId];
        const nodeId = selectedNodeId && placements.includes(selectedNodeId)
            ? selectedNodeId
            : placements.find(id => sectionIcons.has(id)) ?? part.nodeId;
        return sectionIcons.get(nodeId);
    }

    const fillCapacities = selectedNode?.fillCapacities ?? [];
    const fluidCategory = selectedNode && 'fluidCategory' in selectedNode ? selectedNode.fluidCategory : undefined;
    const isEngineOil = fluidCategory === 'engineOil' ||
        (fluidCategory === undefined && !!catalog && !!selectedNode &&
            findNodePath(catalog.nodes, selectedNode.id).some(title => getNodeFluidCategory({ title }) === 'engineOil'));
    const engineOilVolume = isEngineOil
        ? fillCapacities.find(option => option.method === 'unspecified') ??
          fillCapacities.find(option => option.method === 'withFilter') ??
          fillCapacities.find(option => option.method === 'full')
        : undefined;
    const visibleFillCapacities = engineOilVolume ? [engineOilVolume] : fillCapacities.filter(option =>
        option.method !== 'unspecified' ||
        !fillCapacities.some(other => other.method !== 'unspecified' && other.liters === option.liters)
    );

    const searching = Boolean(search.trim());
    const subsectionNode = !searching && selectedNode?.children?.length ? selectedNode : undefined;
    const showPositions = !subsectionNode || filteredArticles.length > 0;
    const positionsTitle = searching ? 'Результаты поиска'
        : subsectionNode ? 'Позиции раздела'
            : selectedNode?.name ?? (isFluids ? 'Все масла и жидкости' : 'Все запчасти');

    return (
        <div data-carr-light-palette className={`${styles.page} min-h-screen bg-[var(--bg)] text-[var(--text)]`}>
            {partToSave && (
                <SaveToCatalogModal
                    key={partToSave.article.id}
                    carId={carId}
                    article={partToSave.article}
                    catalogPath={partToSave.catalogPath}
                    onClose={closeSaveModal}
                    onSaved={finishSavingPart}
                />
            )}

            <CatalogHeader
                car={car}
                section={section}
                search={search}
                onSearch={setSearch}
                onRefresh={refresh}
                isFetching={isFetching}
                showDisclaimer={
                    catalog.source === 'ai' ||
                    catalog.source === 'mock'
                }
            />

            {selectedModification && (
                <div role="status" className={`${styles.modification} space-y-1 border-b border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 text-sm md:px-6`}>
                    <p className="font-semibold">{car.catalogModeratorApproval ? 'Подтверждена модератором' : 'Выбрано вами'} · {selectedModification.name}{selectedYears ? ` · ${selectedYears}` : ''}</p>
                    {selectedModification.differences.length > 0 && (
                        <ul className="list-disc space-y-1 pl-5 text-[var(--text-muted)]">
                            {selectedModification.differences.map(difference => <li key={difference}>{difference}</li>)}
                        </ul>
                    )}
                </div>
            )}

            <div className={`${styles.toolbar} flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3 md:px-6`}>
                <CatalogSectionLinks section={section} partsHref={catalogPath} fluidsHref={`${catalogPath}/fluids`} />
                <button type="button" onClick={() => openChoice(options.length ? 'list' : 'all')}
                    className={`${styles.switchModification} rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-medium hover:border-[var(--link)]`}>
                    Сменить модификацию
                </button>
                <Link
                    href={`/garage/${carId}?section=catalog`}
                    className={`${styles.personalLink} inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-[var(--link)] transition-colors hover:bg-[var(--bg-elevated)]`}
                >
                    Открыть личный каталог
                    <span aria-hidden="true">→</span>
                </Link>
            </div>



            <div className={`${styles.layout} flex flex-col md:flex-row`}>
                <aside className={`${styles.sidebar} max-h-[40vh] overflow-y-auto border-b border-[var(--border)] bg-[var(--bg)] p-4 md:max-h-none md:w-72 md:border-b-0 md:border-r`}>
                    <p className={`${styles.sidebarTitle} mb-3 text-xs uppercase tracking-wider text-[var(--text-dim)]`}>
                        Разделы
                    </p>


                    <CatalogTree
                        nodes={catalog.nodes}
                        selectedNodeId={selectedNodeId}
                        selectedPathIds={selectedPathIds}
                        expansionControl={expansionControl}
                        onSelect={setSelectedNodeId}
                    />
                </aside>

                <main className={`${styles.results} flex-1 p-4 md:p-6`}>
                    {subsectionNode && (
                        <CatalogSubsectionCards node={subsectionNode} articles={catalog.articles} onOpen={setSelectedNodeId} />
                    )}
                    {showPositions && <CatalogArticlesHeader title={positionsTitle} count={filteredArticles.length} />}

                    {isFluids && !searching && visibleFillCapacities.length > 0 && (
                        <FillCapacityDetails key={selectedNodeId ?? undefined} className="mb-3 md:w-1/2">
                            <FillCapacityRows options={visibleFillCapacities} hideMethod={Boolean(engineOilVolume)} />
                            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm leading-relaxed text-amber-950 [html[data-theme=dark]_&]:border-amber-400/30 [html[data-theme=dark]_&]:bg-amber-400/10 [html[data-theme=dark]_&]:text-amber-200">
                                <TriangleAlert aria-hidden="true" className="mt-1 size-4 shrink-0" />
                                <p>{FLUID_FILL_CAPACITY_NOTICE}</p>
                            </div>
                        </FillCapacityDetails>
                    )}

                    {showPositions && (filteredArticles.length === 0 ? (
                        <CatalogEmpty
                            search={search}
                            section={section}
                            onClear={
                                search
                                    ? () => setSearch('')
                                    : undefined
                            }
                        />
                    ) : (
                        <div className="space-y-6">
                            {oemCards.length > 0 && (
                                <section className="space-y-3">
                                    <h3 className="text-sm font-semibold text-[var(--text)]">Оригинальные детали</h3>
                                    <div className={`${styles.partsGrid} grid gap-3`}>
                                        {oemCards.map(art => (
                                            <CatalogArticleCard
                                                isAlreadyAdded={isAlreadyAdded}
                                                key={art.id}
                                                section={section}
                                                article={art}
                                                onShowDetails={items => showArticle(art, items)}
                                                onAdd={addToPersonal}
                                                onRemove={removeFromPersonal}
                                            />
                                        ))}
                                    </div>
                                </section>
                            )}
                            {otherParts.size > 0 && (
                                <section className="space-y-3">
                                    <h3 className="text-sm font-semibold text-[var(--text)]">
                                        {isFluids ? 'Масла и жидкости' : 'Аналоги и другие детали'}
                                    </h3>
                                    <div className={`${styles.partsGrid} grid gap-3`}>
                                        {[...otherParts.values()].map(part => (
                                            <CatalogPartRow
                                                key={part.id}
                                                article={part}
                                                section={section}
                                                sectionIcon={sectionIconFor(part)}
                                                onShowDetails={() => showArticle(part)}
                                                originalNumber={part.originalNumbers?.join(' / ') ?? ''}
                                                alreadyAdded={isAlreadyAdded(part)}
                                                onAdd={() => addToPersonal(part)}
                                                onRemove={() => removeFromPersonal(part)}
                                            />
                                        ))}
                                    </div>
                                </section>
                            )}
                        </div>
                    ))}
                    {articleDialog.isOpen && selectedArticle && (
                        <CatalogArticleDialog
                            dialogRef={articleDialog.dialogRef}
                            article={selectedArticle.article}
                            section={section}
                            oemItems={selectedArticle.oemItems}
                            isAlreadyAdded={isAlreadyAdded}
                            onTogglePersonal={item => {
                                if (isAlreadyAdded(item)) void removeFromPersonal(item);
                                else {
                                    articleDialog.close();
                                    addToPersonal(item);
                                }
                            }}
                            catalogArticles={isFluids ? filteredArticles : catalog.articles}
                            onClose={articleDialog.close}
                        />
                    )}
                </main>
            </div>
        </div>
    );
}
