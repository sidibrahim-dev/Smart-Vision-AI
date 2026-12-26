// First set-up of the owner's panel, or a new password when the old one is forgotten. The password is typed hidden. Usage: set-admin.bat
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
if (!process.env.ENV_FILE) process.chdir(dirname(dirname(fileURLToPath(import.meta.url))));
const { ask, store, value } = await import('./env.mjs'), { openRecords, databaseFile } = await import('../server/records.ts');
const end = (text, code) => { console.log(text); process.exitCode = code; };
if (process.argv.includes('--check')) { process.env.DATA_KEY = value('DATA_KEY'); const r = await openRecords(); const ok = !!r?.hasPassword(); r?.close(); process.exit(ok ? 0 : 1); }
try {
  let key = value('DATA_KEY');
  if (!key && existsSync(databaseFile())) throw new Error('Saved data exists, but its DATA_KEY is missing from .env. Restore the old .env first; nothing was changed.');
  const one = await ask('Choose a password for the panel (10 characters or more, Latin letters and digits, it stays hidden): ', true);
  if (one.length < 10 || one.length > 200) end('Nothing changed: the password is too short.', 1);
  else if (one !== (await ask('Type it again: ', true))) end('Nothing changed: the two do not match.', 1);
  else {
    if (!key) store({ DATA_KEY: (key = randomBytes(32).toString('hex')) });
    process.env.DATA_KEY = key; const r = await openRecords(true); r.setPassword(one); r.note('password'); r.close();
    end(`Done. Close the black window of the site and open it again, then open on THIS computer:\n  http://127.0.0.1:${Number(value('ADMIN_PORT')) || (Number(value('PORT')) || 5180) + 2}\n\nKeep a private copy of the file .env: without its DATA_KEY the saved data cannot be read again.`, 0);
  }
} catch (e) { end(e.message, 1); }
