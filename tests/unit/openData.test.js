import { describe, it, expect } from 'vitest';
import { buildParkingGeoJson } from '../../src/utils/openData';

describe('buildParkingGeoJson (Open Parking Data Standard)', () => {
  it('outputs RFC 7946 FeatureCollection for approved active zones only', () => {
    const zones = [
      {
        id: 'z1',
        name: 'Sitabuldi Main',
        area: 'Sitabuldi',
        latitude: 21.1458,
        longitude: 79.0882,
        capacity_2w: 30,
        capacity_4w: 10,
        allowed_from: '08:00',
        allowed_to: '22:00',
        verification_status: 'approved',
        is_active: true,
        latest_status: 'available',
        is_demo: true,
      },
      {
        id: 'z2',
        name: 'Pending Lane',
        area: 'Dharampeth',
        latitude: 21.14,
        longitude: 79.06,
        verification_status: 'pending',
        is_active: true,
      },
      {
        id: 'z3',
        name: 'Inactive Lane',
        area: 'Sadar',
        latitude: 21.16,
        longitude: 79.08,
        verification_status: 'approved',
        is_active: false,
      },
    ];

    const geojson = buildParkingGeoJson(zones, new Date('2026-12-18T06:00:00Z')); // 11:30 IST
    expect(geojson.type).toBe('FeatureCollection');
    expect(geojson.metadata.standard).toBe('RFC 7946 GeoJSON');
    expect(geojson.features).toHaveLength(1);

    const f = geojson.features[0];
    expect(f.geometry).toEqual({ type: 'Point', coordinates: [79.0882, 21.1458] });
    expect(f.properties).toMatchObject({
      id: 'z1',
      name: 'Sitabuldi Main',
      area: 'Sitabuldi',
      capacity_2w: 30,
      capacity_4w: 10,
      legal_now: true,
      live_status: 'available',
      is_demo: true,
    });
  });
});
