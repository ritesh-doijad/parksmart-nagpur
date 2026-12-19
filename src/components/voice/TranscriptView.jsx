import { useEffect, useRef } from 'react';
import { ArrowRight, Check, Mic, Sparkles, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../utils/format';
import { Button } from '../common/ui';

/**
 * Conversation history, live interim transcript, empty-state quick prompts,
 * and explicit confirmation buttons for consequential backend actions.
 */
export default function TranscriptView({
  messages = [],
  interimTranscript = '',
  isGenerating = false,
  pendingAction = null,
  onConfirmPending,
  onQuickPrompt,
  onNavigate,
}) {
  const { t } = useTranslation();
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [messages.length, interimTranscript, isGenerating, pendingAction]);

  const quickPrompts = [
    t('voice.quickPrompts.nearby'),
    t('voice.quickPrompts.sitabuldi'),
    t('voice.quickPrompts.fees'),
    t('voice.quickPrompts.qr'),
  ];

  return (
    <div
      className="flex-1 space-y-3 overflow-y-auto px-4 py-3"
      role="log"
      aria-live="polite"
      aria-label={t('voice.transcriptLabel')}
    >
      {messages.length === 0 && !interimTranscript ? (
        <div className="flex flex-col items-center py-4 text-center">
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-brand-mint text-brand">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-ink">{t('voice.emptyTitle')}</p>
          <p className="mt-1 max-w-[260px] text-xs text-ink-muted">{t('voice.emptySubtitle')}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onQuickPrompt?.(prompt)}
                className="min-h-[34px] rounded-full border border-surface-line bg-surface-bg px-3 py-1 text-xs font-medium text-ink-soft transition hover:border-brand-teal hover:bg-brand-mint hover:text-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {messages.map((msg) => {
        const isUser = msg.role === 'user';
        return (
          <div
            key={msg.id}
            className={cn('flex flex-col gap-1', isUser ? 'items-end' : 'items-start')}
          >
            <div
              className={cn(
                'max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words',
                isUser
                  ? 'rounded-br-md bg-brand text-white'
                  : msg.isError
                    ? 'rounded-bl-md border border-danger/30 bg-danger-soft text-danger'
                    : 'rounded-bl-md border border-surface-line/80 bg-surface-bg text-ink',
              )}
            >
              <p className="whitespace-pre-wrap">{msg.text}</p>
              {isUser && msg.viaVoice ? (
                <span className="mt-1 inline-flex items-center gap-1 text-[10px] opacity-80">
                  <Mic className="h-3 w-3" aria-hidden="true" />
                  {t('voice.spokenTag')}
                </span>
              ) : null}
            </div>
            {!isUser && msg.navigateTo ? (
              <button
                type="button"
                onClick={() => onNavigate?.(msg.navigateTo)}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand transition hover:bg-brand-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
              >
                {t('voice.openPage')}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        );
      })}

      {interimTranscript ? (
        <div className="flex items-end justify-end">
          <div className="max-w-[88%] rounded-2xl rounded-br-md border border-dashed border-brand-teal bg-brand-mint/60 px-3.5 py-2 text-sm italic text-brand-deep">
            <span className="sr-only">{t('voice.liveTranscriptLabel')}: </span>
            {interimTranscript}
          </div>
        </div>
      ) : null}

      {isGenerating ? (
        <div className="flex items-start">
          <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md border border-surface-line bg-surface-bg px-3.5 py-2 text-xs font-medium text-ink-muted">
            <span className="h-2 w-2 animate-ping rounded-full bg-brand-teal" aria-hidden="true" />
            {t('voice.states.generating_response')}
          </div>
        </div>
      ) : null}

      {pendingAction ? (
        <div className="rounded-xl border border-warn/30 bg-warn-soft/70 p-3">
          <p className="text-xs font-semibold text-ink">{t('voice.confirmTitle')}</p>
          <div className="mt-2 flex gap-2">
            <Button
              size="sm"
              variant="primary"
              icon={Check}
              onClick={() => onConfirmPending?.(true)}
            >
              {t('voice.confirmButton')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              icon={X}
              onClick={() => onConfirmPending?.(false)}
            >
              {t('voice.cancelButton')}
            </Button>
          </div>
        </div>
      ) : null}

      <div ref={bottomRef} />
    </div>
  );
}
