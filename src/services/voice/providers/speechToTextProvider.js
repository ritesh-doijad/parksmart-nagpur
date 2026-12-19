import { getSpeechLocale, normalizeVoiceLang } from '../../../utils/voiceLanguageConfig';
import { VOICE_ERROR_CODES } from '../../../utils/voiceErrorHandler';
import {
  createSpeechRecognitionSession,
  isSpeechRecognitionSupported,
} from '../speechRecognitionService';

/**
 * Browser Web Speech API STT Provider.
 */
export function createBrowserSttProvider() {
  return {
    id: 'browser-web-speech',
    label: 'Web Speech API',
    isSupported: () => isSpeechRecognitionSupported(),
    supportsLocale: (_lang) => isSpeechRecognitionSupported(),
    createSession: (options) => createSpeechRecognitionSession(options),
  };
}

/**
 * Optional HTTPS proxy STT provider (e.g., Supabase Edge Function wrapping
 * Google Cloud STT / Whisper / Azure Speech with verified hi-IN & mr-IN support).
 * Requires explicit HTTPS endpoint configuration AND explicit user consent.
 * Never silently uploads microphone audio.
 */
export function createProxySttProvider({
  endpoint = import.meta.env?.VITE_VOICE_STT_ENDPOINT?.trim() || '',
  consentGranted = false,
} = {}) {
  const configured = Boolean(endpoint && /^https:\/\//i.test(endpoint));

  return {
    id: 'proxy-stt',
    label: 'Configured STT Proxy',
    isConfigured: () => configured,
    isSupported: () => configured && consentGranted && typeof MediaRecorder !== 'undefined',
    supportsLocale: (lang) => configured && consentGranted && ['en', 'hi', 'mr'].includes(normalizeVoiceLang(lang)),
    createSession({ lang = 'en', onStart, onInterim, onFinal, onEnd, onError } = {}) {
      let mediaRecorder = null;
      let stream = null;
      let chunks = [];
      let active = false;
      let aborted = false;
      let abortController = null;

      const releaseMedia = () => {
        if (stream) {
          for (const track of stream.getTracks()) track.stop();
          stream = null;
        }
        mediaRecorder = null;
        chunks = [];
        active = false;
      };

      const start = async () => {
        if (!configured) {
          onError?.(VOICE_ERROR_CODES.UNSUPPORTED_RECOGNITION);
          return false;
        }
        if (!consentGranted) {
          onError?.(VOICE_ERROR_CODES.PERMISSION_DENIED);
          return false;
        }
        if (active) {
          onError?.(VOICE_ERROR_CODES.ALREADY_ACTIVE);
          return false;
        }
        if (!navigator?.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
          onError?.(VOICE_ERROR_CODES.MIC_UNAVAILABLE);
          return false;
        }
        aborted = false;
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          chunks = [];
          mediaRecorder = new MediaRecorder(stream);
          active = true;

          mediaRecorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) chunks.push(ev.data);
          };

          mediaRecorder.onstop = async () => {
            const blob = new Blob(chunks, { type: mediaRecorder?.mimeType || 'audio/webm' });
            releaseMedia();
            if (aborted || blob.size === 0) {
              onEnd?.({ stoppedByUser: aborted, hadResult: false });
              return;
            }
            onInterim?.('…');
            abortController = new AbortController();
            try {
              const form = new FormData();
              form.append('audio', blob);
              form.append('language', normalizeVoiceLang(lang));
              form.append('locale', getSpeechLocale(lang));
              const res = await fetch(endpoint, { method: 'POST', body: form, signal: abortController.signal });
              if (!res.ok) throw new Error('stt_http_error');
              const data = await res.json();
              const transcript = String(data?.transcript || '').trim();
              if (!transcript) {
                onError?.(VOICE_ERROR_CODES.NO_SPEECH);
                onEnd?.({ stoppedByUser: false, hadResult: false });
                return;
              }
              onFinal?.(transcript);
              onEnd?.({ stoppedByUser: false, hadResult: true });
            } catch (err) {
              if (err?.name !== 'AbortError') {
                onError?.(VOICE_ERROR_CODES.NETWORK);
              }
              onEnd?.({ stoppedByUser: aborted, hadResult: false });
            } finally {
              abortController = null;
            }
          };

          mediaRecorder.start();
          onStart?.();
          return true;
        } catch (err) {
          releaseMedia();
          const name = String(err?.name || '');
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            onError?.(VOICE_ERROR_CODES.PERMISSION_DENIED);
          } else {
            onError?.(VOICE_ERROR_CODES.MIC_UNAVAILABLE);
          }
          return false;
        }
      };

      const stop = () => {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
          try {
            mediaRecorder.stop();
          } catch {
            releaseMedia();
            onEnd?.({ stoppedByUser: true, hadResult: false });
          }
        } else {
          releaseMedia();
        }
      };

      const abort = () => {
        aborted = true;
        if (abortController) {
          abortController.abort();
          abortController = null;
        }
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
          try {
            mediaRecorder.stop();
          } catch {
            releaseMedia();
          }
        } else {
          releaseMedia();
        }
        onEnd?.({ stoppedByUser: true, hadResult: false });
      };

      return {
        start,
        stop,
        abort,
        dispose: abort,
        isActive: () => active,
      };
    },
  };
}

/**
 * Selects the active SpeechToTextProvider:
 * - Prefers proxy STT only when explicitly configured AND user consent granted
 * - Otherwise uses Browser Web Speech API when available
 */
export function selectSpeechToTextProvider({ endpoint, consentGranted = false } = {}) {
  const proxy = createProxySttProvider({ endpoint, consentGranted });
  if (proxy.isSupported()) return proxy;
  return createBrowserSttProvider();
}
