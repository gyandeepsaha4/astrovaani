# AstroVaani – Vedic Astrology Platform

AstroVaani is a responsive, dark-cosmic astrology web application built with **HTML5, CSS3, Vanilla JavaScript, Node.js, and Express.js**. It allows visitors to explore the platform, submit their birth details, and claim a **one-time free sample personalized astrology report**.

---

## Features

- **Dark Cosmic Design**: Almost-black navy backgrounds (`#070A18`, `#0F1729`), champagne-gold accents (`#C6A65B`, `#E5C77F`), Cormorant Garamond headings, Cinzel wordmark, and Poppins body text.
- **Responsive Sticky Header**: Custom SVG celestial logo, accessible Services dropdown (desktop & mobile), and mobile hamburger menu.
- **Hero Celestial Sphere**: Custom vector constellation sphere with orbital rings, zodiac glyphs, twinkling starfield canvas, and subtle floating animation.
- **Free Astrology Report Form**: Full client-side and server-side validation, country-code phone validation, past-date enforcement, conditional "Other" reason field, consent checkbox, and duplicate-submission guard.
- **One-Time Free Report Enforcement**: Tracks claimed emails privately in **Supabase Postgres** (production) or a local JSON file (development). Never exposes existing reports merely by entering an email address.
- **Graceful Without Storage**: If Supabase is not configured on a production deploy, the site still loads fully while report and contact submissions are clearly disabled until permanent storage is set up.
- **Returning Report Access**: Stores only a random `reportRef` token in `localStorage` so returning visitors on the same browser can reopen their report safely without storing personal contact details in the browser.
- **Sample Personalized Report Page**: Printable report displaying Western zodiac sun sign, traits, lucky colour/number, career & relationship tendencies, reason-specific guidance, and clear sample disclaimers.
- **Contact Form & FAQ Accordion**: Private contact storage (Supabase or local JSON) and smooth accessible accordion.
- **Accessibility & Motion**: Keyboard-accessible dropdowns/modals, focus indicators, and full `prefers-reduced-motion` support.

---

## Project Structure

```text
AstroVaani/
├── api/
│   └── index.js            # Vercel serverless entry (re-exports the Express app)
├── lib/
│   └── storage.js          # Storage layer: Supabase (prod), JSON (dev), or disabled (none)
├── public/
│   ├── index.html          # Main landing page & report request form
│   ├── report.html         # Personalized sample astrology report page
│   ├── css/
│   │   └── styles.css      # Cosmic design system & responsive layouts
│   ├── js/
│   │   ├── main.js         # Starfield, nav, dropdown, FAQ, modals, reveal
│   │   ├── form.js         # Report form & contact form validation/API
│   │   └── report.js       # Report loader & safe DOM renderer
│   └── assets/
│       ├── images/
│       └── icons/
├── data/
│   ├── astrology-data.json # Curated sample zodiac & guidance dataset
│   ├── reports.json        # Local-dev report submissions (gitignored)
│   └── contacts.json       # Local-dev contact messages (gitignored)
├── supabase/
│   └── schema.sql          # Postgres tables + RLS for production storage
├── server.js               # Express backend (also exported for Vercel)
├── vercel.json             # Vercel routing + function config
├── .env.example            # Documented environment variables (no secrets)
├── package.json
├── .gitignore
└── README.md
```

---

## Getting Started

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (v18 or later recommended) and npm.

### 2. Install Dependencies
```bash
npm install
```
> On Windows PowerShell where script execution policy restricts `npm.ps1`, use `npm.cmd install`.

### 3. Start the Development Server
```bash
npm run dev
```
This starts Express with **Nodemon** (automatic server restart on backend changes) and **browser live reload** (automatic refresh on `public/` file changes).

Open in your browser:
```
http://localhost:3000
```

For production mode (without live reload or nodemon):
```bash
npm start
```

---

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check; also reports whether persistent storage is configured (`storage.mode`, `storage.enabled`) |
| `POST` | `/api/generate-report` | Validates birth details, enforces one report per email, saves privately, and returns `reportRef` + sample report |
| `GET` | `/api/report/:reportRef` | Retrieves a saved report strictly via its random 32-char hex token (never exposes raw phone/email) |
| `POST` | `/api/contact` | Validates and stores contact form messages privately |

---

## Storage

Submissions are stored through a single storage layer (`lib/storage.js`), which picks a mode from the environment:

| Mode | When it is used | Behaviour |
| --- | --- | --- |
| `supabase` | `SUPABASE_URL` **and** `SUPABASE_SERVICE_ROLE_KEY` are set | Persists to Supabase Postgres (production). |
| `file` | No credentials, and **not** running in production | Persists to the private JSON files `data/reports.json` / `data/contacts.json` (local development). |
| `none` | No credentials, and `NODE_ENV=production` (e.g. a Vercel deploy before Supabase is wired up) | The site loads normally, but the report and contact forms are disabled and write requests return **HTTP 503**. |

- **No startup disk access**: nothing is written to the filesystem at boot, so an unconfigured deploy never hits the read-only `/var/task` filesystem. Local JSON files are only touched lazily, on the first write, and only in `file` mode.
- **Graceful without credentials**: on Vercel, if Supabase is not configured the page still renders fully; the frontend reads `GET /api/health`, disables the submit buttons, and shows a clear "temporarily unavailable" notice until permanent storage is set up.
- **Never send secrets to the browser**: the Supabase service-role key is a **server-only secret**, read from the environment on the server and never exposed to the frontend or committed to Git.

---

## Deployment (Vercel + Supabase)

### 1. Create the Supabase project and tables
1. Sign in at [supabase.com](https://supabase.com) and create a new project (note your database password).
2. Open **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql), and click **Run**. This creates the `reports` and `contacts` tables with Row Level Security enabled.
3. Go to **Project Settings → API** and copy:
   - **Project URL** (e.g. `https://xxxxxxxx.supabase.co`)
   - **service_role** key (under "Project API keys" — the secret one, *not* the `anon` key)

### 2. Configure environment variables locally (optional, for testing Supabase)
1. Copy `.env.example` to `.env`.
2. Fill in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
3. Run `npm run dev`. The console should print `Storage: Supabase (production persistent storage)`.
4. `.env` is gitignored and must never be committed. To return to local-file mode, remove or empty those variables.

### 3. Deploy to Vercel
1. Push this repository to GitHub (only after you approve the changes).
2. In [vercel.com](https://vercel.com), click **Add New → Project** and import the repository.
3. Framework preset: **Other**. Build command: leave empty. Output directory: leave empty (Vercel uses `vercel.json`).
4. Under **Settings → Environment Variables**, add (for Production, Preview, and Development):
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
5. Click **Deploy**. Vercel routes every request to the Express app via `api/index.js`.

> **Deploying before Supabase is ready?** That is fine. In `none` mode the site still loads normally; `/api/health` reports `storage.enabled: false`, and the report/contact buttons are disabled with a clear notice. Add the two environment variables at any time and redeploy to switch the forms on.

### 4. Verify
- Open `https://<your-app>.vercel.app/api/health` → returns `{"status":"ok","app":"AstroVaani","storage":{"mode":"supabase","enabled":true}}` once credentials are configured (or `"mode":"none","enabled":false` before then).
- Submit the report form and confirm the record appears in the Supabase **Table Editor → reports** table.
- Re-submitting the same email should return `409` ("already claimed").

> The `vercel.json` `includeFiles` option bundles the `public/` folder with the serverless function. The astrology dataset is `require()`-ed so it is bundled automatically.

---

## Privacy & Prototype Limitations

- **Private Data Storage**: In production, submissions live in a private Supabase Postgres database protected by Row Level Security (no public policies). In local development they live in `data/reports.json` / `data/contacts.json`, which are outside `public/` and gitignored, so personal details are never served statically or committed to Git.
- **Email Identity Check**: The prototype uses the submitted email address to limit free reports to one per identity. This does not prevent a user from submitting multiple different email addresses.
- **Local Reference Token**: Returning visitors reopen their report using a random `reportRef` token stored in `localStorage`. Clearing browser storage or switching devices will hide the quick link; for privacy, reports are never revealed just by entering an email address.
- **Sample Interpretation vs. Vedic Kundli**: Generated reports match the user's birth date to a **Western zodiac sun sign** and predefined guidance themes. They are clearly labeled as sample interpretations and are **not** accurate sidereal Vedic Janam Kundli calculations (planetary longitudes, Lagna, Moon sign, or Nakshatra). Dedicated astrology calculation libraries/APIs can be integrated later.

---

## Testing Checklist

1. **Navigation & Dropdown**: Test desktop sticky header, Services dropdown (click, outside click, `Escape`, Arrow keys), and mobile hamburger menu.
2. **Form Validation**: Submit empty form, invalid email, invalid phone length for selected country code, future date of birth, unchecked consent, and `"Other"` reason without specifying text.
3. **Report Generation**: Submit valid details and confirm redirect to `/report.html?ref=...` with personalized zodiac card, lucky colour/number, traits, and selected guidance.
4. **One-Time Restriction**: Return to `/index.html`, confirm `"View My Saved Report"` banner appears, and re-submit the same email to verify the server returns `409 Conflict` without exposing the previous report.
5. **Contact Form**: Submit a valid contact message and verify success message appears only after `POST /api/contact` succeeds.
6. **Responsive Layouts**: Check Desktop (1280px+), Tablet (768px), and Mobile (375px) for smooth stacking and zero horizontal overflow.
7. **Print Report**: Click **Print Report** on `report.html` to verify clean print-friendly styling.
