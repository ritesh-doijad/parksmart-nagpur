# ParkSmart Nagpur — Bug Fix Report

**Date:** 2026-12-19  
**Scope:** Critical voice pipeline audit & fixes for Hindi (`hi-IN`), Marathi (`mr-IN`), and English (`en-IN`).

## Round 2 — Critical Voice Pipeline Repairs
See [VOICE_DIAGNOSTIC_REPORT.md](VOICE_DIAGNOSTIC_REPORT.md) for the full pre-fix trace.

| # | Location | Root Cause | Fix Applied | Verification |
| --- | --- | --- | --- | --- |
| 1 | `speechRecognitionService.js` / `useSpeechRecognition.js` | Opening & closing `getUserMedia({ audio: true })` right before `SpeechRecognition.start()` caused hardware lock / `audio-capture` / first-utterance `no-speech` races on Windows & Android Chrome. | Replaced pre-flight stream probe with non-destructive `navigator.permissions.query({ name: 'microphone' })`. `SpeechRecognition` claims the mic once. | Unit + Integration (`permissions.query` denied test) + E2E pass. |
| 2 | `speechRecognitionService.js` | Appending `event.resultIndex` deltas repeated words on Android Chrome and emitted `onFinal` mid-session multiple times. | Added `extractConsolidatedTranscript()` rebuilding `results[0..n]`; emits `onFinal` strictly at most once per session and immediately releases mic. | Unit regression test (`onFinal` called once, zero duplicate words) passed. |
| 3 | `useSpeechRecognition.js` | Reactive language-switch abort lacked a monotonic session token, allowing stale async callbacks to overwrite state. | Added `sessionIdRef` cancellation token invalidating stale permission/STT callbacks on close, abort, or language switch. | Unit + Integration + E2E pass. |
| 4 | `intentRouter.js` | Natural Marathi phrase `"मला पार्किंग शोधायची आहे."` and similar Hindi/Marathi variants didn't match `FIND_NEARBY_PARKING`. | Added missing Hindi/Marathi/English natural phrasing (`पार्किंग शोधायची`, `पार्किंग हवी`, `पार्किंग कुठे`, `need.*parking`, `पार्किंग.*ढूंढ`). | Unit test verifying exact EN/HI/MR sentences passed. |
| 5 | `conversationService.js` | `FIND_NEARBY_PARKING` awaited `geo.request()` (12s timeout), making voice appear dead after speaking `"मुझे पार्किंग चाहिए।"`; proxy AI errors were swallowed silently. | Wrapped geolocation lookup in `withQuickTimeout(3500ms)`. Routed through `createProxyConversationProvider()` with explicit `language`/`locale` metadata, malformed response validation, and live `aiStatus` tracking. | Integration + E2E pass. |
| 6 | `useVoiceAssistant.js` | `await tts.speak()` ran inside `sendMessage`'s `busyRef` lock. If TTS hung (Chrome dropped `onend`) or was speaking, all subsequent voice/text inputs were silently dropped. | Decoupled TTS from the AI request lock (`inFlightReqIdRef`), firing `tts.speak()` asynchronously after displaying the reply and updating `machineState`. | Integration regression test where TTS never fires `onend` still processes the next message immediately. |
| 7 | `speechSynthesisService.js` / `useSpeechSynthesis.js` | Voice list was fetched once with a 1.5s timeout and never refreshed on `voiceschanged`. | Added persistent `subscribeToVoices()` listener updating `availableVoices` and `voiceInfo` whenever Google/Microsoft HI/MR voices finish loading. | Verified via hook & diagnostics panel. |
| 8 | `speechSynthesisService.js` | Synchronous `cancel()` → `speak()` triggers Chromium's silent-drop bug; long cloud HI/MR responses truncate at ~15s; missing `onend` freezes UI; `₹` always spoke English `"rupees"`. | Added `60ms` post-`cancel()` delay, sentence chunking (`≤180` chars across `.!?।`), per-chunk watchdog timer, and localized `₹` (`रुपये` for `hi`/`mr`, `rupees` for `en`). | Unit tests for chunking, localization, and HI/MR voice protection passed. |
| 9 | `src/utils/voiceStateMachine.js` + `src/services/voice/providers/*` | Browser APIs were tightly coupled without an explicit state machine or interchangeable provider adapters. | Added `VOICE_STATES` machine (`IDLE`, `REQUESTING_PERMISSION`, `LISTENING`, `TRANSCRIBING`, `PROCESSING`, `GENERATING_RESPONSE`, `SPEAKING`, `ERROR`) and `SpeechToTextProvider`, `TextToSpeechProvider`, `ConversationProvider` adapters. | Unit tests for transitions, payload validation, and provider fallback passed. |
| 10 | `src/components/voice/VoiceDiagnosticsPanel.jsx` | Zero visibility into whether failures came from mic permission, STT API, voice availability, AI backend, or TTS playback. | Added collapsible Voice Diagnostics Panel inside `VoiceAssistantPanel.jsx` showing live telemetry (no secrets/PII). | Integration + Desktop/Mobile E2E tests passed. |

## Round 1 — Initial Implementation Fixes
| # | Location | Fix Applied |
| --- | --- | --- |
| 1 | `src/utils/voiceLanguageConfig.js` | Removed useless initial assignment to `score` (`no-useless-assignment`). |
| 2 | `src/services/voice/conversationService.js` | Changed missing `legal.closed` to `legal.temporarilyClosed`. |
| 3 | `src/services/voice/intentRouter.js` | Switched `serviceAction` IDs to colon-separated format (`qr:resolve`, `admin:help`) to avoid collision with `scripts/i18n-keys.mjs`. |
| 4 | `src/services/voice/intentRouter.js` | Replaced ASCII `\b` after Devanagari duration/greeting tokens with Unicode-safe `(?=$|[\s.,!।])`. |
| 5 | `src/services/voice/intentRouter.js` | Removed standalone Marathi `'करा'` from `hasYes` so `'नको रद्द करा'` resolves to `'no'`. |
| 6 | `src/services/voice/intentRouter.js` | Reused `parseScannedQr()` from `src/utils/url.js` (43-char same-origin QR check). |
| 7 | `tests/e2e/voice.spec.js` | Changed `getByLabelText` → `getByLabel` and added `{ exact: true }` for locale header assertions. |
