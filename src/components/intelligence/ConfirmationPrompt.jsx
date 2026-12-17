import { useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { submitConfirmationResponse } from '../../services/intelligenceService';
import { useToast } from '../../context/ToastContext';
import { errorMessageKey } from '../../utils/errorHandler';
import { Button } from '../common/ui';

/** One-tap community confirmation prompt (Yes / No / Not sure) for conflicting lane data. */
export default function ConfirmationPrompt({ zone, confirmation, myResponse, onDone, submitFn = submitConfirmationResponse }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [busy, setBusy] = useState(null);

  if (!confirmation || confirmation.status !== 'open') return null;
  if (myResponse) {
    return (
      <p className="rounded-xl bg-brand-mint/60 px-3 py-2 text-xs font-semibold text-brand-deep">
        {t('healing.alreadyResponded', { answer: t(`healing.${myResponse.response === 'not_sure' ? 'notSure' : myResponse.response}`) })}
      </p>
    );
  }

  const answer = async (choice) => {
    setBusy(choice);
    try {
      await submitFn(confirmation.id, choice);
      toast.success('healing.thanks');
      onDone?.();
    } catch (err) {
      toast.error(errorMessageKey(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-xl border border-warn/30 bg-warn-soft/50 p-3">
      <p className="flex items-start gap-1.5 text-sm font-semibold text-ink">
        <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
        <span>
          {t('healing.promptQuestion', {
            status: t(`avail.${confirmation.proposed_status}`).toUpperCase(),
            name: zone.name,
          })}
        </span>
      </p>
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        <Button size="sm" variant="secondary" loading={busy === 'yes'} disabled={Boolean(busy)} onClick={() => answer('yes')}>
          {t('healing.yes')}
        </Button>
        <Button size="sm" variant="outline" loading={busy === 'no'} disabled={Boolean(busy)} onClick={() => answer('no')}>
          {t('healing.no')}
        </Button>
        <Button size="sm" variant="ghost" loading={busy === 'not_sure'} disabled={Boolean(busy)} onClick={() => answer('not_sure')}>
          {t('healing.notSure')}
        </Button>
      </div>
    </div>
  );
}
