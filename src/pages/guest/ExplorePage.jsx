import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Clock3, Crosshair, Download, List, Map as MapIcon, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useZones } from '../../hooks/useZones';
import { useGeolocation } from '../../hooks/useGeolocation';
import { useNow } from '../../hooks/useAsync';
import { useIsDesktop } from '../../hooks/useMediaQuery';
import { useAuth } from '../../context/AuthContext';
import { useOffline } from '../../context/OfflineContext';
import { rankZones } from '../../utils/recommend';
import { formatDateTime } from '../../utils/format';
import ZoneCard from '../../components/parking/ZoneCard';
import ZoneDetail from '../../components/parking/ZoneDetail';
import BottomSheet from '../../components/parking/BottomSheet';
import { DEFAULT_FILTERS, FilterPanel, SearchBox, VehicleToggle, activeFilterCount, applyFilters } from '../../components/parking/FilterBar';
import { Button, EmptyState, ErrorState, Modal, Segmented, SkeletonList, Spinner } from '../../components/common/ui';
import LanguageSelector from '../../components/common/LanguageSelector';
import { hasChosenLanguage, setLanguage } from '../../i18n';
import { logSearchEvent } from '../../services/parkingService';
import { normalizeVehicle } from '../../utils/validation';
import { isWithinNagpur } from '../../utils/distance';
import { Z_INDEX } from '../../constants/zIndex';

const ParkingMap = lazy(() => import('../../components/map/ParkingMap'));

function LocationNote() {
  const { t } = useTranslation();
  return <p className="text-xs text-ink-muted">{t('privacy.locationNotice')}</p>;
}

function WelcomeModal() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(() => !hasChosenLanguage());
  const close = () => {
    setLanguage(i18n.language);
    setOpen(false);
  };
  return (
    <Modal open={open} onClose={close} title={t('welcome.title')} size="sm">
      <p className="text-sm text-ink-soft">{t('welcome.body')}</p>
      <p className="mb-2 mt-4 text-sm font-semibold text-ink">{t('welcome.chooseLanguage')}</p>
      <LanguageSelector variant="buttons" />
      <div className="mt-4 rounded-xl bg-warn-soft/70 px-3 py-2 text-xs text-ink">{t('welcome.legalNote')}</div>
      <Button className="mt-4 w-full" onClick={close}>
        {t('welcome.start')}
      </Button>
    </Modal>
  );
}

export default function ExplorePage() {
  const { t, i18n } = useTranslation();
  const { user, profile } = useAuth();
  const { online, tilesCachedCount, downloadingTiles, downloadNagpurMap } = useOffline();
  const isDesktop = useIsDesktop();
  const now = useNow(30000);
  const [params, setParams] = useSearchParams();
  const { zones, statusById, loading, error, reload, refreshStatus, realtime, lastUpdatedAt, fromCache } = useZones();
  const geo = useGeolocation();
  const manualVehicleRef = useRef(false);
  const prevUserIdRef = useRef(user?.id ?? null);
  const [filters, setFilters] = useState(() => ({
    ...DEFAULT_FILTERS,
    vehicle: normalizeVehicle(profile?.preferred_vehicle, '2w'),
  }));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [view, setView] = useState('map');
  const [sheetSnap, setSheetSnap] = useState('half');
  const [hoveredId, setHoveredId] = useState(null);
  const [flyTarget, setFlyTarget] = useState(null);
  const selectedId = params.get('zone');
  const searchLogTimer = useRef(null);

  // Keyboard shortcut: "/" focuses the search input on desktop/laptop
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        const searchEl = document.querySelector('input[type="search"]');
        if (searchEl) {
          e.preventDefault();
          searchEl.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const currentUserId = user?.id ?? null;
    if (currentUserId !== prevUserIdRef.current) {
      prevUserIdRef.current = currentUserId;
      manualVehicleRef.current = false;
    }
    if (manualVehicleRef.current) return;
    const nextVehicle = normalizeVehicle(profile?.preferred_vehicle, '2w');
    setFilters((f) => (f.vehicle === nextVehicle ? f : { ...f, vehicle: nextVehicle }));
  }, [user?.id, profile?.preferred_vehicle]);

  const setVehicle = (vehicle) => {
    manualVehicleRef.current = true;
    setFilters((f) => ({ ...f, vehicle: normalizeVehicle(vehicle, '2w') }));
  };

  const ranked = useMemo(
    () => rankZones(zones, { userLocation: geo.position, vehicle: filters.vehicle, statusById, now }),
    [zones, geo.position, filters.vehicle, statusById, now],
  );
  const filtered = useMemo(() => applyFilters(ranked, filters), [ranked, filters]);
  const best = useMemo(() => ranked.filter((r) => r.usable && r.compatible).slice(0, 3), [ranked]);
  const selected = ranked.find((r) => r.zone.id === selectedId) || null;

  const select = (id) => {
    const next = new URLSearchParams(params);
    if (id) next.set('zone', id);
    else next.delete('zone');
    setParams(next, { replace: !id });
    const item = ranked.find((r) => r.zone.id === id);
    if (item) {
      setFlyTarget({ lat: item.zone.latitude, lng: item.zone.longitude, at: Date.now() });
      logSearchEvent({ zoneId: id, vehicle: filters.vehicle });
    }
  };

  // anonymous, debounced demand signal - coordinates coarsened on device
  useEffect(() => {
    if (!filters.query && !filters.area) return undefined;
    clearTimeout(searchLogTimer.current);
    searchLogTimer.current = setTimeout(() => {
      const coarse = geo.position ? { lat: Math.round(geo.position.lat * 1000) / 1000, lng: Math.round(geo.position.lng * 1000) / 1000 } : null;
      logSearchEvent({ area: filters.area || null, query: filters.query || null, vehicle: filters.vehicle, location: coarse });
    }, 1500);
    return () => clearTimeout(searchLogTimer.current);
  }, [filters.query, filters.area, filters.vehicle, geo.position]);

  const locate = async () => {
    const p = await geo.request();
    if (p) setFlyTarget({ ...p, at: Date.now() });
  };

  const filterCount = activeFilterCount(filters);

  const list = (
    <div className="space-y-3">
      {loading ? <SkeletonList rows={4} /> : null}
      {error ? <ErrorState error={error} onRetry={reload} /> : null}
      {!loading && !error && filtered.length === 0 ? (
        <EmptyState
          title={t('map.noResults')}
          description={t('map.noResultsHint')}
          action={
            <Button variant="outline" size="sm" onClick={() => setFilters({ ...DEFAULT_FILTERS, vehicle: filters.vehicle })}>
              {t('map.filters.reset')}
            </Button>
          }
        />
      ) : null}
      {filtered.map((item) => (
        <ZoneCard
          key={item.zone.id}
          item={item}
          onSelect={select}
          selected={item.zone.id === selectedId}
          hovered={item.zone.id === hoveredId}
          onHover={setHoveredId}
          vehicle={filters.vehicle}
        />
      ))}
    </div>
  );

  const farFromNagpur = Boolean(geo.position && !isWithinNagpur(geo.position.lat, geo.position.lng));

  const bestNearMe = (
    <section aria-labelledby="best-near-me">
      <div className="sticky top-0 z-10 -mx-4 mb-2 flex items-center justify-between gap-2 bg-surface-bg/95 px-4 py-2 backdrop-blur lg:bg-surface-bg/95">
        <h2 id="best-near-me" className="flex items-center gap-1.5 text-sm font-bold text-brand-deep">
          <Sparkles className="h-4 w-4 text-brand-teal" aria-hidden="true" />
          {t('rec.title')}
        </h2>
        {!geo.position ? (
          <Button variant="ghost" size="sm" icon={Crosshair} loading={geo.status === 'locating'} onClick={locate}>
            {t('map.useMyLocation')}
          </Button>
        ) : null}
      </div>
      {farFromNagpur ? (
        <p role="note" className="mb-3 rounded-xl border border-warn/25 bg-warn-soft/70 px-3 py-2 text-xs font-medium text-ink">
          {t('map.farFromNagpur')}
        </p>
      ) : null}
      {geo.status === 'denied' ? <p className="mb-2 text-xs text-warn">{t('map.gpsDenied')}</p> : null}
      {!geo.position ? <p className="mb-2 text-xs text-ink-muted">{t('rec.noLocation')}</p> : null}
      <div className="space-y-3">
        {loading ? <SkeletonList rows={2} /> : null}
        {!loading && best.length === 0 ? <p className="rounded-xl bg-surface-bg px-3 py-2 text-sm text-ink-soft">{t('rec.none')}</p> : null}
        {best.map((item, i) => (
          <ZoneCard
            key={item.zone.id}
            item={item}
            rank={i + 1}
            onSelect={select}
            selected={item.zone.id === selectedId}
            hovered={item.zone.id === hoveredId}
            onHover={setHoveredId}
            compact
            vehicle={filters.vehicle}
          />
        ))}
      </div>
    </section>
  );

  const detail = selected ? (
    <ZoneDetail item={selected} vehicle={filters.vehicle} onBack={() => select(null)} onChanged={refreshStatus} />
  ) : selectedId && !loading ? (
    <EmptyState title={t('errors.notFound')} action={<Button onClick={() => select(null)}>{t('common.back')}</Button>} />
  ) : null;

  const controls = (
    <div className="space-y-2.5">
      <SearchBox value={filters.query} onChange={(query) => setFilters((f) => ({ ...f, query }))} />
      <div className="flex items-center gap-2">
        <VehicleToggle value={filters.vehicle} onChange={setVehicle} size="sm" />
        <Button variant="outline" size="sm" icon={SlidersHorizontal} onClick={() => setFiltersOpen(true)} className="ml-auto" aria-haspopup="dialog">
          {t('map.filters.title')}
          {filterCount ? <span className="rounded-full bg-brand px-1.5 text-[11px] text-white">{filterCount}</span> : null}
        </Button>
      </div>
      <label className="flex min-h-[40px] items-center gap-2 text-sm font-semibold text-ink">
        <input type="checkbox" className="h-5 w-5 accent-brand-teal" checked={filters.legalNow} onChange={(e) => setFilters((f) => ({ ...f, legalNow: e.target.checked }))} />
        {t('map.filters.legalNow')}
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
        <span className="inline-flex items-center gap-1">
          <Clock3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {lastUpdatedAt
            ? t(fromCache ? 'offline.cachedUpdated' : 'offline.lastUpdated', { time: formatDateTime(lastUpdatedAt, i18n.language) })
            : t('common.loading')}
        </span>
        {online ? (
          <button
            type="button"
            disabled={downloadingTiles}
            onClick={downloadNagpurMap}
            className="inline-flex items-center gap-1 font-semibold text-brand hover:underline disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {downloadingTiles
              ? t('offline.savingMap')
              : tilesCachedCount > 0
                ? t('offline.mapSavedCount', { count: tilesCachedCount })
                : t('offline.saveMap')}
          </button>
        ) : tilesCachedCount > 0 ? (
          <span className="font-semibold text-brand">{t('offline.mapSavedCount', { count: tilesCachedCount })}</span>
        ) : null}
      </div>
    </div>
  );

  const mapNode = (
    <Suspense fallback={<Spinner className="h-full" />}>
      <ParkingMap
        className="h-full w-full"
        items={filtered}
        selectedId={selectedId}
        hoveredId={hoveredId}
        onHover={setHoveredId}
        onSelect={select}
        userLocation={geo.position}
        flyTarget={flyTarget}
        realtime={realtime}
        onLocate={locate}
        locating={geo.status === 'locating'}
        onOpenFilters={isDesktop ? () => setFiltersOpen(true) : null}
        filterCount={filterCount}
      />
    </Suspense>
  );

  if (isDesktop) {
    return (
      <div className="flex h-[calc(100dvh-3.5rem)] overflow-hidden">
        <h1 className="sr-only">{t('welcome.title')}</h1>
        <WelcomeModal />
        <aside style={{ zIndex: Z_INDEX.SIDEBAR }} className="flex w-[320px] shrink-0 flex-col border-r border-[#E5E9E7] bg-[#F6F8F7] lg:w-[400px]">
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {controls}
            {bestNearMe}
            <h2 className="pt-2 text-sm font-bold text-brand-deep">{t('map.allLanes', { count: filtered.length })}</h2>
            {list}
          </div>
          <div className="sticky bottom-0 z-10 border-t border-[#E5E9E7] bg-[#F6F8F7]/95 px-4 py-2.5 backdrop-blur">
            <LocationNote />
          </div>
        </aside>
        <div style={{ zIndex: Z_INDEX.MAP }} className="relative flex-1">
          {mapNode}
          {selected || selectedId ? (
            <aside
              style={{ zIndex: Z_INDEX.OVERLAY }}
              aria-label={selected?.zone.name || t('errors.notFound')}
              className="absolute bottom-3 right-3 top-3 flex w-[420px] max-w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-2xl border border-[#E5E9E7] bg-white shadow-lift"
            >
              <div className="flex items-center justify-between border-b border-[#E5E9E7] px-4 py-2.5">
                <span className="truncate text-xs font-semibold uppercase tracking-wider text-[#5F6F69]">
                  {selected?.zone.name || ''}
                </span>
                <button
                  type="button"
                  onClick={() => select(null)}
                  aria-label={t('common.close')}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5F6F69] hover:bg-[#E6F4F0] hover:text-[#0F5C4D]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4">{detail}</div>
            </aside>
          ) : null}
        </div>
        <Modal open={filtersOpen} onClose={() => setFiltersOpen(false)} title={t('map.filters.title')} size="sm">
          <FilterPanel filters={filters} setFilters={setFilters} onReset={() => setFilters({ ...DEFAULT_FILTERS, vehicle: filters.vehicle })} />
        </Modal>
      </div>
    );
  }

  /* ---------------- mobile / tablet ---------------- */
  return (
    <div className="relative h-[calc(100dvh-3.5rem-4.5rem-env(safe-area-inset-bottom))]">
      <h1 className="sr-only">{t('welcome.title')}</h1>
      <WelcomeModal />
      <div style={{ zIndex: Z_INDEX.SIDEBAR }} className="pointer-events-none absolute inset-x-0 top-0 space-y-2 bg-gradient-to-b from-surface-bg via-surface-bg/95 to-transparent px-3 pb-4 pt-3">
        <div className="pointer-events-auto space-y-2">
          {controls}
          <div className="flex items-center justify-between gap-2">
            <Segmented
              size="sm"
              label={t('map.viewLabel')}
              value={view}
              onChange={setView}
              options={[
                { value: 'map', label: t('map.mapView'), icon: MapIcon },
                { value: 'list', label: t('map.listView'), icon: List },
              ]}
            />
            <Button variant="outline" size="sm" icon={Crosshair} loading={geo.status === 'locating'} onClick={locate}>
              {t('map.nearMe')}
            </Button>
          </div>
        </div>
      </div>

      {view === 'map' ? (
        <>
          <div style={{ zIndex: Z_INDEX.MAP }} className="absolute inset-0">
            {mapNode}
          </div>
          <BottomSheet
            snap={sheetSnap}
            onSnapChange={(next) => {
              if (selected) select(null);
              else setSheetSnap(next);
            }}
            hasSelection={Boolean(selected || selectedId)}
            label={selected ? selected.zone.name : t('rec.title')}
          >
            {selected || selectedId ? (
              detail
            ) : (
              <div className="space-y-3">
                {bestNearMe}
                <LocationNote />
                {sheetSnap === 'full' ? (
                  <>
                    <h2 className="pt-1 text-sm font-bold text-brand-deep">{t('map.allLanes', { count: filtered.length })}</h2>
                    {list}
                  </>
                ) : null}
              </div>
            )}
          </BottomSheet>
        </>
      ) : (
        <div className="absolute inset-0 overflow-y-auto px-3 pb-6 pt-[200px]">
          {selected || selectedId ? (
            <div className="rounded-2xl bg-white p-4 shadow-card">{detail}</div>
          ) : (
            <div className="space-y-4">
              {bestNearMe}
              <LocationNote />
              <h2 className="text-sm font-bold text-brand-deep">{t('map.allLanes', { count: filtered.length })}</h2>
              {list}
            </div>
          )}
        </div>
      )}

      <Modal open={filtersOpen} onClose={() => setFiltersOpen(false)} title={t('map.filters.title')} size="sm">
        <FilterPanel filters={filters} setFilters={setFilters} onReset={() => setFilters({ ...DEFAULT_FILTERS, vehicle: filters.vehicle })} />
      </Modal>
    </div>
  );
}
