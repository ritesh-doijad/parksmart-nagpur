import {
  INTENT_IDS,
  extractParams,
  parseConfirmation,
} from './intentRouter';
import { executeVoiceAction } from './voiceActionService';
import { createProxyConversationProvider } from './providers/conversationProvider';
import { voiceErrorMessageKey } from '../../utils/voiceErrorHandler';

const GEO_VOICE_TIMEOUT_MS = 3500;
const defaultConversationProvider = createProxyConversationProvider();

function withQuickTimeout(promise, ms = GEO_VOICE_TIMEOUT_MS) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(timer));
}

export function getConversationProviderInfo() {
  return {
    id: defaultConversationProvider.id,
    label: defaultConversationProvider.label,
    configured: defaultConversationProvider.isConfigured(),
  };
}

export function createInitialConversationContext() {
  return {
    lastArea: null,
    lastZoneId: null,
    lastVehicle: null,
    lastResults: [],
    lastOffers: [],
    pendingAction: null,
    draftRequest: null,
    turnCount: 0,
  };
}

function formatAvailabilityLabel(t, status) {
  switch (status) {
    case 'available':
      return t('avail.available');
    case 'limited':
      return t('avail.limited');
    case 'full':
      return t('avail.full');
    default:
      return t('avail.unknown');
  }
}

function formatLegalShort(t, zone) {
  if (zone.legalState === 'closed') return t('legal.temporarilyClosed');
  if (zone.legalNow) return t('legal.legalNow');
  return t('legal.notLegalNow');
}

function formatVehicleLabel(t, vehicle) {
  return vehicle === '4w' ? t('vehicle.4w') : t('vehicle.2w');
}

function summarizeZoneLine(t, zone) {
  const parts = [
    `${zone.name} (${t(`areas.${zone.area}`, { defaultValue: zone.area })})`,
    formatLegalShort(t, zone),
    formatAvailabilityLabel(t, zone.availabilityStatus),
    t('voice.replies.trustShort', { score: zone.trustScore }),
  ];
  if (zone.distanceLabel) parts.push(zone.distanceLabel);
  return parts.join(', ');
}

function nextMissingRequestParam(draft) {
  if (!draft.area) return 'area';
  if (!draft.vehicle) return 'vehicle';
  if (!draft.durationMinutes) return 'durationMinutes';
  return null;
}

function formatDraftPrompt(t, missing) {
  if (missing === 'area') return t('voice.replies.requestAskArea');
  if (missing === 'vehicle') return t('voice.replies.requestAskVehicle');
  return t('voice.replies.requestAskDuration');
}

function formatDraftReadback(t, draft) {
  const budgetText =
    draft.budgetInr !== null && draft.budgetInr !== undefined
      ? t('voice.replies.budgetPart', { amount: draft.budgetInr })
      : t('voice.replies.noBudgetPart');
  return t('voice.replies.requestConfirmReadback', {
    area: t(`areas.${draft.area}`, { defaultValue: draft.area }),
    vehicle: formatVehicleLabel(t, draft.vehicle),
    duration: draft.durationMinutes,
    budget: budgetText,
  });
}

function errorReplyForAction(t, errorCode) {
  switch (errorCode) {
    case 'auth_required':
      return t('voice.replies.signInRequired');
    case 'role_forbidden':
      return t('voice.replies.roleForbidden');
    case 'not_configured':
      return t('voice.replies.demoReadOnly');
    case 'qr_invalid':
      return t('voice.replies.qrInvalid');
    case 'duplicate_action':
      return t('voice.replies.duplicateAction');
    default:
      return t(voiceErrorMessageKey(errorCode));
  }
}

/**
 * Processes one user utterance or typed message through:
 *   1. Pending confirmation check (strict yes/no; rejects ambiguous replies)
 *   2. Active draft slot-filling (for parking requests)
 *   3. Optional external server AI adapter (if configured) -> local NLU fallback
 *   4. Allowlisted backend action execution via existing ParkSmart services
 *   5. Natural localized response generation (`en`, `hi`, `mr`)
 */
export async function processConversationTurn(args) {
  const aiMeta = { aiStatus: null, aiErrorCode: null };
  const res = await processConversationTurnInner(args, aiMeta);
  if (res && typeof res === 'object') {
    const providerConfigured = defaultConversationProvider.isConfigured();
    return {
      aiStatus: res.aiStatus ?? aiMeta.aiStatus ?? (providerConfigured ? 'connected' : 'local'),
      aiErrorCode: res.aiErrorCode ?? aiMeta.aiErrorCode ?? null,
      ...res,
    };
  }
  return res;
}

async function processConversationTurnInner({
  text,
  lang = 'en',
  context = createInitialConversationContext(),
  auth = {},
  t,
  requestLocation,
  currentLocation = null,
  signal,
}, aiMeta) {
  const input = String(text || '').trim();
  const nextContext = { ...context, turnCount: (context.turnCount || 0) + 1 };

  if (!input) {
    return {
      reply: t('voice.replies.didNotCatch'),
      context: nextContext,
      intent: INTENT_IDS.CLARIFY,
      actionResult: null,
      navigateTo: null,
      pendingAction: nextContext.pendingAction,
    };
  }

  // 1. Handle explicit confirmation for a pending consequential action
  if (nextContext.pendingAction) {
    const decision = parseConfirmation(input);
    const pending = nextContext.pendingAction;

    if (decision === 'ambiguous') {
      return {
        reply: t('voice.replies.confirmUnclear'),
        context: nextContext,
        intent: pending.intent,
        actionResult: null,
        navigateTo: null,
        pendingAction: pending,
      };
    }

    if (decision === 'no') {
      nextContext.pendingAction = null;
      nextContext.draftRequest = null;
      return {
        reply: t('voice.replies.actionCancelled'),
        context: nextContext,
        intent: pending.intent,
        actionResult: { cancelled: true },
        navigateTo: null,
        pendingAction: null,
      };
    }

    // decision === 'yes' -> execute allowlisted backend action once
    nextContext.pendingAction = null;
    nextContext.draftRequest = null;
    try {
      const result = await executeVoiceAction(pending.intent, pending.params, auth, {
        idempotencyKey: pending.id,
      });
      if (!result.ok) {
        return {
          reply: errorReplyForAction(t, result.errorCode),
          context: nextContext,
          intent: pending.intent,
          actionResult: result,
          navigateTo: null,
          pendingAction: null,
        };
      }
      if (pending.intent === INTENT_IDS.CREATE_PARKING_REQUEST) {
        return {
          reply: t('voice.replies.requestSubmitted', {
            area: t(`areas.${pending.params.area}`, { defaultValue: pending.params.area }),
            vehicle: formatVehicleLabel(t, pending.params.vehicle),
          }),
          context: nextContext,
          intent: pending.intent,
          actionResult: result,
          navigateTo: '/requests',
          pendingAction: null,
        };
      }
      if (pending.intent === INTENT_IDS.ACCEPT_OFFER) {
        return {
          reply: t('voice.replies.offerAccepted'),
          context: nextContext,
          intent: pending.intent,
          actionResult: result,
          navigateTo: '/requests',
          pendingAction: null,
        };
      }
      if (pending.intent === INTENT_IDS.REJECT_OFFER) {
        return {
          reply: t('voice.replies.offerRejected'),
          context: nextContext,
          intent: pending.intent,
          actionResult: result,
          navigateTo: '/requests',
          pendingAction: null,
        };
      }
    } catch (err) {
      return {
        reply: t(voiceErrorMessageKey(err)),
        context: nextContext,
        intent: pending.intent,
        actionResult: { ok: false, error: err },
        navigateTo: null,
        pendingAction: null,
      };
    }
  }

  // 2. Continue multi-turn slot filling if a parking request draft is active
  if (nextContext.draftRequest) {
    const cancelCheck = parseConfirmation(input);
    if (cancelCheck === 'no') {
      nextContext.draftRequest = null;
      return {
        reply: t('voice.replies.actionCancelled'),
        context: nextContext,
        intent: INTENT_IDS.CREATE_PARKING_REQUEST,
        actionResult: { cancelled: true },
        navigateTo: null,
        pendingAction: null,
      };
    }
    const extracted = extractParams(input);
    const updatedDraft = {
      ...nextContext.draftRequest,
      area: extracted.area || nextContext.draftRequest.area,
      vehicle: extracted.vehicle || nextContext.draftRequest.vehicle,
      durationMinutes: extracted.durationMinutes || nextContext.draftRequest.durationMinutes,
      budgetInr: extracted.budgetInr !== null ? extracted.budgetInr : nextContext.draftRequest.budgetInr,
    };
    const missing = nextMissingRequestParam(updatedDraft);
    if (missing) {
      nextContext.draftRequest = updatedDraft;
      return {
        reply: formatDraftPrompt(t, missing),
        context: nextContext,
        intent: INTENT_IDS.CREATE_PARKING_REQUEST,
        actionResult: null,
        navigateTo: null,
        pendingAction: null,
      };
    }
    nextContext.draftRequest = null;
    nextContext.pendingAction = {
      id: `req-${Date.now()}`,
      intent: INTENT_IDS.CREATE_PARKING_REQUEST,
      params: updatedDraft,
      summary: formatDraftReadback(t, updatedDraft),
    };
    return {
      reply: nextContext.pendingAction.summary,
      context: nextContext,
      intent: INTENT_IDS.CREATE_PARKING_REQUEST,
      actionResult: null,
      navigateTo: null,
      pendingAction: nextContext.pendingAction,
    };
  }

  // 3. Interpret through configured ConversationProvider (proxy AI + validated local fallback)
  const classified = await defaultConversationProvider.interpret({
    text: input,
    lang,
    context: nextContext,
    signal,
  });

  const aiStatus = classified?.aiStatus || (defaultConversationProvider.isConfigured() ? 'connected' : 'local');
  const aiErrorCode = classified?.aiErrorCode || null;
  aiMeta.aiStatus = aiStatus;
  aiMeta.aiErrorCode = aiErrorCode;
  const intent = classified?.intent || INTENT_IDS.CLARIFY;
  const params = classified?.params || {};
  const withAiMeta = (payload) => ({ aiStatus, aiErrorCode, ...payload });

  // Remember vehicle preference inside conversation context
  if (params.vehicle) nextContext.lastVehicle = params.vehicle;

  // 4. Route intent to appropriate ParkSmart workflow
  try {
    switch (intent) {
      case INTENT_IDS.GREETING:
        return withAiMeta({
          reply: classified?.reply || t('voice.replies.greeting'),
          context: nextContext,
          intent,
          actionResult: null,
          navigateTo: null,
          pendingAction: null,
        });

      case INTENT_IDS.GENERAL_HELP:
        return withAiMeta({
          reply: classified?.reply || t('voice.replies.generalHelp'),
          context: nextContext,
          intent,
          actionResult: null,
          navigateTo: null,
          pendingAction: null,
        });

      case INTENT_IDS.CLARIFY:
        return withAiMeta({
          reply: classified?.reply || t('voice.replies.clarify'),
          context: nextContext,
          intent,
          actionResult: null,
          navigateTo: null,
          pendingAction: null,
        });

      case INTENT_IDS.FIND_NEARBY_PARKING: {
        let loc = currentLocation;
        let locationDenied = false;
        if (!loc && typeof requestLocation === 'function') {
          // Bound geolocation wait so voice replies never stall 12s on a pending prompt
          loc = await withQuickTimeout(requestLocation(), GEO_VOICE_TIMEOUT_MS);
          if (!loc) locationDenied = true;
        }
        const vehicle = params.vehicle || nextContext.lastVehicle || auth?.profile?.preferred_vehicle || '2w';
        const result = await executeVoiceAction(intent, { ...params, vehicle }, auth, { userLocation: loc });
        if (!result.ok) {
          return { reply: errorReplyForAction(t, result.errorCode), context: nextContext, intent, actionResult: result, navigateTo: null, pendingAction: null, aiStatus, aiErrorCode };
        }
        const zones = result.data.zones || [];
        nextContext.lastResults = zones;
        if (zones[0]) nextContext.lastZoneId = zones[0].id;
        nextContext.lastVehicle = vehicle;

        if (!zones.length) {
          return { reply: t('voice.replies.noZonesFound'), context: nextContext, intent, actionResult: result, navigateTo: null, pendingAction: null, aiStatus, aiErrorCode };
        }

        const list = zones.map((z) => summarizeZoneLine(t, z)).join('. ');
        const prefix = locationDenied
          ? t('voice.replies.locationDeniedFallback')
          : result.data.usedLocation
            ? t('voice.replies.nearbyFound', { count: zones.length })
            : t('voice.replies.askLocationWithTop');
        const demoNote = result.isDemo ? ` ${t('voice.replies.demoNote')}` : '';
        return {
          reply: `${prefix} ${list}.${demoNote}`,
          context: nextContext,
          intent,
          actionResult: result,
          navigateTo: '/',
          pendingAction: null,
          aiStatus,
          aiErrorCode,
        };
      }

      case INTENT_IDS.SEARCH_PARKING_LOCATION: {
        const vehicle = params.vehicle || nextContext.lastVehicle || auth?.profile?.preferred_vehicle || '2w';
        const area = params.area || null;
        if (!area && !params.query) {
          return { reply: t('voice.replies.askLocation'), context: nextContext, intent, actionResult: null, navigateTo: null, pendingAction: null };
        }
        const result = await executeVoiceAction(intent, { area, query: params.query, vehicle }, auth, {
          userLocation: currentLocation,
        });
        if (!result.ok) {
          return { reply: errorReplyForAction(t, result.errorCode), context: nextContext, intent, actionResult: result, navigateTo: null, pendingAction: null };
        }
        const zones = result.data.zones || [];
        if (area) nextContext.lastArea = area;
        nextContext.lastResults = zones;
        if (zones[0]) nextContext.lastZoneId = zones[0].id;

        if (!zones.length) {
          return {
            reply: t('voice.replies.noZonesInArea', { area: t(`areas.${area}`, { defaultValue: area || '' }) }),
            context: nextContext,
            intent,
            actionResult: result,
            navigateTo: null,
            pendingAction: null,
          };
        }

        const list = zones.slice(0, 3).map((z) => summarizeZoneLine(t, z)).join('. ');
        const demoNote = result.isDemo ? ` ${t('voice.replies.demoNote')}` : '';
        return {
          reply: `${t('voice.replies.areaResults', {
            count: result.data.totalFound,
            area: t(`areas.${area}`, { defaultValue: area }),
            vehicle: formatVehicleLabel(t, vehicle),
          })} ${list}.${demoNote}`,
          context: nextContext,
          intent,
          actionResult: result,
          navigateTo: zones[0] ? `/lane/${zones[0].id}` : '/',
          pendingAction: null,
        };
      }

      case INTENT_IDS.CHECK_PARKING_AVAILABILITY: {
        const result = await executeVoiceAction(intent, params, auth, {
          userLocation: currentLocation,
          lastResults: nextContext.lastResults,
          lastZoneId: nextContext.lastZoneId,
        });
        if (!result.ok) {
          return { reply: errorReplyForAction(t, result.errorCode), context: nextContext, intent, actionResult: result, navigateTo: null, pendingAction: null };
        }
        const zone = result.data.zone;
        if (!zone) {
          return { reply: t('voice.replies.noZonesFound'), context: nextContext, intent, actionResult: result, navigateTo: null, pendingAction: null };
        }
        nextContext.lastZoneId = zone.id;
        nextContext.lastArea = zone.area;
        const freshPart = zone.availabilityAgeMinutes !== null && zone.availabilityStatus !== 'unknown'
          ? t('voice.replies.reportedMinutesAgo', { count: Math.max(1, zone.availabilityAgeMinutes) })
          : t('voice.replies.availabilityUnconfirmed');
        const demoNote = result.isDemo ? ` ${t('voice.replies.demoNote')}` : '';
        return {
          reply: `${t('voice.replies.zoneDetail', {
            name: zone.name,
            area: t(`areas.${zone.area}`, { defaultValue: zone.area }),
            legal: formatLegalShort(t, zone),
            availability: formatAvailabilityLabel(t, zone.availabilityStatus),
            freshness: freshPart,
            trust: zone.trustScore,
            c2w: zone.capacity2w,
            c4w: zone.capacity4w,
          })}${demoNote}`,
          context: nextContext,
          intent,
          actionResult: result,
          navigateTo: `/lane/${zone.id}`,
          pendingAction: null,
        };
      }

      case INTENT_IDS.CHECK_ACCESSIBLE_PARKING: {
        const result = await executeVoiceAction(intent, params, auth, { userLocation: currentLocation });
        if (!result.ok) {
          return { reply: errorReplyForAction(t, result.errorCode), context: nextContext, intent, actionResult: result, navigateTo: null, pendingAction: null };
        }
        const demoNote = result.isDemo ? ` ${t('voice.replies.demoNote')}` : '';
        return {
          reply: `${t('voice.replies.accessibilityUnavailable')}${demoNote}`,
          context: nextContext,
          intent,
          actionResult: result,
          navigateTo: '/',
          pendingAction: null,
        };
      }

      case INTENT_IDS.EXPLAIN_PARKING_FEES: {
        const result = await executeVoiceAction(intent, params, auth);
        const offers = result.data?.offerPrices || [];
        if (offers.length > 0) {
          const offerSummary = offers
            .map((o) => t('voice.replies.offerPriceItem', { zone: o.zoneName || o.area, price: o.priceInr }))
            .join(', ');
          return {
            reply: `${t('voice.replies.feesNoFixedTable')} ${t('voice.replies.feesWithOffers', { offers: offerSummary })}`,
            context: nextContext,
            intent,
            actionResult: result,
            navigateTo: '/requests',
            pendingAction: null,
          };
        }
        return {
          reply: t('voice.replies.feesNoFixedTable'),
          context: nextContext,
          intent,
          actionResult: result,
          navigateTo: null,
          pendingAction: null,
        };
      }

      case INTENT_IDS.CHECK_CONCESSION_STATUS: {
        const result = await executeVoiceAction(intent, params, auth);
        return {
          reply: t('voice.replies.concessionsUnavailable'),
          context: nextContext,
          intent,
          actionResult: result,
          navigateTo: null,
          pendingAction: null,
        };
      }

      case INTENT_IDS.RESOLVE_QR: {
        const result = await executeVoiceAction(intent, params, auth);
        if (!result.ok) {
          return { reply: errorReplyForAction(t, result.errorCode), context: nextContext, intent, actionResult: result, navigateTo: null, pendingAction: null };
        }
        if (!result.data.hasToken) {
          return {
            reply: t('voice.replies.qrHowToScan'),
            context: nextContext,
            intent,
            actionResult: result,
            navigateTo: '/scan',
            pendingAction: null,
          };
        }
        const zone = result.data.zone;
        nextContext.lastZoneId = zone.id;
        return {
          reply: t('voice.replies.qrResolved', {
            name: zone.name,
            area: t(`areas.${zone.area}`, { defaultValue: zone.area }),
            legal: formatLegalShort(t, zone),
          }),
          context: nextContext,
          intent,
          actionResult: result,
          navigateTo: `/lane/${zone.id}`,
          pendingAction: null,
        };
      }

      case INTENT_IDS.CREATE_PARKING_REQUEST: {
        if (!auth?.role) {
          return { reply: t('voice.replies.signInRequired'), context: nextContext, intent, actionResult: { ok: false, errorCode: 'auth_required' }, navigateTo: '/login', pendingAction: null };
        }
        const draft = {
          area: params.area || nextContext.lastArea || null,
          vehicle: params.vehicle || nextContext.lastVehicle || null,
          durationMinutes: params.durationMinutes || null,
          budgetInr: params.budgetInr ?? null,
        };
        const missing = nextMissingRequestParam(draft);
        if (missing) {
          nextContext.draftRequest = draft;
          return {
            reply: formatDraftPrompt(t, missing),
            context: nextContext,
            intent,
            actionResult: null,
            navigateTo: null,
            pendingAction: null,
          };
        }
        nextContext.pendingAction = {
          id: `req-${Date.now()}`,
          intent: INTENT_IDS.CREATE_PARKING_REQUEST,
          params: draft,
          summary: formatDraftReadback(t, draft),
        };
        return {
          reply: nextContext.pendingAction.summary,
          context: nextContext,
          intent,
          actionResult: null,
          navigateTo: null,
          pendingAction: nextContext.pendingAction,
        };
      }

      case INTENT_IDS.CHECK_REQUEST_STATUS: {
        const result = await executeVoiceAction(intent, params, auth);
        if (!result.ok) {
          return { reply: errorReplyForAction(t, result.errorCode), context: nextContext, intent, actionResult: result, navigateTo: result.errorCode === 'auth_required' ? '/login' : null, pendingAction: null };
        }
        const requests = result.data.requests || [];
        if (!requests.length) {
          return { reply: t('voice.replies.noRequests'), context: nextContext, intent, actionResult: result, navigateTo: '/request-parking', pendingAction: null };
        }
        const latest = requests[0];
        const offersCount = (latest.parking_request_offers || []).length;
        return {
          reply: t('voice.replies.requestStatusSummary', {
            count: requests.length,
            area: t(`areas.${latest.area}`, { defaultValue: latest.area }),
            status: latest.status,
            offers: offersCount,
          }),
          context: nextContext,
          intent,
          actionResult: result,
          navigateTo: '/requests',
          pendingAction: null,
        };
      }

      case INTENT_IDS.VIEW_OFFERS: {
        const result = await executeVoiceAction(intent, params, auth);
        if (!result.ok) {
          return { reply: errorReplyForAction(t, result.errorCode), context: nextContext, intent, actionResult: result, navigateTo: result.errorCode === 'auth_required' ? '/login' : null, pendingAction: null };
        }
        const offers = result.data.offers || [];
        nextContext.lastOffers = offers;
        if (!offers.length) {
          return { reply: t('voice.replies.noOffers'), context: nextContext, intent, actionResult: result, navigateTo: '/requests', pendingAction: null };
        }
        const summary = offers
          .slice(0, 3)
          .map((o, idx) =>
            t('voice.replies.offerDetailItem', {
              index: idx + 1,
              zone: o.zoneName || o.zoneArea,
              price: o.estimatedPriceInr !== null && o.estimatedPriceInr !== undefined ? `₹${o.estimatedPriceInr}` : t('voice.replies.priceNotSpecified'),
              status: o.status,
            }),
          )
          .join('. ');
        return {
          reply: `${t('voice.replies.offersFound', { count: offers.length })} ${summary}.`,
          context: nextContext,
          intent,
          actionResult: result,
          navigateTo: '/requests',
          pendingAction: null,
        };
      }

      case INTENT_IDS.ACCEPT_OFFER:
      case INTENT_IDS.REJECT_OFFER: {
        if (!auth?.role) {
          return { reply: t('voice.replies.signInRequired'), context: nextContext, intent, actionResult: { ok: false, errorCode: 'auth_required' }, navigateTo: '/login', pendingAction: null };
        }
        let offers = nextContext.lastOffers || [];
        if (!offers.length) {
          const loaded = await executeVoiceAction(INTENT_IDS.VIEW_OFFERS, {}, auth);
          if (!loaded.ok) {
            return { reply: errorReplyForAction(t, loaded.errorCode), context: nextContext, intent, actionResult: loaded, navigateTo: null, pendingAction: null };
          }
          offers = loaded.data.offers || [];
          nextContext.lastOffers = offers;
        }
        const pendingOffers = offers.filter((o) => o.status === 'pending');
        if (!pendingOffers.length) {
          return { reply: t('voice.replies.noPendingOffers'), context: nextContext, intent, actionResult: null, navigateTo: '/requests', pendingAction: null };
        }
        const idx = params.ordinalIndex !== null && params.ordinalIndex !== undefined ? params.ordinalIndex : 0;
        const targetOffer = pendingOffers[idx] || pendingOffers[0];
        const confirmKey = intent === INTENT_IDS.ACCEPT_OFFER ? 'voice.replies.confirmAcceptOffer' : 'voice.replies.confirmRejectOffer';
        const priceLabel = targetOffer.estimatedPriceInr !== null && targetOffer.estimatedPriceInr !== undefined
          ? `₹${targetOffer.estimatedPriceInr}`
          : t('voice.replies.priceNotSpecified');
        const summary = t(confirmKey, {
          zone: targetOffer.zoneName || targetOffer.zoneArea,
          price: priceLabel,
        });
        nextContext.pendingAction = {
          id: `offer-${targetOffer.id}-${intent}`,
          intent,
          params: { offerId: targetOffer.id },
          summary,
        };
        return {
          reply: summary,
          context: nextContext,
          intent,
          actionResult: null,
          navigateTo: null,
          pendingAction: nextContext.pendingAction,
        };
      }

      case INTENT_IDS.CHECK_NOTIFICATIONS: {
        const result = await executeVoiceAction(intent, params, auth);
        if (!result.ok) {
          return { reply: errorReplyForAction(t, result.errorCode), context: nextContext, intent, actionResult: result, navigateTo: result.errorCode === 'auth_required' ? '/login' : null, pendingAction: null };
        }
        return {
          reply: result.data.unreadCount > 0
            ? t('voice.replies.notificationsUnread', { count: result.data.unreadCount })
            : t('voice.replies.notificationsNone'),
          context: nextContext,
          intent,
          actionResult: result,
          navigateTo: '/notifications',
          pendingAction: null,
        };
      }

      case INTENT_IDS.CONTRIBUTOR_HELP: {
        const result = await executeVoiceAction(intent, params, auth);
        const stats = result.data?.stats;
        const base = t('voice.replies.contributorHelp');
        const extra = stats
          ? ` ${t('voice.replies.contributorStats', { total: stats.totalSubmissions, pending: stats.pendingSubmissions })}`
          : '';
        return {
          reply: `${base}${extra}`,
          context: nextContext,
          intent,
          actionResult: result,
          navigateTo: ['contributor', 'partner', 'admin'].includes(auth?.role) ? '/contributor' : null,
          pendingAction: null,
        };
      }

      case INTENT_IDS.ADMIN_HELP: {
        const result = await executeVoiceAction(intent, params, auth);
        if (!result.ok) {
          return { reply: errorReplyForAction(t, result.errorCode), context: nextContext, intent, actionResult: result, navigateTo: null, pendingAction: null };
        }
        const stats = result.data?.stats;
        const qrCount = result.data?.qrCount;
        const extra = stats
          ? ` ${t('voice.replies.adminStats', { pending: stats.pending_submissions ?? 0, complaints: stats.open_complaints ?? 0, qr: qrCount ?? 0 })}`
          : '';
        return {
          reply: `${t('voice.replies.adminHelp')}${extra}`,
          context: nextContext,
          intent,
          actionResult: result,
          navigateTo: '/admin',
          pendingAction: null,
        };
      }

      default:
        return {
          reply: t('voice.replies.clarify'),
          context: nextContext,
          intent: INTENT_IDS.CLARIFY,
          actionResult: null,
          navigateTo: null,
          pendingAction: null,
        };
    }
  } catch (err) {
    return {
      reply: t(voiceErrorMessageKey(err)),
      context: nextContext,
      intent,
      actionResult: { ok: false, error: err },
      navigateTo: null,
      pendingAction: null,
    };
  }
}
