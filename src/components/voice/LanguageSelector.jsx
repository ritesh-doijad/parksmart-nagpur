import { useTranslation } from 'react-i18next';
import { SUPPORTED_VOICE_CODES, VOICE_LOCALES } from '../../utils/voiceLanguageConfig';
import { cn } from '../../utils/format';

/**
 * Explicit voice language selector for English (en-IN), Hindi (hi-IN), and
 * Marathi (mr-IN). Always visible so users never rely on Devanagari-only guessing.
 */
export default function VoiceLanguageSelector({ lang, onChange, disabled = false }) {
  const { t } = useTranslation();

  return (
    <div
      role="radiogroup"
      aria-label={t('voice.languageLabel')}
      className="inline-flex rounded-xl border border-surface-line bg-surface-bg p-0.5"
    >
      {SUPPORTED_VOICE_CODES.map((code) => {
        const cfg = VOICE_LOCALES[code];
        const selected = lang === code;
        return (
          <button
            key={code}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={cfg.nativeLabel}
            title={cfg.nativeLabel}
            lang={code}
            disabled={disabled}
            onClick={() => onChange(code)}
            className={cn(
              'min-h-[34px] min-w-[44px] rounded-lg px-2.5 text-xs font-bold transition',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal',
              selected
                ? 'bg-brand text-white shadow-sm'
                : 'text-ink-soft hover:bg-white hover:text-brand-deep',
              disabled && 'cursor-not-allowed opacity-60',
            )}
          >
            {cfg.short}
          </button>
        );
      })}
    </div>
  );
}
