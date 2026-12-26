// Before the site starts: makes the encrypted database and its key, once. The key stays in .env on this computer. Never replaces a lost key.
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
if (!process.env.ENV_FILE) process.chdir(dirname(dirname(fileURLToPath(import.meta.url))));
const { store, value } = await import('./env.mjs'), { databaseFile, openRecords } = await import('../server/records.ts');
if (!existsSync(databaseFile())) {
  if (!value('DATA_KEY')) store({ DATA_KEY: randomBytes(32).toString('hex') });
  process.env.DATA_KEY = value('DATA_KEY'); (await openRecords(true)).close(); console.log('The encrypted database is ready. Keep a private copy of the file .env.');
} else if (!value('DATA_KEY')) console.log('Saved data exists, but its DATA_KEY is missing from .env. Restore the old .env; nothing was changed.');
