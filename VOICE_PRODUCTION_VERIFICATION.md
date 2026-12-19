# ParkSmart Nagpur — Post-Deployment Voice Verification Report

**Date:** 2026-12-19  
**Mode:** Strictly read-only (no source, config, test, package, database, or git changes performed).  
**Git `HEAD`:** `042cfa2` (`Merge pull request #1 from ritesh-doijad/feature/parksmart-nagpur`) — **all voice assistant files and the `vercel.json` `microphone=(self)` fix are still uncommitted locally and have not been pushed/deployed.**

---

## Executive Summary
**Live Vercel verification is `BLOCKED`.**  
1. No production Vercel URL or `.vercel/` project link exists in this workspace.
2. The `vercel.json` fix (`microphone=(self)`) and voice assistant implementation exist only as uncommitted local changes — they are not yet deployed.
3. No physical microphone, speaker, or Android Chrome device is accessible in this environment.

Accordingly, **no language (`en-IN`, `hi-IN`, `mr-IN`) can be marked as fully working in production** until deployed and verified with real speech input and audible output.

---

## Verification Categories Breakdown

### A. Live Vercel Verification
| # | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| 1 | Production Vercel URL reachable over HTTPS | **BLOCKED** | No production URL or `.vercel/` link exists in the workspace; changes are uncommitted on `042cfa2`. |
| 2 | Live response header contains `Permissions-Policy: microphone=(self)` | **BLOCKED** | Cannot verify live header before the updated `vercel.json` is committed, pushed, and deployed to Vercel. |
| 3 | No other live response header blocks microphone access | **BLOCKED** | Requires inspecting actual HTTP headers from the deployed Vercel origin. |
| 4 | Live console & network contain no critical voice errors | **BLOCKED** | No deployed URL tested. |

### B. Local Configuration Verification
| # | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| 1 | Local `vercel.json` sets `Permissions-Policy: microphone=(self)` | **PASS** | Verified line 22: `camera=(self), geolocation=(self), microphone=(self), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=(), interest-cohort=()`. |
| 2 | No conflicting local header / HTML / iframe mic restriction | **PASS** | Verified `index.html`, `src/`, `docs/`, and `vercel.json`; no iframes or conflicting policies. |
| 3 | Local `Content-Security-Policy` allows Supabase & self | **PASS** | `connect-src 'self' https://*.supabase.co wss://*.supabase.co;` (note: any non-Supabase external voice proxy host would need to be added to `connect-src`). |
| 4 | Local Supabase env (`.env.local`) configured | **FAIL / MISSING** | No `.env` / `.env.local` file exists; app runs in read-only preview mode (`DEMO_ZONES`). |
| 5 | Local automated check suite (`npm run verify`) | **PASS** | Previous run on identical source passed: `lint` (0 warnings), `check:i18n` (`i18n OK`), `test` (14 files / 204 tests), `build` (3,214 modules), `check:secrets`. |

### C. Automated Browser Verification (Mocked Speech APIs — NOT real mic/audio proof)
| # | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| 1 | Desktop Chrome (`app.spec.js` + `voice.spec.js`) | **PASS** (mocked) | Prior automated run passed all desktop checks with mocked `SpeechRecognition` and `SpeechSynthesis`. |
| 2 | Mobile viewport (`Pixel 7`) & overflow (`320–1440px`) | **PASS** (mocked) | Prior automated run passed all mobile checks with zero horizontal overflow. |
| 3 | Missing language voice detection (`hi-IN`) | **PASS** (observed) | Real headless Chrome on this Windows host reported no `hi-IN` voice installed via `speechSynthesis.getVoices()`; warning banner rendered accurately and refused to substitute an English voice. |
| 4 | Start, stop, retry, interrupt, and diagnostics panel | **PASS** (mocked) | Verified via Vitest integration (`6/6`) and Playwright (`10/10` voice runs). |
| 5 | Non-blocking TTS when `onend` never fires | **PASS** (mocked) | Verified via integration regression test in `tests/integration/voice.test.jsx`. |

### D. Actual Microphone Verification (Real Speech Input)
| # | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| 1 | Microphone permission prompt on live HTTPS origin | **NOT TESTED** | Blocked pending Vercel deploy & physical browser test. |
| 2 | `en-IN` real spoken input & transcript accuracy | **NOT TESTED** | No physical microphone available in this environment. |
| 3 | `hi-IN` real spoken input & transcript accuracy | **NOT TESTED** | No physical microphone available in this environment. |
| 4 | `mr-IN` real spoken input & transcript accuracy | **NOT TESTED** | No physical microphone available in this environment. |
| 5 | Android Chrome real microphone input | **NOT TESTED** | No physical Android device available. |

### E. Actual Speaker / Audio Verification (Real Audible Output)
| # | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| 1 | `en-IN` actual audible speech output | **NOT TESTED** | No physical speaker verification available. |
| 2 | `hi-IN` actual audible speech output | **NOT TESTED** | No physical speaker verification available; headless Windows Chrome also lacked an installed `hi-IN` voice. |
| 3 | `mr-IN` actual audible speech output | **NOT TESTED** | No physical speaker verification available; OS/device `mr-IN` voice availability unverified. |
| 4 | Interrupt / stop / replay real audible speech | **NOT TESTED** | Mocked lifecycle passed; actual audio output not verified. |

---

## Overall Language Production Readiness
| Language | Locale | Production Ready? | Status |
| --- | --- | --- | --- |
| English (India) | `en-IN` | **No (unverified in prod)** | **BLOCKED / NOT TESTED** (real deploy + mic + speaker needed) |
| Hindi (India) | `hi-IN` | **No (unverified in prod)** | **BLOCKED / NOT TESTED** (real deploy + mic + speaker + voice pack/TTS proxy needed) |
| Marathi (India) | `mr-IN` | **No (unverified in prod)** | **BLOCKED / NOT TESTED** (real deploy + mic + speaker + voice pack/TTS proxy needed) |

---

## To Unblock Post-Deployment Verification
1. Commit and push the local changes (`vercel.json`, `src/`, `tests/`) to GitHub so Vercel builds and deploys them.
2. Provide or open the live `https://<your-app>.vercel.app` URL and confirm the response header:
   ```bash
   curl -sI https://<your-app>.vercel.app | grep -i permissions-policy
   ```
   Expected: includes `microphone=(self)`.
3. On **Desktop Chrome (Windows)** and **Android Chrome**, open the live HTTPS URL → ParkSmart AI → **Activity (Diagnostics)** icon and test real spoken input & audible output for `en-IN`, `hi-IN`, and `mr-IN` (start, stop, retry, interrupt, language switch, and repeated conversation).
4. Record whether native `hi-IN` / `mr-IN` voices are present; if absent on target devices, install OS voice packs or deploy an HTTPS TTS proxy (`VITE_VOICE_TTS_ENDPOINT`).
