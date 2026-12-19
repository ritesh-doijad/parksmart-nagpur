import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { selectTextToSpeechProvider } from '../services/voice/providers/textToSpeechProvider';
import { replayLastResponse } from '../services/voice/speechSynthesisService';
import { getSpeechLocale, selectBestVoice } from '../utils/voiceLanguageConfig';

/**
 * React hook managing TextToSpeechProvider playback:
 * - Persistent `voiceschanged` subscription so async-loaded Hindi/Marathi voices appear immediately
 * - Exposes full available voice list & exact selected voice name for diagnostics
 * - Non-overlapping playback, immediate cancel, replay, and unmount cleanup
 */
export function useSpeechSynthesis({ lang = 'en', muted = false, consentForProxy = false } = {}) {
  const provider = useMemo(
    () => selectTextToSpeechProvider({ consentGranted: consentForProxy }),
    [consentForProxy],
  );
  const supported = provider.isSupported();
  const locale = getSpeechLocale(lang);

  const [speaking, setSpeaking] = useState(false);
  const [availableVoices, setAvailableVoices] = useState([]);
  const [voiceInfo, setVoiceInfo] = useState({
    supported,
    available: false,
    isExactLocale: false,
    isSameLanguage: false,
    voiceName: null,
  });
  const [lastError, setLastError] = useState(null);
  const [canReplay, setCanReplay] = useState(false);
  const mountedRef = useRef(true);
  const langRef = useRef(lang);

  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      provider.stop();
    };
  }, [provider]);

  const applyVoices = useCallback((voices, targetLang) => {
    if (!mountedRef.current) return;
    const list = Array.isArray(voices) ? voices : [];
    setAvailableVoices(list);
    const match = selectBestVoice(list, targetLang);
    setVoiceInfo({
      supported: true,
      available: !match.unavailable,
      isExactLocale: Boolean(match.isExactLocale),
      isSameLanguage: Boolean(match.isSameLanguage),
      voiceName: match.voice?.name || null,
    });
  }, []);

  // Load voices and stay subscribed persistently to `voiceschanged`
  useEffect(() => {
    let active = true;
    if (!supported) {
      setAvailableVoices([]);
      setVoiceInfo({
        supported: false,
        available: false,
        isExactLocale: false,
        isSameLanguage: false,
        voiceName: null,
      });
      return undefined;
    }

    provider.checkAvailability(lang).then((info) => {
      if (!active || !mountedRef.current) return;
      if (Array.isArray(info.voices)) {
        setAvailableVoices(info.voices);
      }
      setVoiceInfo({
        supported: info.supported,
        available: info.available,
        isExactLocale: Boolean(info.isExactLocale),
        isSameLanguage: Boolean(info.isSameLanguage),
        voiceName: info.voice?.name || null,
      });
    });

    const unsubscribe = provider.subscribeVoices((nextVoices) => {
      if (!active || !mountedRef.current) return;
      applyVoices(nextVoices, langRef.current);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [lang, supported, provider, applyVoices]);

  const stop = useCallback(() => {
    provider.stop();
    if (mountedRef.current) setSpeaking(false);
  }, [provider]);

  const speak = useCallback(
    async (text, overrideLang = null) => {
      const targetLang = overrideLang || lang;
      if (!text || muted) return { spoken: false, reason: muted ? 'muted' : 'empty' };
      setLastError(null);
      setCanReplay(true);

      const res = await provider.speak(text, targetLang, {
        onStart: () => {
          if (mountedRef.current) setSpeaking(true);
        },
        onEnd: () => {
          if (mountedRef.current) setSpeaking(false);
        },
        onError: (code) => {
          if (mountedRef.current) setLastError(code);
        },
      });
      if (!res.spoken && res.reason && res.reason !== 'aborted' && res.reason !== 'empty') {
        if (mountedRef.current) setLastError(res.reason);
      }
      if (mountedRef.current && !res.spoken) setSpeaking(false);
      return res;
    },
    [lang, muted, provider],
  );

  const replay = useCallback(async () => {
    setLastError(null);
    if (provider.id !== 'browser-speech-synthesis') {
      return { spoken: false, reason: 'empty' };
    }
    return replayLastResponse({
      onStart: () => mountedRef.current && setSpeaking(true),
      onEnd: () => mountedRef.current && setSpeaking(false),
      onError: (code) => mountedRef.current && setLastError(code),
    });
  }, [provider]);

  return {
    supported,
    providerId: provider.id,
    providerLabel: provider.label,
    locale,
    speaking,
    availableVoices,
    voiceInfo,
    lastError,
    canReplay,
    speak,
    stop,
    replay,
    clearError: () => setLastError(null),
  };
}
