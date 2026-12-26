// Shared by the tools that ask for a secret: reads .env, asks without showing the answer, stores values.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
export const file = process.env.ENV_FILE || '.env';
export const read = () => (existsSync(file) ? readFileSync(file, 'utf8') : readFileSync('.env.example', 'utf8'));
export const value = (k) => new RegExp(`^${k}=(.*)$`, 'm').exec(read())?.[1].trim().replace(/^["']|["']$/g, '') ?? '';
export function store(values) {
  let s = read();
  for (const [k, v] of Object.entries(values)) { const line = `${k}=${v}`, at = new RegExp(`^${k}=[^\\r\\n]*`, 'm'); s = at.test(s) ? s.replace(at, () => line) : `${s.replace(/\s*$/, '')}\n${line}\n`; }
  writeFileSync(file + '.new', s, { mode: 0o600 }); renameSync(file + '.new', file);
}
let rest = '', over = false;
/** One typed or pasted line. A secret appears as stars. */
export function ask(question, secret = false) {
  const i = process.stdin; process.stdout.write(question); i.setEncoding('utf8'); if (i.isTTY) i.setRawMode(true);
  return new Promise((ok) => {
    let s = '';
    const done = (x) => { i.off('data', take); i.off('end', last); if (i.isTTY) i.setRawMode(false); i.pause(); console.log(); ok(x.trim()); }, last = () => { over = true; done(s); };
    const take = (d) => { for (let n = 0; n < d.length; n++) { const c = d[n];
      if (c === '\r' || c === '\n') { rest = d.slice(n + 1).replace(/^\n/, ''); return done(s); }
      if (c === '\u0003') { console.log(); process.exit(1); }
      if (c === '\b' || c === '\u007f') { if (s) { s = s.slice(0, -1); if (i.isTTY) process.stdout.write('\b \b'); } } else if (c >= ' ' && c < '\u007f') { s += c; if (i.isTTY) process.stdout.write(secret ? '*' : c); } } };
    i.on('data', take); i.on('end', last); i.resume(); const r = rest; rest = ''; if (r) take(r); else if (over) last();
  });
}
