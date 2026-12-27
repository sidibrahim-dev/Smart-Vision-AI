import { MessageCircle } from 'lucide-react';
import { useI18n } from '../i18n';

/** Opens the chat with the developer. The number is public on purpose. */
export function Developer({ className = 'btn-line' }: { className?: string }) {
  const { t } = useI18n();
  return <a href="https://wa.me/22233338565" target="_blank" rel="noopener noreferrer" className={className} data-testid="developer"><MessageCircle className="size-5 shrink-0 text-gold-ink" aria-hidden />{t.common.developer}</a>;
}
