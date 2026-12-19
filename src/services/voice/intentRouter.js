import { QR_TOKEN_PATTERN, parseScannedQr } from '../../utils/url';
import { ALL_ROLES, hasAnyRole } from '../../utils/permissions';

/**
 * Allowlisted intent definitions for ParkSmart AI Voice Assistant.
 * Every executable action must map to an entry in this registry.
 * Arbitrary SQL or dynamic DB access is strictly forbidden.
 */
export const INTENT_IDS = Object.freeze({
  FIND_NEARBY_PARKING: 'FIND_NEARBY_PARKING',
  SEARCH_PARKING_LOCATION: 'SEARCH_PARKING_LOCATION',
  CHECK_PARKING_AVAILABILITY: 'CHECK_PARKING_AVAILABILITY',
  CHECK_ACCESSIBLE_PARKING: 'CHECK_ACCESSIBLE_PARKING',
  EXPLAIN_PARKING_FEES: 'EXPLAIN_PARKING_FEES',
  CHECK_CONCESSION_STATUS: 'CHECK_CONCESSION_STATUS',
  RESOLVE_QR: 'RESOLVE_QR',
  CREATE_PARKING_REQUEST: 'CREATE_PARKING_REQUEST',
  CHECK_REQUEST_STATUS: 'CHECK_REQUEST_STATUS',
  VIEW_OFFERS: 'VIEW_OFFERS',
  ACCEPT_OFFER: 'ACCEPT_OFFER',
  REJECT_OFFER: 'REJECT_OFFER',
  CHECK_NOTIFICATIONS: 'CHECK_NOTIFICATIONS',
  CONTRIBUTOR_HELP: 'CONTRIBUTOR_HELP',
  ADMIN_HELP: 'ADMIN_HELP',
  GENERAL_HELP: 'GENERAL_HELP',
  GREETING: 'GREETING',
  CLARIFY: 'CLARIFY',
});

const PUBLIC_ROLES = Object.freeze(['guest', ...ALL_ROLES]);

export const INTENT_REGISTRY = Object.freeze({
  [INTENT_IDS.FIND_NEARBY_PARKING]: {
    id: INTENT_IDS.FIND_NEARBY_PARKING,
    requiredParams: [],
    optionalParams: ['vehicle', 'area'],
    allowedRoles: PUBLIC_ROLES,
    requiresAuth: false,
    requiresConfirmation: false,
    serviceAction: 'parking:findNearby',
  },
  [INTENT_IDS.SEARCH_PARKING_LOCATION]: {
    id: INTENT_IDS.SEARCH_PARKING_LOCATION,
    requiredParams: ['areaOrQuery'],
    optionalParams: ['vehicle'],
    allowedRoles: PUBLIC_ROLES,
    requiresAuth: false,
    requiresConfirmation: false,
    serviceAction: 'parking:search',
  },
  [INTENT_IDS.CHECK_PARKING_AVAILABILITY]: {
    id: INTENT_IDS.CHECK_PARKING_AVAILABILITY,
    requiredParams: [],
    optionalParams: ['zoneName', 'area', 'vehicle'],
    allowedRoles: PUBLIC_ROLES,
    requiresAuth: false,
    requiresConfirmation: false,
    serviceAction: 'parking:checkAvailability',
  },
  [INTENT_IDS.CHECK_ACCESSIBLE_PARKING]: {
    id: INTENT_IDS.CHECK_ACCESSIBLE_PARKING,
    requiredParams: [],
    optionalParams: ['area'],
    allowedRoles: PUBLIC_ROLES,
    requiresAuth: false,
    requiresConfirmation: false,
    serviceAction: 'parking:checkAccessible',
  },
  [INTENT_IDS.EXPLAIN_PARKING_FEES]: {
    id: INTENT_IDS.EXPLAIN_PARKING_FEES,
    requiredParams: [],
    optionalParams: ['area'],
    allowedRoles: PUBLIC_ROLES,
    requiresAuth: false,
    requiresConfirmation: false,
    serviceAction: 'fees:explain',
  },
  [INTENT_IDS.CHECK_CONCESSION_STATUS]: {
    id: INTENT_IDS.CHECK_CONCESSION_STATUS,
    requiredParams: [],
    optionalParams: [],
    allowedRoles: PUBLIC_ROLES,
    requiresAuth: false,
    requiresConfirmation: false,
    serviceAction: 'concessions:check',
  },
  [INTENT_IDS.RESOLVE_QR]: {
    id: INTENT_IDS.RESOLVE_QR,
    requiredParams: [],
    optionalParams: ['qrToken'],
    allowedRoles: PUBLIC_ROLES,
    requiresAuth: false,
    requiresConfirmation: false,
    serviceAction: 'qr:resolve',
  },
  [INTENT_IDS.CREATE_PARKING_REQUEST]: {
    id: INTENT_IDS.CREATE_PARKING_REQUEST,
    requiredParams: ['area', 'vehicle', 'durationMinutes'],
    optionalParams: ['budgetInr', 'preferredArrival', 'locationNote', 'instructions'],
    allowedRoles: ALL_ROLES,
    requiresAuth: true,
    requiresConfirmation: true,
    serviceAction: 'requests:create',
  },
  [INTENT_IDS.CHECK_REQUEST_STATUS]: {
    id: INTENT_IDS.CHECK_REQUEST_STATUS,
    requiredParams: [],
    optionalParams: [],
    allowedRoles: ALL_ROLES,
    requiresAuth: true,
    requiresConfirmation: false,
    serviceAction: 'requests:status',
  },
  [INTENT_IDS.VIEW_OFFERS]: {
    id: INTENT_IDS.VIEW_OFFERS,
    requiredParams: [],
    optionalParams: [],
    allowedRoles: ALL_ROLES,
    requiresAuth: true,
    requiresConfirmation: false,
    serviceAction: 'offers:view',
  },
  [INTENT_IDS.ACCEPT_OFFER]: {
    id: INTENT_IDS.ACCEPT_OFFER,
    requiredParams: ['offerIndexOrId'],
    optionalParams: [],
    allowedRoles: ALL_ROLES,
    requiresAuth: true,
    requiresConfirmation: true,
    serviceAction: 'offers:accept',
  },
  [INTENT_IDS.REJECT_OFFER]: {
    id: INTENT_IDS.REJECT_OFFER,
    requiredParams: ['offerIndexOrId'],
    optionalParams: [],
    allowedRoles: ALL_ROLES,
    requiresAuth: true,
    requiresConfirmation: true,
    serviceAction: 'offers:reject',
  },
  [INTENT_IDS.CHECK_NOTIFICATIONS]: {
    id: INTENT_IDS.CHECK_NOTIFICATIONS,
    requiredParams: [],
    optionalParams: [],
    allowedRoles: ALL_ROLES,
    requiresAuth: true,
    requiresConfirmation: false,
    serviceAction: 'notifications:list',
  },
  [INTENT_IDS.CONTRIBUTOR_HELP]: {
    id: INTENT_IDS.CONTRIBUTOR_HELP,
    requiredParams: [],
    optionalParams: [],
    allowedRoles: PUBLIC_ROLES,
    requiresAuth: false,
    requiresConfirmation: false,
    serviceAction: 'contributor:help',
  },
  [INTENT_IDS.ADMIN_HELP]: {
    id: INTENT_IDS.ADMIN_HELP,
    requiredParams: [],
    optionalParams: [],
    allowedRoles: ['admin'],
    requiresAuth: true,
    requiresConfirmation: false,
    serviceAction: 'admin:help',
  },
  [INTENT_IDS.GENERAL_HELP]: {
    id: INTENT_IDS.GENERAL_HELP,
    requiredParams: [],
    optionalParams: [],
    allowedRoles: PUBLIC_ROLES,
    requiresAuth: false,
    requiresConfirmation: false,
    serviceAction: 'help:general',
  },
  [INTENT_IDS.GREETING]: {
    id: INTENT_IDS.GREETING,
    requiredParams: [],
    optionalParams: [],
    allowedRoles: PUBLIC_ROLES,
    requiresAuth: false,
    requiresConfirmation: false,
    serviceAction: 'help:greeting',
  },
  [INTENT_IDS.CLARIFY]: {
    id: INTENT_IDS.CLARIFY,
    requiredParams: [],
    optionalParams: [],
    allowedRoles: PUBLIC_ROLES,
    requiresAuth: false,
    requiresConfirmation: false,
    serviceAction: 'help:clarify',
  },
});

export function isIntentAllowed(intentId, role = null) {
  const def = INTENT_REGISTRY[intentId];
  if (!def) return { allowed: false, reason: 'unknown_intent' };
  const effectiveRole = role || 'guest';
  if (def.requiresAuth && !role) return { allowed: false, reason: 'auth_required' };
  if (def.allowedRoles.includes('guest')) return { allowed: true, reason: null };
  if (!hasAnyRole(effectiveRole, def.allowedRoles)) return { allowed: false, reason: 'role_forbidden' };
  return { allowed: true, reason: null };
}

/** Normalizes Devanagari numerals (०-९) to ASCII digits (0-9). */
export function normalizeDigits(input) {
  return String(input || '').replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966));
}

const AREA_PATTERNS = [
  { area: 'Sitabuldi', patterns: ['sitabuldi', 'buldi', 'सीताबर्डी', 'सिताबर्डी', 'बर्डी', 'modi no', 'munje', 'variety square', 'मोदी', 'मुंजे', 'व्हेरायटी'] },
  { area: 'Dharampeth', patterns: ['dharampeth', 'धरमपेठ', 'trikoni', 'shankar nagar', 'law college', 'त्रिकोणी', 'शंकर नगर', 'लॉ कॉलेज'] },
  { area: 'Sadar', patterns: ['sadar', 'सदर', 'mangalwari', 'residency road', 'gittikhadan', 'मंगळवारी', 'मंगलवारी', 'रेसिडेन्सी', 'गिट्टीखदान'] },
];

export function extractArea(text) {
  const lower = normalizeDigits(text).toLowerCase();
  for (const entry of AREA_PATTERNS) {
    if (entry.patterns.some((p) => lower.includes(p))) return entry.area;
  }
  return null;
}

export function extractVehicle(text) {
  const lower = normalizeDigits(text).toLowerCase();
  if (/(4w|4[\s-]?wheeler|four[\s-]?wheeler|\bcar\b|suv|sedan|गाड़ी|गाडी|कार|चारचाकी|चार[\s-]?पहिया|फोर[\s-]?व्हीलर)/i.test(lower)) {
    return '4w';
  }
  if (/(2w|2[\s-]?wheeler|two[\s-]?wheeler|\bbike\b|scooter|scooty|activa|motorcycle|दुचाकी|बाइक|बाईक|स्कूटर|स्कूटी|दो[\s-]?पहिया|टू[\s-]?व्हीलर)/i.test(lower)) {
    return '2w';
  }
  return null;
}

export function extractDurationMinutes(text) {
  const lower = normalizeDigits(text).toLowerCase();
  if (/(half\s*(an)?\s*hour|आधा\s*घंटा|अर्धा\s*तास)/i.test(lower)) return 30;
  if (/(one\s*hour|1\s*hr|एक\s*घंटा|एक\s*तास)/i.test(lower)) return 60;
  if (/(two\s*hours|2\s*hrs|दो\s*घंटे|दोन\s*तास)/i.test(lower)) return 120;
  if (/(three\s*hours|3\s*hrs|तीन\s*घंटे|तीन\s*तास)/i.test(lower)) return 180;
  if (/(four\s*hours|4\s*hrs|चार\s*घंटे|चार\s*तास)/i.test(lower)) return 240;

  const hrMatch = lower.match(/(\d{1,2}(?:\.\d)?)\s*(hours?|hrs?|hr|घंट[ाे]?|घंटे|तास)(?=$|[\s.,!।])/i);
  if (hrMatch) {
    const mins = Math.round(Number(hrMatch[1]) * 60);
    if (mins >= 15 && mins <= 480) return mins;
  }

  const minMatch = lower.match(/(\d{2,3})\s*(minutes?|mins?|min|मिनट|मिनिटे?)(?=$|[\s.,!।])/i);
  if (minMatch) {
    const mins = Number(minMatch[1]);
    if (mins >= 15 && mins <= 480) return mins;
  }
  return null;
}

export function extractBudgetInr(text) {
  const lower = normalizeDigits(text).toLowerCase();
  const match = lower.match(/(?:₹|rs\.?|inr|rupees?|रुपये|रुपए|रु\.?|बजट|budget)\s*(\d{1,4})|(\d{1,4})\s*(?:₹|rs\.?|inr|rupees?|रुपये|रुपए|रु\.?)/i);
  if (!match) return null;
  const val = Number(match[1] || match[2]);
  return Number.isFinite(val) && val >= 0 && val <= 5000 ? val : null;
}

export function extractQrToken(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const direct = parseScannedQr(raw);
  if (direct) return direct;
  if (/https?:\/\//i.test(raw)) return null;
  const tokens = raw.split(/[\s,;:]+/);
  for (const tok of tokens) {
    if (QR_TOKEN_PATTERN.test(tok)) return tok;
  }
  return null;
}

export function extractOrdinalIndex(text) {
  const lower = normalizeDigits(text).toLowerCase();
  if (/(\b1st\b|\bfirst\b|\bnumber\s*1\b|#1|\b1\b|पहल[ाीे]|पहिले)/i.test(lower)) return 0;
  if (/(\b2nd\b|\bsecond\b|\bnumber\s*2\b|#2|\b2\b|दूसर[ाीे]|दुसरे)/i.test(lower)) return 1;
  if (/(\b3rd\b|\bthird\b|\bnumber\s*3\b|#3|\b3\b|तीसर[ाीे]|तिसरे)/i.test(lower)) return 2;
  return null;
}

/**
 * Strict confirmation parser. Returns:
 *   'yes'       -> unambiguous affirmative
 *   'no'        -> unambiguous cancel/reject
 *   'ambiguous' -> unclear or mixed (MUST NOT execute consequential action)
 */
export function parseConfirmation(text) {
  const lower = normalizeDigits(text).toLowerCase().trim();
  if (!lower) return 'ambiguous';

  const hasYes = /(^|\s)(yes|yeah|yep|confirm|confirmed|submit|proceed|go ahead|do it|accept|agree|हाँ|हां|जी हाँ|हो|होय|नक्की|स्वीकार|पुष्टी|haan|ho|nakki|हो करा|नक्की करा|पुष्टी करा|स्वीकार करा)(\s|$|[.,!।])/i.test(lower);
  const hasNo = /(^|\s)(no|nope|cancel|stop|abort|don't|dont|never mind|reject|decline|nahi|nahin|नहीं|नाही|नको|रद्द|बंद|थांबा|मत|nako|naahi)(\s|$|[.,!।])/i.test(lower);
  const hasMaybe = /(maybe|perhaps|later|not sure|unsure|think|probably|शायद|पता नहीं|बघू|कदाचित|नंतर)/i.test(lower);

  if (hasMaybe || (hasYes && hasNo)) return 'ambiguous';
  if (hasYes) return 'yes';
  if (hasNo) return 'no';
  return 'ambiguous';
}

export function extractParams(text) {
  return {
    area: extractArea(text),
    vehicle: extractVehicle(text),
    durationMinutes: extractDurationMinutes(text),
    budgetInr: extractBudgetInr(text),
    qrToken: extractQrToken(text),
    ordinalIndex: extractOrdinalIndex(text),
  };
}

/**
 * Multilingual intent classifier (English, Hindi, Marathi + Hinglish/Marathinglish).
 * Uses weighted phrase matching plus session context for natural follow-ups.
 */
export function classifyIntent(text, context = {}) {
  const raw = normalizeDigits(text).trim();
  const lower = raw.toLowerCase();
  const params = extractParams(raw);

  if (!lower) {
    return { intent: INTENT_IDS.CLARIFY, confidence: 0, params };
  }

  // 1. Direct QR token in input always maps to RESOLVE_QR
  if (params.qrToken) {
    return { intent: INTENT_IDS.RESOLVE_QR, confidence: 0.98, params };
  }

  const rules = [
    {
      intent: INTENT_IDS.ADMIN_HELP,
      weight: 9,
      re: /(admin|dashboard stats|verification queue|moderation|audit log|manage users|approve submission|एडमिन|ॲडमिन|अॅडमिन|प्रशासक|ऑडिट|सत्यापन कतार|पडताळणी)/i,
    },
    {
      intent: INTENT_IDS.CONTRIBUTOR_HELP,
      weight: 9,
      re: /(contributor|suggest.*lane|submit.*lane|my submission|add.*parking.*lane|योगदान|कंट्रीब्यूटर|कॉन्ट्रिब्युटर|नवीन लेन|नई लेन|सबमिशन|लेन सुचवा|लेन सुझाएं|लेन जोड़)/i,
    },
    {
      intent: INTENT_IDS.ACCEPT_OFFER,
      weight: 10,
      re: /(accept.*offer|accept\s*(it|this|first|second|1|2)|ऑफर स्वीकार|स्वीकार करा|स्वीकार करें|ऑफर मंजूर)/i,
    },
    {
      intent: INTENT_IDS.REJECT_OFFER,
      weight: 10,
      re: /(reject.*offer|decline.*offer|reject\s*(it|this|first|second|1|2)|ऑफर नाकार|ऑफर अस्वीकार|अस्वीकार करें|नाकारा|ऑफर रिजेक्ट)/i,
    },
    {
      intent: INTENT_IDS.VIEW_OFFERS,
      weight: 9,
      re: /(offer|offers|received offer|parking offer|ऑफर|ऑफर्स|प्रस्ताव|आलेले प्रस्ताव|मिले ऑफर)/i,
    },
    {
      intent: INTENT_IDS.CREATE_PARKING_REQUEST,
      weight: 9,
      re: /(request parking|create.*request|book.*parking|reserve.*parking|need.*slot|submit.*request|पार्किंग बुक|पार्किंग रिक्वेस्ट|विनंती|अनुरोध|बुक करा|बुक करें|आरक्षण|मांग भेज|रिक्वेस्ट कर)/i,
    },
    {
      intent: INTENT_IDS.CHECK_REQUEST_STATUS,
      weight: 9,
      re: /(request status|my request|booking status|track request|मेरी रिक्वेस्ट|रिक्वेस्ट स्टेटस|विनंतीची स्थिती|माझी विनंती|स्टेटस)/i,
    },
    {
      intent: INTENT_IDS.CHECK_NOTIFICATIONS,
      weight: 9,
      re: /(notification|notifications|alerts?|unread|सूचना|नोटिफिकेशन|अलर्ट|संदेश)/i,
    },
    {
      intent: INTENT_IDS.RESOLVE_QR,
      weight: 9,
      re: /(\bqr\b|scan|sticker|क्यूआर|क्यू आर|स्कैन|स्कॅन|स्टिकर)/i,
    },
    {
      intent: INTENT_IDS.CHECK_CONCESSION_STATUS,
      weight: 9,
      re: /(concession|discount|rebate|subsidy|pass eligibility|सूट|छूट|सवलत|डिस्काउंट|कन्सेशन|रियायत)/i,
    },
    {
      intent: INTENT_IDS.EXPLAIN_PARKING_FEES,
      weight: 9,
      re: /(fee|fees|charge|charges|price|pricing|cost|rate|rates|tariff|how much.*pay|payment|शुल्क|चार्ज|दर|किंमत|कीमत|किराया|फीस|पैसे|भुगतान|पेमेंट|कितना लगेगा|किती पैसे)/i,
    },
    {
      intent: INTENT_IDS.CHECK_ACCESSIBLE_PARKING,
      weight: 9,
      re: /(accessible|accessibility|wheelchair|disabled|handicap|divyang|दिव्यांग|व्हीलचेअर|व्हीलचेयर|सुलभ पार्किंग|अपंग)/i,
    },
    {
      intent: INTENT_IDS.FIND_NEARBY_PARKING,
      weight: 8,
      re: /(near\s*me|nearby|closest|nearest|around me|best near|find parking|need.*parking|parking near|मुझे.*पार्किंग|पार्किंग.*ढूंढ|पार्किंग.*मिल|आसपास|नजदीक|पास में|जवळ|जवळपास|माझ्या जवळ|जवळची पार्किंग|पार्किंग पाहिजे|पार्किंग हवी|पार्किंग शोधायची|पार्किंग शोधणे|पार्किंग कुठे|पार्किंग चाहिए|पार्किंग खोज|पार्किंग शोधा)/i,
    },
    {
      intent: INTENT_IDS.CHECK_PARKING_AVAILABILITY,
      weight: 7,
      re: /(available|availability|empty|space|free spot|open now|legal now|is it open|is it legal|खाळी|खाली|उपलब्ध|उपलब्धता|जागा|जगह|खुला|वैध|कितनी जगह|किती जागा)/i,
    },
    {
      intent: INTENT_IDS.GENERAL_HELP,
      weight: 6,
      re: /(what can you do|how to use|help|commands|features|मदद|मदत|सहायता|काय करू शकता|क्या कर सकते)/i,
    },
    {
      intent: INTENT_IDS.GREETING,
      weight: 5,
      re: /^(hi|hello|hey|namaste|namaskar|good\s*(morning|afternoon|evening)|नमस्ते|नमस्कार|हॅलो|हेलो)(?=$|[\s.,!।])/i,
    },
  ];

  let best = null;
  for (const rule of rules) {
    if (rule.re.test(lower)) {
      if (!best || rule.weight > best.weight) {
        best = { intent: rule.intent, weight: rule.weight };
      }
    }
  }

  if (best) {
    // Refine: if user said "find parking in Dharampeth" treat as SEARCH_PARKING_LOCATION
    if (best.intent === INTENT_IDS.FIND_NEARBY_PARKING && params.area) {
      return { intent: INTENT_IDS.SEARCH_PARKING_LOCATION, confidence: 0.9, params };
    }
    return { intent: best.intent, confidence: Math.min(0.95, best.weight / 10), params };
  }

  // Follow-up awareness: area or vehicle alone refines the last parking search
  if (params.area) {
    return { intent: INTENT_IDS.SEARCH_PARKING_LOCATION, confidence: 0.8, params };
  }
  if (params.vehicle && (context.lastArea || context.lastResults?.length)) {
    return {
      intent: context.lastArea ? INTENT_IDS.SEARCH_PARKING_LOCATION : INTENT_IDS.FIND_NEARBY_PARKING,
      confidence: 0.72,
      params: { ...params, area: context.lastArea || null },
    };
  }
  if (params.ordinalIndex !== null && context.lastResults?.length) {
    return { intent: INTENT_IDS.CHECK_PARKING_AVAILABILITY, confidence: 0.75, params };
  }
  if (/(parking|zone|lane|पार्किंग|लेन|झोन|ज़ोन)/i.test(lower)) {
    return { intent: INTENT_IDS.FIND_NEARBY_PARKING, confidence: 0.6, params };
  }

  return { intent: INTENT_IDS.CLARIFY, confidence: 0.2, params };
}
