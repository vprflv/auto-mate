const levels = {
    low: {
        label: 'Низкий',
        color: 'text-red-700 [html[data-theme=dark]_&]:text-red-400',
    },
    medium: {
        label: 'Средний',
        color: 'text-amber-700 [html[data-theme=dark]_&]:text-amber-400',
    },
    high: {
        label: 'Высокий',
        color: 'text-green-700 [html[data-theme=dark]_&]:text-green-400',
    },
};

function CatalogTrustBadge({ score, position }: { score?: number; position?: string }) {
    if (score === undefined || !Number.isInteger(score) || score < 0 || score > 100) return null;

    const level = score < 50 ? levels.low : score > 80 ? levels.high : levels.medium;

    return (
        <div className={`w-56 max-w-full space-y-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs ${level.color}`}>
            <div aria-hidden="true" className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                <span className="text-[var(--text-muted)]">Индекс доверия</span>
                <strong className="font-semibold tabular-nums">{score}%</strong>
            </div>
            <div
                role="meter"
                aria-label={position ? `Индекс доверия · ${position}` : 'Индекс доверия'}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={score}
                aria-valuetext={`${score}% · ${level.label}`}
                className="h-1.5 overflow-hidden rounded-full bg-[var(--border)]"
            >
                <div className="h-full rounded-full bg-current" style={{ width: `${score}%` }} />
            </div>
            <p aria-hidden="true" className="text-[11px] font-medium">{level.label}</p>
        </div>
    );
}
import { installationKey } from '@/features/catalog/lib/partInstallations';
import { PartInstallationBadge } from '@/features/garage/components/PartInstallationBadge';
import type { CatalogArticle } from '@/types/catalog/catalog';
import { PART_AXLE_LABELS, PART_SIDE_LABELS } from '@/types/partInstallation';


export default function CatalogArticleTrust({ article }: { article: CatalogArticle }) {
    if (!article.trustByInstallation?.length) return <CatalogTrustBadge score={article.compatibilityScore} />;

    return (
        <div className="flex flex-wrap gap-2">
            {article.trustByInstallation.map(({ installation, score }) => {
                const { axle, side } = installation;
                const position = [axle && PART_AXLE_LABELS[axle], side && PART_SIDE_LABELS[side]].filter(Boolean).join(' · ');
                return (
                    <div className="max-w-full space-y-1" key={installationKey(installation)}>
                        <PartInstallationBadge value={installation} />
                        <CatalogTrustBadge score={score} position={position} />
                    </div>
                );
            })}
        </div>
    );
}
