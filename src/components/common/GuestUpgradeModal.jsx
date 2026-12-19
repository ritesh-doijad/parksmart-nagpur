import { Link, useLocation } from 'react-router-dom';
import { Lock, LogIn, UserPlus } from 'lucide-react';
import { Button, Modal } from './ui';

/**
 * Friendly upgrade prompt shown when a Guest user clicks a restricted action
 * (check-in/out, availability reporting, favourites, or cause reporting).
 */
export default function GuestUpgradeModal({ open, onClose }) {
  const location = useLocation();
  const next = encodeURIComponent(location.pathname + location.search);

  return (
    <Modal open={open} onClose={onClose} title="Create an account to access this feature.">
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-[#E5E9E7] bg-[#F6F8F7] p-3.5 text-sm text-[#5F6F69]">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#0F5C4D]" aria-hidden="true" />
          <p>
            You are browsing in <strong className="text-[#0F1F1A]">Guest Mode</strong> (read-only). Sign in or create a free account to check in, report live availability, or save favourite lanes.
          </p>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <Link
            to={`/login?next=${next}`}
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E5E9E7] bg-white px-4 text-sm font-semibold text-[#0F1F1A] transition hover:border-[#0F5C4D]"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Login
          </Link>
          <Link
            to={`/register?next=${next}`}
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0F5C4D] px-4 text-sm font-semibold text-white transition hover:bg-[#123C35]"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Create Account
          </Link>
        </div>

        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  );
}
