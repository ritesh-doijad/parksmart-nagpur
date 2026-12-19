import { getVoiceLocaleConfig, normalizeVoiceLang, selectBestVoice } from '../../utils/voiceLanguageConfig';
import { VOICE_ERROR_CODES, mapSpeechSynthesisError } from '../../utils/voiceErrorHandler';

const POST_CANCEL_DELAY_MS = 60;
const MAX_CHUNK_CHARS = 180;

let lastSpoken = { text: '', lang: 'en' };
let activeUtterance = null;
let speakRunId = 0;
let pendingDelayTimer = null;
let chunkWatchdogTimer = null;

export function isSpeechSynthesisSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance !== 'undefined';
}

function clearPlaybackTimers() {
  if (pendingDelayTimer) {
    clearTimeout(pendingDelayTimer);
    pendingDelayTimer = null;
  }
  if (chunkWatchdogTimer) {
    clearTimeout(chunkWatchdogTimer);
    chunkWatchdogTimer = null;
  }
}

/**
 * Retrieves available voices, waiting briefly for Chrome/Android's asynchronous
 * `voiceschanged` event when the initial voice list is empty.
 */
export function getAvailableVoices(timeoutMs = 2000) {
  if (!isSpeechSynthesisSupported()) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const current = synth.getVoices?.() || [];
  if (current.length > 0) return Promise.resolve(current);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (voices) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (typeof synth.removeEventListener === 'function') {
        synth.removeEventListener('voiceschanged', onChanged);
      }
      resolve(Array.isArray(voices) ? voices : []);
    };
    const onChanged = () => finish(synth.getVoices?.() || []);
    const timer = setTimeout(() => finish(synth.getVoices?.() || []), timeoutMs);
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', onChanged);
    } else {
      finish(current);
    }
  });
}

/**
 * Persistent subscription to `voiceschanged` so hooks refresh automatically
 * when Google/Microsoft Hindi & Marathi voices finish loading asynchronously.
 */
export function subscribeToVoices(callback) {
  if (!isSpeechSynthesisSupported() || typeof callback !== 'function') return () => {};
  const synth = window.speechSynthesis;
  const handler = () => {
    try {
      callback(synth.getVoices?.() || []);
    } catch {
      /* ignore listener errors */
    }
  };
  if (typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', handler);
    return () => synth.removeEventListener('voiceschanged', handler);
  }
  return () => {};
}

/** Inspects whether the current browser has a suitable voice for the language. */
export async function checkVoiceAvailability(lang = 'en') {
  if (!isSpeechSynthesisSupported()) {
    return {
      supported: false,
      available: false,
      voice: null,
      voices: [],
      isExactLocale: false,
      isSameLanguage: false,
    };
  }
  const voices = await getAvailableVoices();
  const match = selectBestVoice(voices, lang);
  return {
    supported: true,
    available: !match.unavailable,
    voice: match.voice,
    voices,
    isExactLocale: match.isExactLocale,
    isSameLanguage: match.isSameLanguage,
  };
}

/** Stops any ongoing speech immediately, cancels pending delays/watchdogs, and releases handlers. */
export function stopSpeaking() {
  speakRunId += 1;
  clearPlaybackTimers();
  if (activeUtterance) {
    activeUtterance.onstart = null;
    activeUtterance.onend = null;
    activeUtterance.onerror = null;
    activeUtterance = null;
  }
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}

export function getLastSpokenResponse() {
  return lastSpoken;
}

/**
 * Normalizes text for natural TTS playback in the selected language.
 * Localizes currency symbol `₹` so Hindi/Marathi voices do not read English "rupees".
 */
export function formatTextForSpeech(text, lang = 'en') {
  const code = normalizeVoiceLang(lang);
  const currencyWord = code === 'en' ? ' rupees ' : ' रुपये ';
  return String(text || '')
    .replaceAll('₹', currencyWord)
    .replaceAll('•', ', ')
    .replaceAll('\n', '. ')
    .replace(/[*_`#]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Splits long text on sentence boundaries so Chrome's remote cloud TTS voices
 * (e.g., Google Hindi / Marathi) do not silently truncate after ~15 seconds.
 */
export function splitIntoSpeechChunks(text, maxLen = MAX_CHUNK_CHARS) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const sentences = clean.match(/[^.!?।]+[.!?।]*/g) || [clean];
  const chunks = [];
  let current = '';

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    if ((current ? `${current} ${sentence}` : sentence).length <= maxLen) {
      current = current ? `${current} ${sentence}` : sentence;
    } else {
      if (current) chunks.push(current);
      if (sentence.length <= maxLen) {
        current = sentence;
      } else {
        // Hard-wrap oversized single sentence at word boundaries
        const words = sentence.split(/\s+/);
        let part = '';
        for (const w of words) {
          if ((part ? `${part} ${w}` : w).length <= maxLen) {
            part = part ? `${part} ${w}` : w;
          } else {
            if (part) chunks.push(part);
            part = w;
          }
        }
        current = part;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function speakSingleChunk(chunk, match, config, runId, { isFirst, onStart, onError }) {
  return new Promise((resolve) => {
    if (runId !== speakRunId) {
      resolve({ ok: false, reason: VOICE_ERROR_CODES.ABORTED });
      return;
    }
    let settled = false;
    const finish = (outcome) => {
      if (settled) return;
      settled = true;
      if (chunkWatchdogTimer) {
        clearTimeout(chunkWatchdogTimer);
        chunkWatchdogTimer = null;
      }
      if (activeUtterance === utterance) activeUtterance = null;
      resolve(outcome);
    };

    const utterance = new window.SpeechSynthesisUtterance(chunk);
    utterance.lang = match.voice?.lang || config.bcp47;
    if (match.voice) utterance.voice = match.voice;
    utterance.rate = config.rate;
    utterance.pitch = config.pitch;
    activeUtterance = utterance;

    utterance.onstart = () => {
      if (isFirst && runId === speakRunId) {
        onStart?.({ voiceName: match.voice?.name || null, isExactLocale: match.isExactLocale });
      }
    };

    utterance.onend = () => {
      finish({ ok: true });
    };

    utterance.onerror = (event) => {
      const mapped = mapSpeechSynthesisError(event?.error);
      if (mapped !== VOICE_ERROR_CODES.ABORTED && runId === speakRunId) {
        onError?.(mapped);
      }
      finish({ ok: false, reason: mapped });
    };

    // Watchdog guarantees we never get permanently stuck in SPEAKING if Chrome drops `onend`.
    const watchdogMs = Math.max(8000, chunk.length * 160);
    chunkWatchdogTimer = setTimeout(() => {
      finish({ ok: true, timedOut: true });
    }, watchdogMs);

    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      if (runId === speakRunId) onError?.(VOICE_ERROR_CODES.SPEECH_FAILED);
      finish({ ok: false, reason: VOICE_ERROR_CODES.SPEECH_FAILED });
    }
  });
}

/**
 * Speaks text aloud in the requested language using the best matching voice.
 * - Cancels prior speech cleanly and waits a brief tick (avoids Chromium silent-drop bug).
 * - Chunks long responses to prevent remote TTS cutoffs.
 * - Never substitutes an English voice for Hindi or Marathi.
 * - Never leaves callers hanging forever (per-chunk watchdog).
 */
export async function speakText(text, lang = 'en', { onStart, onEnd, onError, rate, pitch } = {}) {
  const code = normalizeVoiceLang(lang);
  const cleanText = formatTextForSpeech(text, code);
  if (!cleanText) return { spoken: false, reason: 'empty' };

  lastSpoken = { text: cleanText, lang: code };
  stopSpeaking();
  const runId = speakRunId;

  if (!isSpeechSynthesisSupported()) {
    onError?.(VOICE_ERROR_CODES.UNSUPPORTED_SYNTHESIS);
    onEnd?.();
    return { spoken: false, reason: VOICE_ERROR_CODES.UNSUPPORTED_SYNTHESIS };
  }

  const baseConfig = getVoiceLocaleConfig(code);
  const config = {
    ...baseConfig,
    rate: typeof rate === 'number' ? rate : baseConfig.rate,
    pitch: typeof pitch === 'number' ? pitch : baseConfig.pitch,
  };

  const voices = await getAvailableVoices();
  if (runId !== speakRunId) {
    return { spoken: false, reason: VOICE_ERROR_CODES.ABORTED };
  }

  const match = selectBestVoice(voices, config.code);

  // Refuse to read Hindi/Marathi with an English voice or mark speech as successful without a matching voice.
  if (match.unavailable && config.code !== 'en') {
    onEnd?.();
    return { spoken: false, reason: VOICE_ERROR_CODES.VOICE_UNAVAILABLE };
  }

  // Wait briefly after cancel() so Chromium does not silently drop the next utterance.
  await new Promise((resolve) => {
    pendingDelayTimer = setTimeout(resolve, POST_CANCEL_DELAY_MS);
  });
  pendingDelayTimer = null;

  if (runId !== speakRunId) {
    return { spoken: false, reason: VOICE_ERROR_CODES.ABORTED };
  }

  const chunks = splitIntoSpeechChunks(cleanText);
  let spokeAny = false;
  let lastReason = null;

  for (let i = 0; i < chunks.length; i += 1) {
    const res = await speakSingleChunk(chunks[i], match, config, runId, {
      isFirst: i === 0,
      onStart,
      onError,
    });
    if (res.ok) {
      spokeAny = true;
    } else {
      lastReason = res.reason;
      break;
    }
  }

  if (runId === speakRunId) {
    onEnd?.();
  }

  if (!spokeAny) {
    return { spoken: false, reason: lastReason || VOICE_ERROR_CODES.SPEECH_FAILED };
  }
  return {
    spoken: true,
    voiceName: match.voice?.name || null,
    isExactLocale: match.isExactLocale,
  };
}

export function replayLastResponse(callbacks = {}) {
  if (!lastSpoken.text) return Promise.resolve({ spoken: false, reason: 'empty' });
  return speakText(lastSpoken.text, lastSpoken.lang, callbacks);
}
