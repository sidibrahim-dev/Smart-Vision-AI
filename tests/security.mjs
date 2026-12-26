// Attacks on our own site, on this computer only. Usage: node tests/security.mjs  (E2E_PORT chooses the ports)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { request } from 'node:http';
import { request as https } from 'node:https';
import { connect } from 'node:net';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const P = Number(process.env.E2E_PORT) || 5160; let bad = 0;
const check = (id, n, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${n}${extra ? '  | ' + String(extra).slice(0, 220) : ''}`); if (!ok) bad++; };
process.env.DATA_DIR = join(tmpdir(), 'sv-no-data'); // the owner's saved checks are never opened by a test
const KEY = 'secret-key-for-this-test'; let calls = 0, last = '';
const ai = createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { calls++; last = b; r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.parse(b).generationConfig?.responseSchema ? '{"isPrescription":false}' : 'ok' }] } }] })); }); }).listen(P + 2);
const start = (port, env = {}, ...args) => new Promise((ok) => { const s = spawn(process.execPath, ['server/index.ts', ...args], { env: { ...process.env, PORT: String(port), GEMINI_API_KEY: KEY, GEMINI_BASE_URL: `http://127.0.0.1:${P + 2}`, ...env } }); s.log = ''; s.stderr.on('data', (d) => (s.log += d)); s.stdout.on('data', (d) => { s.log += d; if (/Keep this window/.test(s.log)) ok(s); }); });
/** A raw request: every header, the Host and the path are exactly as written. */
const raw = (port, path, { method = 'GET', headers = {}, body } = {}) => new Promise((ok) => { const r = request({ host: '127.0.0.1', agent: false, port, path, method, headers: { host: `localhost:${port}`, ...headers } }, (x) => { let t = ''; x.on('data', (d) => (t += d)); x.on('end', () => ok({ status: x.statusCode, headers: x.headers, text: t })); }); r.on('error', (e) => ok({ status: 0, headers: {}, text: e.message })); r.end(body); });
const post = (port, path, body, headers = {}) => raw(port, path, { method: 'POST', headers: { 'content-type': 'application/json', origin: `http://localhost:${port}`, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const ask = { consent: true, lang: 'ar', messages: [{ role: 'user', text: 'x' }] };
const A = P, s = await start(A);

// 1. Who may call the API
let n = calls, r = await post(A, '/api/chat', ask); check('A1', 'the site itself can use the assistant', r.status === 200, r.status);
r = await post(A, '/api/chat', ask, { origin: 'https://evil.example' }); check('A2', 'another website is refused (CSRF)', r.status === 403, r.status);
r = await post(A, '/api/chat', ask, { origin: 'http://localhost:9999' }); check('A3', 'another program of this computer is refused', r.status === 403, r.status);
r = await post(A, '/api/chat', ask, { origin: 'null' }); check('A4', 'a sandboxed page (Origin: null) is refused cleanly', r.status === 403, r.status);
r = await raw(A, '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ask) }); check('A5', 'a script without an origin is refused', r.status === 403, r.status);
r = await post(A, '/api/chat', ask, { host: `evil.example:${A}`, origin: `http://evil.example:${A}` }); check('A6', 'a foreign Host is refused (DNS rebinding)', r.status >= 400 && r.status < 500, r.status);
r = await raw(A, '/', { headers: { host: 'evil.example' } }); check('A7', 'the pages too are refused under a foreign Host', r.status >= 400, r.status);
r = await post(A, '/api/chat', JSON.stringify(ask), { 'content-type': 'text/plain' }); check('A8', 'only JSON is read (no simple cross-site form)', r.status === 415, r.status);
for (const [p, b] of [['/api/examiner', { consent: true, task: 'analyse', case: { free: 'text' } }], ['/api/eyes', { consent: true, photos: [{ eye: 'r', url: 'data:image/jpeg;base64,/9j/AAAA' }] }], ['/api/speak', { text: 'x', lang: 'ar' }]]) { n = calls; r = await post(A, p, b); check('A9', `${p}: not used by the site, so closed`, r.status === 404 && calls === n, `${r.status}, ${calls - n} calls to the AI`); }
s.kill();

// 2. What may be sent
const s2 = await start(A + 1), B = A + 1; n = calls;
const img = (b) => post(B, '/api/prescription', { consent: true, image: `data:image/jpeg;base64,${Buffer.from(b).toString('base64')}` });
const jpg = readFileSync('tests/fixtures/fr.jpg');
r = await img(jpg); check('B1', 'a real photo is accepted', r.status === 200, r.status);
r = await post(B, '/api/prescription', { image: `data:image/jpeg;base64,${jpg.toString('base64')}` }); const r1 = await post(B, '/api/chat', { ...ask, consent: undefined }); check('B0', 'without the consent the server itself sends nothing on', r.status === 400 && r1.status === 400 && calls === n + 1, `${r.status} ${r1.status}`);
n = calls; const evil = [['HTML named image', '<html><script>alert(1)</script>'], ['SVG with a script', '<svg onload=alert(1)>'], ['program', 'MZ\x90\0\x03'], ['PDF', '%PDF-1.7 /JavaScript'], ['ZIP', 'PK\x03\x04']]; const got = []; for (const [k, b] of evil) got.push([k, (await img(b)).status]);
check('B2', 'files that only claim to be a photo are refused before the AI', got.every((x) => x[1] === 400) && calls === n, got.map((x) => x.join(' ')).join(', '));
r = await post(B, '/api/prescription', { image: 'data:image/jpeg;base64,' + 'A'.repeat(7 * 1024 * 1024) }); check('B3', 'a file that is too large is refused', r.status === 413 || r.status === 0, r.status);
s2.kill(); const s6 = await start(A + 6), odd = []; for (const b of ['{', '[]', 'null', '"x"', '{"__proto__":{"a":1}}', '{"messages":"x"}', '{"messages":[{"role":"system","text":"x"},null,5]}', '{"messages":[{"role":"user","text":{"$gt":""}}]}']) odd.push((await post(A + 6, '/api/chat', b)).status);
check('B4', 'broken or hostile JSON never gives a server fault', odd.every((x) => x >= 200 && x < 429), odd.join()); s6.kill();

// 3. Files and faults
const s3 = await start(A + 3), C = A + 3, leaks = [], secret = /GEMINI|secret-key|BEGIN|node_modules|import \{|repositoryformatversion|at .*\.ts:\d/;
for (const p of ['/.env', '/../.env', '/..%2f.env', '/%2e%2e/.env', '/..%5c.env', '/assets/..%2f..%2f.env', '/.git/config', '/.cert/cert.json', '/server/app.ts', '/package.json', '/%00', '/assets/%c0%ae%c0%ae/.env', '//etc/passwd', '/C:/Windows/win.ini', '/api/../.env', '/dist/index.html.br']) { const x = await raw(C, p); if (secret.test(x.text) || x.status >= 500) leaks.push(`${p} ${x.status}`); }
check('C1', 'private files cannot be read (16 path tricks)', !leaks.length, leaks.join('; '));
r = await raw(C, '/'); const h = r.headers, csp = h['content-security-policy'] ?? '';
check('C2', 'no server name or version in the answers', !h.server && !h['x-powered-by']);
const need = [["script-src 'self' 'wasm-unsafe-eval'", !/script-src[^;]*(blob:|unsafe-inline|'unsafe-eval'|data:)/.test(csp)], ['style-src', !/style-src[^;]*unsafe-inline/.test(csp)], ['object-src', /object-src 'none'|default-src 'none'/.test(csp)], ['form-action', /form-action/.test(csp)], ['frame-ancestors', /frame-ancestors 'none'/.test(csp)], ['connect-src self only', /connect-src 'self'(;|$)/.test(csp)], ['nosniff', h['x-content-type-options'] === 'nosniff'], ['COOP', h['cross-origin-opener-policy'] === 'same-origin'], ['CORP', h['cross-origin-resource-policy'] === 'same-origin'], ['microphone off', /microphone=\(\)/.test(h['permissions-policy'] ?? '')]].filter((x) => !x[1]).map((x) => x[0]);
check('C3', 'protection headers', !need.length, need.length ? 'missing or weak: ' + need.join(', ') : csp);
r = await raw(C, '/api/status'); check('C4', 'answers of the API are never stored', /no-store/.test(r.headers['cache-control'] ?? ''), r.headers['cache-control']);
const m = []; for (const x of ['PUT', 'DELETE', 'PATCH', 'TRACE']) m.push([x, (await raw(C, '/', { method: x })).status]); check('C5', 'other methods are refused', m.every((x) => x[1] >= 400 && x[1] < 500), m.join(' '));
r = await raw(C, '/api/%22%3E%3Cscript%3Ealert(1)%3C/script%3E'); const r2 = await raw(C, '/%3Cscript%3Ealert(1)%3C/script%3E?x=<script>alert(1)</script>'); check('C6', 'nothing from the address is written into a page (reflected XSS)', !/<script>alert/.test(r.text + r2.text));
s3.kill();

// 4. Abuse
const s4 = await start(A + 4), D = A + 4; let codes = []; for (let i = 0; i < 45; i++) codes.push((await post(D, '/api/chat', ask)).status); check('D1', 'a flood of questions is stopped', codes.includes(429), `${codes.filter((x) => x === 200).length} accepted of 45`);
r = await raw(D, '/'); check('D2', 'the site still opens during a flood', r.status === 200); s4.kill();
const s5 = await start(A + 5), E = A + 5; for (let i = 0; i < 60; i++) await post(E, '/api/chat', ask, { origin: 'https://evil.example' }); r = await post(E, '/api/chat', ask); check('D3', 'refused requests of a stranger do not use up the visitors\' share', r.status === 200, r.status);
const slow = await new Promise((ok) => { const c = connect(E, '127.0.0.1', () => c.write('GET / HTTP/1.1\r\nHost: localhost\r\nX-a: ')); const t = Date.now(); c.resume(); c.on('close', () => ok(Date.now() - t)); c.on('error', () => {}); setTimeout(() => { c.destroy(); }, 25000); }); check('D4', 'a connection that never finishes its request is closed (slowloris)', slow < 24000, `${(slow / 1000).toFixed(0)} s`); 
// 5. Secrets
const files = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : [p]; }), built = files('dist').filter((f) => /\.(js|css|html|json|txt|svg)$/.test(f));
check('E1', 'no key and no source map in the published files', !built.some((f) => /["'`= ]AIza[\w-]{35}["'` ]|GEMINI_API_KEY|BEGIN [A-Z ]*PRIVATE/.test(readFileSync(f, 'latin1'))) && !files('dist').some((f) => f.endsWith('.map')), `${built.length} files`);
check('E2', 'the key never appears in the server\'s own window', ![s, s2, s3, s4, s5, s6].some((x) => x.log.includes(KEY))); s5.kill(); ai.close();
// 6. HTTPS with a trusted certificate. Made here by a test authority that only this test trusts; Windows is not touched.
const { generate } = await import('selfsigned'), dir = mkdtempSync(join(tmpdir(), 'sv-tls-')), T = A + 7;
const root = await generate([{ name: 'commonName', value: 'Test authority' }], { keySize: 2048, algorithm: 'sha256', extensions: [{ name: 'basicConstraints', cA: true, critical: true }, { name: 'keyUsage', keyCertSign: true, critical: true }] });
const leaf = await generate([{ name: 'commonName', value: 'vision.test' }], { keySize: 2048, algorithm: 'sha256', ca: { key: root.private, cert: root.cert }, extensions: [{ name: 'subjectAltName', altNames: [{ type: 2, value: 'vision.test' }] }] });
writeFileSync(join(dir, 'c.pem'), leaf.cert); writeFileSync(join(dir, 'k.pem'), leaf.private); const tls = { HOSTS: 'vision.test', TLS_CERT: join(dir, 'c.pem'), TLS_KEY: join(dir, 'k.pem') };
const s7 = await start(T, tls, '--phone'), visit = (o) => new Promise((ok) => { const q = https({ host: '127.0.0.1', port: T + 1, servername: 'vision.test', headers: { host: `vision.test:${T + 1}` }, agent: false, ...o }, (x) => { x.resume(); ok({ status: x.statusCode, hsts: x.headers['strict-transport-security'], ok: x.socket.authorized, tls: x.socket.getProtocol() }); }); q.on('error', (e) => ok({ error: e.code ?? e.message })); q.end(); });
r = await visit({ ca: root.cert }); check('F1', 'https with a trusted certificate opens without a warning, and stays on https', r.status === 200 && r.ok && !!r.hsts, JSON.stringify(r));
r = await visit({ ca: root.cert, servername: 'other.test' }); check('F2', 'the certificate is not valid for another name', !!r.error, r.error);
r = await visit({ ca: root.cert, maxVersion: 'TLSv1.1', minVersion: 'TLSv1.1', ciphers: 'DEFAULT@SECLEVEL=0' }); check('F3', 'old, weak encryption is refused', !!r.error, r.error);
const mute = await new Promise((ok) => { const c = connect(T + 1, '127.0.0.1'), t = Date.now(); c.resume(); c.on('error', () => {}); c.on('close', () => ok(Date.now() - t)); setTimeout(() => { ok(99999); c.destroy(); }, 20000); }); check('F6', 'a connection that never starts its encryption is closed', mute < 15000, `${mute} ms`);
check('F4', 'the window shows the name, not the bare address', s7.log.includes(`https://vision.test:${T + 1}`)); s7.kill();
const wrong = spawn(process.execPath, ['server/index.ts', '--phone'], { env: { ...process.env, PORT: String(T + 3), ...tls, HOSTS: 'someone.test' } }); let why = ''; wrong.stderr.on('data', (d) => (why += d)); const code = await new Promise((ok) => wrong.on('exit', ok)); check('F5', 'a certificate for another name is explained at the start', code === 1 && /another name/.test(why), why.trim());

// 7. The tool that stores a key, on a throw-away file and against the stand-in service
const envFile = join(dir, 'env'), before = `# note\nGEMINI_API_KEY=${'o'.repeat(39)}\nPORT=5180\n`; let accept = 200;
const google = createServer((q, x) => { x.statusCode = q.headers['x-goog-api-key'] === 'n'.repeat(39) ? accept : 400; x.end('{}'); }).listen(T + 5);
const put = (k) => new Promise((ok) => { const c = spawn(process.execPath, ['scripts/key.mjs'], { env: { ...process.env, ENV_FILE: envFile, GEMINI_BASE_URL: `http://127.0.0.1:${T + 5}` } }); let t = ''; c.stdout.on('data', (d) => (t += d)); c.stderr.on('data', (d) => (t += d)); c.on('exit', (e) => ok({ e, t, now: readFileSync(envFile, 'utf8') })); c.stdin.end(k + '\n'); });
writeFileSync(envFile, before); const tries = [await put('o'.repeat(39)), await put('short'), await put('b'.repeat(39))]; check('G1', 'the same, a malformed or a refused key changes nothing', tries.every((x) => x.e === 1 && x.now === before));
r = await put('n'.repeat(39)); check('G2', 'a working new key is stored, the rest of the file stays, and it is never printed', r.e === 0 && r.now === before.replace('o'.repeat(39), 'n'.repeat(39)) && !r.t.includes('nnn')); google.close(); rmSync(dir, { recursive: true });

// 7b. The DuckDNS tool, against a stand-in DuckDNS and a stand-in certificate authority that really signs the request
const x509 = await import('@peculiar/x509'), { webcrypto } = await import('node:crypto'); x509.cryptoProvider.set(webcrypto);
const lab = mkdtempSync(join(tmpdir(), 'sv-duck-')), L = A + 14, TOKEN = '01234567-89ab-cdef-0123-456789abcdef', asked = [], alg = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' }, ca = await webcrypto.subtle.generateKey(alg, true, ['sign', 'verify']);
const caCert = await x509.X509CertificateGenerator.createSelfSigned({ serialNumber: '01', name: 'CN=Lab', notBefore: new Date(Date.now() - 1e6), notAfter: new Date(Date.now() + 1e10), signingAlgorithm: alg, keys: ca, extensions: [new x509.BasicConstraintsExtension(true, undefined, true)] });
let days = 90, proven = false, chain = '', orders = 0;
const labServer = createServer((q, x) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', async () => {
  const u = new URL(q.url, `http://127.0.0.1:${L}`), at = (p) => `http://127.0.0.1:${L}${p}`, send = (o, code = 200, h = {}) => { x.writeHead(code, { 'content-type': 'application/json', 'replay-nonce': String(Math.random()).slice(2), ...h }); x.end(typeof o === 'string' ? o : JSON.stringify(o)); };
  if (u.pathname === '/update') { asked.push(Object.fromEntries(u.searchParams)); return send(u.searchParams.get('token') === TOKEN ? 'OK' : 'KO'); }
  if (u.pathname === '/dir') return send({ newNonce: at('/nonce'), newAccount: at('/account'), newOrder: at('/order'), meta: { termsOfService: at('/tos') } });
  if (u.pathname === '/account') return send({ status: 'valid' }, 201, { location: at('/account/1') });
  const order = { status: chain ? 'valid' : proven ? 'ready' : 'pending', identifiers: [{ type: 'dns', value: 'svtest.duckdns.org' }], authorizations: [at('/authz')], finalize: at('/finalize'), ...(chain ? { certificate: at('/cert') } : {}) };
  if (u.pathname === '/order') { orders++; proven = false; chain = ''; return send({ ...order, status: 'pending', certificate: undefined }, 201, { location: at('/order/1') }); }
  if (u.pathname === '/authz') return send({ status: proven ? 'valid' : 'pending', identifier: { type: 'dns', value: 'svtest.duckdns.org' }, challenges: [{ type: 'dns-01', url: at('/chal'), token: 'lab', status: proven ? 'valid' : 'pending' }] });
  if (u.pathname === '/chal') { proven = asked.at(-1)?.txt?.length === 43; return send({ type: 'dns-01', url: at('/chal'), token: 'lab', status: proven ? 'valid' : 'invalid' }); }
  if (u.pathname === '/finalize') { const csr = new x509.Pkcs10CertificateRequest(Buffer.from(JSON.parse(Buffer.from(JSON.parse(b).payload, 'base64url')).csr, 'base64url')); chain = (await x509.X509CertificateGenerator.create({ serialNumber: '02', subject: 'CN=svtest.duckdns.org', issuer: caCert.subject, notBefore: new Date(Date.now() - 60 * 864e5 * (days < 0 ? 2 : 0) - 1000), notAfter: new Date(Date.now() + Math.abs(days) * 864e5), signingAlgorithm: alg, publicKey: csr.publicKey, signingKey: ca.privateKey, extensions: [new x509.SubjectAlternativeNameExtension([{ type: 'dns', value: 'svtest.duckdns.org' }])] })).toString('pem'); return send({ ...order, status: 'valid', certificate: at('/cert') }, 200, { location: at('/order/1') }); }
  if (u.pathname === '/cert') return send(chain, 200, { 'content-type': 'application/pem-certificate-chain' });
  return send(u.pathname === '/order/1' ? order : {});
}); }).listen(L);
const labEnv = { ENV_FILE: join(lab, 'env'), CERT_DIR: join(lab, 'cert'), DUCK_URL: `http://127.0.0.1:${L}`, ACME_URL: `http://127.0.0.1:${L}/dir`, LAN_IP: '192.168.7.7' }, start0 = 'GEMINI_API_KEY=keep\nPORT=5180\n'; writeFileSync(labEnv.ENV_FILE, start0);
const duck = (input, more = {}, ...args) => new Promise((ok) => { const c = spawn(process.execPath, ['scripts/https.mjs', ...args], { env: { ...process.env, ...labEnv, ...more } }); let t = ''; c.stdout.on('data', (d) => (t += d)); c.stderr.on('data', (d) => (t += d)); c.on('exit', (e) => ok({ e, t })); c.stdin.end(input); });
r = [await duck(`svtest\n${TOKEN}\nno\n`), await duck('sv test!\n'), await duck(`svtest\n${TOKEN.replace('0', '1')}\nyes\n`), await duck(`svtest\n${TOKEN}\nyes\n`, { LAN_IP: '8.8.8.8' })];
check('I1', 'terms refused, wrong name, wrong token or a public address: stops and stores nothing', r.every((x) => x.e === 1) && readFileSync(labEnv.ENV_FILE, 'utf8') === start0 && !asked.some((x) => x.ip === '8.8.8.8'), r.map((x) => x.t.trim().split('\n').at(-1)).join(' / '));
asked.length = 0; r = await duck(`https://SVtest.duckdns.org\n${TOKEN}\nyes\n`); let conf = readFileSync(labEnv.ENV_FILE, 'utf8');
check('I2', 'the certificate is issued with a text record only; the name gets the private address', r.e === 0 && asked[0]?.ip === '192.168.7.7' && asked[1]?.txt?.length === 43 && asked.at(-1)?.clear === 'true' && /HOSTS=svtest\.duckdns\.org/.test(conf) && conf.startsWith(start0.trim()), r.t.trim().split('\n').slice(-1)[0]);
check('I3', 'the token is never printed', !r.t.includes(TOKEN));
n = orders; asked.length = 0; r = await duck('', {}, '--renew'); check('I4', 'nothing to renew: nobody is contacted', r.e === 0 && orders === n && !asked.length);
r = await duck('', { LAN_IP: '192.168.7.9' }, '--renew'); check('I5', 'a new address of this computer is passed on, without a new certificate', asked.length === 1 && asked[0].ip === '192.168.7.9' && orders === n);
const own = Object.fromEntries(readFileSync(labEnv.ENV_FILE, 'utf8').split(/\r?\n/).filter((x) => /^(HOSTS|TLS_|DUCKDNS)/.test(x)).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]));
const s9 = await start(L + 1, { ...labEnv, ...own }, '--phone'); r = await new Promise((ok) => { const q = https({ host: '127.0.0.1', port: L + 2, servername: 'svtest.duckdns.org', ca: caCert.toString('pem'), headers: { host: `svtest.duckdns.org:${L + 2}` }, agent: false }, (x) => { x.resume(); ok({ status: x.statusCode, ok: x.socket.authorized }); }); q.on('error', (e) => ok({ error: e.message })); q.end(); });
check('I6', 'the site opens under that name with this certificate', r.status === 200 && r.ok === true, JSON.stringify(r)); s9.kill();
days = -20; rmSync(join(lab, 'cert', 'trusted-cert.pem')); await duck('', {}, '--renew'); n = orders; days = 90; r = await duck('', {}, '--renew'); check('I7', 'a certificate near its end is renewed by itself', orders === n + 1 && r.e === 0, r.t.trim().split('\n').at(-1)); labServer.close(); rmSync(lab, { recursive: true });
const { isLocal } = await import('../server/local.ts'); check('I8', 'only devices of the private network may connect', ['192.168.100.5', '::ffff:10.1.2.3', '172.16.0.9', '127.0.0.1', '::1'].every(isLocal) && !['8.8.8.8', '::ffff:41.223.10.1', '172.32.0.1', '100.64.0.1', '2a01:cb00::1', '', '192.169.1.1'].some((x) => isLocal(x)));

// 8. The copies beside the project
const near = readdirSync('..').filter((x) => x.startsWith('backup_')), s8 = await start(T + 7), open = []; for (const b of near) for (const p of [`/${b}/.env`, `/../${b}/.env`, `/..%2f${b}%2f.env`, `/%2e%2e/${b}/.env`, `/..%5c${b}%5c.env`, `/assets/..%2f..%2f..%2f${b}%2f.env`]) { const x = await raw(T + 7, p); if (!x.status || /GEMINI|"key"/.test(x.text)) open.push(p); }
check('H1', 'no copy beside the project can be reached from the site', !open.length, `${near.length} copies, ${near.length * 6} attempts`); s8.kill();
console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
