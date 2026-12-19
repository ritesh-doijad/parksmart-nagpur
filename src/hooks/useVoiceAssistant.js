import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useGeolocation } from './useGeolocation';
import { setLanguage } from '../i18n';
import { useSpeechRecognition } from './useSpeechRecognition';
import { useSpeechSynthesis } from './useSpeechSynthesis';
import {
  createInitialConversationContext,
  getConversationProviderInfo,
  processConversationTurn,
} from '../services/voice/conversationService';
import { resetActionIdempotency } from '../services/voice/voiceActionService';
import {
  detectLanguageHint,
  normalizeVoiceLang,
} from '../utils/voiceLanguageConfig';
import {
  VOICE_STATES,
  stateToI18nKey,
  transitionVoiceState,
} from '../utils/voiceStateMachine';
import { VOICE_ERROR_CODES, voiceErrorMessageKey } from '../utils/voiceErrorHandler';

const STORAGE_MUTE_KEY = 'parksmart.voice.muted';

function makeMessage(role, text, extra = {}) {
  return {
    id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    role,
    text,
    timestamp: new Date().toISOString(),
    ...extra,
  };
}

function readInitialMuted() {
  try {
    return window.localStorage.getItem(STORAGE_MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Orchestrates the ParkSmart AI Voice Assistant with:
 *   - Explicit state machine (IDLE, REQUESTING_PERMISSION, LISTENING, TRANSCRIBING,
 *     PROCESSING, GENERATING_RESPONSE, SPEAKING, ERROR)
 *   - Non-blocking TTS decoupled from AI request lock (never freezes input!)
 *   - Duplicate transcript & duplicate AI request prevention
 *   - Live pipeline diagnostics for debugging EN/HI/MR issues
 */
export function useVoiceAssistant() {
  const { t, i18n } = useTranslation();
  const auth = useAuth();
  const navigate = useNavigate();
  const geo = useGeolocation();

  const lang = normalizeVoiceLang(i18n.language);
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(readInitialMuted);
  const [messages, setMessages] = useState([]);
  const [machineState, setMachineState] = useState(VOICE_STATES.IDLE);
  const [errorKey, setErrorKey] = useState(null);
  const [languageHint, setLanguageHint] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const [suggestedNav, setSuggestedNav] = useState(null);
  const [aiStatus, setAiStatus] = useState(() =>
    getConversationProviderInfo().configured ? 'configured' : 'local',
  );
  const [lastSuccessAt, setLastSuccessAt] = useState(null);
  const [lastTranscript, setLastTranscript] = useState('');

  const contextRef = useRef(createInitialConversationContext());
  const abortRef = useRef(null);
  const inFlightReqIdRef = useRef(0);
  const lastTranscriptRef = useRef({ text: '', at: 0 });
  const sendMessageRef = useRef(null);

  const setSafeState = useCallback((next) => {
    setMachineState((prev) => transitionVoiceState(prev, next));
  }, []);

  const tts = useSpeechSynthesis({ lang, muted });

  const handleRecognitionError = useCallback(
    (code) => {
      setErrorKey(voiceErrorMessageKey(code));
      if (code !== VOICE_ERROR_CODES.UNSUPPORTED_RECOGNITION) {
        setSafeState(VOICE_STATES.ERROR);
      }
    },
    [setSafeState],
  );

  const handleFinalTranscript = useCallback((text) => {
    const clean = String(text || '').trim();
    if (!clean) return;
    // Deduplicate rapid repeated speech final events (within 2s)
    const now = Date.now();
    if (lastTranscriptRef.current.text === clean && now - lastTranscriptRef.current.at < 2000) {
      return;
    }
    lastTranscriptRef.current = { text: clean, at: now };
    setLastTranscript(clean);
    sendMessageRef.current?.(clean, { viaVoice: true });
  }, []);

  const stt = useSpeechRecognition({
    lang,
    onFinalTranscript: handleFinalTranscript,
    onError: handleRecognitionError,
  });

  const sendMessage = useCallback(
    async (rawText, { viaVoice = false } = {}) => {
      const text = String(rawText || '').trim();
      if (!text) return;

      // Cancel any ongoing speech and any superseded AI call immediately
      tts.stop();
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }

      const myReqId = ++inFlightReqIdRef.current;
      const controller = new AbortController();
      abortRef.current = controller;

      setErrorKey(null);
      setSuggestedNav(null);
      if (!viaVoice) setLastTranscript(text);

      // Best-effort language hint only (never silently overrides explicit selector)
      const hint = detectLanguageHint(text);
      if (hint.lang && hint.lang !== lang && !hint.ambiguous) {
        setLanguageHint(hint.lang);
      } else {
        setLanguageHint(null);
      }

      setMessages((prev) => [...prev, makeMessage('user', text, { viaVoice, lang })]);
      setSafeState(VOICE_STATES.GENERATING_RESPONSE);

      let replyText = null;
      try {
        const result = await processConversationTurn({
          text,
          lang,
          context: contextRef.current,
          auth,
          t,
          currentLocation: geo.position,
          requestLocation: () => geo.request(),
          signal: controller.signal,
        });

        // Ignore stale responses if user sent another message or closed/switched language
        if (myReqId !== inFlightReqIdRef.current) return;

        contextRef.current = result.context;
        setPendingAction(result.pendingAction || null);
        if (result.navigateTo) setSuggestedNav(result.navigateTo);
        if (result.aiStatus) setAiStatus(result.aiStatus);
        setLastSuccessAt(new Date().toISOString());

        replyText = result.reply;
        const assistantMsg = makeMessage('assistant', result.reply, {
          lang,
          intent: result.intent,
          actionResult: result.actionResult,
          navigateTo: result.navigateTo,
        });
        setMessages((prev) => [...prev, assistantMsg]);
        setSafeState(VOICE_STATES.IDLE);
      } catch (err) {
        if (myReqId !== inFlightReqIdRef.current) return;
        const key = voiceErrorMessageKey(err);
        setErrorKey(key);
        setAiStatus('error');
        setSafeState(VOICE_STATES.ERROR);
        setMessages((prev) => [...prev, makeMessage('assistant', t(key), { lang, isError: true })]);
      } finally {
        if (myReqId === inFlightReqIdRef.current) {
          abortRef.current = null;
        }
      }

      // Speak response asynchronously OUTSIDE the AI request lock so a slow or
      // stuck TTS engine can NEVER block subsequent voice or text inputs!
      if (replyText && !muted && tts.supported && myReqId === inFlightReqIdRef.current) {
        tts.speak(replyText, lang).catch(() => {
          /* errors already surfaced via tts.lastError */
        });
      }
    },
    [auth, geo, lang, muted, setSafeState, t, tts],
  );

  useEffect(() => {
    sendMessageRef.current = sendMessage;
  }, [sendMessage]);

  const startListening = useCallback(async () => {
    setErrorKey(null);
    tts.stop();
    stt.clearError();
    setSafeState(VOICE_STATES.REQUESTING_PERMISSION);
    await stt.start();
  }, [setSafeState, stt, tts]);

  const stopListening = useCallback(() => {
    stt.stop();
  }, [stt]);

  const stopSpeaking = useCallback(() => {
    tts.stop();
    setSafeState(VOICE_STATES.IDLE);
  }, [setSafeState, tts]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (next) tts.stop();
      try {
        window.localStorage.setItem(STORAGE_MUTE_KEY, next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  }, [tts]);

  const changeLanguage = useCallback(
    (code) => {
      const next = normalizeVoiceLang(code);
      inFlightReqIdRef.current += 1;
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      tts.stop();
      stt.abort();
      setLanguageHint(null);
      setErrorKey(null);
      setSafeState(VOICE_STATES.IDLE);
      setLanguage(next);
    },
    [setSafeState, stt, tts],
  );

  const clearConversation = useCallback(() => {
    inFlightReqIdRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    tts.stop();
    stt.abort();
    contextRef.current = createInitialConversationContext();
    resetActionIdempotency();
    lastTranscriptRef.current = { text: '', at: 0 };
    setMessages([]);
    setPendingAction(null);
    setSuggestedNav(null);
    setErrorKey(null);
    setLanguageHint(null);
    setLastTranscript('');
    setSafeState(VOICE_STATES.IDLE);
  }, [setSafeState, stt, tts]);

  const openPanel = useCallback(() => setOpen(true), []);

  const closePanel = useCallback(() => {
    inFlightReqIdRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    tts.stop();
    stt.abort();
    setSafeState(VOICE_STATES.IDLE);
    setOpen(false);
  }, [setSafeState, stt, tts]);

  const confirmPending = useCallback(
    (approved) => {
      const text = approved ? t('voice.confirmYesToken') : t('voice.confirmNoToken');
      return sendMessage(text, { viaVoice: false });
    },
    [sendMessage, t],
  );

  const openSuggestedLink = useCallback(
    (path) => {
      if (!path || !path.startsWith('/')) return;
      navigate(path);
    },
    [navigate],
  );

  // Derive the single canonical machine state across STT, AI, and TTS
  const canonicalState = useMemo(() => {
    if (machineState === VOICE_STATES.GENERATING_RESPONSE) return VOICE_STATES.GENERATING_RESPONSE;
    if (stt.status === 'requesting_permission') return VOICE_STATES.REQUESTING_PERMISSION;
    if (stt.status === 'listening') return VOICE_STATES.LISTENING;
    if (stt.status === 'transcribing') return VOICE_STATES.TRANSCRIBING;
    if (stt.status === 'processing_speech') return VOICE_STATES.PROCESSING;
    if (tts.speaking) return VOICE_STATES.SPEAKING;
    if (machineState === VOICE_STATES.ERROR || stt.status === 'error') return VOICE_STATES.ERROR;
    return VOICE_STATES.IDLE;
  }, [machineState, stt.status, tts.speaking]);

  const assistantState = stateToI18nKey(canonicalState, {
    recognitionSupported: stt.supported,
    synthesisSupported: tts.supported,
    paused: stt.paused,
  });

  const activeErrorKey = errorKey || (stt.errorCode ? voiceErrorMessageKey(stt.errorCode) : null);

  // Live diagnostics payload (no secrets or PII)
  const diagnostics = useMemo(() => {
    const convInfo = getConversationProviderInfo();
    return {
      micPermission: stt.permissionState,
      recognitionAvailable: stt.supported,
      recognitionLocale: stt.locale,
      recognitionProvider: stt.providerLabel,
      lastTranscript: lastTranscript || stt.finalTranscript || '—',
      synthesisAvailable: tts.supported,
      synthesisLocale: tts.locale,
      synthesisProvider: tts.providerLabel,
      availableVoiceCount: tts.availableVoices.length,
      availableVoices: tts.availableVoices.map((v) => ({ name: v.name, lang: v.lang })),
      selectedVoiceName: tts.voiceInfo.voiceName || '—',
      selectedVoiceExact: tts.voiceInfo.isExactLocale,
      aiProvider: convInfo.label,
      aiStatus,
      lastRecognitionError: stt.lastErrorRaw || stt.errorCode || '—',
      lastSynthesisError: tts.lastError || '—',
      lastSuccessAt: lastSuccessAt || '—',
      machineState: canonicalState,
    };
  }, [stt, tts, lastTranscript, aiStatus, lastSuccessAt, canonicalState]);

  useEffect(() => {
    return () => {
      inFlightReqIdRef.current += 1;
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  return {
    open,
    lang,
    muted,
    canonicalState,
    assistantState,
    messages,
    interimTranscript: stt.interimTranscript,
    errorKey: activeErrorKey,
    languageHint,
    pendingAction,
    suggestedNav,
    recognitionSupported: stt.supported,
    synthesisSupported: tts.supported,
    voiceInfo: tts.voiceInfo,
    canReplay: tts.canReplay,
    isSpeaking: tts.speaking,
    isListening: stt.isListening,
    diagnostics,
    openPanel,
    closePanel,
    startListening,
    stopListening,
    stopSpeaking,
    replayLast: tts.replay,
    sendMessage,
    changeLanguage,
    toggleMute,
    clearConversation,
    confirmPending,
    openSuggestedLink,
    dismissError: () => {
      setErrorKey(null);
      stt.clearError();
      tts.clearError();
      setSafeState(VOICE_STATES.IDLE);
    },
    dismissLanguageHint: () => setLanguageHint(null),
  };
}
