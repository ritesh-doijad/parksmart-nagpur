import { getVoiceLocaleConfig, normalizeVoiceLang } from '../../../utils/voiceLanguageConfig';
import { VOICE_ERROR_CODES } from '../../../utils/voiceErrorHandler';
import {
  checkVoiceAvailability,
  isSpeechSynthesisSupported,
  speakText,
  stopSpeaking,
  subscribeToVoices,
} from '../speechSynthesisService';

let activeAudio = null;
let activeAudioUrl = null;

function stopProxyAudio() {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.src = '';
    } catch {
      /* ignore */
    }
    activeAudio = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      /* ignore */
    }
    activeAudioUrl = null;
  }
}

/**
 * Browser SpeechSynthesis TTS Provider.
 */
export function createBrowserTtsProvider() {
  return {
    id: 'browser-speech-synthesis',
    label: 'Browser SpeechSynthesis',
    isSupported: () => isSpeechSynthesisSupported(),
    checkAvailability: (lang) => checkVoiceAvailability(lang),
    subscribeVoices: (cb) => subscribeToVoices(cb),
    speak: (text, lang, callbacks) => speakText(text, lang, callbacks),
    stop: () => {
      stopProxyAudio();
      stopSpeaking();
    },
  };
}

/**
 * Optional HTTPS proxy TTS Provider (e.g., Supabase Edge Function calling
 * Google Cloud TTS / Azure Neural TTS / ElevenLabs with verified hi-IN & mr-IN voices).
 * Never stores API keys in frontend code.
 */
export function createProxyTtsProvider({
  endpoint = import.meta.env?.VITE_VOICE_TTS_ENDPOINT?.trim() || '',
  consentGranted = false,
} = {}) {
  const configured = Boolean(endpoint && /^https:\/\//i.test(endpoint));

  return {
    id: 'proxy-tts',
    label: 'Configured TTS Proxy',
    isConfigured: () => configured,
    isSupported: () => configured && consentGranted && typeof Audio !== 'undefined',
    checkAvailability: async (lang) => ({
      supported: configured && consentGranted,
      available: configured && consentGranted,
      isExactLocale: configured && consentGranted,
      isSameLanguage: configured && consentGranted,
      voice: configured && consentGranted ? { name: `Proxy (${getVoiceLocaleConfig(lang).bcp47})`, lang: getVoiceLocaleConfig(lang).bcp47 } : null,
      voices: [],
    }),
    subscribeVoices: () => () => {},
    stop: () => {
      stopProxyAudio();
      stopSpeaking();
    },
    async speak(text, lang = 'en', { onStart, onEnd, onError } = {}) {
      stopProxyAudio();
      stopSpeaking();
      if (!configured || !consentGranted) {
        onError?.(VOICE_ERROR_CODES.UNSUPPORTED_SYNTHESIS);
        return { spoken: false, reason: VOICE_ERROR_CODES.UNSUPPORTED_SYNTHESIS };
      }
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            language: normalizeVoiceLang(lang),
            locale: getVoiceLocaleConfig(lang).bcp47,
          }),
        });
        if (!res.ok) throw new Error('tts_http_error');
        const blob = await res.blob();
        if (!blob || blob.size === 0) throw new Error('tts_empty_audio');

        return await new Promise((resolve) => {
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          activeAudio = audio;
          activeAudioUrl = url;

          audio.onplay = () => onStart?.({ voiceName: 'Configured TTS Proxy', isExactLocale: true });
          audio.onended = () => {
            stopProxyAudio();
            onEnd?.();
            resolve({ spoken: true, voiceName: 'Configured TTS Proxy', isExactLocale: true });
          };
          audio.onerror = () => {
            stopProxyAudio();
            onError?.(VOICE_ERROR_CODES.SPEECH_FAILED);
            onEnd?.();
            resolve({ spoken: false, reason: VOICE_ERROR_CODES.SPEECH_FAILED });
          };
          audio.play().catch(() => {
            stopProxyAudio();
            onError?.(VOICE_ERROR_CODES.SPEECH_FAILED);
            onEnd?.();
            resolve({ spoken: false, reason: VOICE_ERROR_CODES.SPEECH_FAILED });
          });
        });
      } catch {
        onError?.(VOICE_ERROR_CODES.NETWORK);
        onEnd?.();
        return { spoken: false, reason: VOICE_ERROR_CODES.NETWORK };
      }
    },
  };
}

/**
 * Selects the best available TextToSpeechProvider.
 * Falls back cleanly to Browser SpeechSynthesis if proxy is not configured or not consented.
 */
export function selectTextToSpeechProvider({ endpoint, consentGranted = false } = {}) {
  const proxy = createProxyTtsProvider({ endpoint, consentGranted });
  if (proxy.isSupported()) return proxy;
  return createBrowserTtsProvider();
}
