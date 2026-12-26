# API

Both servers speak JSON. Errors look like `{ "error": "code" }`.

## Rules for every request of the site

- `POST` needs an `Origin` equal to the site's own address (403) and `Content-Type: application/json` (415).
- Only known host names are answered (421).
- Limits per minute: 15 per visitor, 30 for all AI requests, 300 in total (429 with `Retry-After`).
- The account is an `HttpOnly`, `SameSite=Strict` cookie.

## Site, port 5180

| Method and path | Body | Answer |
|---|---|---|
| `GET /api/status` | | `{ ai, accounts, hosted, contact, days }` |
| `GET /api/account` | | `{ name, phone, age, sex, exams }`, or `{ name: null }` |
| `POST /api/account/start` | `{ name, phone, age, sex, agree: true, terms }` | `{ consent }`, and the account cookie |
| `POST /api/account/leave` | | `{ ok }`: this browser lets go of the account |
| `POST /api/account/delete` | `{ what: "photos" \| "account" }` | `{ ok }`: deletes the person's own data |
| `POST /api/keep` | the check, its photos, PDF and `consent` (up to 14 MB) | `{ undo }`: the word that takes the check back |
| `POST /api/keep/undo` | `{ undo }` | `{ ok }` |
| `POST /api/chat` | `{ consent: true, lang: "ar" \| "fr", messages: [{ role, text }] }` | `{ text }` |
| `POST /api/prescription` | `{ consent: true, image: "data:image/jpeg;base64,..." }` (JPEG, PNG, WebP) | values as JSON (schema in `server/prompts.ts`) |

`terms` is the version in `src/lib/terms.ts`. The exact format of a check is in `server/keep.ts`. One consent is valid for one check. At most 6 checks per account in a day.

The files under `/models/` are given only to an account with a valid agreement (401 or 403 otherwise).

**Off unless `EXAM_AI=1`** (404): `POST /api/eyes`, `POST /api/speak`, `POST /api/examiner`. No page uses them.

### Error codes

| Code | Meaning |
|---|---|
| `bad` | wrong or missing data |
| `refused` | no agreement, or an old text of it |
| `account` | no account in this browser |
| `consent` | no valid agreement |
| `closed` | accounts are not available from here |
| `origin` | request from another site |
| `quota`, `wait` | too many requests |
| `full` | the storage is full |
| `network` | the AI service is missing or did not answer |
| `notfound` | no such address |

## Admin panel, 127.0.0.1:5182

Reachable only from the same computer. Everything except the login needs a session (401). Five wrong passwords stop the login for 15 minutes.

| Method and path | Purpose |
|---|---|
| `POST /api/login`, `POST /api/logout` | open and close the session |
| `GET /api/me` | is the session valid? |
| `GET /api/stats` | numbers for the first page |
| `GET /api/people?q=` | list and search |
| `GET /api/people/:id` | one person with the checks |
| `DELETE /api/people/:id` | delete a person and everything saved |
| `DELETE /api/exams/:id` | delete a check |
| `DELETE /api/exams/:id/photos` | delete the photos of a check |
| `GET /api/files/:id` | one photo or PDF |
| `GET /api/settings`, `PUT /api/settings` | e-mail notice |
| `POST /api/settings/test` | send a test notice |
| `POST /api/password` | `{ now, next }`: change the password |
