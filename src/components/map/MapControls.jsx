import { LocateFixed, Minus, Plus, Radio, SlidersHorizontal } from 'lucide-react';
import { useMap } from 'react-leaflet';
import { useTranslation } from 'react-i18next';
import { cn } from '../../utils/format';

const MAP_BTN =
  'flex h-11 w-11 items-center justify-center rounded-xl border border-surface-line/70 bg-white text-brand shadow-card transition hover:bg-brand-mint/40 hover:text-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

/**
 * Fixed map overlay zones (16px inset) inside the Leaflet container:
 * - Top-left: single non-wrapping Legend pill
 * - Top-right: optional filter/search action
 * - Bottom-right: vertical stack Locate-me -> Zoom In (+) -> Zoom Out (-)
 * - Bottom-left: kept clear for Leaflet/OSM attribution
 */
export default function MapControls({ realtime, onLocate, locating = false, onOpenFilters, filterCount = 0 }) {
  const { t } = useTranslation();
  const map = useMap();

  return (
    <div className="pointer-events-none absolute inset-4 z-[800]">
      {/* Top-left: Legend pill (no wrap) */}
      <div className="pointer-events-auto absolute left-0 top-0 max-w-[calc(100%-3.5rem)] overflow-x-auto">
        <div className="inline-flex flex-nowrap items-center gap-3 whitespace-nowrap rounded-full border border-surface-line/70 bg-white/95 px-3 py-1.5 text-xs font-semibold text-ink-soft shadow-card backdrop-blur">
          {[
            ['bg-ok-bright', 'avail.available'],
            ['bg-warn-bright', 'avail.limited'],
            ['bg-danger', 'avail.full'],
            ['bg-[#94A3B8]', 'avail.unknown'],
          ].map(([c, k]) => (
            <span key={k} className="inline-flex shrink-0 items-center gap-1.5">
              <span className={cn('h-2.5 w-2.5 rounded-full', c)} aria-hidden="true" />
              {t(k)}
            </span>
          ))}
          <span className="inline-flex shrink-0 items-center gap-1" title={t(`map.realtime.${realtime}`)}>
            <Radio className={cn('h-3.5 w-3.5', realtime === 'live' ? 'text-ok' : 'text-ink-muted')} aria-hidden="true" />
            {t(`map.realtime.${realtime}`)}
          </span>
        </div>
      </div>

      {/* Top-right: Filter button (when provided) */}
      {onOpenFilters ? (
        <div className="pointer-events-auto absolute right-0 top-0">
          <button
            type="button"
            onClick={onOpenFilters}
            aria-label={t('map.filters.title')}
            aria-haspopup="dialog"
            className="relative flex h-11 items-center gap-2 rounded-xl border border-surface-line/70 bg-white px-3 text-sm font-semibold text-ink shadow-card transition hover:border-brand-teal hover:text-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{t('map.filters.title')}</span>
            {filterCount > 0 ? <span className="rounded-full bg-brand px-1.5 text-[11px] font-bold text-white">{filterCount}</span> : null}
          </button>
        </div>
      ) : null}

      {/* Bottom-right: Locate -> Zoom In -> Zoom Out */}
      <div className="pointer-events-auto absolute bottom-0 right-0 flex flex-col gap-2">
        <button type="button" onClick={onLocate} disabled={locating} className={MAP_BTN} aria-label={t('map.useMyLocation')}>
          <LocateFixed className={cn('h-5 w-5', locating && 'animate-pulse')} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => map.zoomIn()} className={MAP_BTN} aria-label={t('map.zoomIn')}>
          <Plus className="h-5 w-5" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => map.zoomOut()} className={MAP_BTN} aria-label={t('map.zoomOut')}>
          <Minus className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
