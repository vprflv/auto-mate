import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { getAdministratorAccess } from '@/features/admin/lib/adminAccountAccess';
import { buildModelCatalogHref } from '@/features/admin/catalog/lib/catalogFilters';
import { publishedModificationHref } from '@/features/admin/catalog/lib/publishedModificationHref';
import { CatalogSectionLinks } from '@/features/catalog/components/CatalogSectionLinks';
import { findNodePath } from '@/features/catalog/lib/findNodeName';
import { formatFillCapacity, formatFluidFillOption } from '@/features/catalog/lib/fluidFillCapacities';
import { getSharedCatalog, readSharedCatalogSection } from '@/features/catalog/lib/sharedCatalogServer';
import { resolveCatalogPreference } from '@/features/catalog/lib/catalogVehicleSelection';
import type { CatalogArticle, CatalogNode } from '@/types/catalog/catalog';

type Props = {
    params: Promise<{ brand: string; model: string; modification: string }>;
    searchParams: Promise<{ section?: string | string[]; mode?: string | string[] }>;
};

function ArticleInfo({ article }: { article: CatalogArticle }) {
    return (
        <div className="min-w-0 space-y-0.5">
            <p className="break-words font-medium">{article.name}</p>
            <p className="break-words text-sm text-[var(--text-muted)]">
                {[article.brand, article.oem, article.fluidSpec].filter(Boolean).join(' · ')}
                {article.packageVolumeLiters !== undefined && <> · {formatFillCapacity(article.packageVolumeLiters)}</>}
            </p>
            {article.appliesToCurrentCar === false && <p className="text-sm text-[var(--text-muted)]">Применимость к этой модификации не подтверждена</p>}
        </div>
    );
}

function collectFillVolumes(nodes: CatalogNode[]): { id: string; name: string; options: NonNullable<CatalogNode['fillCapacities']> }[] {
    return nodes.flatMap(node => [
        ...(node.fillCapacities?.length ? [{ id: node.id, name: node.name, options: node.fillCapacities }] : []),
        ...collectFillVolumes(node.children ?? []),
    ]);
}

export default async function PublishedModificationPage({ params, searchParams }: Props) {
    const access = await getAdministratorAccess(await headers());
    if (access.status === 401) redirect('/login?next=wrkspacr');
    if (access.status !== 200) notFound();

    const { brand, model, modification } = await params;
    const query = await searchParams;
    const preference = { brandSlug: brand, modelSlug: model, modificationId: modification };
    const selected = query.mode === 'selected';
    const section = query.section === 'fluids' ? 'fluids' : 'parts';
    const release = await getSharedCatalog();
    const choice = release && resolveCatalogPreference(preference, release.models);
    if (!release || !choice) notFound();
    const content = await readSharedCatalogSection(release, preference, section, selected);
    if (!content) notFound();

    const volumes = section === 'fluids' ? collectFillVolumes(content.nodes) : [];
    const modelPath = `/wrkspacr/catalog/${encodeURIComponent(brand)}/${encodeURIComponent(model)}`;
    const editorHref = buildModelCatalogHref(modelPath, '', section);
    return (
        <div className="mx-auto max-w-5xl space-y-6">
            <nav aria-label="Каталог деталей" className="flex flex-wrap gap-4 text-sm text-[var(--link)]">
                <Link href={editorHref} className="font-semibold hover:underline">Открыть редактор модели</Link>
                <Link href="/wrkspacr/catalog" className="hover:underline">Все модели</Link>
            </nav>
            <header className="space-y-2">
                <h1 className="break-words text-2xl font-bold">{choice.model.brandName} {choice.model.modelName}</h1>
                <p className="break-words font-medium">{choice.modification.name}</p>
                <p className="text-sm text-[var(--text-muted)]">Опубликованная модификация</p>
            </header>
            <CatalogSectionLinks section={section} partsHref={publishedModificationHref(preference, selected)}
                fluidsHref={publishedModificationHref(preference, selected, 'fluids')} />
            {volumes.length > 0 && <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
                <h2 className="font-semibold">Справочные заправочные объёмы</h2>
                <dl className="space-y-2">
                    {volumes.map(({ id, name, options }) => <div key={id} className="text-sm">
                        <dt className="font-medium">{name}</dt>
                        <dd className="text-[var(--text-muted)]">{options.map(formatFluidFillOption).join(' · ')}</dd>
                    </div>)}
                </dl>
            </section>}
            {content.articles.length ? <ul className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--card)]">
                {content.articles.map(article => {
                    const paths = [...new Set((article.nodeIds ?? [article.nodeId])
                        .map(id => findNodePath(content.nodes, id).join(' → ')).filter(Boolean))];
                    return <li key={article.id} className="space-y-2 px-4 py-3">
                        {paths.length > 0 && <p className="text-xs text-[var(--text-muted)]">{paths.join(' · ')}</p>}
                        <ArticleInfo article={article} />
                        {!!article.variants?.length && <details>
                            <summary className="w-fit cursor-pointer text-sm text-[var(--link)]">Аналоги ({article.variants.length})</summary>
                            <ul className="mt-2 space-y-2 border-l border-[var(--border)] pl-3">
                                {article.variants.map(variant => <li key={variant.id}><ArticleInfo article={variant} /></li>)}
                            </ul>
                        </details>}
                    </li>;
                })}
            </ul> : <p className="text-sm text-[var(--text-muted)]">В этом разделе пока нет опубликованных позиций.</p>}
        </div>
    );
}
