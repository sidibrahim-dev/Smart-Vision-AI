# Smart Vision AI

[العربية](README.ar.md)

A website in Arabic and French that guides a person through a **preliminary eye check** with an ordinary camera and screen, with an admin panel for the owner. Developed by **Sidi Brahim**.

> **Awareness and screening only.** It does not diagnose eye disease, does not measure lens power and does not replace a specialist. Its accuracy on real people has not been studied, and no optometrist has reviewed the tests yet.

![Home page](docs/images/home.png)

| Camera check | Report |
|---|---|
| ![Camera check](docs/images/camera-check.png) | ![Report](docs/images/report.png) |

*The face is a drawn test face and all data shown is made up.*

## Functions

- **Guided camera check**: photographs each eye, confirms gaze directions, following, blinking and head turns
- **Six vision tests**: acuity (far and near), contrast, astigmatism dial, Amsler grid, colour vision
- **Prescription reading**: SPH, CYL, AXIS and ADD from a photo, with a plain explanation
- **Prescription comparison**: what changed between two prescriptions
- **Optics assistant**: answers questions in Arabic or French, with local answers when no AI key is set
- **PDF report**: built in the browser, with an optional password
- **Admin panel**: people, saved checks, statistics, settings; opens on the owner's computer only

## Technologies

| Part | Used |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router 7 |
| Backend | Node.js 22, Hono |
| Database | SQLite (`node:sqlite`), personal data encrypted with AES-256-GCM |
| Computer vision | MediaPipe Face Landmarker (478 points), in the browser |
| Text recognition | Tesseract.js, in the browser |
| Generative AI (optional) | Google Gemini API, called only by the server |

The measurements and the analysis in the report come from geometry and fixed rules. Camera images are not sent to Gemini.

## Quick start

You need [Node.js](https://nodejs.org) **22.18 or newer** and Microsoft Edge or Chrome.

**Windows:** download the project and double-click `start.bat`. The first run installs the libraries, builds the site, creates the encrypted database and asks you to choose the password of the panel.

**Any system:**

```bash
git clone https://github.com/sidibrahim-dev/Smart-Vision-AI.git
cd Smart-Vision-AI
npm ci
npm ci --prefix admin --ignore-scripts
npm run build:all
node scripts/ready.mjs     # creates the encrypted database and its key in .env
node scripts/admin.mjs     # choose the password of the panel
npm start
```

| | Address |
|---|---|
| Site | http://localhost:5180 |
| Admin panel | http://127.0.0.1:5182 |

No API key is needed to run it. For the AI assistant, see [docs/SETUP.md](docs/SETUP.md).

## Structure

```
src/        site: pages, components, i18n (Arabic, French), lib (vision, tests, prescriptions, PDF)
admin/      admin panel (React), based on shadcn-admin
server/     Node server: API, accounts, consent, encrypted database, panel, Gemini
scripts/    set-up and start tools
public/     icons, recorded voice, face model, licence texts
tests/      logic, security and browser tests, with synthetic samples
deploy/     hosting files (Ubuntu, systemd, Nginx), installed on a clean Ubuntu 24.04 by GitHub Actions at every change
docs/       documentation
```

Dependencies are listed in `package.json` and `admin/package.json`, with exact versions in the lock files. Python is needed only to redraw the sample pictures (`tests/requirements.txt`).

## Documentation

| | |
|---|---|
| [SETUP](docs/SETUP.md) | installation, settings, common problems |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | parts, data flow, database |
| [API](docs/API.md) | every endpoint of the site and the panel |
| [DEVELOPER](docs/DEVELOPER.md) · [VISION_TESTS](docs/VISION_TESTS.md) | developer guide, optical references (Arabic) |
| [SECURITY](docs/SECURITY.md) · [REVIEW](docs/REVIEW.md) | security review, test results (Arabic) |
| [THIRD_PARTY](docs/THIRD_PARTY.md) | open-source parts and their licences (Arabic) |
| [Presentation](docs/presentation) | slides in English and Arabic |

## Tests

```bash
npm test              # logic
npm run security      # attacks on a local test server with a throw-away database
npm run e2e           # browser (Microsoft Edge)
```

## Privacy

Video is analysed in the browser and never recorded. Photos, results and the report are saved, encrypted, on the computer that runs the site, only after the person agrees. Never publish your `.env` file or `data` folder: they hold the encryption key and the saved checks.

Before opening the site to the public, read [deploy/README.md](deploy/README.md): it needs a data-protection permit, a review of the Gemini terms and a review by an optometrist.

## Licence

No licence has been chosen for the project's own code yet, so all rights are reserved by its author. Third-party parts keep their own licences: see [docs/THIRD_PARTY.md](docs/THIRD_PARTY.md) and [admin/LICENSE](admin/LICENSE).
