# Architecture

```mermaid
flowchart LR
  subgraph B[Browser]
    UI[React site, Arabic and French]
    CV[MediaPipe and eye geometry]
    OCR[Tesseract.js, rules, PDF]
    P[Admin panel]
  end
  subgraph S[Node.js server]
    A[Site API :5180]
    D[(SQLite, encrypted)]
    N[Panel API 127.0.0.1:5182]
  end
  G[Google Gemini API]
  UI --> CV
  UI --> OCR
  UI -->|JSON| A
  P -->|JSON| N
  A --> D
  N --> D
  A -->|questions and prescription photos, after consent| G
```

## Path of a check

1. The person enters name, WhatsApp number, age and sex, and agrees. The server creates the account and records the agreement.
2. Only then does the server hand out the face model (`/models/...`), and the camera starts.
3. `src/lib/tracker.ts` runs MediaPipe on the video. `src/lib/eye.ts` computes eye opening, gaze, blinks and head pose. `src/lib/exam.ts` decides whether each requested movement was seen.
4. Each eye is photographed and does the screen tests; then both eyes together.
5. `src/lib/findings.ts` writes the findings by fixed rules. `src/components/reportPdf.ts` builds the PDF in the browser.
6. The check is sent to `/api/keep`, validated by `server/keep.ts`, and saved encrypted by `server/records.ts`.

## Where things are

| Area | Files |
|---|---|
| Pages | `src/pages`: `Exam`, `Prescription`, `Compare`, `Assistant`, `Account` |
| Eye tracking | `src/lib/tracker.ts`, `eye.ts`, `anatomy.ts`, `photos.ts` |
| Order of the check | `src/lib/brain.ts`, `exam.ts` |
| Vision tests | `src/components/tests`, `src/lib/acuity.ts`, `color.ts`, `digits.ts` |
| Prescriptions | `src/lib/ocr.ts` (reading), `rx.ts` (rules and comparison) |
| Assistant | `src/pages/Assistant.tsx`, `src/lib/knowledge.ts` (local answers and urgent signs), `server/prompts.ts` |
| Texts | `src/i18n` |
| Server | `server/app.ts` (API, protection), `accounts.ts`, `keep.ts`, `records.ts`, `admin.ts`, `gemini.ts`, `host.ts` |

## AI in the project

| Model | Where | Role |
|---|---|---|
| MediaPipe Face Landmarker | browser | finds 478 points of the face and irises |
| Tesseract LSTM | browser | reads printed prescriptions |
| Gemini Flash-Lite | Google, through the server | assistant answers; prescription photos if the person ticks the box |
| Gemini text-to-speech | used once in advance | recorded voice in `public/voice` |

A Gemini "examiner" and eye-photo description exist in the code but are switched off (`SEND` in `src/pages/Exam.tsx`, `EXAM_AI` on the server). No model was trained by this project.

## Database

One file, `data/records.db`, created on the first start and never part of the repository. Its schema is in `server/records.ts`.

| Table | Holds |
|---|---|
| `person` | encrypted details of a person |
| `exam` | date, recommendation level, encrypted results |
| `file` | encrypted photos and PDF |
| `session` | browser sessions of accounts |
| `consent` | time and version of each agreement |
| `setting` | settings of the panel |
| `event` | activity log without names |

Names, numbers, results, photos and reports are encrypted with AES-256-GCM. The key is in `.env`, not in the database. Dates, recommendation level and file sizes stay readable for statistics.
