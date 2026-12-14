# Hindsight

A private journal where every page is sealed when you write it, and future you adds a second look. Nothing is overwritten.

Static site. No build step, no dependencies, no backend, no analytics. Everything is stored in the browser (IndexedDB) on the user's device.

## Run it locally

```bash
cd path/to/hindsight
python3 -m http.server 8765 --bind 127.0.0.1
```

Open http://127.0.0.1:8765. The service worker (offline and install) only runs on `localhost`, `127.0.0.1` or HTTPS.

Use it on your phone: deploy it (below), open the URL, then "Add to Home Screen". On iPhone, install it to the home screen before turning on notifications.

## Deploy it (pick one)

It's plain static files, so any static host works.

- **Vercel:** `npx vercel --prod` in this folder. `vercel.json` sets security headers.
- **Netlify or Cloudflare Pages:** drag the folder in, or connect a repo. `_headers` sets the same headers.
- **GitHub Pages:** push this folder to a repo and enable Pages from the main branch. Headers can't be set there, but the Content-Security-Policy in `index.html` still applies.

After deploying, check three things on the live URL: it loads over HTTPS, "Install app" appears in the browser menu, and the page still loads with the network turned off.

## How it's built

| File | Job |
|---|---|
| `index.html` | Shell, CSP meta tag, loads everything |
| `js/store.js` | IndexedDB, optional AES-GCM encryption (PBKDF2, 310k iterations), queries, stats, import/export |
| `js/views.js` | Every screen |
| `js/ui.js` | Escaping, dates, dialogs, moon glyphs, the hold-to-seal control |
| `js/app.js` | Router, nav, sky theme, reminders, service worker registration |
| `js/boot.js` | Sets the sky before first paint |
| `css/styles.css` | Design system (four skies that follow the clock) |
| `sw.js` | Offline cache |

Page record (one object per page):

```
id, createdAt, sealedAt        epoch milliseconds
body, mood (1 to 5)            the locked original
worry { text, days, status, resolvedAt, note } | null
revisits [{ id, due, doneAt, kind: 'look' | 'worry', snoozes }]
layers   [{ id, at, text, mood, revisitId }]    second looks
hash                           SHA-256 of the locked part, checked on every open
```

## Honest limits

- No sync between devices. Clearing browser data erases pages unless exported.
- Reminders only fire while the app is open or installed. Calendar export covers the rest. True background push needs a server and is out of scope for now.
- The seal is tamper evident inside the app, not forensic proof.
- A forgotten encryption passphrase cannot be recovered. The UI says so.

## Before a public launch

- Pick the final name and check the domain and trademark. "Hindsight" is a working name.
- Add a real privacy page if you add analytics or accounts later. Today the app makes no requests with user data.
- Keep the "not therapy" line and the 988 note. Reconsider both if you expand beyond the US.
