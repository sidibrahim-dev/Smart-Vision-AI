/** The optional notice to the owner, which never says whose check it was. Nothing is ever sent to a visitor. */
import { createTransport } from 'nodemailer';
import { NO_MAIL, type MailSettings, type Records } from './records.ts';

export const mailSettings = (r: Records): MailSettings => ({ ...NO_MAIL, ...r.setting<MailSettings>('mail') });
export async function sendMail(s: MailSettings, subject: string, text: string) {
  const letter = { from: { name: 'Smart Vision AI', address: s.user || s.to }, to: s.to, subject, text, disableFileAccess: true, disableUrlAccess: true };
  const here = s.host === '127.0.0.1'; // only a mail server on this very computer may be used without encryption
  const t = createTransport({ host: s.host, port: s.port, secure: s.port === 465, requireTLS: !here && s.port !== 465, ignoreTLS: here, auth: s.user ? { user: s.user, pass: s.pass } : undefined, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000, disableFileAccess: true, disableUrlAccess: true });
  try { await t.sendMail(letter); } finally { t.close(); }
}
/** Never delays or breaks the saving itself. The last problem is shown on the settings page. */
export async function tellOwner(r: Records, adminUrl: string) {
  const s = mailSettings(r); if (!s.on || !s.to) return;
  try { await sendMail(s, 'Smart Vision AI: فحص جديد', `اكتمل فحص جديد وحُفظ بموافقة صاحبه.\nالوقت: ${new Date().toLocaleString('ar-MR-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' })}\n\nلمشاهدته افتح لوحة التحكم على حاسوبك: ${adminUrl}\n\nلا تحتوي هذه الرسالة على اسم أو صورة أو نتيجة، حمايةً للخصوصية.`); r.set('mailError', ''); }
  catch (e) { console.error('E-mail not sent:', (e as { code?: string }).code ?? 'error'); r.set('mailError', (e as { code?: string }).code ?? 'error'); }
}
