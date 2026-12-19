# ParkSmart Nagpur — Voice Assistant Deployment Checklist

**Date:** 2026-12-19

## 1. Environment Variables
Copy `.env.example` to `.env.local` (for local dev) or configure in Vercel/hosting dashboard. **Never put secret keys or `service_role` keys in any `VITE_*` variable.**

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | For live backend | Supabase project HTTPS URL (without this, app runs in read-only demo preview mode). |
| `VITE_SUPABASE_ANON_KEY` | For live backend | Supabase public anon key (safe for browser). |
| `VITE_PUBLIC_SITE_URL` | Optional | Public origin used for QR code URLs and auth redirects (defaults to `window.location.origin`). |
| `VITE_VOICE_AI_ENDPOINT` | Optional | HTTPS URL of a server-side proxy / Supabase Edge Function for enhanced LLM intent parsing. Leave blank to use the built-in local multilingual engine. |
| `VITE_VOICE_STT_ENDPOINT` | Optional | HTTPS URL of a server-side Speech-to-Text proxy (only used when configured AND user consent is granted). |
| `VITE_VOICE_TTS_ENDPOINT` | Optional | HTTPS URL of a server-side Text-to-Speech proxy for devices lacking native `hi-IN` / `mr-IN` voices. |

## 2. Pre-Deployment Verification
- [x] `npm run lint` passes with 0 warnings.
- [x] `npm run check:i18n` passes across `en.json`, `hi.json`, `mr.json`.
- [x] `npm run test` passes (`14` files, `198` tests including 39 PGlite security tests).
- [x] `npm run build` succeeds cleanly with production sourcemaps disabled.
- [x] `npm run check:secrets` passes (no secrets, `.env` files, or `dangerouslySetInnerHTML`).
- [x] Playwright E2E suite verified on Chrome desktop & mobile (`app.spec.js` + `voice.spec.js`).
- [ ] **HTTPS requirement:** Confirm production site is served over HTTPS (required by Chrome/Android browsers for `SpeechRecognition` and `getUserMedia` microphone access).
- [ ] **Supabase migrations:** Ensure `supabase/schema.sql`, `functions.sql`, `migrations_2_0.sql`, `rls.sql`, `storage.sql` are applied in the target Supabase project.

## 3. Post-Deployment Manual Verification Checklist
- [ ] Open the live HTTPS URL in **Desktop Chrome on Windows**:
  - [ ] Allow microphone permission and test spoken English (`en-IN`), Hindi (`hi-IN`), and Marathi (`mr-IN`).
  - [ ] Verify spoken TTS output in available voices; verify clear banner + text fallback if `hi-IN`/`mr-IN` voice pack is absent.
  - [ ] Deny microphone permission and verify translated error message + working text input.
  - [ ] Switch browser tabs while listening and confirm recognition pauses cleanly.
- [ ] Open on **Android Chrome**:
  - [ ] Test spoken EN/HI/MR recognition and TTS output (ensure Google Hindi/Marathi voice packs are checked).
  - [ ] Confirm floating assistant button sits above mobile bottom nav with zero overlap/overflow.
- [ ] Open on a **limited-support browser** (e.g., Firefox):
  - [ ] Confirm unsupported-browser banner displays and text fallback executes real queries.
- [ ] With a **signed-in driver account** on live Supabase:
  - [ ] Test multi-turn parking request creation -> readback -> confirm submission -> verify row appears on `/requests`.
  - [ ] Test viewing offers and accepting/rejecting with explicit confirmation.
  - [ ] Test resolving a valid QR sticker token and an invalid/revoked token.
  - [ ] Confirm a driver cannot access admin actions via voice.

## 4. Known Limitations & Follow-Up Enhancements
1. **No fixed fees, online payments, concessions, or wheelchair-accessibility DB tables exist yet** — assistant honestly reports these limitations rather than fabricating values.
2. **Browser-native TTS voice availability varies by OS/browser** — Windows/Linux hosts may lack `hi-IN` or `mr-IN` voices unless installed in OS settings or backed by an optional `VITE_VOICE_TTS_ENDPOINT` Edge Function.
3. **Browser-native `SpeechRecognition` requires internet + Chrome/Edge/Chromium-based browsers** — Firefox and some WebViews lack native support; text fallback always works.
4. **Physical microphone testing** on Windows Chrome and Android Chrome must be performed by a human operator after deployment.
