import { isSupabaseConfigured } from '../supabaseClient';
import { fetchPublicZones, fetchZone, fetchZoneStatus, resolveQrToken } from '../parkingService';
import {
  createParkingRequest,
  fetchMyParkingRequests,
  respondToParkingOffer,
} from '../intelligenceService';
import { fetchMySubmissions, fetchMyPartnerZones } from '../contributorService';
import { fetchDashboardStats, fetchQrOverview } from '../adminService';
import { fetchNotifications } from '../authService';
import { rankZones } from '../../utils/recommend';
import { getLegalStatus, isTemporarilyClosed } from '../../utils/legal';
import { currentAvailability, computeTrustScore, trustInputFor } from '../../utils/trust';
import { formatDistance } from '../../utils/distance';
import { INTENT_IDS, isIntentAllowed } from './intentRouter';
import { AppError } from '../../utils/errorHandler';

// Session-scoped idempotency registry preventing duplicate mutating calls
// from repeated speech events or double-taps.
const completedActionKeys = new Set();

export function resetActionIdempotency() {
  completedActionKeys.clear();
}

function makeIdempotencyKey(action, payload) {
  return `${action}:${JSON.stringify(payload || {})}`;
}

function formatZoneSummary(rankedItem) {
  const { zone, legal, closed, availability, trust, distanceM } = rankedItem;
  return {
    id: zone.id,
    name: zone.name,
    area: zone.area,
    capacity2w: zone.capacity_2w,
    capacity4w: zone.capacity_4w,
    allowedFrom: zone.allowed_from,
    allowedTo: zone.allowed_to,
    restrictions: zone.restrictions,
    roadNotes: zone.road_notes,
    hasPartner: Boolean(zone.has_partner),
    isDemo: Boolean(zone.is_demo),
    legalState: closed ? 'closed' : legal.state,
    legalNow: legal.legalNow && !closed,
    legalUntil: legal.until,
    legalOpensAt: legal.opensAt,
    availabilityStatus: availability.status,
    availabilityAgeMinutes: availability.ageMinutes !== null ? Math.round(availability.ageMinutes) : null,
    trustScore: trust.score,
    distanceLabel: distanceM !== null ? formatDistance(distanceM) : null,
    distanceM,
  };
}

/**
 * Loads live approved zones and status rows via the existing parkingService.
 * Uses real Supabase rows when configured, or ParkSmart's clearly labelled
 * read-only DEMO DATA in preview mode.
 */
async function loadRankedZones({ userLocation = null, vehicle = '2w' } = {}) {
  const [zones, statusById] = await Promise.all([fetchPublicZones(), fetchZoneStatus(null)]);
  const ranked = rankZones(zones, { userLocation, vehicle, statusById, now: new Date() });
  return { ranked, isDemo: !isSupabaseConfigured || ranked.some((r) => r.zone.is_demo) };
}

/**
 * Strict allowlisted action executor.
 * Reuses existing ParkSmart services; never runs raw SQL; always verifies
 * authentication and role before invoking protected operations.
 */
export async function executeVoiceAction(intentId, params = {}, auth = {}, options = {}) {
  const role = auth?.role || null;
  const userId = auth?.user?.id || null;
  const access = isIntentAllowed(intentId, role);

  if (!access.allowed) {
    return {
      ok: false,
      errorCode: access.reason,
      data: null,
    };
  }

  switch (intentId) {
    case INTENT_IDS.FIND_NEARBY_PARKING: {
      const location = options.userLocation || null;
      const vehicle = params.vehicle || auth?.profile?.preferred_vehicle || '2w';
      const { ranked, isDemo } = await loadRankedZones({ userLocation: location, vehicle });
      const top = ranked.slice(0, 3).map(formatZoneSummary);
      return {
        ok: true,
        isDemo,
        data: {
          zones: top,
          totalFound: ranked.length,
          vehicle,
          usedLocation: Boolean(location),
          needsLocation: !location,
        },
      };
    }

    case INTENT_IDS.SEARCH_PARKING_LOCATION: {
      const vehicle = params.vehicle || auth?.profile?.preferred_vehicle || '2w';
      const { ranked, isDemo } = await loadRankedZones({ userLocation: options.userLocation || null, vehicle });
      const area = params.area || null;
      const query = String(params.query || '').trim().toLowerCase();
      const filtered = ranked.filter((item) => {
        if (area && item.zone.area.toLowerCase() !== area.toLowerCase()) return false;
        if (query && !item.zone.name.toLowerCase().includes(query) && !item.zone.area.toLowerCase().includes(query)) return false;
        return true;
      });
      return {
        ok: true,
        isDemo,
        data: {
          area: area || params.query || null,
          vehicle,
          zones: filtered.slice(0, 5).map(formatZoneSummary),
          totalFound: filtered.length,
        },
      };
    }

    case INTENT_IDS.CHECK_PARKING_AVAILABILITY: {
      const vehicle = params.vehicle || auth?.profile?.preferred_vehicle || '2w';
      const { ranked, isDemo } = await loadRankedZones({ userLocation: options.userLocation || null, vehicle });
      let target = null;

      if (params.zoneId) {
        target = ranked.find((r) => r.zone.id === params.zoneId) || null;
      }
      if (!target && params.ordinalIndex !== null && params.ordinalIndex !== undefined && options.lastResults?.[params.ordinalIndex]) {
        const refId = options.lastResults[params.ordinalIndex].id;
        target = ranked.find((r) => r.zone.id === refId) || null;
      }
      if (!target && params.area) {
        target = ranked.find((r) => r.zone.area.toLowerCase() === params.area.toLowerCase()) || null;
      }
      if (!target && options.lastZoneId) {
        target = ranked.find((r) => r.zone.id === options.lastZoneId) || null;
      }
      if (!target && ranked.length) {
        target = ranked[0];
      }

      if (!target) {
        return { ok: true, isDemo, data: { found: false, zone: null } };
      }
      return {
        ok: true,
        isDemo,
        data: {
          found: true,
          zone: formatZoneSummary(target),
        },
      };
    }

    case INTENT_IDS.CHECK_ACCESSIBLE_PARKING: {
      const { ranked, isDemo } = await loadRankedZones({ userLocation: options.userLocation || null, vehicle: '4w' });
      const area = params.area || null;
      const relevant = area ? ranked.filter((r) => r.zone.area.toLowerCase() === area.toLowerCase()) : ranked;
      const wideNotes = relevant
        .filter((r) => Boolean(r.zone.road_notes || r.zone.restrictions))
        .slice(0, 3)
        .map(formatZoneSummary);
      return {
        ok: true,
        isDemo,
        data: {
          accessibilityFlagSupported: false,
          area,
          zones: wideNotes,
        },
      };
    }

    case INTENT_IDS.EXPLAIN_PARKING_FEES: {
      let latestOfferPrices = [];
      if (isSupabaseConfigured && userId) {
        try {
          const requests = await fetchMyParkingRequests(userId);
          for (const req of requests || []) {
            for (const offer of req.parking_request_offers || []) {
              if (offer.estimated_price_inr !== null && offer.estimated_price_inr !== undefined) {
                latestOfferPrices.push({
                  zoneName: offer.parking_zones?.name || null,
                  area: req.area,
                  priceInr: offer.estimated_price_inr,
                  status: offer.status,
                });
              }
            }
          }
        } catch {
          /* non-fatal; still explain accurately */
        }
      }
      return {
        ok: true,
        isDemo: !isSupabaseConfigured,
        data: {
          fixedFeesSupported: false,
          paymentsSupported: false,
          offerPrices: latestOfferPrices.slice(0, 3),
        },
      };
    }

    case INTENT_IDS.CHECK_CONCESSION_STATUS: {
      return {
        ok: true,
        isDemo: !isSupabaseConfigured,
        data: {
          concessionsSupported: false,
        },
      };
    }

    case INTENT_IDS.RESOLVE_QR: {
      if (!params.qrToken) {
        return {
          ok: true,
          isDemo: !isSupabaseConfigured,
          data: { hasToken: false },
        };
      }
      try {
        const zoneId = await resolveQrToken(params.qrToken);
        const zone = await fetchZone(zoneId);
        const statusMap = await fetchZoneStatus([zoneId]);
        const status = statusMap[zoneId] || null;
        const legal = getLegalStatus(zone.allowed_from, zone.allowed_to, new Date());
        const closed = isTemporarilyClosed(zone, new Date());
        const availability = currentAvailability(status?.latest_status, status?.latest_report_at, new Date());
        const trust = computeTrustScore(trustInputFor(zone, status), new Date());
        return {
          ok: true,
          isDemo: false,
          data: {
            hasToken: true,
            valid: true,
            zone: formatZoneSummary({
              zone,
              legal,
              closed,
              availability,
              trust,
              distanceM: null,
            }),
          },
        };
      } catch (err) {
        const code = err instanceof AppError ? err.code : 'qr_invalid';
        return {
          ok: false,
          errorCode: code,
          data: { hasToken: true, valid: false },
        };
      }
    }

    case INTENT_IDS.CREATE_PARKING_REQUEST: {
      if (!isSupabaseConfigured) {
        return { ok: false, errorCode: 'not_configured', data: null };
      }
      const key = makeIdempotencyKey('requests.create', {
        userId,
        area: params.area,
        vehicle: params.vehicle,
        durationMinutes: params.durationMinutes,
        budgetInr: params.budgetInr ?? null,
        nonce: options.idempotencyKey || 'default',
      });
      if (completedActionKeys.has(key)) {
        return { ok: false, errorCode: 'duplicate_action', data: null };
      }
      const arrivalIso = params.preferredArrival || new Date(Date.now() + 15 * 60000).toISOString();
      const result = await createParkingRequest({
        area: params.area,
        vehicle: params.vehicle,
        durationMinutes: Number(params.durationMinutes),
        preferredArrival: arrivalIso,
        budgetInr: params.budgetInr ?? null,
        locationNote: params.locationNote || null,
        instructions: params.instructions || null,
      });
      completedActionKeys.add(key);
      return {
        ok: true,
        isDemo: false,
        data: { request: result },
      };
    }

    case INTENT_IDS.CHECK_REQUEST_STATUS: {
      if (!isSupabaseConfigured) {
        return { ok: false, errorCode: 'not_configured', data: null };
      }
      const requests = await fetchMyParkingRequests(userId);
      return {
        ok: true,
        isDemo: false,
        data: {
          requests: (requests || []).slice(0, 5),
        },
      };
    }

    case INTENT_IDS.VIEW_OFFERS: {
      if (!isSupabaseConfigured) {
        return { ok: false, errorCode: 'not_configured', data: null };
      }
      const requests = await fetchMyParkingRequests(userId);
      const offers = [];
      for (const req of requests || []) {
        for (const offer of req.parking_request_offers || []) {
          offers.push({
            id: offer.id,
            requestId: req.id,
            area: req.area,
            vehicle: req.vehicle,
            zoneName: offer.parking_zones?.name || null,
            zoneArea: offer.parking_zones?.area || req.area,
            estimatedPriceInr: offer.estimated_price_inr,
            message: offer.message,
            status: offer.status,
          });
        }
      }
      return {
        ok: true,
        isDemo: false,
        data: {
          offers: offers.slice(0, 5),
          pendingOffers: offers.filter((o) => o.status === 'pending'),
        },
      };
    }

    case INTENT_IDS.ACCEPT_OFFER:
    case INTENT_IDS.REJECT_OFFER: {
      if (!isSupabaseConfigured) {
        return { ok: false, errorCode: 'not_configured', data: null };
      }
      const accept = intentId === INTENT_IDS.ACCEPT_OFFER;
      const offerId = params.offerId;
      if (!offerId) {
        return { ok: false, errorCode: 'not_found', data: null };
      }
      const key = makeIdempotencyKey('offers.respond', { offerId, accept });
      if (completedActionKeys.has(key)) {
        return { ok: false, errorCode: 'duplicate_action', data: null };
      }
      const result = await respondToParkingOffer(offerId, accept);
      completedActionKeys.add(key);
      return {
        ok: true,
        isDemo: false,
        data: { offerId, accepted: accept, result },
      };
    }

    case INTENT_IDS.CHECK_NOTIFICATIONS: {
      if (!isSupabaseConfigured) {
        return { ok: false, errorCode: 'not_configured', data: null };
      }
      const notifications = await fetchNotifications(userId);
      const unread = (notifications || []).filter((n) => !n.read_at);
      return {
        ok: true,
        isDemo: false,
        data: {
          total: (notifications || []).length,
          unreadCount: unread.length,
          latest: (notifications || []).slice(0, 3),
        },
      };
    }

    case INTENT_IDS.CONTRIBUTOR_HELP: {
      let stats = null;
      if (isSupabaseConfigured && userId && ['contributor', 'partner', 'admin'].includes(role)) {
        try {
          const [subs, partnerZones] = await Promise.all([
            fetchMySubmissions(userId),
            role === 'partner' || role === 'admin' ? fetchMyPartnerZones() : Promise.resolve([]),
          ]);
          stats = {
            totalSubmissions: (subs || []).length,
            pendingSubmissions: (subs || []).filter((s) => ['pending', 'under_review', 'needs_info'].includes(s.status)).length,
            assignedZones: (partnerZones || []).length,
          };
        } catch {
          stats = null;
        }
      }
      return {
        ok: true,
        isDemo: !isSupabaseConfigured,
        data: {
          role: role || 'guest',
          stats,
        },
      };
    }

    case INTENT_IDS.ADMIN_HELP: {
      let stats = null;
      let qrCount = null;
      if (isSupabaseConfigured) {
        try {
          const [dash, qrRows] = await Promise.all([fetchDashboardStats(), fetchQrOverview()]);
          stats = dash || null;
          qrCount = Array.isArray(qrRows) ? qrRows.length : null;
        } catch {
          stats = null;
        }
      }
      return {
        ok: true,
        isDemo: !isSupabaseConfigured,
        data: { stats, qrCount },
      };
    }

    case INTENT_IDS.GREETING:
    case INTENT_IDS.GENERAL_HELP:
    case INTENT_IDS.CLARIFY:
      return { ok: true, isDemo: !isSupabaseConfigured, data: {} };

    default:
      return { ok: false, errorCode: 'unknown_intent', data: null };
  }
}
