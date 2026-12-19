import { Activity, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * Developer-accessible Voice Pipeline Diagnostics Panel.
 * Helps pinpoint failures across microphone permission, STT, AI backend, and TTS.
 * Displays zero API keys, credentials, or personal user data.
 */
export default function VoiceDiagnosticsPanel({ diagnostics, onClose }) {
  const { t } = useTranslation();
  if (!diagnostics) return null;

  const rows = [
    { label: t('voice.diagnostics.state'), value: diagnostics.machineState },
    { label: t('voice.diagnostics.micPermission'), value: diagnostics.micPermission },
    {
      label: t('voice.diagnostics.sttAvailable'),
      value: diagnostics.recognitionAvailable ? t('voice.diagnostics.yes') : t('voice.diagnostics.no'),
    },
    { label: t('voice.diagnostics.sttLocale'), value: diagnostics.recognitionLocale },
    { label: t('voice.diagnostics.sttProvider'), value: diagnostics.recognitionProvider },
    { label: t('voice.diagnostics.lastTranscript'), value: diagnostics.lastTranscript },
    { label: t('voice.diagnostics.ttsLocale'), value: diagnostics.synthesisLocale },
    { label: t('voice.diagnostics.ttsProvider'), value: diagnostics.synthesisProvider },
    {
      label: t('voice.diagnostics.voicesCount'),
      value: String(diagnostics.availableVoiceCount),
    },
    {
      label: t('voice.diagnostics.selectedVoice'),
      value: diagnostics.selectedVoiceName,
    },
    { label: t('voice.diagnostics.aiProvider'), value: diagnostics.aiProvider },
    { label: t('voice.diagnostics.aiStatus'), value: diagnostics.aiStatus },
    { label: t('voice.diagnostics.lastSttError'), value: diagnostics.lastRecognitionError },
    { label: t('voice.diagnostics.lastTtsError'), value: diagnostics.lastSynthesisError },
    { label: t('voice.diagnostics.lastSuccess'), value: diagnostics.lastSuccessAt },
  ];

  const matchingVoices = (diagnostics.availableVoices || []).filter((v) =>
    /^(en|hi|mr)(-|$)/i.test(String(v.lang || '')),
  );

  return (
    <section
      aria-label={t('voice.diagnostics.title')}
      className="max-h-[260px] overflow-y-auto border-b border-surface-line bg-surface-bg px-3 py-2.5 text-xs"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold text-brand-deep">
          <Activity className="h-3.5 w-3.5 text-brand-teal" aria-hidden="true" />
          <span>{t('voice.diagnostics.title')}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="rounded p-0.5 text-ink-muted hover:bg-white hover:text-ink"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <dl className="grid grid-cols-[minmax(0,44%)_minmax(0,56%)] gap-x-2 gap-y-1">
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <dt className="truncate font-medium text-ink-muted">{row.label}</dt>
            <dd className="break-words font-mono text-[11px] text-ink">{row.value}</dd>
          </div>
        ))}
      </dl>

      {matchingVoices.length > 0 ? (
        <div className="mt-2 border-t border-surface-line/70 pt-2">
          <p className="mb-1 font-medium text-ink-muted">{t('voice.diagnostics.matchingVoices')}</p>
          <ul className="space-y-0.5 font-mono text-[10px] text-ink-soft">
            {matchingVoices.slice(0, 8).map((v) => (
              <li key={`${v.name}-${v.lang}`} className="truncate">
                {v.lang} — {v.name}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-2 border-t border-surface-line/70 pt-2 text-[11px] text-warn">
          {t('voice.diagnostics.noMatchingVoices')}
        </p>
      )}
    </section>
  );
}
