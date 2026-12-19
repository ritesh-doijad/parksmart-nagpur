import { Link } from 'react-router-dom';
import { Bike, Car, Info, MapPin, Navigation, ParkingSquare, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AvailabilityBadge, LegalBadge, TrustPill } from './Badges';
import { DemoBadge } from '../common/ui';
import { formatDistance } from '../../utils/distance';
import { buildDirectionsUrl } from '../../utils/url';
import { cn } from '../../utils/format';

/** One-line "why" explanation from recommend.js parts. */
export function Explanation({ parts, className }) {
  const { t } = useTranslation();
  const text = parts.map((p) => t(p.key, p.params)).join(', ');
  return <p className={cn('line-clamp-2 text-xs text-ink-muted', className)}>{text.charAt(0).toUpperCase() + text.slice(1)}.</p>;
}

export default function ZoneCard({ item, onSelect, selected, hovered = false, onHover, rank, compact = false, vehicle = '2w' }) {
  const { t } = useTranslation();
  const { zone } = item;
  const directions = buildDirectionsUrl(zone.latitude, zone.longitude, vehicle);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(zone.id);
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(zone.id)}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => onHover?.(zone.id)}
      onMouseLeave={() => onHover?.(null)}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'block w-full cursor-pointer rounded-[12px] border bg-white p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal',
        selected || hovered ? 'border-[#0F5C4D] ring-1 ring-[#0F5C4D]' : 'border-[#E5E9E7] hover:border-[#0F5C4D]/60',
        !item.usable && 'opacity-80',
      )}
    >
      {/* Row 1: Rank badge + Name + Distance */}
      <div className="flex items-center gap-2">
        {rank ? (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white" aria-label={t('rec.rank', { rank })}>
            {rank}
          </span>
        ) : null}
        <p className="min-w-0 flex-1 truncate font-semibold text-ink">{zone.name}</p>
        {item.distanceM !== null ? <span className="shrink-0 text-xs font-semibold tabular-nums text-ink-soft">{formatDistance(item.distanceM)}</span> : null}
      </div>

      {/* Row 2: Area, 2W count, 4W count */}
      <p className="mt-1.5 flex items-center gap-2 whitespace-nowrap text-xs text-ink-muted">
        <span className="inline-flex min-w-0 items-center gap-1 truncate">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{t(`areas.${zone.area}`)}</span>
        </span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
          <Bike className="h-3.5 w-3.5" aria-label={t('vehicle.2w')} />
          {zone.capacity_2w}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
          <Car className="h-3.5 w-3.5" aria-label={t('vehicle.4w')} />
          {zone.capacity_4w}
        </span>
      </p>

      {/* Row 3: Badges */}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <LegalBadge legal={item.legal} closed={item.closed} />
        <AvailabilityBadge availability={item.availability} />
        {!compact ? <TrustPill trust={item.trust} /> : null}
        {zone.is_demo ? <DemoBadge /> : null}
      </div>

      {/* Row 4: Explanation */}
      {item.explanation?.length ? (
        <div className="mt-2 flex items-start gap-1.5">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-teal" aria-hidden="true" />
          <Explanation parts={item.explanation} />
        </div>
      ) : null}

      {/* Row 5: Action buttons */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <a
          href={directions || `/lane/${zone.id}`}
          target={directions ? '_blank' : undefined}
          rel={directions ? 'noopener noreferrer' : undefined}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex h-10 items-center justify-center gap-1 rounded-xl bg-brand px-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
        >
          <Navigation className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('zone.navigate')}</span>
        </a>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(zone.id);
          }}
          className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-surface-line bg-white px-2 text-xs font-semibold text-ink transition hover:border-brand-teal hover:text-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
        >
          <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('zone.details')}</span>
        </button>
        <Link
          to={`/lane/${zone.id}`}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-surface-line bg-white px-2 text-xs font-semibold text-ink transition hover:border-brand-teal hover:text-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
        >
          <ParkingSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('zone.reserve')}</span>
        </Link>
      </div>
    </div>
  );
}
