import { cn } from '../../utils/format';

/**
 * Lightweight animated soundwave indicator for listening, speaking, and
 * processing states. Automatically respects `prefers-reduced-motion`.
 */
export default function VoiceWaveform({ state = 'idle', className }) {
  const active = state === 'listening' || state === 'transcribing' || state === 'speaking';
  const busy = state === 'processing_speech' || state === 'generating_response' || state === 'requesting_permission';

  const bars = [
    { h: 'h-3', delay: '0ms' },
    { h: 'h-6', delay: '120ms' },
    { h: 'h-4', delay: '240ms' },
    { h: 'h-7', delay: '160ms' },
    { h: 'h-3.5', delay: '80ms' },
  ];

  const colorClass =
    state === 'listening' || state === 'transcribing'
      ? 'bg-brand-teal'
      : state === 'speaking'
        ? 'bg-brand'
        : state === 'error'
          ? 'bg-danger'
          : busy
            ? 'bg-warn-bright'
            : 'bg-surface-line';

  return (
    <div
      aria-hidden="true"
      className={cn('flex h-8 items-center justify-center gap-1', className)}
    >
      {bars.map((bar, idx) => (
        <span
          key={idx}
          style={active || busy ? { animationDelay: bar.delay } : undefined}
          className={cn(
            'w-1 rounded-full transition-all duration-300',
            colorClass,
            active ? `${bar.h} animate-pulse` : busy ? 'h-3 animate-bounce' : 'h-1.5',
          )}
        />
      ))}
    </div>
  );
}
