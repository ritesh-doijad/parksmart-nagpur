# ParkSmart Nagpur — Vercel Voice Assistant Production Fix & Test Report

**Date:** 2026-12-19  
**Scope:** Voice assistant & Vercel production header configuration only. Unrelated pages and features were not modified.

---

## 1. Problems Discovered
1. **Critical — Production microphone blocked by HTTP header:** `vercel.json` shipped `Permissions-Policy: microphone=()`, causing browsers on Vercel to deny microphone access immediately with no prompt.
2. **SpeechSynthesis error gap:** `mapSpeechSynthesisError()` did not explicitly handle `'not-allowed'` (autoplay policy rejection) or `'synthesis-unavailable'`.
3. **Diagnostics status inconsistency:** `processConversationTurn()` only attached `aiStatus` and `aiErrorCode` to `FIND_NEARBY_PARKING` responses, leaving diagnostics stale on other intents (`SEARCH_PARKING_LOCATION`, `GREETING`, etc.).
4. **No live Vercel URL or linked `.vercel` project in workspace:** This repository has no `.vercel/` directory and no deployed `*.vercel.app` URL configured in code/docs, and outbound network access is restricted in this environment.
5. **No live Supabase or optional Voice Proxy configured:** `.env.local` is absent; `VITE_VOICE_AI_ENDPOINT`, `VITE_VOICE_STT_ENDPOINT`, and `VITE_VOICE_TTS_ENDPOINT` are unset.

## 2. Root Causes
- **Vercel header:** `Permissions-Policy` in `vercel.json` explicitly disabled `microphone=()` when the app was originally built before the voice assistant existed. No conflicting restrictions exist in `index.html`, iframes, or source files.
- **TTS voice availability:** Headless Chrome on this Windows host reported no `hi-IN` voice installed via `speechSynthesis.getVoices()`; browser-native synthesis cannot speak Hindi/Marathi aloud on devices lacking those OS/browser voice packs unless backed by a server-side HTTPS TTS proxy (`VITE_VOICE_TTS_ENDPOINT`).
- **Autoplay / synthesis error mapping:** Missing explicit `'not-allowed'` and `'synthesis-unavailable'` cases in `src/utils/voiceErrorHandler.js`.
- **Diagnostics metadata:** Non-nearby branches in `src/services/voice/conversationService.js` omitted `aiStatus` / `aiErrorCode`.

## 3. Files Modified
- [`vercel.json`](vercel.json) — Changed `microphone=()` → `microphone=(self)`. All other directives (`camera=(self)`, `geolocation=(self)`, `payment=()`, `usb=()`, `frame-ancestors 'none'`, `object-src 'none'`, HSTS, COOP, CORP) preserved unchanged.
- [`src/utils/voiceErrorHandler.js`](src/utils/voiceErrorHandler.js) — Added `'not-allowed'` → `SPEECH_FAILED` and `'synthesis-unavailable'` → `VOICE_UNAVAILABLE`.
- [`src/services/voice/conversationService.js`](src/services/voice/conversationService.js) — Wrapped `processConversationTurn()` with `aiMeta` tracking and `withAiMeta()` so `aiStatus` and `aiErrorCode` are returned accurately on every intent branch; allowed validated proxy `reply` on `GREETING`, `GENERAL_HELP`, and `CLARIFY`.
- [`tests/unit/voice.test.js`](tests/unit/voice.test.js) — Added regression tests for `vercel.json` `Permissions-Policy` + CSP headers, `mapSpeechSynthesisError` (`'not-allowed'`, `'synthesis-unavailable'`), and `aiStatus`/`aiErrorCode` propagation across intents.

## 4. Verification Results Matrix

| Check | Status | Notes |
| --- | --- | --- |
| Vercel `Permissions-Policy` (`microphone=(self)`) | **PASS** (config) | Verified in `vercel.json` and locked with a unit test. Must be pushed & redeployed to Vercel to take effect live. |
| No conflicting iframe / HTML mic restrictions | **PASS** | Searched `src/`, `docs/`, `index.html`, `vercel.json`; zero iframes or conflicting policies. |
| `npm run lint` (0 warnings) | **PASS** | Passed cleanly (`--max-warnings=0`). |
| `npm run check:i18n` (`en`, `hi`, `mr`) | **PASS** | `i18n OK` — complete key & placeholder parity. |
| `npm run test` (Vitest) | **PASS** | **14 / 14 files, 204 / 204 tests passed** (`11.88s`), including 18 unit tests in `tests/unit/voice.test.js` and 6 integration tests in `tests/integration/voice.test.jsx`. |
| `npm run build` | **PASS** | Vite 8 succeeded cleanly (`3,214` modules, `1.71s`). |
| `npm run check:secrets` | **PASS** | No secrets, `.env` files, or `dangerouslySetInnerHTML`. |
| Live Vercel HTTPS deployment header check | **BLOCKED** | Not yet pushed/redeployed to Vercel; no `.vercel` link or deployed URL exists in this workspace. |
| Speech recognition (`en-IN`, `hi-IN`, `mr-IN`) — mocked | **PASS** | Verified transcript consolidation, single `onFinal`, non-destructive mic permission query, error handling, and cleanup in automated tests. |
| Speech recognition (`en-IN`, `hi-IN`, `mr-IN`) — real microphone | **NOT TESTED** | No physical microphone available in this environment. |
| English audio test (real speaker output) | **NOT TESTED** | No physical speaker verification available; mocked TTS playback/stop verified. |
| Hindi audio test (real speaker output) | **NOT TESTED** | Headless Chrome on this host reported **no `hi-IN` voice installed**; missing-voice banner triggers accurately and refuses to substitute an English voice. |
| Marathi audio test (real speaker output) | **NOT TESTED** | No physical speaker / `mr-IN` voice verification available. |
| Desktop Chrome (real Vercel HTTPS origin) | **BLOCKED** | Requires deploying the updated `vercel.json` to Vercel first. |
| Android Chrome (real Vercel HTTPS origin) | **BLOCKED** | Requires deploying to Vercel and testing on a physical Android device. |

## 5. Exact Steps to Complete Production Verification on Vercel
1. **Commit and push** `vercel.json` and the voice fixes to GitHub (`origin`), triggering a Vercel redeploy (or run `vercel --prod`).
2. **Verify the live HTTP response header** on your Vercel URL:
   ```bash
   curl -sI https://<your-app>.vercel.app | grep -i permissions-policy
   ```
   Confirm it includes `microphone=(self)` (NOT `microphone=()`).
3. **Configure optional production env vars on Vercel** if native browser voices/STT are insufficient on target devices:
   - `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` (required for live backend data instead of preview demo data).
   - Optional HTTPS Edge Function proxies (never API keys in `VITE_*`): `VITE_VOICE_AI_ENDPOINT`, `VITE_VOICE_STT_ENDPOINT`, `VITE_VOICE_TTS_ENDPOINT`. *(If using a non-`*.supabase.co` host, also add that origin to `Content-Security-Policy` `connect-src` in `vercel.json`.)*
4. **Test on Desktop Chrome (Windows) & Android Chrome** over HTTPS:
   - Open the Voice Assistant → click the **Activity (Diagnostics)** icon to verify `Mic permission: granted`, `STT locale` (`en-IN` / `hi-IN` / `mr-IN`), and `EN / HI / MR voices found`.
   - Speak one sentence in **English**, **Hindi**, and **Marathi**; verify transcript, response language, and actual audible output.
   - Verify **Stop listening**, **Stop speaking**, **language switch mid-session**, **permission denied**, **retry**, and **refresh**.

## 6. Remaining Issues
- **Live Vercel deployment not yet updated or tested** (`BLOCKED` until pushed/redeployed).
- **Physical microphone & speaker verification not performed** for EN/HI/MR (`NOT TESTED`).
- **OS/browser TTS voice gap:** Devices without installed `hi-IN` / `mr-IN` speech voices will fall back to text + warning banner until a voice pack is installed or `VITE_VOICE_TTS_ENDPOINT` is deployed.
- **Preview data mode:** Without `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` on Vercel, voice parking queries run against fictional `DEMO_ZONES`.
