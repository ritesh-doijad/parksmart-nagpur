/**
 * Language and BCP-47 speech locale configuration for ParkSmart AI Voice Assistant.
 * Both Hindi and Marathi use Devanagari script, so script alone is NEVER used to
 * identify the language. Users always have an explicit language selector.
 */

export const VOICE_LOCALES = Object.freeze({
  en: Object.freeze({
    code: 'en',
    bcp47: 'en-IN',
    fallbackBcp47: ['en-IN', 'en-GB', 'en-US', 'en'],
    label: 'English',
    nativeLabel: 'English (India)',
    short: 'EN',
    rate: 1.0,
    pitch: 1.0,
  }),
  hi: Object.freeze({
    code: 'hi',
    bcp47: 'hi-IN',
    fallbackBcp47: ['hi-IN', 'hi'],
    label: 'Hindi',
    nativeLabel: 'हिन्दी (भारत)',
    short: 'हि',
    rate: 0.95,
    pitch: 1.0,
  }),
  mr: Object.freeze({
    code: 'mr',
    bcp47: 'mr-IN',
    fallbackBcp47: ['mr-IN', 'mr'],
    label: 'Marathi',
    nativeLabel: 'मराठी (भारत)',
    short: 'म',
    rate: 0.95,
    pitch: 1.0,
  }),
});

export const SUPPORTED_VOICE_CODES = Object.freeze(['en', 'hi', 'mr']);

export function normalizeVoiceLang(code) {
  const clean = String(code || '').toLowerCase().slice(0, 2);
  return SUPPORTED_VOICE_CODES.includes(clean) ? clean : 'en';
}

export function getVoiceLocaleConfig(code) {
  return VOICE_LOCALES[normalizeVoiceLang(code)];
}

export function getSpeechLocale(code) {
  return getVoiceLocaleConfig(code).bcp47;
}

/**
 * Selects the best available SpeechSynthesis voice for the requested language.
 * Prefers Indian regional voices (en-IN, hi-IN, mr-IN) and avoids silently
 * falling back to an unrelated language (e.g. English for Marathi).
 *
 * @param {SpeechSynthesisVoice[]} voices
 * @param {string} langCode - 'en' | 'hi' | 'mr'
 * @returns {{ voice: SpeechSynthesisVoice|null, isExactLocale: boolean, isSameLanguage: boolean, unavailable: boolean }}
 */
export function selectBestVoice(voices, langCode) {
  const config = getVoiceLocaleConfig(langCode);
  const list = Array.isArray(voices) ? voices : [];
  if (!list.length) {
    return { voice: null, isExactLocale: false, isSameLanguage: false, unavailable: true };
  }

  const normalizeTag = (tag) => String(tag || '').replaceAll('_', '-').toLowerCase();
  const baseLang = config.code;

  const scoreVoice = (v) => {
    const tag = normalizeTag(v.lang);
    const name = String(v.name || '').toLowerCase();
    let score;

    if (tag === config.bcp47.toLowerCase()) score = 100;
    else if (config.fallbackBcp47.some((f) => f.toLowerCase() === tag)) score = 80;
    else if (tag === baseLang || tag.startsWith(`${baseLang}-`)) score = 60;
    else return -1;

    if (name.includes('google')) score += 12;
    if (name.includes('microsoft')) score += 10;
    if (name.includes('natural') || name.includes('neural') || name.includes('enhanced')) score += 8;
    if (name.includes('india')) score += 6;
    if (v.localService) score += 2;
    return score;
  };

  let best = null;
  let bestScore = -1;
  for (const voice of list) {
    const s = scoreVoice(voice);
    if (s > bestScore) {
      bestScore = s;
      best = voice;
    }
  }

  if (!best) {
    return { voice: null, isExactLocale: false, isSameLanguage: false, unavailable: true };
  }

  const matchedTag = normalizeTag(best.lang);
  return {
    voice: best,
    isExactLocale: matchedTag === config.bcp47.toLowerCase(),
    isSameLanguage: matchedTag === baseLang || matchedTag.startsWith(`${baseLang}-`),
    unavailable: false,
  };
}

const MARATHI_HINTS = [
  'मला', 'आहे', 'नाही', 'करा', 'पाहिजे', 'कुठे', 'जवळ', 'माझी', 'माझे', 'माझा',
  'दाखवा', 'सांगा', 'कृपया', 'होय', 'नको', 'रद्द', 'गाडी', 'दुचाकी', 'चारचाकी',
  'तास', 'मिनिटे', 'रुपये', 'शुभ', 'धन्यवाद', 'नमस्कार', 'शोधायचे', 'पार्किंगची',
];

const HINDI_HINTS = [
  'मुझे', 'है', 'हैं', 'नहीं', 'करो', 'करें', 'चाहिए', 'कहाँ', 'कहा', 'पास', 'आसपास',
  'मेरा', 'मेरी', 'मेरे', 'दिखाओ', 'दिखाइए', 'बताओ', 'बताइए', 'हाँ', 'जी', 'रद्द',
  'घंटे', 'मिनट', 'रुपए', 'धन्यवाद', 'नमस्ते', 'चाहिये', 'कीजिए', 'खोजो',
];

/**
 * Best-effort language hint detector.
 * IMPORTANT: Both Hindi and Marathi use Devanagari script. This NEVER claims
 * perfect accuracy and should only be used as an optional suggestion/hint,
 * never to silently override the user's explicit language selection.
 *
 * @param {string} text
 * @returns {{ lang: 'en'|'hi'|'mr'|null, confidence: 'low'|'none', ambiguous: boolean }}
 */
export function detectLanguageHint(text) {
  const input = String(text || '').trim();
  if (!input) return { lang: null, confidence: 'none', ambiguous: false };

  const hasDevanagari = /[\u0900-\u097F]/.test(input);
  if (!hasDevanagari) {
    return /[a-zA-Z]/.test(input)
      ? { lang: 'en', confidence: 'low', ambiguous: false }
      : { lang: null, confidence: 'none', ambiguous: false };
  }

  const lower = input.toLowerCase();
  const mrScore = MARATHI_HINTS.filter((w) => lower.includes(w)).length;
  const hiScore = HINDI_HINTS.filter((w) => lower.includes(w)).length;

  if (mrScore === 0 && hiScore === 0) {
    return { lang: null, confidence: 'none', ambiguous: true };
  }
  if (mrScore === hiScore) {
    return { lang: null, confidence: 'none', ambiguous: true };
  }
  return {
    lang: mrScore > hiScore ? 'mr' : 'hi',
    confidence: 'low',
    ambiguous: Math.abs(mrScore - hiScore) === 1,
  };
}
