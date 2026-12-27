import { useState } from 'react';
import { Copy, ExternalLink } from 'lucide-react';
import { useI18n } from '../i18n';
import { insideApp, outsideLink } from '../lib/inapp';

/** Shown only inside another app's browser. It is advice: whoever stays there can still go on. */
export function OpenOutside() {
  const { t } = useI18n(), k = t.info.inApp, link = outsideLink(), [copied, setCopied] = useState(false);
  if (!insideApp()) return null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.origin); }
    catch { const x = document.createElement('textarea'); x.value = location.origin; document.body.append(x); x.select(); document.execCommand('copy'); x.remove(); }
    setCopied(true);
  };
  return (
    <div className="mt-6 rounded-xl bg-gold/20 p-4 text-navy" data-testid="inapp">
      <p className="font-medium">{k.t}</p><p className="mt-1">{k.d}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        {link && <a href={link} className="btn-line"><ExternalLink className="size-5" aria-hidden />{k.open}</a>}
        <button type="button" className="btn-line" onClick={() => void copy()}><Copy className="size-5" aria-hidden /><span aria-live="polite">{copied ? k.copied : k.copy}</span></button>
      </div>
    </div>
  );
}
