import { getLegalStatus } from './legal';

/**
 * Builds an RFC 7946 GeoJSON FeatureCollection of approved, active parking lanes
 * for Nagpur municipal (NMC) and third-party developer interoperability.
 * Excludes all PII and unverified/inactive lanes.
 */
export function buildParkingGeoJson(zones = [], now = new Date()) {
  const features = (zones || [])
    .filter((z) => {
      if (!z || typeof z.latitude !== 'number' || typeof z.longitude !== 'number') return false;
      if (z.verification_status && z.verification_status !== 'approved') return false;
      if (z.is_active === false) return false;
      return true;
    })
    .map((z) => {
      const legal = getLegalStatus(z.allowed_from, z.allowed_to, now);
      return {
        type: 'Feature',
        id: z.id,
        geometry: {
          type: 'Point',
          coordinates: [z.longitude, z.latitude],
        },
        properties: {
          id: z.id,
          name: z.name,
          area: z.area,
          capacity_2w: z.capacity_2w ?? 0,
          capacity_4w: z.capacity_4w ?? 0,
          allowed_from: z.allowed_from ?? null,
          allowed_to: z.allowed_to ?? null,
          legal_now: Boolean(legal.legalNow),
          legal_state: legal.state,
          live_status: z.latest_status || 'unknown',
          is_demo: Boolean(z.is_demo),
        },
      };
    });

  return {
    type: 'FeatureCollection',
    metadata: {
      standard: 'RFC 7946 GeoJSON',
      platform: 'ParkSmart Nagpur',
      generated_at: now.toISOString(),
      count: features.length,
    },
    features,
  };
}

/** Downloads the current verified parking lanes as a .geojson file. */
export function downloadParkingGeoJson(zones = []) {
  const geojson = buildParkingGeoJson(zones);
  const blob = new Blob([JSON.stringify(geojson, null, 2)], { type: 'application/geo+json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'parksmart-nagpur-lanes.geojson';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return geojson;
}
