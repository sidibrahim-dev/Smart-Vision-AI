import { MessageCircle } from 'lucide-react';
import { useI18n } from '../i18n';

const CHAT = 'https://wa.me/22233338565';

/** Opens the chat with the developer. The number is public on purpose. */
export function Developer({ className = 'btn-line' }: { className?: string }) {
  const { t } = useI18n();
  return <a href={CHAT} target="_blank" rel="noopener noreferrer" className={className} data-testid="developer"><MessageCircle className="size-5 shrink-0 text-gold-ink" aria-hidden />{t.common.developer}</a>;
}

/** The same chat, with the number itself to read. */
export const DeveloperNumber = () => <a href={CHAT} target="_blank" rel="noopener noreferrer" className="link inline-flex min-h-11 items-center gap-2" data-testid="number"><MessageCircle className="size-5 shrink-0" aria-hidden />WhatsApp <bdi dir="ltr">+22233338565</bdi></a>;
