import { getSpeechLocale, normalizeVoiceLang } from '../../../utils/voiceLanguageConfig';
import { VOICE_ERROR_CODES } from '../../../utils/voiceErrorHandler';
import { INTENT_REGISTRY, classifyIntent } from '../intentRouter';

const DEFAULT_AI_TIMEOUT_MS = 10000;

/**
 * Validates that an external AI proxy returned a safe, allowlisted interpretation.
 * Malformed or empty payloads are rejected instead of corrupting conversation state.
 */
export function validateProxyAiResponse(data) {
  if (!data || typeof data !== 'object') return null;
  const intent = typeof data.intent === 'string' ? data.intent : null;
  const reply = typeof data.reply === 'string' ? data.reply.trim() : null;
  if (!intent || !INTENT_REGISTRY[intent]) return null;
  return {
    intent,
    params: data.params && typeof data.params === 'object' && !Array.isArray(data.params) ? data.params : {},
    reply: reply || null,
    confidence: typeof data.confidence === 'number' ? Math.max(0, Math.min(1, data.confidence)) : 0.8,
    source: 'proxy-ai',
  };
}

/**
 * Local deterministic multilingual conversation provider.
 * Always available offline/preview without external keys or latency.
 */
export function createLocalConversationProvider() {
  return {
    id: 'local-multilingual-nlu',
    label: 'Built-in Multilingual Engine',
    isConfigured: () => true,
    interpret: async ({ text, context }) => ({
      ...classifyIntent(text, context),
      reply: null,
      source: 'local-nlu',
    }),
  };
}

/**
 * Optional HTTPS proxy AI provider (e.g., Supabase Edge Function calling an LLM).
 * Sends explicit language & BCP-47 locale metadata and strictly validates responses.
 */
export function createProxyConversationProvider({
  endpoint = import.meta.env?.VITE_VOICE_AI_ENDPOINT?.trim() || '',
  timeoutMs = DEFAULT_AI_TIMEOUT_MS,
} = {}) {
  const configured = Boolean(endpoint && /^https:\/\//i.test(endpoint));
  const localFallback = createLocalConversationProvider();

  return {
    id: configured ? 'proxy-ai' : 'local-multilingual-nlu',
    label: configured ? 'AI Proxy (+ Local Fallback)' : 'Built-in Multilingual Engine',
    isConfigured: () => configured,
    async interpret({ text, lang, context, signal }) {
      if (!configured) {
        return localFallback.interpret({ text, context });
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const onExternalAbort = () => controller.abort();
      signal?.addEventListener?.('abort', onExternalAbort, { once: true });

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            message: text,
            language: normalizeVoiceLang(lang),
            locale: getSpeechLocale(lang),
            context: {
              lastArea: context?.lastArea || null,
              lastVehicle: context?.lastVehicle || null,
              hasPendingAction: Boolean(context?.pendingAction),
              hasDraftRequest: Boolean(context?.draftRequest),
            },
            allowedIntents: Object.keys(INTENT_REGISTRY),
          }),
        });

        if (!res.ok) {
          return {
            ...(await localFallback.interpret({ text, context })),
            aiStatus: 'error',
            aiErrorCode: VOICE_ERROR_CODES.AI_FAILED,
          };
        }

        const data = await res.json();
        const validated = validateProxyAiResponse(data);
        if (!validated) {
          return {
            ...(await localFallback.interpret({ text, context })),
            aiStatus: 'malformed',
            aiErrorCode: VOICE_ERROR_CODES.AI_FAILED,
          };
        }
        return { ...validated, aiStatus: 'connected', aiErrorCode: null };
      } catch (err) {
        if (signal?.aborted) {
          throw Object.assign(new Error(VOICE_ERROR_CODES.ABORTED), { voiceCode: VOICE_ERROR_CODES.ABORTED });
        }
        const isTimeout = err?.name === 'AbortError';
        return {
          ...(await localFallback.interpret({ text, context })),
          aiStatus: isTimeout ? 'timeout' : 'offline',
          aiErrorCode: isTimeout ? VOICE_ERROR_CODES.AI_TIMEOUT : VOICE_ERROR_CODES.NETWORK,
        };
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener?.('abort', onExternalAbort);
      }
    },
  };
}
