import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  queryMicrophonePermission,
  requestMicrophonePermission,
} from '../services/voice/speechRecognitionService';
import { selectSpeechToTextProvider } from '../services/voice/providers/speechToTextProvider';
import { getSpeechLocale } from '../utils/voiceLanguageConfig';
import { VOICE_ERROR_CODES, isIgnorableVoiceError } from '../utils/voiceErrorHandler';

/**
 * React hook managing SpeechToTextProvider lifecycle with:
 * - No destructive pre-flight getUserMedia() lock before SpeechRecognition
 * - Monotonic sessionIdRef token preventing stale callbacks on lang switch / close
 * - Strict single-active-session guard
 * - Live diagnostics metadata (permissionState, provider, locale, lastTranscript, lastError)
 * - Tab visibility auto-pause and clean unmount disposal
 */
export function useSpeechRecognition({ lang = 'en', onFinalTranscript, onError, consentForProxy = false } = {}) {
  const provider = useMemo(
    () => selectSpeechToTextProvider({ consentGranted: consentForProxy }),
    [consentForProxy],
  );
  const supported = provider.isSupported();
  const locale = getSpeechLocale(lang);

  const [status, setStatus] = useState(supported ? 'idle' : 'unsupported');
  const [permissionState, setPermissionState] = useState('unknown'); // granted | denied | prompt | unknown
  const [interimTranscript, setInterimTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [errorCode, setErrorCode] = useState(null);
  const [lastErrorRaw, setLastErrorRaw] = useState(null);
  const [paused, setPaused] = useState(false);

  const sessionRef = useRef(null);
  const sessionIdRef = useRef(0);
  const startingRef = useRef(false);
  const pausedByVisibilityRef = useRef(false);
  const onFinalRef = useRef(onFinalTranscript);
  const onErrorRef = useRef(onError);
  const langRef = useRef(lang);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  // Query mic permission non-destructively for diagnostics on mount
  useEffect(() => {
    let active = true;
    queryMicrophonePermission().then((state) => {
      if (active) setPermissionState(state);
    });
    return () => {
      active = false;
    };
  }, []);

  const stop = useCallback(() => {
    pausedByVisibilityRef.current = false;
    setPaused(false);
    if (sessionRef.current?.isActive()) {
      setStatus('transcribing');
      sessionRef.current.stop();
    } else if (supported) {
      setStatus('idle');
    }
  }, [supported]);

  const abort = useCallback(() => {
    sessionIdRef.current += 1; // invalidate any in-flight async callbacks immediately
    pausedByVisibilityRef.current = false;
    startingRef.current = false;
    setPaused(false);
    if (sessionRef.current) {
      const old = sessionRef.current;
      sessionRef.current = null;
      old.abort();
    }
    setInterimTranscript('');
    if (supported) setStatus('idle');
  }, [supported]);

  const start = useCallback(async () => {
    if (!supported) {
      setStatus('unsupported');
      setErrorCode(VOICE_ERROR_CODES.UNSUPPORTED_RECOGNITION);
      onErrorRef.current?.(VOICE_ERROR_CODES.UNSUPPORTED_RECOGNITION);
      return false;
    }
    if (startingRef.current || sessionRef.current?.isActive()) {
      return false;
    }

    const mySessionId = ++sessionIdRef.current;
    startingRef.current = true;
    pausedByVisibilityRef.current = false;
    setPaused(false);
    setErrorCode(null);
    setLastErrorRaw(null);
    setInterimTranscript('');
    setStatus('requesting_permission');

    const perm = await requestMicrophonePermission();
    // Stale check: user closed panel, changed language, or hit cancel during check
    if (mySessionId !== sessionIdRef.current) return false;

    if (perm.state) setPermissionState(perm.state);
    if (!perm.granted) {
      startingRef.current = false;
      const code = perm.code || VOICE_ERROR_CODES.PERMISSION_DENIED;
      setPermissionState('denied');
      setStatus('error');
      setErrorCode(code);
      setLastErrorRaw('permission-denied');
      onErrorRef.current?.(code);
      return false;
    }

    let emitted = false;
    const activeLang = langRef.current;

    const session = provider.createSession({
      lang: activeLang,
      continuous: false,
      interimResults: true,
      onStart: () => {
        if (mySessionId !== sessionIdRef.current) return;
        startingRef.current = false;
        setPermissionState('granted');
        setStatus('listening');
      },
      onInterim: (text) => {
        if (mySessionId !== sessionIdRef.current) return;
        setInterimTranscript(text);
        setStatus('transcribing');
      },
      onFinal: (text) => {
        if (mySessionId !== sessionIdRef.current || emitted) return;
        emitted = true;
        setInterimTranscript('');
        setFinalTranscript(text);
        setStatus('processing_speech');
        onFinalRef.current?.(text, { lang: activeLang, locale: getSpeechLocale(activeLang) });
      },
      onError: (code, rawCode) => {
        if (mySessionId !== sessionIdRef.current) return;
        startingRef.current = false;
        if (isIgnorableVoiceError(code)) return;
        if (code === VOICE_ERROR_CODES.PERMISSION_DENIED) setPermissionState('denied');
        setErrorCode(code);
        setLastErrorRaw(rawCode || code);
        setStatus('error');
        onErrorRef.current?.(code);
      },
      onEnd: () => {
        if (mySessionId !== sessionIdRef.current) return;
        startingRef.current = false;
        sessionRef.current = null;
        if (pausedByVisibilityRef.current) {
          setPaused(true);
          setStatus('idle');
          return;
        }
        setStatus((prev) => {
          if (prev === 'error' || prev === 'unsupported') return prev;
          return 'idle';
        });
      },
    });

    sessionRef.current = session;
    const started = await session.start();
    if (mySessionId !== sessionIdRef.current) {
      session.abort();
      return false;
    }
    if (!started) {
      startingRef.current = false;
      sessionRef.current = null;
      return false;
    }
    return true;
  }, [provider, supported]);

  // Pause safely when browser tab goes into background
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && sessionRef.current?.isActive()) {
        pausedByVisibilityRef.current = true;
        sessionIdRef.current += 1;
        const old = sessionRef.current;
        sessionRef.current = null;
        old.abort();
        setInterimTranscript('');
        setPaused(true);
        setStatus('idle');
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Abort active session cleanly if language changes mid-capture
  const prevLangRef = useRef(lang);
  useEffect(() => {
    if (prevLangRef.current !== lang) {
      prevLangRef.current = lang;
      if (startingRef.current || sessionRef.current?.isActive()) {
        abort();
      }
    }
  }, [lang, abort]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      startingRef.current = false;
      if (sessionRef.current) {
        sessionRef.current.dispose();
        sessionRef.current = null;
      }
    };
  }, []);

  return {
    supported,
    providerId: provider.id,
    providerLabel: provider.label,
    locale,
    permissionState,
    paused,
    status,
    isListening: status === 'listening' || status === 'transcribing',
    isRequestingPermission: status === 'requesting_permission',
    interimTranscript,
    finalTranscript,
    errorCode,
    lastErrorRaw,
    clearError: () => {
      setErrorCode(null);
      setLastErrorRaw(null);
      setPaused(false);
      if (supported) setStatus('idle');
    },
    start,
    stop,
    abort,
  };
}
