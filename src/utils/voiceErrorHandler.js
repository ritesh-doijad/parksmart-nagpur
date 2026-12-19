import { errorMessageKey, normalizeError } from './errorHandler';

/**
 * Voice-specific error codes mapped to translated i18n keys (`voice.errors.*`).
 * Never exposes raw browser exceptions or internal stack traces to users.
 */
export const VOICE_ERROR_CODES = Object.freeze({
  UNSUPPORTED_RECOGNITION: 'unsupported_recognition',
  UNSUPPORTED_SYNTHESIS: 'unsupported_synthesis',
  PERMISSION_DENIED: 'permission_denied',
  MIC_UNAVAILABLE: 'mic_unavailable',
  NO_SPEECH: 'no_speech',
  NETWORK: 'network',
  ABORTED: 'aborted',
  LANGUAGE_UNSUPPORTED: 'language_unsupported',
  ALREADY_ACTIVE: 'already_active',
  VOICE_UNAVAILABLE: 'voice_unavailable',
  AI_TIMEOUT: 'ai_timeout',
  AI_FAILED: 'ai_failed',
  SPEECH_FAILED: 'speech_failed',
  AUTH_EXPIRED: 'auth_expired',
  BAD_AUDIO: 'bad_audio',
  UNKNOWN: 'unknown',
});

export const VOICE_ERROR_KEYS = Object.freeze({
  [VOICE_ERROR_CODES.UNSUPPORTED_RECOGNITION]: 'voice.errors.unsupportedRecognition',
  [VOICE_ERROR_CODES.UNSUPPORTED_SYNTHESIS]: 'voice.errors.unsupportedSynthesis',
  [VOICE_ERROR_CODES.PERMISSION_DENIED]: 'voice.errors.permissionDenied',
  [VOICE_ERROR_CODES.MIC_UNAVAILABLE]: 'voice.errors.micUnavailable',
  [VOICE_ERROR_CODES.NO_SPEECH]: 'voice.errors.noSpeech',
  [VOICE_ERROR_CODES.NETWORK]: 'voice.errors.network',
  [VOICE_ERROR_CODES.ABORTED]: 'voice.errors.aborted',
  [VOICE_ERROR_CODES.LANGUAGE_UNSUPPORTED]: 'voice.errors.languageUnsupported',
  [VOICE_ERROR_CODES.ALREADY_ACTIVE]: 'voice.errors.alreadyActive',
  [VOICE_ERROR_CODES.VOICE_UNAVAILABLE]: 'voice.errors.voiceUnavailable',
  [VOICE_ERROR_CODES.AI_TIMEOUT]: 'voice.errors.aiTimeout',
  [VOICE_ERROR_CODES.AI_FAILED]: 'voice.errors.aiFailed',
  [VOICE_ERROR_CODES.SPEECH_FAILED]: 'voice.errors.speechFailed',
  [VOICE_ERROR_CODES.AUTH_EXPIRED]: 'voice.errors.authExpired',
  [VOICE_ERROR_CODES.BAD_AUDIO]: 'voice.errors.badAudio',
  [VOICE_ERROR_CODES.UNKNOWN]: 'voice.errors.unknown',
});

/**
 * Maps a Web Speech API `SpeechRecognitionErrorEvent.error` value into a
 * normalized voice error code.
 */
export function mapSpeechRecognitionError(rawCode) {
  switch (String(rawCode || '').toLowerCase()) {
    case 'not-allowed':
    case 'service-not-allowed':
      return VOICE_ERROR_CODES.PERMISSION_DENIED;
    case 'audio-capture':
      return VOICE_ERROR_CODES.MIC_UNAVAILABLE;
    case 'no-speech':
      return VOICE_ERROR_CODES.NO_SPEECH;
    case 'network':
      return VOICE_ERROR_CODES.NETWORK;
    case 'aborted':
      return VOICE_ERROR_CODES.ABORTED;
    case 'language-not-supported':
      return VOICE_ERROR_CODES.LANGUAGE_UNSUPPORTED;
    case 'bad-grammar':
      return VOICE_ERROR_CODES.BAD_AUDIO;
    case 'already-started':
      return VOICE_ERROR_CODES.ALREADY_ACTIVE;
    default:
      return VOICE_ERROR_CODES.UNKNOWN;
  }
}

/**
 * Maps a SpeechSynthesis error event into a normalized voice error code.
 */
export function mapSpeechSynthesisError(rawError) {
  const err = String(rawError || '').toLowerCase();
  if (err === 'canceled' || err === 'interrupted') return VOICE_ERROR_CODES.ABORTED;
  if (err === 'not-allowed') return VOICE_ERROR_CODES.SPEECH_FAILED;
  if (err === 'language-unavailable' || err === 'voice-unavailable' || err === 'synthesis-unavailable') {
    return VOICE_ERROR_CODES.VOICE_UNAVAILABLE;
  }
  if (err === 'network') return VOICE_ERROR_CODES.NETWORK;
  if (err === 'audio-busy' || err === 'audio-hardware') return VOICE_ERROR_CODES.MIC_UNAVAILABLE;
  return VOICE_ERROR_CODES.SPEECH_FAILED;
}

/**
 * Returns a translated i18n key for either a voice error code or a backend AppError.
 */
export function voiceErrorMessageKey(error) {
  if (typeof error === 'string' && VOICE_ERROR_KEYS[error]) {
    return VOICE_ERROR_KEYS[error];
  }
  if (error?.voiceCode && VOICE_ERROR_KEYS[error.voiceCode]) {
    return VOICE_ERROR_KEYS[error.voiceCode];
  }
  const appErr = normalizeError(error);
  if (appErr.code === 'session_expired' || appErr.code === 'not_authenticated') {
    return VOICE_ERROR_KEYS[VOICE_ERROR_CODES.AUTH_EXPIRED];
  }
  if (appErr.code === 'timeout') {
    return VOICE_ERROR_KEYS[VOICE_ERROR_CODES.AI_TIMEOUT];
  }
  if (appErr.code === 'network' || appErr.code === 'offline') {
    return VOICE_ERROR_KEYS[VOICE_ERROR_CODES.NETWORK];
  }
  return errorMessageKey(appErr);
}

/** True for transient/user-cancelled events that should NOT show a scary error banner. */
export function isIgnorableVoiceError(code) {
  return code === VOICE_ERROR_CODES.ABORTED;
}
