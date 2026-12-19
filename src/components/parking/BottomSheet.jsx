import { ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Z_INDEX } from '../../constants/zIndex';
import { cn } from '../../utils/format';

const SNAP_CLASSES = {
  peek: 'h-24',
  half: 'h-[44%]',
  full: 'h-[calc(100%-12.5rem)]',
};

/**
 * Mobile 3-snap bottom sheet (peek 96px, half, full) with accessible expand/collapse control.
 */
export default function BottomSheet({ snap = 'half', onSnapChange, label, hasSelection = false, children }) {
  const { t } = useTranslation();
  const expanded = snap === 'full';

  const cycle = () => {
    if (hasSelection) {
      onSnapChange?.('half');
      return;
    }
    onSnapChange?.(expanded ? 'half' : 'full');
  };

  return (
    <section
      style={{ zIndex: Z_INDEX.OVERLAY }}
      className={cn(
        'absolute inset-x-0 bottom-0 flex flex-col rounded-t-3xl border-t border-[#E5E9E7] bg-white shadow-lift transition-[height] duration-300',
        hasSelection ? 'h-[calc(100%-9rem)]' : SNAP_CLASSES[snap] || SNAP_CLASSES.half,
      )}
      aria-label={label}
    >
      <div className="flex shrink-0 items-center justify-between px-4 pt-2">
        <span className="w-12" aria-hidden="true" />
        <button
          type="button"
          onClick={cycle}
          className="flex flex-col items-center py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
          aria-label={hasSelection ? t('common.close') : expanded ? t('map.collapse') : t('map.expand')}
          aria-expanded={hasSelection ? true : expanded}
        >
          <span className="h-1.5 w-10 rounded-full bg-[#DCE5E1]" aria-hidden="true" />
          {!hasSelection ? (
            expanded ? (
              <ChevronDown className="mt-0.5 h-4 w-4 text-[#5F6F69]" aria-hidden="true" />
            ) : (
              <ChevronUp className="mt-0.5 h-4 w-4 text-[#5F6F69]" aria-hidden="true" />
            )
          ) : null}
        </button>
        {!hasSelection ? (
          <div className="flex gap-1">
            {['peek', 'half', 'full'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSnapChange?.(s)}
                aria-label={`Snap ${s}`}
                className={cn('h-2 w-2 rounded-full transition', snap === s ? 'bg-[#0F5C4D]' : 'bg-[#DCE5E1]')}
              />
            ))}
          </div>
        ) : (
          <span className="w-12" aria-hidden="true" />
        )}
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
    </section>
  );
}
