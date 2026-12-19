import { useEffect, useState } from 'react';
import { Activity, AlertCircle, RefreshCw, Sparkles, Trash2, VolumeX, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Z_INDEX } from '../../constants/zIndex';
import { cn } from '../../utils/format';
import { VOICE_LOCALES } from '../../utils/voiceLanguageConfig';
import VoiceWaveform from './VoiceWaveform';
import VoiceLanguageSelector from './LanguageSelector';
import TranscriptView from './TranscriptView';
import VoiceControls from './VoiceControls';
import VoiceDiagnosticsPanel from './VoiceDiagnosticsPanel';

const STATE_TONE = {
  idle: 'bg-surface-bg text-ink-soft',
  requesting_permission: 'bg-warn-soft text-warn',
  listening: 'bg-brand-mint text-brand-deep',
  transcribing: 'bg-brand-mint text-brand-deep',
  processing_speech: 'bg-warn-soft text-warn',
  generating_response: 'bg-warn-soft text-warn',
  speaking: 'bg-ok-soft text-ok',
  paused: 'bg-warn-soft text-warn',
  error: 'bg-danger-soft text-danger',
  unsupported: 'bg-danger-soft text-danger',
};

/**
 * Responsive ParkSmart AI Voice Assistant panel.
 * Desktop/tablet: floating card in the bottom-right corner.
 * Mobile: full-width bottom sheet staying within the viewport (no overflow).
 */
export default function VoiceAssistantPanel({ assistant }) {
  const { t } = useTranslation();
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const {
    open,
    lang,
    muted,
    assistantState,
    messages,
    interimTranscript,
    errorKey,
    languageHint,
    pendingAction,
    recognitionSupported,
    synthesisSupported,
    voiceInfo,
    canReplay,
    isSpeaking,
    isListening,
    diagnostics,
    closePanel,
    startListening,
    stopListening,
    stopSpeaking,
    replayLast,
    sendMessage,
    changeLanguage,
    toggleMute,
    clearConversation,
    confirmPending,
    openSuggestedLink,
    dismissError,
    dismissLanguageHint,
  } = assistant;

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closePanel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, closePanel]);

  if (!open) return null;

  const missingVoiceForLocale = synthesisSupported && !muted && !voiceInfo.available;

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={t('voice.assistantName')}
      style={{ zIndex: Z_INDEX.MODAL }}
      className={cn(
        'fixed inset-x-2 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] flex max-h-[min(78dvh,620px)] flex-col overflow-hidden rounded-2xl border border-surface-line bg-white shadow-lift',
        'sm:inset-x-auto sm:right-5 sm:w-[390px] sm:max-w-[calc(100vw-2.5rem)] lg:bottom-5',
      )}
    >
      {/* Header */}
      <header className="flex items-center justify-between gap-2 border-b border-surface-line bg-brand-deep px-4 py-3 text-white">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-teal text-white">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold leading-tight">{t('voice.assistantName')}</h2>
            <p className="truncate text-[11px] text-brand-mint/90">
              {VOICE_LOCALES[lang]?.nativeLabel}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setShowDiagnostics((v) => !v)}
            aria-pressed={showDiagnostics}
            aria-label={t('voice.diagnostics.toggle')}
            title={t('voice.diagnostics.toggle')}
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal',
              showDiagnostics ? 'bg-white/20 text-white' : 'text-white/80 hover:bg-white/15 hover:text-white',
            )}
          >
            <Activity className="h-4 w-4" aria-hidden="true" />
          </button>
          {messages.length > 0 ? (
            <button
              type="button"
              onClick={clearConversation}
              aria-label={t('voice.clearConversation')}
              title={t('voice.clearConversation')}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-white/80 transition hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={closePanel}
            aria-label={t('voice.closeAssistant')}
            title={t('voice.closeAssistant')}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-white/80 transition hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Status + explicit language selector bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-line/70 bg-surface-bg/70 px-3 py-2">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
              STATE_TONE[assistantState] || STATE_TONE.idle,
            )}
          >
            {t(`voice.states.${assistantState}`)}
          </span>
          <VoiceWaveform state={assistantState} className="h-5" />
        </div>
        <VoiceLanguageSelector lang={lang} onChange={changeLanguage} />
      </div>

      {/* Collapsible developer diagnostics panel */}
      {showDiagnostics ? (
        <VoiceDiagnosticsPanel diagnostics={diagnostics} onClose={() => setShowDiagnostics(false)} />
      ) : null}

      {/* Unsupported browser / speech fallback banner */}
      {!recognitionSupported ? (
        <div className="flex items-start gap-2 border-b border-warn/25 bg-warn-soft/80 px-3 py-2 text-xs text-ink">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
          <p>{t('voice.errors.unsupportedRecognition')}</p>
        </div>
      ) : null}

      {/* Missing TTS voice banner */}
      {missingVoiceForLocale ? (
        <div className="flex items-start gap-2 border-b border-warn/25 bg-warn-soft/60 px-3 py-2 text-xs text-ink">
          <VolumeX className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
          <p>{t('voice.voiceUnavailableBanner', { language: VOICE_LOCALES[lang]?.nativeLabel })}</p>
        </div>
      ) : null}

      {/* Best-effort language switch suggestion (never silent) */}
      {languageHint ? (
        <div className="flex items-center justify-between gap-2 border-b border-brand-teal/20 bg-brand-mint/70 px-3 py-2 text-xs text-brand-deep">
          <span>{t('voice.languageHint', { language: VOICE_LOCALES[languageHint]?.nativeLabel })}</span>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => changeLanguage(languageHint)}
              className="rounded-lg bg-brand px-2 py-1 text-[11px] font-semibold text-white hover:bg-brand-deep"
            >
              {t('voice.switchLanguage')}
            </button>
            <button
              type="button"
              onClick={dismissLanguageHint}
              aria-label={t('common.dismiss')}
              className="rounded-lg p-1 text-brand-deep/70 hover:bg-white/60"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Error banner with retry */}
      {errorKey ? (
        <div role="alert" className="flex items-center justify-between gap-2 border-b border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">
          <span className="flex min-w-0 items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="break-words">{t(errorKey)}</span>
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {recognitionSupported ? (
              <button
                type="button"
                onClick={startListening}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-danger shadow-sm hover:bg-danger/10"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                {t('common.retry')}
              </button>
            ) : null}
            <button
              type="button"
              onClick={dismissError}
              aria-label={t('common.dismiss')}
              className="rounded-lg p-1 hover:bg-danger/10"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Transcript & messages */}
      <TranscriptView
        messages={messages}
        interimTranscript={interimTranscript}
        isGenerating={assistantState === 'generating_response'}
        pendingAction={pendingAction}
        onConfirmPending={confirmPending}
        onQuickPrompt={(prompt) => sendMessage(prompt, { viaVoice: false })}
        onNavigate={openSuggestedLink}
      />

      {/* Voice + text controls */}
      <VoiceControls
        assistantState={assistantState}
        recognitionSupported={recognitionSupported}
        synthesisSupported={synthesisSupported}
        isListening={isListening}
        isSpeaking={isSpeaking}
        canReplay={canReplay}
        muted={muted}
        onStartListening={startListening}
        onStopListening={stopListening}
        onStopSpeaking={stopSpeaking}
        onReplay={replayLast}
        onToggleMute={toggleMute}
        onSendText={(text) => sendMessage(text, { viaVoice: false })}
      />
    </section>
  );
}
