/** A stand-in mail server on this computer. Nothing leaves it. `code(address)` gives the newest code sent to that address. */
import { createServer } from 'node:net';
export function mailbox(port) {
  const mails = [];
  const server = createServer((c) => { let data = false, b = '', to = ''; c.on('error', () => {}); c.write('220 test\r\n'); c.on('data', (x) => { b += x; for (;;) {
    if (data) { const i = b.indexOf('\r\n.\r\n'); if (i < 0) return; const raw = b.slice(0, i); b = b.slice(i + 5); data = false; mails.push({ to, raw, text: read(raw) }); c.write('250 ok\r\n'); continue; }
    const i = b.indexOf('\r\n'); if (i < 0) return; const l = b.slice(0, i); b = b.slice(i + 2);
    if (/^RCPT TO/i.test(l)) to = /<(.+?)>/.exec(l)?.[1] ?? ''; if (/^DATA/i.test(l)) { data = true; c.write('354 go\r\n'); } else if (/^QUIT/i.test(l)) c.end('221 bye\r\n'); else c.write(/^EHLO/i.test(l) ? '250-test\r\n250 AUTH PLAIN\r\n' : /^AUTH/i.test(l) ? '235 ok\r\n' : '250 ok\r\n'); } }); }).listen(port, '127.0.0.1');
  const read = (m) => { const i = m.indexOf('\r\n\r\n'), body = m.slice(i + 4); return /base64/i.test(m.slice(0, i)) ? Buffer.from(body, 'base64').toString() : Buffer.from(body.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString(); };
  const code = async (to, after = 0) => { for (let i = 0; i < 60; i++) { const m = mails.slice(after).filter((x) => x.to === to).at(-1); if (m) return /\b\d{6}\b/.exec(m.text)?.[0] ?? ''; await new Promise((r) => setTimeout(r, 100)); } return null; };
  return { mails, code, settings: { on: false, to: '', host: '127.0.0.1', port, user: 'sender@example.com', pass: 'mail-secret-9' }, close: () => server.close() };
}
