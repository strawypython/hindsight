# Hindsight

**Write it down. Then look again.**

A private journal where every page is sealed the moment you write it. Weeks later you come back and add a *second look*: a note beside the original about what you see now. Nothing is ever overwritten, so you can watch your own perspective change.

### [Open Hindsight →](https://strawypython.github.io/hindsight/)

Free. No account. No tracking. Your pages stay on your device.

---

## What you can do

- **Write and seal a page.** Write what's true right now, pick how you feel, and press to seal it. A sealed page can't be edited.
- **Add second looks.** Choose when you'd like to come back (3 days, 1 week, 1 month, 3 months, 1 year). When the date arrives, you add a note beside the original and see them side by side.
- **Keep track of worries.** If something's worrying you, say so while you write. Later, Hindsight asks how it actually turned out, and over time you see how often the worry came true.
- **Browse your Library.** Read your pages as a list, or look up at your sky, where every page is a star.
- **Look back on your year.** A private summary of what you wrote and how you felt, month by month.
- **Hide your writing in public.** Hidden ink blurs your words until you tap them, so people nearby can't read over your shoulder. The eye icon at the top turns it on or off.
- **Make it yours.** Four skies (Night, Dusk, Day, or one that follows the time of day). Add your birthday and your star sign's constellation lights up one star for every page you seal.

## Getting started

1. Open the link above and press **Start writing**.
2. Write a page. Press the seal button to seal it.
3. Hindsight tells you when your first second look is ready. A dot appears on the **Second looks** tab.

### Put it on your phone

Hindsight installs like an app and works offline.

- **iPhone (Safari):** tap Share, then **Add to Home Screen**.
- **Android (Chrome):** open the menu, then **Install app** (or **Add to Home screen**).
- **Computer (Chrome or Edge):** click the install icon in the address bar.

### Reminders

Hindsight has no server, so it can't send push notifications. You have two options:

- A dot appears on the **Second looks** tab when something is ready, and Hindsight can notify you while it's open or installed.
- In Settings, under Reminders, you can download a calendar file for your next second looks and add it to your calendar app.

### Your pages and backups

Your pages are stored in your browser, on your device, and nowhere else. That is what keeps them private, and it also means a few things are worth knowing:

- Refreshing the page never erases anything.
- **Export a backup now and then** (Settings, then Your data). You can import it into Hindsight on another device or browser to move your journal.
- Clearing a site's data in your browser, or using a private window, clears your pages. Installing Hindsight to your Home Screen protects them best.

### Encryption

In Settings you can set a passphrase. Your pages are then encrypted on your device before they're stored. Choose something you'll remember and keep it somewhere safe, because nobody, including the author, can reset it.

### Privacy

- No account, no login, no analytics, no cookies.
- Hindsight makes no network requests with your writing.
- The only things loaded from the internet are the site's own files when you open it.
- You can read every line of the source in this repository.

### If you're struggling

Hindsight is a journaling tool. It's not therapy or medical care. If you're having a hard time, please talk to someone you trust or a professional. In the US you can call or text **988** at any time.

---

## Feedback

Found a bug, or have an idea? [Open an issue](../../issues). Please don't paste any of your journal entries into it.

---

## Run it yourself

It's plain static files, with no build step and no dependencies.

```bash
git clone https://github.com/strawypython/hindsight.git
cd hindsight
python3 -m http.server 8765 --bind 127.0.0.1
```

Open <http://127.0.0.1:8765>. The service worker (offline and install) only runs on `localhost`, `127.0.0.1` or HTTPS.

Because your pages live in your browser, a copy running on `localhost` and the live site each have their own journal. Use Export and Import to move pages between them.

### Host your own copy

Any static host works.

- **GitHub Pages:** fork this repo, then in Settings, then Pages, choose the `main` branch and the root folder.
- **Vercel:** `npx vercel --prod` in this folder. `vercel.json` sets security headers.
- **Netlify or Cloudflare Pages:** drag the folder in, or connect the repo. `_headers` sets the same headers.

After deploying, check that it loads over HTTPS, that "Install app" appears in the browser menu, and that the page still loads with the network turned off.

## How it's built

| File | Job |
|---|---|
| `index.html` | Shell, Content-Security-Policy meta tag, loads everything |
| `js/store.js` | IndexedDB, optional AES-GCM encryption (PBKDF2, 310k iterations), queries, stats, import and export |
| `js/views.js` | Every screen |
| `js/ui.js` | Escaping, dates, dialogs, the seal control |
| `js/app.js` | Router, navigation, sky theme, reminders, service worker registration |
| `js/sky.js`, `js/zodiac.js` | The animated sky and the constellations |
| `js/ask.js` | The reflective questions on second looks |
| `js/boot.js` | Sets the sky before first paint |
| `css/styles.css` | Design system |
| `sw.js` | Offline cache |

Each page is stored as one record:

```
id, createdAt, sealedAt        epoch milliseconds
body, mood (1 to 5)            the locked original
worry { text, days, status, resolvedAt, note } | null
revisits [{ id, due, doneAt, kind: 'look' | 'worry', snoozes }]
layers   [{ id, at, text, mood, revisitId }]    second looks
hash                           SHA-256 of the locked part, checked on every open
```
