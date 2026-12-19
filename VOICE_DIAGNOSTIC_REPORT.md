# ParkSmart AI Voice Assistant — Root Cause Diagnostic Report

**Date:** 2026-12-19  
**Pipeline Audited:** `Microphone → Speech Recognition → Transcript → Language Handling → AI Backend → Response Text → Text-to-Speech → Audio Output`

## Root Causes Identified

| # | Stage | File(s) | Exact Bug Found | User-Visible Symptom |
| --- | --- | --- | --- | --- |
| 1 | Microphone → STT | `src/services/voice/speechRecognitionService.js`, `src/hooks/useSpeechRecognition.js` | `requestMicrophonePermission()` opened and immediately closed a `getUserMedia({ audio: true })` stream right before calling `SpeechRecognition.start()`. | Race conditions, `audio-capture` errors, delayed mic init, and `no-speech` on the first Hindi/Marathi utterance (especially on Windows/Android Chrome). |
| 2 | STT → Transcript | `src/services/voice/speechRecognitionService.js` | `recognition.onresult` emitted `onFinal()` immediately on every final chunk instead of consolidating once on session completion. | Duplicate or truncated transcripts (`chunk1` then `chunk1 chunk2`), firing duplicate requests or getting dropped silently. |
| 3 | STT Lifecycle / Lang Switch | `src/hooks/useSpeechRecognition.js` | Reactive `useEffect` aborted on `[lang, abort]` with no monotonic session ID token. | Race conditions when switching languages (`en` ↔ `hi` ↔ `mr`) during permission prompt or active listening; stale callbacks overwriting new state. |
| 4 | Transcript → AI | `src/services/voice/intentRouter.js` | Natural Marathi phrase `"मला पार्किंग शोधायची आहे."` and similar Hindi/Marathi variants were missing from `FIND_NEARBY_PARKING`. | Weak fallback classification or inconsistent routing on Marathi/Hindi utterances. |
| 5 | AI → Response | `src/services/voice/conversationService.js` | `FIND_NEARBY_PARKING` awaited `geo.request()` directly (12s browser timeout!). Also external AI proxy errors were silently swallowed without recording connection status or validating malformed responses. | Assistant appeared frozen / failed to respond for up to 12 seconds after speaking `"मुझे पार्किंग चाहिए।"`. |
| 6 | AI ↔ TTS Coupling | `src/hooks/useVoiceAssistant.js` | `sendMessage()` awaited `tts.speak()` **inside** `try { ... } finally { busyRef.current = false }`. | While TTS was speaking — or if Chrome dropped `onend` — `busyRef.current` stayed `true` permanently, silently dropping all subsequent voice and text inputs! |
| 7 | TTS Voices | `src/hooks/useSpeechSynthesis.js`, `src/services/voice/speechSynthesisService.js` | `getAvailableVoices(1500)` ran only once on language change and never subscribed persistently to `voiceschanged`. | Voices loaded asynchronously after 1.5s (common for Google Hindi/Marathi voices) were never picked up; UI stayed stuck showing "no voice available". |
| 8 | TTS Playback | `src/services/voice/speechSynthesisService.js` | `speakText()` called `speechSynthesis.cancel()` and immediately called `speechSynthesis.speak()` synchronously with no tick, no sentence chunking, and no watchdog timeout. Currency `₹` was always converted to English `"rupees"` even for Hindi/Marathi. | Chromium silently drops utterances after synchronous `cancel()`, truncates cloud Hindi/Marathi voices >~200 chars, or hangs forever if `onend` never fires. |
| 9 | Architecture | `src/services/voice/*` | No unified `SpeechToTextProvider` / `TextToSpeechProvider` / `ConversationProvider` adapters or explicit state machine. | Browser APIs were tightly coupled into hooks, making fallback switching and testing fragile. |
| 10 | Observability | `src/components/voice/*` | No Voice Diagnostics Panel. | Developers/users could not tell whether failures came from mic permissions, STT API, language voice availability, AI backend, or TTS playback. |

## Planned Fixes
1. Introduce explicit state machine (`src/utils/voiceStateMachine.js`): `IDLE`, `REQUESTING_PERMISSION`, `LISTENING`, `TRANSCRIBING`, `PROCESSING`, `GENERATING_RESPONSE`, `SPEAKING`, `ERROR`.
2. Add clean provider adapters under `src/services/voice/providers/` (`speechToTextProvider.js`, `textToSpeechProvider.js`, `conversationProvider.js`).
3. Fix STT: remove double `getUserMedia()` probe, emit final transcript strictly once per session, guard async races with monotonic session IDs, expose accurate mic permission state.
4. Fix TTS: persistent `voiceschanged` subscription, 60ms post-`cancel()` delay, sentence chunking (≤180 chars), watchdog timeout, localized currency (`रुपये` for `hi`/`mr`), honest unavailability reporting (never substituting English for Marathi/Hindi silently).
5. Fix AI/Conversation: non-blocking TTS decoupled from `busyRef`, bounded 3.5s geolocation lookup for voice turns, explicit `language`/`locale` metadata, complete Hindi/Marathi phrasing, malformed response validation, and AI backend status tracking.
6. Add collapsible `VoiceDiagnosticsPanel.jsx` showing live pipeline telemetry with zero credential or personal data exposure.
