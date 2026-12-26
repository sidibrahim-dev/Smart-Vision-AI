// Puts this project's own API key into .env. The key is typed hidden and never printed. Usage: set-key.bat
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
if (!process.env.ENV_FILE) process.chdir(dirname(dirname(fileURLToPath(import.meta.url))));
const { ask, store, value } = await import('./env.mjs'), BASE = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta';
const end = (text, code) => { console.log(text); process.exitCode = code; };

const key = await ask('Paste the NEW key of Smart Vision AI (right-click pastes), then press Enter: ', true);
if (!/^[\w.-]{30,200}$/.test(key)) end('Nothing changed: this does not look like a key.', 1);
else if (key === value('GEMINI_API_KEY')) end('Nothing changed: this is the key already in use here.', 1);
else {
  // Lists the models: checks the key without using the daily share.
  const status = await fetch(`${BASE}/models?pageSize=1`, { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(15000) }).then((r) => r.status, () => 0);
  if (status !== 200) end(status ? `Nothing changed: the service refused this key (${status}).` : 'Nothing changed: no connection to the service. Try again.', 1);
  else { store({ GEMINI_API_KEY: key }); end('Done: the new key works and is saved. Close the black window of the site and open it again.', 0); }
}
