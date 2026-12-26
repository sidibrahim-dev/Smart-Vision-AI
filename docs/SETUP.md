# Setup

## Requirements

- Node.js 22.18 or newer (the server runs TypeScript directly and uses `node:sqlite`)
- Microsoft Edge or Chrome, and a camera for the eye check
- Internet for the first installation, and for the optional AI functions

## Windows

| File | What it does |
|---|---|
| `start.bat` | installs and builds on the first run, then starts the site and the panel |
| `stop.bat` | stops them |
| `set-admin.bat` | sets or changes the password of the panel |
| `open-admin.bat` | opens the panel |
| `set-key.bat` | checks and saves a Gemini key |
| `start-phone.bat` | also lets phones of the same Wi-Fi open the site |
| `set-https.bat` | trusted certificate for the phone through DuckDNS (optional) |

On other systems use the commands in the [README](../README.md#quick-start). The project was tested on Windows 11.

## Settings

Settings are read from `.env`, which the set-up tools create. [`.env.example`](../.env.example) lists them without real values. Never commit `.env`.

| Variable | Meaning | Default |
|---|---|---|
| `GEMINI_API_KEY` | key for the assistant and AI prescription reading | none: local answers and local reading |
| `GEMINI_MODELS` | models, in the order they are tried | see `.env.example` |
| `PORT`, `ADMIN_PORT` | ports of the site and the panel | 5180, and `PORT` + 2 |
| `DATA_KEY` | encryption key of the database, written by `scripts/ready.mjs`. **Lost key = lost data** | created on set-up |
| `DATA_DIR` | folder of the database | `data` |
| `HOSTS`, `TLS_CERT`, `TLS_KEY` | names of the site and its certificate | none |
| `DUCKDNS_NAME`, `DUCKDNS_TOKEN` | written by `set-https.bat` | none |
| `TRUST_PROXY` | `1` only behind an https proxy | off |
| `PUBLIC`, `PUBLIC_CHECK`, `PUBLIC_AI` | hosting mode, and what is open in it | off |
| `CONTACT`, `KEEP_DAYS`, `BACKUP_DAYS`, `AI_PER_DAY` | hosting: contact, storage time, copies, daily AI limit | -, 365, 7, 1000 |
| `EXAM_AI` | `1` opens services in the code that no page uses | off |

## Gemini key (optional)

1. Create a key at https://aistudio.google.com/apikey.
2. Run `set-key.bat` (or `node scripts/key.mjs`). The key is checked and saved in `.env`.
3. Restart the site.

The key stays on the server and never reaches the browser. On the free plan Google may use what is sent to improve its services.

## Development

```bash
npm start               # server, keep it running
npm run dev             # site with live reload: http://localhost:5190
npm run dev:panel       # panel with live reload: http://127.0.0.1:5191
```

After changes in `src` run `npm run build`; after changes in `admin/src` run `npm run build --prefix admin`; after changes in `server` restart the server.

## Common problems

| Problem | Solution |
|---|---|
| The site does not open | run `start.bat` and keep its window open |
| The panel does not open | no password yet: run `set-admin.bat` |
| Port 5180 is used by another program | change `PORT` in `.env` |
| The camera does not start | open the site in Edge or Chrome at `localhost`, and press Allow |
| The camera does not start on a phone | browsers need https: use `start-phone.bat` |
