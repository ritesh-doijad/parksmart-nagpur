import { useState } from 'react';
import { Mic, MicOff, RotateCcw, Send, Square, Volume2, VolumeX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../utils/format';

/**
 * Voice and text interaction controls:
 * - Start / Stop microphone listening
 * - Stop speaking immediately
 * - Replay last spoken response
 * - Mute / unmute voice output
 * - Text input fallback (always available)
 */
export default function VoiceControls({
  assistantState,
  recognitionSupported,
  synthesisSupported,
  isListening,
  isSpeaking,
  canReplay,
  muted,
  onStartListening,
  onStopListening,
  onStopSpeaking,
  onReplay,
  onToggleMute,
  onSendText,
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const isGenerating = assistantState === 'generating_response';
  const isRequesting = assistantState === 'requesting_permission';

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || isGenerating) return;
    setDraft('');
    onSendText?.(clean);
  };

  return (
    <div className="border-t border-surface-line bg-white px-3 py-3">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {isSpeaking ? (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-danger px-3 text-xs font-semibold text-white transition hover:bg-[#a51f1f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
            >
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              {t('voice.stopSpeaking')}
            </button>
          ) : canReplay && synthesisSupported && !muted ? (
            <button
              type="button"
              onClick={onReplay}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-surface-line bg-surface-bg px-3 text-xs font-semibold text-ink-soft transition hover:border-brand-teal hover:text-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {t('voice.replayLast')}
            </button>
          ) : null}

          {synthesisSupported ? (
            <button
              type="button"
              onClick={onToggleMute}
              aria-pressed={muted}
              aria-label={muted ? t('voice.unmuteAudio') : t('voice.muteAudio')}
              title={muted ? t('voice.unmuteAudio') : t('voice.muteAudio')}
              className={cn(
                'flex h-[38px] w-[38px] items-center justify-center rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal',
                muted
                  ? 'border-danger/30 bg-danger-soft text-danger'
                  : 'border-surface-line bg-surface-bg text-ink-soft hover:border-brand-teal hover:text-brand-deep',
              )}
            >
              {muted ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={isListening ? onStopListening : onStartListening}
          disabled={!recognitionSupported || isGenerating || isRequesting}
          aria-pressed={isListening}
          aria-label={isListening ? t('voice.stopListening') : t('voice.startListening')}
          className={cn(
            'inline-flex min-h-[42px] items-center gap-2 rounded-full px-4 text-xs font-bold transition',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2',
            'disabled:cursor-not-allowed disabled:opacity-50',
            isListening
              ? 'bg-danger text-white shadow-lift ring-4 ring-danger/20'
              : 'bg-brand text-white shadow-sm hover:bg-brand-deep',
          )}
        >
          {!recognitionSupported ? (
            <>
              <MicOff className="h-4 w-4" aria-hidden="true" />
              {t('voice.micUnsupported')}
            </>
          ) : isListening ? (
            <>
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              {t('voice.stopListening')}
            </>
          ) : (
            <>
              <Mic className="h-4 w-4" aria-hidden="true" />
              {t('voice.startListening')}
            </>
          )}
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <label htmlFor="ps-voice-text-input" className="sr-only">
          {t('voice.textInputLabel')}
        </label>
        <input
          id="ps-voice-text-input"
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t('voice.textInputPlaceholder')}
          maxLength={300}
          className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-surface-line bg-surface-bg px-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand-teal focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-teal/30"
        />
        <button
          type="submit"
          disabled={!draft.trim() || isGenerating}
          aria-label={t('voice.sendMessage')}
          className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-brand-teal text-white transition hover:bg-brand-tealDark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
