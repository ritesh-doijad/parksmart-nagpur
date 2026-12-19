import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { qrUrlForToken } from '../../utils/url';

const SIZE_PX = { small: 160, medium: 220, large: 300 };

export function qrFileName(name) {
  return `parksmart-${(name || 'lane').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.png`;
}

export function generateQrDataUrl(token, { size = 'medium', errorCorrection = 'M' } = {}) {
  const px = (SIZE_PX[size] || SIZE_PX.medium) * 2;
  return QRCode.toDataURL(qrUrlForToken(token), {
    errorCorrectionLevel: errorCorrection,
    width: px,
    margin: 1,
    color: { dark: '#123C35', light: '#FFFFFF' },
  });
}

/**
 * Printable lane sticker. The token exists only in memory for this page view;
 * it is never written to storage or the URL.
 */
export default function QrSticker({
  token,
  name,
  area,
  size = 'medium',
  errorCorrection = 'M',
  includeArea = true,
  download = false,
  preloadedSrc = null,
}) {
  const { t } = useTranslation();
  const [src, setSrc] = useState(preloadedSrc);

  useEffect(() => {
    if (preloadedSrc) {
      setSrc(preloadedSrc);
      return undefined;
    }
    let active = true;
    generateQrDataUrl(token, { size, errorCorrection })
      .then((url) => active && setSrc(url))
      .catch(() => active && setSrc(null));
    return () => {
      active = false;
    };
  }, [token, size, errorCorrection, preloadedSrc]);

  const displaySrc = preloadedSrc || src;
  const fileName = qrFileName(name);

  return (
    <div className="qr-sticker flex flex-col items-center rounded-2xl border-2 border-brand-deep bg-white p-4 text-center shadow-card" style={{ width: SIZE_PX[size] + 36 }}>
      <p className="text-[11px] font-extrabold uppercase tracking-widest text-brand">ParkSmart Nagpur</p>
      {displaySrc ? <img src={displaySrc} alt={t('qr.alt', { name })} width={SIZE_PX[size]} height={SIZE_PX[size]} className="mt-1" /> : <div style={{ width: SIZE_PX[size], height: SIZE_PX[size] }} />}
      <p className="mt-1.5 line-clamp-2 text-sm font-bold text-brand-deep">{name}</p>
      {includeArea && area ? <p className="text-xs text-ink-muted">{t(`areas.${area}`)}</p> : null}
      <p className="mt-1 text-[10px] font-medium text-ink-muted">{t('qr.stickerFooter')}</p>
      {download && displaySrc ? (
        <a href={displaySrc} download={fileName} className="no-print mt-2.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-brand-mint px-3 text-xs font-semibold text-brand-deep hover:bg-[#d3ede6]">
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          {t('qr.downloadPng')}
        </a>
      ) : null}
    </div>
  );
}
