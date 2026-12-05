# ◢◤ NEONVEIL — Cyber Threat Intelligence Feed

> A lightweight, dependency-free CTI news dashboard with a futuristic dark UI.
> Built with **pure HTML5, CSS3 and vanilla JavaScript**: no frameworks, no build step. Data is refreshed by a small local Python script.

**[🔴 Live demo](https://YOUR-USERNAME.github.io/neonveil/)** · **[Report an issue](https://github.com/YOUR-USERNAME/neonveil/issues)**

![NEONVEIL screenshot](docs/screenshot.png)

<!-- Optional: record a short GIF (ScreenToGif / ShareX) and uncomment -->
<!-- ![Demo](docs/demo.gif) -->

---

## Why this project exists

Security news is noisy: unverified tweets, recycled stories and clickbait. NEONVEIL is a small **proof of concept for a curated, verification-first feed** that treats every entry like a mini threat-intel report: what happened, how severe it is, who confirmed it, and what a defender should actually do.

It is also an exercise in building something useful **without any tooling**: open `index.html` behind any static server and it works.

## Features

| | |
|---|---|
| 🔎 **Search** | Full-text search across title, summary, recommendation, sources and IoCs |
| 🏷️ **Filters** | By category (Data Breach, Phishing, Vulnerability, Ransomware, Incident) and severity (Critical → Low) |
| 🔄 **Refresh on demand** | Run `fetcher.py` to regenerate `news.json`; an already open tab re-reads the file every 30 s and re-renders only when new entries appear |
| 📋 **One-click IoC copy** | Copies indicators in **defanged** form, ready to paste into tickets |
| 🔗 **Source links** | Every entry links directly to the confirming article or advisory |
| 🎨 **Iconography** | Inline SVG icons per category, severity, status and section, no icon libraries |
| 📱 **Responsive** | CSS Grid card layout from phone to ultrawide |

## Editorial model: verification first

Entries follow a strict, tiered source policy:

| Tier | Examples | Rule |
|---|---|---|
| **1: Authoritative** | CERT Polska, CISA (incl. KEV), NVD, vendor advisories | A single source is enough |
| **2: Reputable outlets** | BleepingComputer, SecurityWeek, The Hacker News, Krebs on Security | Must be cross-checked or paired with Tier 1 |
| **3: Early signals** | X/Twitter, Reddit, Telegram | Never published standalone |

Every entry carries a **verification status** (`Confirmed – Authoritative Source` / `Confirmed – Multiple Sources`), a **severity with a one-sentence justification**, and a **recommendation specific to that vulnerability** (fixed versions, mitigations, what to check), not generic advice.

## Security by design

Since the app renders third-party text and indicators, safety is part of the design:

- **No `innerHTML` for data.** All text is inserted through `textContent` / DOM APIs, so feed content cannot inject markup or scripts.
- **IoCs are never clickable.** They are shown as plain `<code>` text and **defanged** (`hxxp[:]//`, `example[.]com`). The renderer re-defangs domains, IPs and URLs even if the data file forgot to.
- **Links are restricted to `https`.** Source URLs are validated with the `URL` API; anything else is rendered as plain text. External links use `rel="noopener noreferrer nofollow"`.
- **Content Security Policy.** A strict CSP (`default-src 'self'`, no inline scripts or styles) is set in `index.html`.

## How it works

```mermaid
flowchart LR
    P[fetcher.py<br/>run manually] -->|regenerates| A[news.json]
    A -->|fetch, cache-busted| B[app.js]
    B -->|new entry IDs?| C{changed}
    C -- yes --> D[filter + sort<br/>by date and severity]
    C -- no --> E[do nothing]
    D --> F[build cards with DOM APIs]
    F --> G[CSS Grid UI]
```

1. You run `fetcher.py`, which regenerates `news.json` from the curated sources. The feed changes **only when you run it**.
2. `app.js` loads `news.json?t=<timestamp>` to bypass caches, on page load and then every 30 s.
3. It compares entry IDs with what is already on screen and re-renders **only when something new appears**, so a tab left open picks up the new data without a manual reload.
4. Cards are built node-by-node (never from HTML strings), with severity driving the accent color and glow.

## Data format

Entries live in `news.json`. Adding a news item means appending an object:

```json
{
  "id": "unique-stable-id",
  "status": "Confirmed – Multiple Sources",
  "title": "Concise, non-clickbait technical headline",
  "category": "Vulnerability",
  "severity": "Critical",
  "severityNote": "One sentence justifying the severity.",
  "published": "2026-11-25T20:30:00Z",
  "sources": [
    { "name": "CISA KEV", "url": "https://www.cisa.gov/..." },
    { "name": "Vendor advisory", "url": "https://vendor.example/advisory" }
  ],
  "summary": "2–4 sentences: target, attack vector, confirmed impact.",
  "recommendation": "Concrete steps: fixed versions, mitigations, what to check.",
  "iocs": [
    { "type": "cve", "value": "CVE-2026-0000" },
    { "type": "domain", "value": "malicious.example" }
  ]
}
```

| Field | Values |
|---|---|
| `category` | `Data Breach` · `Phishing` · `Vulnerability` · `Ransomware` · `Incident` |
| `severity` | `Critical` · `High` · `Medium` · `Low` |
| `published` | ISO 8601 timestamp, or a plain `YYYY-MM-DD` date when the time is unknown |
| `iocs[].type` | `cve`, `string`, `domain`, `ip`, `url` (domain/ip/url are auto-defanged) |

> Keep `id` stable. The live-update logic uses it to detect new items.

## Run locally

No build, no install.

**Option A: XAMPP**

1. Copy the project folder into XAMPP's `htdocs`:
   - macOS: `/Applications/XAMPP/htdocs/Cybersec/`
   - Windows: `C:\xampp\htdocs\Cybersec\`
2. Start Apache in the XAMPP control panel.
3. Open `http://localhost/Cybersec/`.

**Option B: any static server**

```bash
# Python
python -m http.server 8080

# or Node
npx serve .
```

Then open `http://localhost:8080`.

> ⚠️ Opening `index.html` directly via `file://` will not work. Browsers block `fetch()` for local files, so the feed needs an HTTP server.

## Refreshing the feed

The feed is regenerated by running the fetcher, not on a timer:

```bash
rm /Applications/XAMPP/htdocs/Cybersec/news.json
python3 /Applications/XAMPP/htdocs/Cybersec/fetcher.py
```

Reload the page (or wait up to 30 s with a tab already open) and the new entries appear.

## Deploy to GitHub Pages (free hosting for your demo)

GitHub Pages serves static files only, so the hosted demo shows the **committed `news.json` snapshot**. To update it, run the fetcher locally, then commit and push the new `news.json`.

1. Create a new **public** repository (e.g. `neonveil`) on GitHub.
2. Push the project (see below).
3. Go to **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, then **Save**.
5. After about a minute the site is live at `https://YOUR-USERNAME.github.io/neonveil/`.
6. Paste that URL into the **Live demo** link at the top of this README and into the repository's **About → Website** field.

### Pushing the code

```bash
cd neonveil
git init
git add .
git commit -m "Initial commit: NEONVEIL CTI feed"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/neonveil.git
git push -u origin main
```

No Git installed? Use **Add file → Upload files** on the repository page and drag in `index.html`, `style.css`, `app.js`, `news.json`, `README.md` and the `docs/` folder.

## Project structure

```
neonveil/
├── index.html     # markup, CSP, controls
├── style.css      # dark neon theme, CSS Grid, icon styling
├── app.js         # data loading, polling, filtering, safe rendering, IoC copy
├── fetcher.py     # local script that regenerates news.json (run manually)
├── news.json      # generated entries (the "database")
├── docs/
│   └── screenshot.png
└── README.md
```

## Tech notes

- **Zero front-end dependencies**: no npm, no bundler, no CDN.
- **~300 lines of JavaScript**, readable, commented where it matters.
- Icons are **inline SVG** defined as a lookup table in `app.js`.
- Dates are formatted for the `Europe/Warsaw` timezone using `Intl` via `toLocaleString`.

## Roadmap

- [ ] Export / import of feed filters in the URL (shareable views)
- [ ] Light theme toggle
- [ ] Schedule `fetcher.py` (cron / launchd) so the feed refreshes without manual runs
- [ ] Unit tests for `defang()` and `safeUrl()`

## Data disclaimer

The entries in `news.json` are generated from public sources (CISA, vendor advisories and security outlets) whenever the fetcher is run. On the hosted demo they are a snapshot, not a live or exhaustive feed. Always verify against the linked primary sources before acting.

## License

MIT. See `LICENSE` (add one via **Add file → Create new file → LICENSE → Choose a license template**).

---

<sub>Built as a portfolio project to demonstrate secure front-end rendering, threat-intel data modeling and dependency-free web development.</sub>
