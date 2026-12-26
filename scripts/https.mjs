/**
 * A trusted certificate for the phone, while the site stays on the local network.
 * The free DuckDNS name points to this computer's PRIVATE address, which cannot be reached from the internet. Let's
 * Encrypt checks a text record of that name (dns-01), so nothing has to be opened in the router and nobody connects here.
 * Usage: set-https.bat (once). The server itself calls it with --renew.
 */
import { createSocket } from 'node:dgram';
import { X509Certificate } from 'node:crypto';
import { Resolver, lookup } from 'node:dns/promises';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
if (!process.env.ENV_FILE) process.chdir(dirname(dirname(fileURLToPath(import.meta.url))));
const { ask, store, value } = await import('./env.mjs');

const renew = process.argv.includes('--renew'), DIR = process.env.CERT_DIR || '.cert', at = (f) => join(DIR, f).replaceAll('\\', '/');
const DUCK = process.env.DUCK_URL || 'https://www.duckdns.org', CERT = at('trusted-cert.pem'), KEY = at('trusted-key.pem'), STATE = at('trusted.json'), DAY = 864e5;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
class Stop extends Error {}
const stop = (text) => { throw new Stop(text); };
const save = (f, text) => { writeFileSync(f + '.new', text, { mode: 0o600 }); renameSync(f + '.new', f); };

/** The address this computer has in its own network. Opening the socket sends nothing. */
const here = () => new Promise((ok) => { const s = createSocket('udp4'); s.on('error', () => ok('')); s.connect(53, '192.0.2.1', () => { const a = s.address().address; s.close(); ok(a); }); });
const isPrivate = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
/** The token is part of the address, as DuckDNS wants it, so an error never repeats the address. */
async function duck(name, token, what) {
  const r = await fetch(`${DUCK}/update?${new URLSearchParams({ domains: name, token, ...what })}`, { signal: AbortSignal.timeout(20000) }).then((x) => x.text(), () => null);
  if (r === null) stop('No connection to DuckDNS. Check the internet and try again.');
  if (!r.trim().startsWith('OK')) stop('DuckDNS refused. Check the name and the token.');
}
/** Waits until DuckDNS itself shows the text record, because a check that comes too early fails. */
async function visible(host, text) {
  if (process.env.DUCK_URL) return;
  const servers = await new Resolver().resolveNs('duckdns.org'), ips = (await Promise.all(servers.map((s) => new Resolver().resolve4(s).catch(() => [])))).flat().slice(0, 4);
  for (let n = 0, good = 0; n < 40; n++) {
    const all = await Promise.all(ips.map(async (ip) => { const r = new Resolver({ timeout: 4000, tries: 1 }); r.setServers([ip]); return (await r.resolveTxt(host).catch(() => [])).flat().includes(text); }));
    good = all.some(Boolean) && all.filter(Boolean).length >= Math.ceil(ips.length / 2) ? good + 1 : 0; if (good >= 2) return; await wait(5000);
  }
  stop('The proof did not appear at DuckDNS in time. Try again in a few minutes.');
}
async function certificate(name, token) {
  const acme = (await import('acme-client')).default, account = at('acme-account.pem'), host = `${name}.duckdns.org`;
  if (!existsSync(account)) save(account, String(await acme.crypto.createPrivateEcdsaKey()));
  const client = new acme.Client({ directoryUrl: process.env.ACME_URL || acme.directory.letsencrypt.production, accountKey: readFileSync(account) });
  const [key, csr] = await acme.crypto.createCsr({ commonName: host, altNames: [host] }, await acme.crypto.createPrivateEcdsaKey());
  const cert = String(await client.auto({
    csr, termsOfServiceAgreed: true, challengePriority: ['dns-01'], skipChallengeVerification: true,
    challengeCreateFn: async (_a, _c, proof) => { await duck(name, token, { txt: proof }); await visible(`_acme-challenge.${host}`, proof); },
    challengeRemoveFn: async () => { await duck(name, token, { txt: 'removed', clear: 'true' }).catch(() => {}); },
  }));
  const c = new X509Certificate(cert); if (!c.checkHost(host) || Date.parse(c.validTo) < Date.now()) stop('The certificate that came back is not valid.');
  save(KEY, String(key)); save(CERT, cert); return c;
}

try {
  mkdirSync(DIR, { recursive: true });
  const ip = process.env.LAN_IP || (await here()); let name, token;
  if (renew) {
    name = value('DUCKDNS_NAME'); token = value('DUCKDNS_TOKEN'); if (!name || !token) process.exit(0);
  } else {
    console.log("Trusted HTTPS for the phone\n\n- The site stays on this Wi-Fi. No router port is opened.\n- DuckDNS will show this computer's private address, and the name appears in a public list of certificates.\n");
    name = (await ask('Name you chose at DuckDNS: ')).toLowerCase().replace(/^https?:\/\//, '').replace(/\.duckdns\.org\/?$/, '');
    if (!/^[a-z\d]([a-z\d-]{0,61}[a-z\d])?$/.test(name)) stop('This is not a DuckDNS name.');
    token = await ask('DuckDNS token (right-click pastes, it stays hidden): ', true); if (!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(token)) stop('This does not look like a DuckDNS token.');
    if ((await ask("The certificate comes from Let's Encrypt. Do you accept its terms (https://letsencrypt.org/repository/)? Type yes: ")).toLowerCase() !== 'yes') stop('Stopped: the terms were not accepted.');
  }
  if (!isPrivate(ip)) stop('This computer has no private network address now. Connect it to the Wi-Fi and try again.');
  const host = `${name}.duckdns.org`, state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {};
  if (state.ip !== ip || state.host !== host) { await duck(name, token, { ip }); save(STATE, JSON.stringify({ host, ip })); console.log(`${host} now points to ${ip}`); }
  const old = existsSync(CERT) && existsSync(KEY) ? new X509Certificate(readFileSync(CERT)) : null, life = old ? Date.parse(old.validTo) - Date.parse(old.validFrom) : 0;
  // Renewed when a third of its life is left.
  if (!old || !old.checkHost(host) || Date.parse(old.validTo) - Date.now() < life / 3) { console.log('Asking for the certificate. This takes one to four minutes...'); const c = await certificate(name, token); console.log(`Trusted certificate ready, valid until ${new Date(c.validTo).toISOString().slice(0, 10)}. It is renewed by itself.`); }
  if (!renew) {
    store({ DUCKDNS_NAME: name, DUCKDNS_TOKEN: token, HOSTS: host, TLS_CERT: CERT, TLS_KEY: KEY });
    const seen = process.env.DUCK_URL ? ip : await lookup(host).then((x) => x.address, () => '');
    console.log(`\nDone. Close the black window of the site, open start-phone.bat, then type on the phone:\n  https://${host}:${(Number(value('PORT')) || 5180) + 1}`);
    if (seen !== ip) console.log('This network does not know the new name yet. If the phone does not find it in ten minutes, tell Claude.');
  }
} catch (e) { console.log(e instanceof Stop ? e.message : `The certificate could not be made: ${String(e.message).split('\n')[0].replace(/token=[^&\s]*/g, 'token=***')}`); process.exitCode = 1; }
