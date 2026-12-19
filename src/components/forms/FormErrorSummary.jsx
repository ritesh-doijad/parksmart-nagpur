import { AlertTriangle } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';

/**
 * Compact form-level message: either "fix N highlighted fields" after a failed
 * submit, or a short non-field error from the server (network, permission...).
 * Never replaces the inline field errors.
 */
export default function FormErrorSummary({ submitFailed, errorCount = 0, formError }) {
  const { t } = useTranslation();
  if (!formError && !(submitFailed && errorCount > 0)) return null;
  const message = formError ? t(formError) : t('validation.summary', { count: errorCount });
  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0, y: -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2 text-sm text-danger"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p className="font-medium">{message}</p>
    </motion.div>
  );
}
