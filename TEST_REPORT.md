# ParkSmart Nagpur — Test Report

**Date:** 2026-12-19  
**Scope:** Automated verification after critical multilingual voice pipeline repairs (`en-IN`, `hi-IN`, `mr-IN`).

## 1. Automated Test Results
| Suite | Command | Result | Details |
| --- | --- | --- | --- |
| ESLint | `npm run lint` | **PASS** | 0 errors, 0 warnings (`--max-warnings=0`) |
| i18n Parity | `npm run check:i18n` | **PASS** | `i18n OK` across `en.json`, `hi.json`, `mr.json` (including `voice.states.transcribing` and `voice.diagnostics.*`) |
| Vitest (Unit + Integration + DB Security) | `npm run test` | **PASS** | **14 / 14 files, 202 / 202 tests passed** (17.74s) |
| Production Build | `npm run build` | **PASS** | Vite 8 build succeeded cleanly in 3.15s (`3214` modules) |
| Secret Scan | `npm run check:secrets` | **PASS** | No secrets, `.env` files, or `dangerouslySetInnerHTML` |
| Playwright Voice E2E (Chrome Desktop + Mobile) | `PW_CHANNEL=chrome npx playwright test tests/e2e/voice.spec.js` | **PASS** | **10 / 10 passed** (5 desktop + 5 mobile) |

## 2. New Regression Coverage Added
- **Unit (`tests/unit/voice.test.js` — 16 tests):**
  - `extractConsolidatedTranscript()` preventing Android Chrome duplicate words.
  - Strictly single `onFinal` emission per session across repeated `isFinal` events.
  - Exact natural phrasing: `"I need nearby parking."`, `"मुझे पार्किंग चाहिए।"`, `"मला पार्किंग शोधायची आहे."`.
  - Localized TTS currency formatting (`rupees` for `en`, `रुपये` for `hi`/`mr`).
  - `splitIntoSpeechChunks()` sentence-boundary chunking (`।`, `.`).
  - `VOICE_STATES` machine transitions and invalid-state fallback.
  - `validateProxyAiResponse()` rejecting malformed and non-allowlisted intents.
  - `selectSpeechToTextProvider()` and `selectTextToSpeechProvider()` safe browser fallback.
- **Integration (`tests/integration/voice.test.jsx` — 6 tests):**
  - Microphone denial via Permissions API (`navigator.permissions.query`) without opening `getUserMedia()`.
  - Voice Diagnostics Panel toggle showing live `en-IN` locales and provider metadata.
  - **Non-blocking TTS regression:** second message executes immediately even when `SpeechSynthesis` never fires `onend`.
- **Playwright E2E (`tests/e2e/voice.spec.js` — 10 runs):**
  - Live Voice Diagnostics Panel opening and updating `en-IN` → `hi-IN` → `mr-IN` across desktop and mobile.
  - All existing language switch, listening/transcript/stop, unsupported browser, and horizontal-overflow checks pass.

## 3. Real Device / Live Microphone Testing Status
> **Honest verification note:** Automated tests mock `SpeechRecognition` and `SpeechSynthesis`. They verify pipeline logic, state transitions, error recovery, and UI — **not** physical microphone acoustic accuracy or OS voice pack pronunciation.

| Check | Status | Notes |
| --- | --- | --- |
| Live dev server running | **Running** | `http://localhost:5173/` (started outside sandbox via `npm.cmd run dev`). |
| Desktop Chrome (Windows) — real mic EN / HI / MR | **Manual test required** | Open `http://localhost:5173/`, click mic button, open diagnostics icon (`Activity`) to inspect live permission/STT/TTS values while speaking. |
| Desktop Chrome (Windows) — real TTS voices | **Observed missing `hi-IN` on host** | Playwright Chrome reported no `hi-IN` voice installed; missing-voice banner displays honestly and refuses to read Hindi/Marathi with an English voice. |
| Android Chrome — real mic & TTS EN / HI / MR | **Manual test required** | Requires physical Android device over HTTPS with Google Hindi/Marathi speech packs (or configured `VITE_VOICE_STT_ENDPOINT` / `VITE_VOICE_TTS_ENDPOINT`). |
| Live Supabase RPC writes | **Manual test required** | `.env.local` is not configured in this workspace; app runs in read-only demo preview mode. |
