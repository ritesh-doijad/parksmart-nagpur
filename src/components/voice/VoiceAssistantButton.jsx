import { Mic } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Z_INDEX } from '../../constants/zIndex';
import { cn } from '../../utils/format';

/**
 * Floating trigger button for ParkSmart AI, positioned safely above mobile
 * bottom navigation and respecting the app's centralized z-index scale.
 */
export default function VoiceAssistantButton({ onClick, open = false, isListening = false, isSpeaking = false }) {
  const { t } = useTranslation();

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t('voice.openAssistant')}
      aria-expanded={open}
      aria-haspopup="dialog"
      style={{ zIndex: Z_INDEX.OVERLAY }}
      className={cn(
        'fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 lg:bottom-5 lg:right-5',
        'inline-flex h-14 w-14 items-center justify-center rounded-full shadow-lift transition',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2',
        isListening
          ? 'bg-danger text-white ring-4 ring-danger/25'
          : isSpeaking
            ? 'bg-brand-teal text-white ring-4 ring-brand-teal/25'
            : 'bg-brand text-white hover:bg-brand-deep',
        open && 'scale-95 opacity-0 pointer-events-none',
      )}
    >
      <Mic className="h-6 w-6" aria-hidden="true" />
      {isListening || isSpeaking ? (
        <span className="absolute right-1 top-1 h-3 w-3 animate-ping rounded-full bg-white" aria-hidden="true" />
      ) : null}
    </button>
  );
}
