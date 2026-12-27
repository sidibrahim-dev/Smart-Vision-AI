import { spawn, spawnSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import { dirname } from 'node:path';
import { createSecureContext } from 'node:tls';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';

process.chdir(dirname(dirname(fileURLToPath(import.meta.url))));
if (existsSync('.env')) process.loadEnvFile('.env');
const { app, records, whenSaved } = await import('./app.ts');
const { aiReady } = await import('./gemini.ts');
const { isLocal } = await import('./local.ts');
const { BACKUP_DAYS, CHECK, KEEP_DAYS, NAMES, PUBLIC, missing } = await import('./host.ts');

const port = Number(process.env.PORT) || 5180;
const phone = process.argv.includes('--phone');
const url = `http://localhost:${port}`;
const openBrowser = (at = url) => { if (process.argv.includes('--open')) spawn('cmd', ['/c', 'start', '', at], { stdio: 'ignore', detached: true }).unref(); };
/** Is the site itself already answering at this address? */
const ours = (at: string) => fetch(`${at}/api/status`, { signal: AbortSignal.timeout(3000) }).then((r) => r.json()).then((j) => typeof j.ai === 'boolean').catch(() => false);
const portUsed = (p: number) => { console.error(`Port ${p} is used by another program. Change PORT in .env.`); process.exit(1); };

/** A connection that sends its request too slowly is closed, so that a few of them cannot block the site. */
const LIMITS = { headersTimeout: 10000, requestTimeout: 30000, connectionsCheckingInterval: 3000, maxHeaderSize: 16384 };

/** The site for this computer only, on both loopback addresses. */
function serveLocal(ready: () => void, busy: () => void) {
  serve({ fetch: app.fetch, port, hostname: '127.0.0.1', serverOptions: LIMITS }, () => {
    serve({ fetch: app.fetch, port, hostname: '::1', serverOptions: LIMITS }).on('error', () => {}); // some computers have no IPv6
    ready();
  }).on('error', (e: NodeJS.ErrnoException) => { if (e.code === 'EADDRINUSE') busy(); else { console.error(e.message); process.exit(1); } });
}

/** The owner's panel: this computer only, in both modes, and only after set-admin.bat. */
const panel = Number(process.env.ADMIN_PORT) || port + 2;
async function servePanel() {
  if (!records) return; if (!records.hasPassword()) return void setTimeout(() => void servePanel(), 5000).unref(); // opens by itself once the owner has chosen a password
  const { adminApp } = await import('./admin.ts'), { tellOwner } = await import('./mail.ts'), at = `http://127.0.0.1:${panel}`; whenSaved(() => void tellOwner(records, at));
  const own = adminApp(records, panel), open = () => { serve({ fetch: own.fetch, port: panel, hostname: '127.0.0.1', serverOptions: LIMITS }, () => { console.log(`PANEL (this computer only): ${at}`); openBrowser(at); }).on('error', () => setTimeout(open, 3000).unref()); }; open();
}

if (PUBLIC) {
  // On a rented computer: only this computer itself may connect, that is the https server in front (deploy/nginx.conf) and the owner's own tunnel to the panel.
  const lacking = missing({ records: !!records, password: !!records?.hasPassword() });
  if (lacking.length) { console.error(`The hosted site does not start. Missing:\n${lacking.map((x) => `  - ${x}`).join('\n')}`); process.exit(1); }
  const daily = () => { try { const n = records!.tidy(KEEP_DAYS); if (n) records!.note('tidy'); if (records!.backup(BACKUP_DAYS)) records!.note('backup'); } catch (e) { console.error('daily work:', (e as Error).message); records!.note('backup-failed'); } };
  serveLocal(() => { console.log(`Smart Vision AI for https://${NAMES[0]} on port ${port} (check: ${CHECK ? 'open' : 'closed'}, AI: ${aiReady() ? 'on' : 'off'})`); void servePanel(); daily(); setInterval(daily, 36e5).unref(); }, () => portUsed(port));
} else if (!phone) {
  serveLocal(() => { console.log(`Smart Vision AI: ${url}  (AI: ${aiReady() ? 'on' : 'off'})\nKeep this window open. Close it to stop the site.`); openBrowser(); void servePanel(); }, async () => {
    // Started twice: just show the site that is already running.
    if (!(await ours(url))) return portUsed(port);
    console.log(`Already running: ${url}`); openBrowser(); if (await fetch(`http://127.0.0.1:${panel}/`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false)) openBrowser(`http://127.0.0.1:${panel}`); setTimeout(() => process.exit(0), 1000);
  });
} else {
  // Phones only allow the camera over HTTPS. A trusted certificate (TLS_CERT and TLS_KEY in .env, with its name in HOSTS)
  // opens without any warning. Without one, this mode makes its own, and the phone warns about it.
  // The DuckDNS name follows this computer's address, and its certificate is renewed in time. Mostly there is nothing to do.
  const duck = process.env.DUCKDNS_TOKEN ? ['scripts/https.mjs', '--renew'] : null; if (duck) spawnSync(process.execPath, duck, { stdio: 'inherit' });
  const { TLS_CERT, TLS_KEY } = process.env, names = (process.env.HOSTS ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const trusted = () => ({ cert: readFileSync(TLS_CERT!, 'utf8'), key: readFileSync(TLS_KEY!, 'utf8') });
  let own: ReturnType<typeof trusted> | null = null;
  if (TLS_CERT || TLS_KEY) try { own = trusted(); createSecureContext(own); if (!names.length) throw new Error('HOSTS is empty'); const c = new X509Certificate(own.cert); if (!names.some((n) => c.checkHost(n))) throw new Error('the certificate is for another name'); if (Date.now() > Date.parse(c.validTo)) throw new Error('the certificate has expired'); }
  catch (e) { console.error(`The certificate in .env cannot be used: ${(e as Error).message}`); process.exit(1); }
  const ips = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.')).map((i) => i!.address);
  const file = '.cert/cert.json';
  let pems = own ? { ...own, ips: '', until: 0 } : existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  if (!own && (!pems || pems.ips !== ips.join() || Date.now() > pems.until)) {
    const { generate } = await import('selfsigned');
    const until = Date.now() + 300 * 864e5;
    const p = await generate([{ name: 'commonName', value: 'Smart Vision AI' }], {
      keySize: 2048, algorithm: 'sha256', notAfterDate: new Date(until + 864e5),
      extensions: [{ name: 'subjectAltName', altNames: [{ type: 2, value: 'localhost' }, ...ips.map((ip) => ({ type: 7 as const, ip }))] }],
    });
    pems = { key: p.private, cert: p.cert, ips: ips.join(), until };
    mkdirSync('.cert', { recursive: true });
    writeFileSync(file, JSON.stringify(pems), { mode: 0o600 });
  }
  const seen = new Set<string>();
  const secure = serve({ fetch: app.fetch, port: port + 1, hostname: process.env.HOST || '0.0.0.0', createServer, serverOptions: { ...LIMITS, handshakeTimeout: 10000, key: pems.key, cert: pems.cert, minVersion: 'TLSv1.2' } }, async () => {
    // This computer keeps its usual address too. If start.bat already serves it, take over when that window is closed.
    let told = false;
    const local = () => serveLocal(() => {}, async () => { if (!told && !(await ours(url))) { told = true; console.log(`Port ${port} is used by another program, so ${url} does not work here.`); } setTimeout(local, 3000); });
    local();
    console.log(ips.length ? 'PHONE (same Wi-Fi), type this address with https:' : 'No network found. Connect this computer to Wi-Fi, then start again.');
    (own ? names : ips).forEach((x) => console.log(`  https://${x}:${port + 1}`));
    console.log(`THIS COMPUTER:\n  ${url}  (AI: ${aiReady() ? 'on' : 'off'})\n\nKeep this window open. Close it to stop the site.\nA line appears below as soon as a phone reaches this computer.`);
    stayAwake(); void servePanel();
  });
  secure.on('error', (e: NodeJS.ErrnoException) => {
    if (e.code !== 'EADDRINUSE') { console.error(e.message); process.exit(1); }
    console.error(`Port ${port + 1} is busy: phone mode is probably already open in another window. Use that window, or close it and start again.`); process.exit(1);
  });
  // A renewed certificate is taken over without a restart.
  if (duck) setInterval(() => spawn(process.execPath, duck, { stdio: 'inherit', windowsHide: true }), 12 * 36e5).unref();
  if (own) setInterval(() => { try { (secure as import('node:https').Server).setSecureContext({ ...trusted(), minVersion: 'TLSv1.2' }); } catch { /* the file is just being written: next time */ } }, 6 * 36e5).unref();
  secure.on('connection', (c: import('node:net').Socket) => {
    // Only this network may enter, even if a router one day passed on a visitor from the internet.
    if (!isLocal(c.remoteAddress)) return void c.destroy();
    const ip = c.remoteAddress?.replace('::ffff:', '') ?? '';
    if (ip && !seen.has(ip) && !ips.includes(ip) && ip !== '127.0.0.1') { seen.add(ip); console.log(`${new Date().toLocaleTimeString('en-GB')}  phone connected: ${ip}`); }
  });
}

/** Phone mode only: Windows would sleep after a few idle minutes and cut the phone off. No setting is changed; it ends with this window. */
function stayAwake() {
  if (process.platform !== 'win32') return;
  const ps = `$t = Add-Type -PassThru -Name Awake -Namespace Sv -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'; while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { [void]$t::SetThreadExecutionState(1); Start-Sleep 30 }`;
  spawn('powershell', ['-NoProfile', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')], { stdio: 'ignore', windowsHide: true }).on('error', () => {}).unref();
}
