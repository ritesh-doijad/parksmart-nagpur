# ParkSmart Nagpur — Voice Assistant Audit Report

**Date:** 2026-12-19  
**Scope:** Implementation and verification of the multilingual ParkSmart AI Voice Assistant (`en-IN`, `hi-IN`, `mr-IN`).

## 1. Existing Architecture Findings
- **Frontend:** React 19, Vite 8, React Router 7, Tailwind CSS 3, Lucide icons, `react-i18next` (`en`, `hi`, `mr`), Leaflet.
- **Backend:** Supabase (Postgres, Auth, Storage, Realtime, `SECURITY DEFINER` RPCs + RLS). No custom backend server exists in this repository.
- **Preview Mode:** Without `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`, the app runs read-only against `src/data/demoData.js`.
- **Existing Services Reused:** `parkingService.js`, `intelligenceService.js`, `contributorService.js`, `adminService.js`, `authService.js`.
- **No Existing Voice Code:** Zero prior voice, speech, or assistant files existed before this task.

## 2. Backend Capability & Honesty Audit
| Requested Capability | Existing Backend Support | Voice Assistant Behavior |
| --- | --- | --- |
| Nearby / Area parking search | `parking_zones` + `get_zone_status()` RPC (and `DEMO_ZONES` in preview mode) | Queries live data via `parkingService` and ranks using `recommend.js`. Clearly labels preview demo data. |
| Availability, legal hours (IST), Trust Score | `parking_reports`, `get_zone_status()`, `utils/legal.js`, `utils/trust.js` | Reports real freshness and never presents stale (>30m) reports as current. |
| QR sticker verification | `resolve_qr()` RPC + `QR_TOKEN_PATTERN` (`43` chars) | Reuses `parseScannedQr()` and `resolveQrToken()`; rejects foreign origins and invalid/revoked tokens. |
| Parking requests & offers | `parking_requests`, `parking_request_offers`, `create_parking_request`, `respond_to_parking_offer` | Multi-turn slot filling, explicit readback & confirmation, idempotency guard, backend RLS enforcement. |
| Notifications | `notifications` table | Reads unread count for authenticated users only. |
| Contributor & Admin help | `zone_submissions`, `admin_dashboard_stats`, `admin_qr_overview` | Role-gated; unauthorized roles are denied cleanly. |
| **Fixed parking fee tables & payments** | **Not implemented in database** | Honestly informs user that fixed fee tables and online payments are not yet stored; surfaces `estimated_price_inr` from user's own active offers when present. |
| **Concessions / discounts** | **Not implemented in database** | Honestly informs user that concession/discount eligibility is not configured; never fabricates eligibility. |
| **Accessible parking flag** | **Not implemented in database** | Honestly informs user that dedicated accessibility flags are not stored yet and advises checking `road_notes` and `restrictions`. |

## 3. Security & Privacy Audit
- **No private keys in frontend:** `scripts/check-secrets.mjs` passes. Optional external AI/STT/TTS providers use HTTPS server-side proxy endpoints (`VITE_VOICE_AI_ENDPOINT`, `VITE_VOICE_STT_ENDPOINT`, `VITE_VOICE_TTS_ENDPOINT`) — never API keys in `VITE_*`.
- **No arbitrary SQL / dynamic DB access:** Strict allowlist in `INTENT_REGISTRY` (`src/services/voice/intentRouter.js`).
- **Role & Auth enforcement:** Client checks via `isIntentAllowed()` plus Supabase RLS/RPC enforcement.
- **No silent audio upload:** External STT/TTS adapters are disabled unless explicitly configured AND `consentGranted === true`.
- **Confirmation safety:** `CREATE_PARKING_REQUEST`, `ACCEPT_OFFER`, and `REJECT_OFFER` require unambiguous confirmation; ambiguous replies (`maybe`, `बघू`, mixed yes+no) are rejected. Session idempotency prevents duplicate execution.
- **Error isolation:** `VoiceAssistant` is wrapped in `VoiceErrorBoundary` so voice failures cannot crash ParkSmart Nagpur.
- **No XSS / unsafe HTML:** ESLint forbids `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `eval`.
- **QR print safety:** Root wrapper carries `no-print` so floating button never prints on A4 QR sticker sheets.

## 4. Speech & Language Audit
- **Locales:** `en-IN` (English India), `hi-IN` (Hindi India), `mr-IN` (Marathi India).
- **Devanagari Handling:** Hindi and Marathi share Devanagari script. An explicit selector (`EN | हि | म`) is always visible. `detectLanguageHint()` only offers a gentle non-binding suggestion when unambiguous and never silently switches language.
- **Voice Fallback:** Headless Chrome on Windows lacks installed `hi-IN` / `mr-IN` synthesis voices; the assistant detects this via `speechSynthesis.getVoices()`, displays a clear banner, refuses to read Devanagari with an English voice, and provides full text fallback.
- **Translation Parity:** `npm run check:i18n` passes with 0 errors across `en.json`, `hi.json`, and `mr.json`. `voice` namespace added to `scripts/i18n-keys.mjs`.
