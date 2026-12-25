# AstroVaani – Vedic Astrology Platform

AstroVaani is a responsive, dark-cosmic astrology web application built with **HTML5, CSS3, Vanilla JavaScript, Node.js, and Express.js**. It allows visitors to explore the platform, submit their birth details, and claim a **one-time free sample personalized astrology report**.

---

## Features

- **Dark Cosmic Design**: Almost-black navy backgrounds (`#070A18`, `#0F1729`), champagne-gold accents (`#C6A65B`, `#E5C77F`), Cormorant Garamond headings, Cinzel wordmark, and Poppins body text.
- **Responsive Sticky Header**: Custom SVG celestial logo, accessible Services dropdown (desktop & mobile), and mobile hamburger menu.
- **Hero Celestial Sphere**: Custom vector constellation sphere with orbital rings, zodiac glyphs, twinkling starfield canvas, and subtle floating animation.
- **Free Astrology Report Form**: Full client-side and server-side validation, country-code phone validation, past-date enforcement, conditional "Other" reason field, consent checkbox, and duplicate-submission guard.
- **One-Time Free Report Enforcement**: Tracks claimed emails privately on the server (`data/reports.json`). Never exposes existing reports merely by entering an email address.
- **Returning Report Access**: Stores only a random `reportRef` token in `localStorage` so returning visitors on the same browser can reopen their report safely without storing personal contact details in the browser.
- **Sample Personalized Report Page**: Printable report displaying Western zodiac sun sign, traits, lucky colour/number, career & relationship tendencies, reason-specific guidance, and clear sample disclaimers.
- **Contact Form & FAQ Accordion**: Private contact storage (`data/contacts.json`) and smooth accessible accordion.
- **Accessibility & Motion**: Keyboard-accessible dropdowns/modals, focus indicators, and full `prefers-reduced-motion` support.

---

## Project Structure

```text
AstroVaani/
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
│   ├── reports.json        # Private report submissions (gitignored)
│   └── contacts.json       # Private contact messages (gitignored)
├── server.js               # Express backend & live reload setup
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
| `GET` | `/api/health` | Simple server health check |
| `POST` | `/api/generate-report` | Validates birth details, enforces one report per email, saves privately, and returns `reportRef` + sample report |
| `GET` | `/api/report/:reportRef` | Retrieves a saved report strictly via its random 32-char hex token (never exposes raw phone/email) |
| `POST` | `/api/contact` | Validates and stores contact form messages privately in `data/contacts.json` |

---

## Privacy & Prototype Limitations

- **Private Data Storage**: `data/reports.json` and `data/contacts.json` live outside `public/` and are excluded in `.gitignore` so personal details are never served statically or committed to Git.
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
