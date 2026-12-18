/**
 * Client-side input sanitization & injection-pattern detection.
 * Complements React auto-escaping, CSP (script-src 'self'), and Postgres
 * server-side `private.clean_text` + parameterized RPCs.
 */

// ASCII control characters (except \t, \n, \r) + DEL + Unicode bidi override chars (Trojan Source)
// eslint-disable-next-line no-control-regex
const CONTROL_AND_BIDI_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

// HTML/script/event-handler/protocol injection patterns
const UNSAFE_MARKUP_RE =
  /<\s*\/?\s*(script|iframe|object|embed|svg|style|link|meta|base|form)\b|on[a-z]+\s*=|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html/i;

/** Strip control / bidi-override characters and trim surrounding whitespace. */
export function sanitizePlainText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_AND_BIDI_RE, '').trim();
}

/** True when a string contains HTML/script tags, inline event handlers, or dangerous URI schemes. */
export function containsUnsafeMarkup(value) {
  if (typeof value !== 'string' || !value) return false;
  return UNSAFE_MARKUP_RE.test(value);
}

/** Sanitize live search input without breaking typing spaces, while stripping angle brackets & control chars. */
export function sanitizeSearchInput(value) {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_AND_BIDI_RE, '').replace(/[<>]/g, '');
}
