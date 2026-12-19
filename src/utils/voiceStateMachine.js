/**
 * Explicit, predictable state machine for ParkSmart AI Voice Assistant.
 * Enforces valid lifecycle transitions so the assistant cannot get stuck in
 * LISTENING, TRANSCRIBING, or SPEAKING states.
 */
export const VOICE_STATES = Object.freeze({
  IDLE: 'IDLE',
  REQUESTING_PERMISSION: 'REQUESTING_PERMISSION',
  LISTENING: 'LISTENING',
  TRANSCRIBING: 'TRANSCRIBING',
  PROCESSING: 'PROCESSING',
  GENERATING_RESPONSE: 'GENERATING_RESPONSE',
  SPEAKING: 'SPEAKING',
  ERROR: 'ERROR',
});

export const ALLOWED_TRANSITIONS = Object.freeze({
  [VOICE_STATES.IDLE]: Object.freeze([
    VOICE_STATES.IDLE,
    VOICE_STATES.REQUESTING_PERMISSION,
    VOICE_STATES.LISTENING,
    VOICE_STATES.PROCESSING,
    VOICE_STATES.GENERATING_RESPONSE,
    VOICE_STATES.SPEAKING,
    VOICE_STATES.ERROR,
  ]),
  [VOICE_STATES.REQUESTING_PERMISSION]: Object.freeze([
    VOICE_STATES.IDLE,
    VOICE_STATES.LISTENING,
    VOICE_STATES.ERROR,
  ]),
  [VOICE_STATES.LISTENING]: Object.freeze([
    VOICE_STATES.IDLE,
    VOICE_STATES.TRANSCRIBING,
    VOICE_STATES.PROCESSING,
    VOICE_STATES.ERROR,
  ]),
  [VOICE_STATES.TRANSCRIBING]: Object.freeze([
    VOICE_STATES.IDLE,
    VOICE_STATES.PROCESSING,
    VOICE_STATES.GENERATING_RESPONSE,
    VOICE_STATES.ERROR,
  ]),
  [VOICE_STATES.PROCESSING]: Object.freeze([
    VOICE_STATES.IDLE,
    VOICE_STATES.GENERATING_RESPONSE,
    VOICE_STATES.ERROR,
  ]),
  [VOICE_STATES.GENERATING_RESPONSE]: Object.freeze([
    VOICE_STATES.IDLE,
    VOICE_STATES.SPEAKING,
    VOICE_STATES.ERROR,
  ]),
  [VOICE_STATES.SPEAKING]: Object.freeze([
    VOICE_STATES.IDLE,
    VOICE_STATES.REQUESTING_PERMISSION,
    VOICE_STATES.LISTENING,
    VOICE_STATES.PROCESSING,
    VOICE_STATES.GENERATING_RESPONSE,
    VOICE_STATES.ERROR,
  ]),
  [VOICE_STATES.ERROR]: Object.freeze([
    VOICE_STATES.IDLE,
    VOICE_STATES.REQUESTING_PERMISSION,
    VOICE_STATES.LISTENING,
    VOICE_STATES.PROCESSING,
    VOICE_STATES.GENERATING_RESPONSE,
    VOICE_STATES.SPEAKING,
    VOICE_STATES.ERROR,
  ]),
});

export function canTransition(from, to) {
  const allowed = ALLOWED_TRANSITIONS[from];
  return Array.isArray(allowed) && allowed.includes(to);
}

/**
 * Transitions safely to `next` when allowed; otherwise falls back to IDLE or ERROR
 * rather than leaving the machine stuck in an inconsistent state.
 */
export function transitionVoiceState(current, next) {
  if (!Object.values(VOICE_STATES).includes(next)) {
    return VOICE_STATES.ERROR;
  }
  if (canTransition(current, next)) {
    return next;
  }
  return next === VOICE_STATES.ERROR ? VOICE_STATES.ERROR : VOICE_STATES.IDLE;
}

/** Maps canonical machine state to `voice.states.*` i18n key suffix. */
export function stateToI18nKey(state, { recognitionSupported = true, synthesisSupported = true, paused = false } = {}) {
  if (paused && state === VOICE_STATES.IDLE) return 'paused';
  if (!recognitionSupported && !synthesisSupported && state === VOICE_STATES.IDLE) return 'unsupported';
  switch (state) {
    case VOICE_STATES.REQUESTING_PERMISSION:
      return 'requesting_permission';
    case VOICE_STATES.LISTENING:
      return 'listening';
    case VOICE_STATES.TRANSCRIBING:
      return 'transcribing';
    case VOICE_STATES.PROCESSING:
      return 'processing_speech';
    case VOICE_STATES.GENERATING_RESPONSE:
      return 'generating_response';
    case VOICE_STATES.SPEAKING:
      return 'speaking';
    case VOICE_STATES.ERROR:
      return 'error';
    case VOICE_STATES.IDLE:
    default:
      return 'idle';
  }
}
