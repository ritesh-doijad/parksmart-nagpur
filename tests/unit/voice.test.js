import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  getSpeechLocale,
  selectBestVoice,
  detectLanguageHint,
  normalizeVoiceLang,
} from '../../src/utils/voiceLanguageConfig';
import {
  VOICE_ERROR_CODES,
  mapSpeechRecognitionError,
  mapSpeechSynthesisError,
  isIgnorableVoiceError,
  voiceErrorMessageKey,
} from '../../src/utils/voiceErrorHandler';
import {
  INTENT_IDS,
  classifyIntent,
  extractArea,
  extractVehicle,
  extractDurationMinutes,
  extractBudgetInr,
  extractQrToken,
  normalizeDigits,
  parseConfirmation,
  isIntentAllowed,
} from '../../src/services/voice/intentRouter';
import {
  createSpeechRecognitionSession,
  extractConsolidatedTranscript,
} from '../../src/services/voice/speechRecognitionService';
import {
  formatTextForSpeech,
  speakText,
  splitIntoSpeechChunks,
  stopSpeaking,
} from '../../src/services/voice/speechSynthesisService';
import {
  VOICE_STATES,
  canTransition,
  stateToI18nKey,
  transitionVoiceState,
} from '../../src/utils/voiceStateMachine';
import { validateProxyAiResponse } from '../../src/services/voice/providers/conversationProvider';
import { selectSpeechToTextProvider } from '../../src/services/voice/providers/speechToTextProvider';
import { selectTextToSpeechProvider } from '../../src/services/voice/providers/textToSpeechProvider';
import { processConversationTurn } from '../../src/services/voice/conversationService';
import {
  executeVoiceAction,
  resetActionIdempotency,
} from '../../src/services/voice/voiceActionService';

describe('voiceLanguageConfig', () => {
  it('maps en, hi, mr to exact Indian BCP-47 speech locales', () => {
    expect(getSpeechLocale('en')).toBe('en-IN');
    expect(getSpeechLocale('hi')).toBe('hi-IN');
    expect(getSpeechLocale('mr')).toBe('mr-IN');
    expect(normalizeVoiceLang('hi-IN')).toBe('hi');
    expect(normalizeVoiceLang('fr')).toBe('en');
  });

  it('prefers exact Indian voices and returns unavailable when language voice is missing', () => {
    const voices = [
      { name: 'Google US English', lang: 'en-US', localService: false },
      { name: 'Microsoft Neerja', lang: 'en-IN', localService: true },
      { name: 'Google हिन्दी', lang: 'hi-IN', localService: false },
    ];
    expect(selectBestVoice(voices, 'en').voice?.lang).toBe('en-IN');
    expect(selectBestVoice(voices, 'en').isExactLocale).toBe(true);
    expect(selectBestVoice(voices, 'hi').voice?.lang).toBe('hi-IN');
    expect(selectBestVoice(voices, 'hi').isExactLocale).toBe(true);
    expect(selectBestVoice(voices, 'mr').unavailable).toBe(true);
    expect(selectBestVoice(voices, 'mr').voice).toBeNull();
  });

  it('marks ambiguous Devanagari text honestly instead of guessing', () => {
    expect(detectLanguageHint('पार्किंग').ambiguous).toBe(true);
    expect(detectLanguageHint('पार्किंग').lang).toBeNull();
    expect(detectLanguageHint('मुझे आसपास पार्किंग चाहिए').lang).toBe('hi');
    expect(detectLanguageHint('मला जवळ पार्किंग पाहिजे').lang).toBe('mr');
    expect(detectLanguageHint('Find parking near me').lang).toBe('en');
  });
});

describe('voiceErrorHandler', () => {
  it('maps SpeechRecognition and SpeechSynthesis errors accurately', () => {
    expect(mapSpeechRecognitionError('not-allowed')).toBe(VOICE_ERROR_CODES.PERMISSION_DENIED);
    expect(mapSpeechRecognitionError('audio-capture')).toBe(VOICE_ERROR_CODES.MIC_UNAVAILABLE);
    expect(mapSpeechRecognitionError('no-speech')).toBe(VOICE_ERROR_CODES.NO_SPEECH);
    expect(mapSpeechRecognitionError('language-not-supported')).toBe(VOICE_ERROR_CODES.LANGUAGE_UNSUPPORTED);
    expect(mapSpeechSynthesisError('voice-unavailable')).toBe(VOICE_ERROR_CODES.VOICE_UNAVAILABLE);
    expect(mapSpeechSynthesisError('synthesis-unavailable')).toBe(VOICE_ERROR_CODES.VOICE_UNAVAILABLE);
    expect(mapSpeechSynthesisError('not-allowed')).toBe(VOICE_ERROR_CODES.SPEECH_FAILED);
    expect(isIgnorableVoiceError(VOICE_ERROR_CODES.ABORTED)).toBe(true);
    expect(isIgnorableVoiceError(VOICE_ERROR_CODES.PERMISSION_DENIED)).toBe(false);
    expect(voiceErrorMessageKey(VOICE_ERROR_CODES.PERMISSION_DENIED)).toBe('voice.errors.permissionDenied');
  });
});

describe('intentRouter — multilingual NLU, extraction & authorization', () => {
  it('normalizes Devanagari numerals cleanly', () => {
    expect(normalizeDigits('₹५०, २ तास')).toBe('₹50, 2 तास');
  });

  it('extracts Nagpur areas, vehicles, durations, budgets, and QR tokens', () => {
    expect(extractArea('Parking in Sitabuldi')).toBe('Sitabuldi');
    expect(extractArea('धरमपेठ मध्ये पार्किंग')).toBe('Dharampeth');
    expect(extractArea('सदर में जगह')).toBe('Sadar');
    expect(extractVehicle('need space for my car')).toBe('4w');
    expect(extractVehicle('दुचाकीसाठी पार्किंग')).toBe('2w');
    expect(extractDurationMinutes('for 2 hours')).toBe(120);
    expect(extractDurationMinutes('९० मिनिटे')).toBe(90);
    expect(extractDurationMinutes('आधा घंटा')).toBe(30);
    expect(extractBudgetInr('budget ₹60')).toBe(60);
    expect(extractBudgetInr('५० रुपये')).toBe(50);
    const validToken = 'a'.repeat(43);
    expect(extractQrToken(`${window.location.origin}/q/${validToken}`)).toBe(validToken);
    expect(extractQrToken(`check token ${validToken}`)).toBe(validToken);
    expect(extractQrToken('https://evil.example/q/' + validToken)).toBeNull();
    expect(extractQrToken('short-token')).toBeNull();
  });

  it('classifies English, Hindi, and Marathi requests accurately', () => {
    expect(classifyIntent('Find parking near me').intent).toBe(INTENT_IDS.FIND_NEARBY_PARKING);
    expect(classifyIntent('I need nearby parking.').intent).toBe(INTENT_IDS.FIND_NEARBY_PARKING);
    expect(classifyIntent('मुझे आसपास पार्किंग चाहिए।').intent).toBe(INTENT_IDS.FIND_NEARBY_PARKING);
    expect(classifyIntent('मुझे पार्किंग चाहिए।').intent).toBe(INTENT_IDS.FIND_NEARBY_PARKING);
    expect(classifyIntent('मला जवळ पार्किंग पाहिजे.').intent).toBe(INTENT_IDS.FIND_NEARBY_PARKING);
    expect(classifyIntent('मला पार्किंग शोधायची आहे.').intent).toBe(INTENT_IDS.FIND_NEARBY_PARKING);
    expect(classifyIntent('Parking in Dharampeth').intent).toBe(INTENT_IDS.SEARCH_PARKING_LOCATION);
    expect(classifyIntent('What are the parking charges?').intent).toBe(INTENT_IDS.EXPLAIN_PARKING_FEES);
    expect(classifyIntent('सवलत उपलब्ध आहे का?').intent).toBe(INTENT_IDS.CHECK_CONCESSION_STATUS);
    expect(classifyIntent('Book parking in Sitabuldi for my car 1 hour').intent).toBe(INTENT_IDS.CREATE_PARKING_REQUEST);
    expect(classifyIntent('Show my offers').intent).toBe(INTENT_IDS.VIEW_OFFERS);
    expect(classifyIntent('Accept the first offer').intent).toBe(INTENT_IDS.ACCEPT_OFFER);
    expect(classifyIntent('How to scan QR sticker?').intent).toBe(INTENT_IDS.RESOLVE_QR);
    expect(classifyIntent('Wheelchair accessible parking').intent).toBe(INTENT_IDS.CHECK_ACCESSIBLE_PARKING);
    expect(classifyIntent('Check my notifications').intent).toBe(INTENT_IDS.CHECK_NOTIFICATIONS);
    expect(classifyIntent('Admin audit log help').intent).toBe(INTENT_IDS.ADMIN_HELP);
    expect(classifyIntent('Suggest a new lane as contributor').intent).toBe(INTENT_IDS.CONTRIBUTOR_HELP);
  });

  it('supports follow-up context for area and vehicle refinement', () => {
    const ctx = { lastArea: 'Sitabuldi', lastResults: [{ id: 'z1' }] };
    expect(classifyIntent('for my car', ctx).intent).toBe(INTENT_IDS.SEARCH_PARKING_LOCATION);
    expect(classifyIntent('for my car', ctx).params.area).toBe('Sitabuldi');
    expect(classifyIntent('Dharampeth', ctx).intent).toBe(INTENT_IDS.SEARCH_PARKING_LOCATION);
  });

  it('rejects ambiguous confirmations strictly', () => {
    expect(parseConfirmation('yes')).toBe('yes');
    expect(parseConfirmation('हाँ, पुष्टि करें')).toBe('yes');
    expect(parseConfirmation('हो, नक्की')).toBe('yes');
    expect(parseConfirmation('no, cancel')).toBe('no');
    expect(parseConfirmation('नको रद्द करा')).toBe('no');
    expect(parseConfirmation('maybe later')).toBe('ambiguous');
    expect(parseConfirmation('yes but no wait')).toBe('ambiguous');
    expect(parseConfirmation('बघू')).toBe('ambiguous');
  });

  it('enforces role authorization in the allowlisted action router', () => {
    expect(isIntentAllowed(INTENT_IDS.FIND_NEARBY_PARKING, null).allowed).toBe(true);
    expect(isIntentAllowed(INTENT_IDS.CREATE_PARKING_REQUEST, null)).toEqual({
      allowed: false,
      reason: 'auth_required',
    });
    expect(isIntentAllowed(INTENT_IDS.ADMIN_HELP, 'driver')).toEqual({
      allowed: false,
      reason: 'role_forbidden',
    });
    expect(isIntentAllowed(INTENT_IDS.ADMIN_HELP, 'contributor')).toEqual({
      allowed: false,
      reason: 'role_forbidden',
    });
    expect(isIntentAllowed(INTENT_IDS.ADMIN_HELP, 'admin').allowed).toBe(true);
    expect(isIntentAllowed('DROP_TABLE', 'admin')).toEqual({
      allowed: false,
      reason: 'unknown_intent',
    });
  });
});

describe('speech services lifecycle (mocked browser APIs)', () => {
  const originalSR = window.SpeechRecognition;
  const originalSynth = window.speechSynthesis;
  const originalUtterance = window.SpeechSynthesisUtterance;

  beforeEach(() => {
    resetActionIdempotency();
  });

  afterEach(() => {
    window.SpeechRecognition = originalSR;
    window.speechSynthesis = originalSynth;
    window.SpeechSynthesisUtterance = originalUtterance;
    vi.restoreAllMocks();
  });

  it('prevents duplicate SpeechRecognition sessions and emits interim/final transcripts', () => {
    let instance = null;
    class MockSR {
      constructor() {
        instance = this;
        this.lang = '';
      }
      start() {
        this.onstart?.();
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.onend?.();
      }
    }
    window.SpeechRecognition = MockSR;

    const onInterim = vi.fn();
    const onFinal = vi.fn();
    const onError = vi.fn();
    const session = createSpeechRecognitionSession({ lang: 'hi', onInterim, onFinal, onError });

    expect(session.start()).toBe(true);
    expect(instance.lang).toBe('hi-IN');
    // Duplicate start rejected
    expect(session.start()).toBe(false);
    expect(onError).toHaveBeenCalledWith(VOICE_ERROR_CODES.ALREADY_ACTIVE);

    instance.onresult?.({
      resultIndex: 0,
      results: [Object.assign([{ transcript: 'सीताबर्डी' }], { isFinal: false })],
    });
    expect(onInterim).toHaveBeenCalledWith('सीताबर्डी');

    instance.onresult?.({
      resultIndex: 0,
      results: [Object.assign([{ transcript: 'सीताबर्डी में पार्किंग' }], { isFinal: true })],
    });
    expect(onFinal).toHaveBeenCalledWith('सीताबर्डी में पार्किंग');
    session.dispose();
  });

  it('formats currency and avoids speaking Hindi/Marathi with an English voice', async () => {
    expect(formatTextForSpeech('Budget ₹50 • Sitabuldi', 'en')).toBe('Budget rupees 50 , Sitabuldi');
    expect(formatTextForSpeech('बजट ₹50', 'hi')).toBe('बजट रुपये 50');
    expect(formatTextForSpeech('बजट ₹50', 'mr')).toBe('बजट रुपये 50');

    const cancel = vi.fn();
    const speak = vi.fn((u) => {
      u.onstart?.();
      u.onend?.();
    });
    window.speechSynthesis = {
      getVoices: () => [{ name: 'English US', lang: 'en-US', localService: true }],
      cancel,
      speak,
      paused: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
      }
    };

    const mrResult = await speakText('मला जवळ पार्किंग पाहिजे', 'mr');
    expect(mrResult.spoken).toBe(false);
    expect(mrResult.reason).toBe(VOICE_ERROR_CODES.VOICE_UNAVAILABLE);
    expect(speak).not.toHaveBeenCalled();

    const enResult = await speakText('Hello Nagpur', 'en');
    expect(enResult.spoken).toBe(true);
    expect(cancel).toHaveBeenCalled();
    expect(speak).toHaveBeenCalledTimes(1);

    stopSpeaking();
    expect(cancel).toHaveBeenCalledTimes(3);
  });

  it('consolidates Android Chrome transcripts without duplicate words and emits onFinal once', () => {
    const consolidated = extractConsolidatedTranscript({
      results: [
        Object.assign([{ transcript: 'मला' }], { isFinal: true }),
        Object.assign([{ transcript: 'पार्किंग पाहिजे' }], { isFinal: true }),
      ],
    });
    expect(consolidated).toEqual({
      finalText: 'मला पार्किंग पाहिजे',
      interimText: '',
      hasFinal: true,
    });

    let instance = null;
    class MockSR {
      constructor() {
        instance = this;
      }
      start() {
        this.onstart?.();
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.onend?.();
      }
    }
    window.SpeechRecognition = MockSR;
    const onFinal = vi.fn();
    const session = createSpeechRecognitionSession({ lang: 'mr', onFinal });
    session.start();
    instance.onresult?.({
      results: [Object.assign([{ transcript: 'मला पार्किंग पाहिजे' }], { isFinal: true })],
    });
    instance.onresult?.({
      results: [Object.assign([{ transcript: 'मला पार्किंग पाहिजे' }], { isFinal: true })],
    });
    expect(onFinal).toHaveBeenCalledTimes(1);
    session.dispose();
  });

  it('chunks long Hindi/Marathi responses on sentence boundaries', () => {
    const longText = 'सीताबर्डी में पार्किंग उपलब्ध है। धरमपेठ में सीमित जगह है। सदर में भी लेन उपलब्ध हैं। '.repeat(5);
    const chunks = splitIntoSpeechChunks(longText, 120);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(120);
  });

  it('validates voice state machine transitions, proxy AI payloads, and provider selection', () => {
    expect(canTransition(VOICE_STATES.IDLE, VOICE_STATES.REQUESTING_PERMISSION)).toBe(true);
    expect(canTransition(VOICE_STATES.LISTENING, VOICE_STATES.TRANSCRIBING)).toBe(true);
    expect(transitionVoiceState(VOICE_STATES.LISTENING, 'NOT_A_STATE')).toBe(VOICE_STATES.ERROR);
    expect(stateToI18nKey(VOICE_STATES.TRANSCRIBING)).toBe('transcribing');

    expect(validateProxyAiResponse({ intent: 'DROP_TABLE', reply: 'hack' })).toBeNull();
    expect(validateProxyAiResponse(null)).toBeNull();
    expect(validateProxyAiResponse({ intent: INTENT_IDS.FIND_NEARBY_PARKING, params: { vehicle: '2w' } })?.intent).toBe(
      INTENT_IDS.FIND_NEARBY_PARKING,
    );

    expect(selectSpeechToTextProvider({ endpoint: '', consentGranted: false }).id).toBe('browser-web-speech');
    expect(selectTextToSpeechProvider({ endpoint: '', consentGranted: false }).id).toBe('browser-speech-synthesis');
  });

  it('permits same-origin microphone in vercel.json while keeping unrelated security headers strict', () => {
    const raw = readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8');
    const cfg = JSON.parse(raw);
    const headers = cfg.headers?.[0]?.headers || [];
    const perm = headers.find((h) => h.key === 'Permissions-Policy')?.value || '';
    const csp = headers.find((h) => h.key === 'Content-Security-Policy')?.value || '';

    expect(perm).toContain('microphone=(self)');
    expect(perm).not.toContain('microphone=()');
    expect(perm).toContain('camera=(self)');
    expect(perm).toContain('geolocation=(self)');
    expect(perm).toContain('payment=()');
    expect(perm).toContain('usb=()');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });

  it('includes aiStatus and aiErrorCode on non-nearby conversation intents', async () => {
    const t = (key) => key;
    const greeting = await processConversationTurn({ text: 'Hello', lang: 'en', t });
    expect(greeting.aiStatus).toBe('local');
    expect(greeting.aiErrorCode).toBeNull();

    const search = await processConversationTurn({ text: 'Parking in Sitabuldi', lang: 'en', t });
    expect(search.aiStatus).toBe('local');
    expect(search.aiErrorCode).toBeNull();
  });

  it('returns honest capability flags for fees, concessions, and accessibility in demo mode', async () => {
    const fees = await executeVoiceAction(INTENT_IDS.EXPLAIN_PARKING_FEES, {}, {});
    expect(fees.ok).toBe(true);
    expect(fees.data.fixedFeesSupported).toBe(false);

    const conc = await executeVoiceAction(INTENT_IDS.CHECK_CONCESSION_STATUS, {}, {});
    expect(conc.ok).toBe(true);
    expect(conc.data.concessionsSupported).toBe(false);

    const acc = await executeVoiceAction(INTENT_IDS.CHECK_ACCESSIBLE_PARKING, {}, {});
    expect(acc.ok).toBe(true);
    expect(acc.data.accessibilityFlagSupported).toBe(false);

    const denied = await executeVoiceAction(INTENT_IDS.CREATE_PARKING_REQUEST, { area: 'Sitabuldi' }, { role: null });
    expect(denied.ok).toBe(false);
    expect(denied.errorCode).toBe('auth_required');
  });
});
