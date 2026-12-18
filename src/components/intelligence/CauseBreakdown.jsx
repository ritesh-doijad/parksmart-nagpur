import { useTranslation } from 'react-i18next';

/** Compact breakdown of community-reported congestion causes for one lane. */
export default function CauseBreakdown({ breakdown = [], total = 0 }) {
  const { t } = useTranslation();
  if (!breakdown.length || total <= 0) return null;

  return (
    <ul className="mt-3 space-y-1.5">
      {breakdown.slice(0, 4).map(({ reason, count }) => {
        const pct = Math.round((count / total) * 100);
        return (
          <li key={reason} className="space-y-0.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-ink-soft">{t(`cause.reasons.${reason}`)}</span>
              <span className="shrink-0 font-semibold tabular-nums text-ink">{count}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-line/60">
              <div className="h-full rounded-full bg-brand-teal" style={{ width: `${pct}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
