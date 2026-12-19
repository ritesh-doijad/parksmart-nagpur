import { supabase, isSupabaseConfigured } from './supabaseClient';
import { callRpc, runQuery, requireClient } from './api';

/* ---------------- Feature 1: Parking Cause Detector ---------------- */

/**
 * Aggregate non-flagged recent cause reports for a lane into a ranked cause summary.
 * Clearly distinguishes community-reported causes from admin-verified facts.
 */
export function summarizeZoneCauses(reports = [], now = Date.now()) {
  const active = (reports || []).filter((r) => !r.is_flagged && (!r.expires_at || new Date(r.expires_at).getTime() > now));
  if (!active.length) {
    return { topReason: null, totalReports: 0, agreementPct: 0, confidence: 'none', lastReportedAt: null, breakdown: [] };
  }
  const counts = {};
  for (const r of active) {
    counts[r.reason] = (counts[r.reason] || 0) + 1;
  }
  const breakdown = Object.entries(counts)
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count);

  const top = breakdown[0];
  const agreementPct = Math.round((top.count / active.length) * 100);
  const confidence = active.length >= 5 && agreementPct >= 60 ? 'high' : active.length >= 2 && agreementPct >= 50 ? 'medium' : 'low';
  const lastReportedAt = active.reduce((latest, r) => (!latest || new Date(r.created_at) > new Date(latest) ? r.created_at : latest), null);

  return {
    topReason: top.reason,
    topCount: top.count,
    totalReports: active.length,
    agreementPct,
    confidence,
    lastReportedAt,
    breakdown,
  };
}

export async function fetchZoneCauses(zoneId) {
  if (!isSupabaseConfigured) return [];
  return runQuery(
    supabase
      .from('parking_cause_reports')
      .select('id,zone_id,reason,description,source,is_flagged,created_at,expires_at')
      .eq('zone_id', zoneId)
      .eq('is_flagged', false)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(50),
  );
}

export function reportParkingCause(zoneId, reason, description) {
  return callRpc('report_parking_cause', {
    p_zone_id: zoneId,
    p_reason: reason,
    p_description: description || null,
  });
}

export async function fetchAllCauseReports() {
  const client = requireClient();
  return runQuery(
    client
      .from('parking_cause_reports')
      .select('id,zone_id,reason,description,source,is_flagged,admin_note,reviewed_at,created_at,parking_zones(name,area)')
      .order('created_at', { ascending: false })
      .limit(100),
  );
}

export function adminReviewCauseReport(id, flagged, note) {
  return callRpc('admin_review_cause_report', { p_id: id, p_flagged: flagged, p_note: note || null });
}

/* ---------------- Feature 2: Reverse Parking Request System ---------------- */

export async function fetchMyParkingRequests(driverId) {
  if (!isSupabaseConfigured) return [];
  return runQuery(
    supabase
      .from('parking_requests')
      .select('id,driver_id,area,location_note,vehicle,duration_minutes,preferred_arrival,budget_inr,instructions,status,accepted_offer_id,expires_at,created_at,updated_at,parking_request_offers(id,zone_id,estimated_price_inr,message,status,created_at,parking_zones(name,area,capacity_2w,capacity_4w))')
      .eq('driver_id', driverId)
      .order('created_at', { ascending: false })
      .limit(30),
  );
}

export async function fetchOpenParkingRequests() {
  if (!isSupabaseConfigured) return [];
  return runQuery(
    supabase
      .from('parking_requests')
      .select('id,area,location_note,vehicle,duration_minutes,preferred_arrival,budget_inr,instructions,status,expires_at,created_at,parking_request_offers(id,zone_id,partner_id,estimated_price_inr,message,status)')
      .in('status', ['open', 'offers_received'])
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(50),
  );
}

export async function fetchAllParkingRequestsAdmin() {
  const client = requireClient();
  return runQuery(
    client
      .from('parking_requests')
      .select('id,driver_id,area,location_note,vehicle,duration_minutes,preferred_arrival,budget_inr,status,expires_at,created_at,parking_request_offers(id,status)')
      .order('created_at', { ascending: false })
      .limit(100),
  );
}

export function createParkingRequest(values) {
  return callRpc('create_parking_request', {
    p_area: values.area,
    p_location_note: values.locationNote || null,
    p_vehicle: values.vehicle,
    p_duration_minutes: Number(values.durationMinutes),
    p_preferred_arrival: new Date(values.preferredArrival).toISOString(),
    p_budget_inr: values.budgetInr !== null && values.budgetInr !== '' ? Number(values.budgetInr) : null,
    p_instructions: values.instructions || null,
  });
}

export function submitParkingOffer(requestId, values) {
  return callRpc('submit_parking_offer', {
    p_request_id: requestId,
    p_zone_id: values.zoneId,
    p_estimated_price_inr: values.estimatedPriceInr !== null && values.estimatedPriceInr !== '' ? Number(values.estimatedPriceInr) : null,
    p_message: values.message || null,
  });
}

export function respondToParkingOffer(offerId, accept) {
  return callRpc('respond_to_parking_offer', { p_offer_id: offerId, p_accept: accept });
}

export function updateParkingRequestStatus(requestId, status) {
  return callRpc('update_parking_request_status', { p_request_id: requestId, p_status: status });
}

export function subscribeToParkingRequests(onChange) {
  if (!isSupabaseConfigured || !supabase) return () => {};
  const channel = supabase
    .channel('parking-requests-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'parking_requests' }, () => onChange?.())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'parking_request_offers' }, () => onChange?.())
    .subscribe();
  return () => supabase.removeChannel(channel);
}

/* ---------------- Feature 3: Self-Healing Parking Data System ---------------- */

export async function fetchZoneConfirmations(zoneId) {
  if (!isSupabaseConfigured) return [];
  return runQuery(
    supabase
      .from('data_confirmation_requests')
      .select('*')
      .eq('zone_id', zoneId)
      .order('created_at', { ascending: false })
      .limit(5),
  );
}

export async function fetchMyConfirmationResponse(confirmationId, userId) {
  if (!isSupabaseConfigured || !userId) return null;
  return runQuery(
    supabase
      .from('data_confirmation_responses')
      .select('id,response,created_at')
      .eq('confirmation_id', confirmationId)
      .eq('user_id', userId)
      .maybeSingle(),
  );
}

export function detectAndOpenConfirmation(zoneId) {
  return callRpc('detect_and_open_confirmation', { p_zone_id: zoneId });
}

export function submitConfirmationResponse(confirmationId, response) {
  return callRpc('submit_confirmation_response', { p_confirmation_id: confirmationId, p_response: response });
}

export async function fetchAllConfirmations() {
  const client = requireClient();
  return runQuery(
    client
      .from('data_confirmation_requests')
      .select('*, parking_zones(name,area)')
      .order('created_at', { ascending: false })
      .limit(100),
  );
}

export function adminResolveConfirmation(confirmationId, resolvedStatus, note) {
  return callRpc('admin_resolve_confirmation', {
    p_confirmation_id: confirmationId,
    p_resolved_status: resolvedStatus,
    p_note: note || null,
  });
}

/* ---------------- Admin Intelligence Analytics ---------------- */

export function fetchIntelligenceStats({ area = null, vehicle = null, days = 30 } = {}) {
  return callRpc('admin_intelligence_stats', {
    p_area: area || null,
    p_vehicle: vehicle || null,
    p_days: Number(days) || 30,
  });
}
