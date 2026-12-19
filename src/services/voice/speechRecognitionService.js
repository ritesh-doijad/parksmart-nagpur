import { getSpeechLocale } from '../../utils/voiceLanguageConfig';
import { VOICE_ERROR_CODES, mapSpeechRecognitionError } from '../../utils/voiceErrorHandler';

const DEFAULT_SILENCE_TIMEOUT_MS = 9000;
const DEFAULT_MAX_SESSION_MS = 35000;

/** Returns the browser SpeechRecognition constructor, or null if unsupported. */
export function getSpeechRecognitionConstructor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported() {
  return Boolean(getSpeechRecognitionConstructor());
}

/**
 * Non-destructive microphone permission query.
 * Avoids opening/closing a separate getUserMedia() stream right before
 * SpeechRecognition.start() — which caused audio-capture races and first-utterance
 * no-speech failures on Windows & Android Chrome.
 *
 * @returns {Promise<'granted'|'denied'|'prompt'|'unknown'>}
 */
export async function queryMicrophonePermission() {
  if (typeof navigator === 'undefined') return 'unknown';
  if (navigator.permissions?.query) {
    try {
      const status = await navigator.permissions.query({ name: 'microphone' });
      if (status?.state === 'granted' || status?.state === 'denied' || status?.state === 'prompt') {
        return status.state;
      }
    } catch {
      /* Permissions API does not support 'microphone' on all browsers (e.g. Safari/Firefox) */
    }
  }
  return 'unknown';
}

/**
 * Checks microphone permission before starting SpeechRecognition.
 * Does NOT open/close a temporary audio stream unless explicitly requested.
 */
export async function requestMicrophonePermission() {
  const state = await queryMicrophonePermission();
  if (state === 'denied') {
    return { granted: false, state: 'denied', code: VOICE_ERROR_CODES.PERMISSION_DENIED };
  }
  return { granted: true, state, probed: false };
}

/**
 * Rebuilds the complete transcript from SpeechRecognitionEvent.results[0..n].
 * Prevents Android Chrome's notorious duplicate-segment bug caused by blindly
 * concatenating `event.resultIndex` deltas on final results.
 */
export function extractConsolidatedTranscript(event) {
  let finalText = '';
  let interimText = '';
  const results = event?.results;
  if (!results || typeof results.length !== 'number') {
    return { finalText: '', interimText: '', hasFinal: false };
  }

  let hasFinal = false;
  for (let i = 0; i < results.length; i += 1) {
    const result = results[i];
    const segment = String(result?.[0]?.transcript || '').trim();
    if (!segment) continue;
    if (result.isFinal) {
      hasFinal = true;
      finalText = finalText ? `${finalText} ${segment}` : segment;
    } else {
      interimText = interimText ? `${interimText} ${segment}` : segment;
    }
  }
  return { finalText: finalText.trim(), interimText: interimText.trim(), hasFinal };
}

/**
 * Browser-native SpeechRecognition session controller.
 * - Enforces a single active session (prevents duplicate recognition errors).
 * - Uses full result consolidation to eliminate Android Chrome duplicate words.
 * - Emits `onFinal` STRICTLY AT MOST ONCE per session and stops the mic cleanly.
 * - Handles silence timeout, max duration timeout, language errors, and cleanup.
 */
export function createSpeechRecognitionSession({
  lang = 'en',
  continuous = false,
  interimResults = true,
  silenceTimeoutMs = DEFAULT_SILENCE_TIMEOUT_MS,
  maxSessionMs = DEFAULT_MAX_SESSION_MS,
  onStart,
  onInterim,
  onFinal,
  onEnd,
  onError,
} = {}) {
  const Ctor = getSpeechRecognitionConstructor();
  let recognition = null;
  let active = false;
  let stoppedByUser = false;
  let finalEmitted = false;
  let errored = false;
  let latestFinal = '';
  let latestInterim = '';
  let silenceTimer = null;
  let maxTimer = null;

  const clearTimers = () => {
    if (silenceTimer) {
      clearTimeout(silenceTimer);
      silenceTimer = null;
    }
    if (maxTimer) {
      clearTimeout(maxTimer);
      maxTimer = null;
    }
  };

  const emitFinalOnce = (text) => {
    const clean = String(text || '').trim();
    if (!clean || finalEmitted) return false;
    finalEmitted = true;
    onFinal?.(clean);
    return true;
  };

  const resetSilenceTimer = () => {
    if (silenceTimer) clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      if (!active) return;
      const pending = (latestFinal || latestInterim).trim();
      if (pending) {
        stop();
        emitFinalOnce(pending);
      } else {
        abort();
        onError?.(VOICE_ERROR_CODES.NO_SPEECH);
      }
    }, silenceTimeoutMs);
  };

  const cleanup = () => {
    clearTimers();
    if (recognition) {
      recognition.onstart = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition = null;
    }
    active = false;
  };

  const start = () => {
    if (!Ctor) {
      onError?.(VOICE_ERROR_CODES.UNSUPPORTED_RECOGNITION);
      return false;
    }
    if (active) {
      onError?.(VOICE_ERROR_CODES.ALREADY_ACTIVE);
      return false;
    }

    stoppedByUser = false;
    finalEmitted = false;
    errored = false;
    latestFinal = '';
    latestInterim = '';

    try {
      const instance = new Ctor();
      recognition = instance;
      instance.lang = getSpeechLocale(lang);
      instance.continuous = continuous;
      instance.interimResults = interimResults;
      instance.maxAlternatives = 1;

      instance.onstart = () => {
        active = true;
        resetSilenceTimer();
        maxTimer = setTimeout(() => {
          if (active) stop();
        }, maxSessionMs);
        onStart?.({ locale: instance.lang });
      };

      instance.onresult = (event) => {
        if (finalEmitted) return;
        resetSilenceTimer();

        const { finalText, interimText, hasFinal } = extractConsolidatedTranscript(event);
        if (finalText) latestFinal = finalText;
        latestInterim = interimText;

        const display = [latestFinal, latestInterim].filter(Boolean).join(' ').trim();
        if (interimText && display) {
          onInterim?.(display);
        }

        if (hasFinal && latestFinal && !continuous) {
          // Emit strictly once per utterance, then immediately release the mic
          // so SpeechSynthesis never fights an active recognition session.
          clearTimers();
          emitFinalOnce(latestFinal);
          try {
            instance.stop();
          } catch {
            /* onend will clean up */
          }
        }
      };

      instance.onerror = (event) => {
        const mapped = mapSpeechRecognitionError(event?.error);
        if (mapped === VOICE_ERROR_CODES.ABORTED && (stoppedByUser || finalEmitted)) {
          return;
        }
        errored = true;
        clearTimers();
        onError?.(mapped, event?.error);
      };

      instance.onend = () => {
        const fallbackText = !finalEmitted && !errored ? (latestFinal || latestInterim).trim() : '';
        const wasStopped = stoppedByUser;
        cleanup();
        if (fallbackText && !wasStopped) {
          emitFinalOnce(fallbackText);
        }
        onEnd?.({ stoppedByUser: wasStopped, hadResult: finalEmitted, errored });
      };

      active = true;
      instance.start();
      return true;
    } catch (err) {
      cleanup();
      const message = String(err?.message || '').toLowerCase();
      if (message.includes('already started')) {
        onError?.(VOICE_ERROR_CODES.ALREADY_ACTIVE);
      } else {
        onError?.(VOICE_ERROR_CODES.UNKNOWN);
      }
      return false;
    }
  };

  const stop = () => {
    stoppedByUser = true;
    clearTimers();
    if (recognition && active) {
      try {
        recognition.stop();
      } catch {
        cleanup();
        onEnd?.({ stoppedByUser: true, hadResult: finalEmitted, errored });
      }
    } else {
      cleanup();
    }
  };

  const abort = () => {
    stoppedByUser = true;
    clearTimers();
    if (recognition) {
      try {
        recognition.abort();
      } catch {
        /* ignore */
      }
    }
    cleanup();
    onEnd?.({ stoppedByUser: true, hadResult: finalEmitted, errored });
  };

  return {
    start,
    stop,
    abort,
    dispose: abort,
    isActive: () => active,
  };
}
