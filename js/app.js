/* Boot, routing, chrome, theme and reminders. */
import { S, init, dueItems, settings, setSetting, requestPersistence } from './store.js';
import { $, $$, esc, reducedMotion } from './ui.js';
import * as V from './views.js';
import { startSky } from './sky.js';

const ICONS = {
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  looks: '<path d="M12 4v3M12 17v3M4 12h3M17 12h3M7 7l2 2M15 15l2 2M17 7l-2 2M9 15l-2 2"/>',
  library: '<path d="M4 7h16M6 7v11a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7M9 11h6M8 4h8"/>',
  write: '<path d="M12 5v14M5 12h14"/>',
  worries: '<path d="M12 3a6 6 0 0 0-3 11.2V17h6v-2.8A6 6 0 0 0 12 3zM10 20h4"/>',
  year: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16 5 5 0 0 1 0-16z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;

const APP_ROUTES = new Set(['home', 'write', 'library', 'entry', 'revisit', 'looks', 'worries', 'year', 'settings']);
let cleanup = null;
let booted = false;

/* ---------- Sky ---------- */
function skyFor(hour, theme) {
  if (theme !== 'auto') return theme;
  return hour >= 5 && hour < 7 ? 'dawn' : hour >= 7 && hour < 17 ? 'day' : hour >= 17 && hour < 21 ? 'dusk' : 'night';
}
function applySky() {
  const sky = skyFor(new Date().getHours(), settings().theme);
  document.documentElement.dataset.sky = sky;
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.setAttribute('content', { day: '#EEF0FB', dawn: '#F3E9F3', dusk: '#2A2660', night: '#0F0E2B' }[sky]);
  window.dispatchEvent(new Event('hs:sky'));
}

/* ---------- Hidden ink ----------
   When on, everything you wrote is blurred on screen until you tap it, like invisible ink in Messages.
   One switch in the top bar turns it on or off for the whole app. */
const INK = '.read, .row-text, .ready-q, .worry-text, .snippet';
const inkOn = () => document.documentElement.classList.contains('hide');
function inkButton() {
  const on = inkOn();
  const eye = on
    ? '<path d="M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c5 0 8.5 4.2 9.5 6a12.6 12.6 0 0 1-2.7 3.2M6.5 7.6C4.4 9 3 11 2.5 12c1 1.8 4.5 6 9.5 6a9.7 9.7 0 0 0 3.5-.7M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'
    : '<path d="M2.5 12C3.5 10.2 7 6 12 6s8.5 4.2 9.5 6c-1 1.8-4.5 6-9.5 6s-8.5-4.2-9.5-6z"/><circle cx="12" cy="12" r="3"/>';
  return `<button type="button" class="ink-toggle" id="inkToggle" aria-pressed="${on}" aria-label="${on ? 'Hidden ink is on. Show my writing' : 'Hidden ink is off. Hide my writing'}" title="${on ? 'Writing is hidden. Click to show' : 'Writing is visible. Click to hide'}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${eye}</svg></button>`;
}
function setInk(on) {
  document.documentElement.classList.toggle('hide', on);
  document.querySelectorAll('.revealed').forEach((n) => n.classList.remove('revealed'));
  setSetting('hide', on);
  const n = parse().name;
  if (!S.locked && APP_ROUTES.has(n || 'home')) chrome(n || 'home');
  window.dispatchEvent(new Event('hs:ink'));
}
function wireInk() {
  let timer = 0;
  document.addEventListener(
    'click',
    (ev) => {
      const tog = ev.target.closest('#inkToggle');
      if (tog) return setInk(!inkOn());
      const peek = ev.target.closest('[data-peek]');
      if (peek) {
        const t = document.querySelector(peek.dataset.peek);
        if (t) {
          const shown = t.classList.toggle('revealed');
          peek.textContent = shown ? 'Hide text' : 'Show text';
        }
        return;
      }
      if (!inkOn()) return;
      const hit = ev.target.closest(INK);
      if (!hit || hit.classList.contains('revealed')) return;
      // first tap only reveals; a second tap on a link then opens it
      ev.preventDefault();
      ev.stopPropagation();
      hit.classList.add('revealed');
      clearTimeout(timer);
      timer = setTimeout(() => document.querySelectorAll('.revealed').forEach((n) => n.classList.remove('revealed')), 12000);
    },
    true
  );
  // leaving the tab hides everything again
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) document.querySelectorAll('.revealed').forEach((n) => n.classList.remove('revealed'));
  });
}

/* ---------- Chrome ---------- */
function chrome(name) {
  const on = APP_ROUTES.has(name) && !S.locked;
  const top = $('#topbar');
  const tabs = $('#tabbar');
  document.body.classList.toggle('has-chrome', on);
  if (!on) {
    top.innerHTML = '';
    tabs.innerHTML = '';
    return;
  }
  const due = dueItems().length;
  const link = (href, key, label, extra = '') => `<a href="${href}" class="nav-link ${name === key || (key === 'library' && name === 'entry') ? 'current' : ''}" ${name === key ? 'aria-current="page"' : ''}>${icon(key)}<span>${label}</span>${extra}</a>`;
  const badge = due ? `<i class="badge dot" aria-label="Second looks are ready"></i>` : '';
  top.innerHTML = `
    <a class="wordmark" href="#/home" aria-label="Hindsight">${V.wordmarkInner}</a>
    <div class="top-right">
      <nav class="top-nav" aria-label="Main">
        ${link('#/home', 'home', 'Home')}
        ${link('#/library', 'library', 'Library')}
        ${link('#/looks', 'looks', 'Second looks', badge)}
        ${link('#/worries', 'worries', 'Worries')}
        ${link('#/year', 'year', 'Year')}
        ${link('#/settings', 'settings', 'Settings')}
        <a class="btn primary small" href="#/write">Write</a>
      </nav>
      <nav class="top-extra" aria-label="More">
        <a href="#/year" class="icon-link ${name === 'year' ? 'current' : ''}" aria-label="Your year" ${name === 'year' ? 'aria-current="page"' : ''}>${icon('year')}</a>
        <a href="#/settings" class="icon-link ${name === 'settings' ? 'current' : ''}" aria-label="Settings" ${name === 'settings' ? 'aria-current="page"' : ''}>${icon('settings')}</a>
      </nav>
      ${inkButton()}
    </div>`;
  tabs.innerHTML = `
    <nav class="tab-nav" aria-label="Main">
      ${link('#/home', 'home', 'Home')}
      ${link('#/library', 'library', 'Library')}
      <a href="#/write" class="tab-write" aria-label="Write a page">${icon('write')}</a>
      ${link('#/looks', 'looks', 'Second looks', badge)}
      ${link('#/worries', 'worries', 'Worries')}
    </nav>`;
}

/* ---------- Routing ---------- */
function parse() {
  const h = location.hash.replace(/^#\/?/, '');
  const [rawName, ...rest] = h.split('/');
  const name = rawName === 'archive' ? 'library' : rawName; // old links keep working
  let args = rest;
  try {
    args = rest.map(decodeURIComponent);
  } catch {
    /* keep raw */
  }
  return { name: name || '', args };
}

function render() {
  if (cleanup) {
    try {
      cleanup();
    } catch {
      /* ignore */
    }
    cleanup = null;
  }
  document.querySelectorAll('.sealed').forEach((n) => n.remove());
  let { name, args } = parse();

  if (S.locked) {
    chrome('lock');
    V.lockView(() => {
      render();
    });
    return;
  }

  if (name === '') name = S.entries.length || localStorage.getItem('hs.seen') ? 'home' : 'welcome';
  if (name === 'welcome') localStorage.setItem('hs.seen', '1');
  if (name === 'write') localStorage.setItem('hs.seen', '1');

  chrome(name);
  document.body.dataset.route = name;
  const draw = () => {
    switch (name) {
      case 'welcome': return V.welcome();
      case 'home': return V.home();
      case 'write': return V.write();
      case 'library': return V.library();
      case 'entry': return V.entry(args[0]);
      case 'revisit': return V.revisit();
      case 'looks': return V.looks();
      case 'worries': return V.worries();
      case 'year': return V.year(args[0]);
      case 'settings': return V.settingsView(render);
      default: return V.notFound();
    }
  };

  const doDraw = () => {
    cleanup = draw() || null;
    window.scrollTo(0, 0);
    document.getElementById('view').focus({ preventScroll: true });
  };

  if (booted && document.startViewTransition && !reducedMotion()) document.startViewTransition(doDraw);
  else doDraw();
  booted = true;
}

/* ---------- Reminders (only while open or installed) ---------- */
function reminders() {
  const s = settings();
  if (!s.remind || !('Notification' in window) || Notification.permission !== 'granted' || S.locked) return;
  const key = 'hs.notified';
  let log = {};
  try {
    log = JSON.parse(localStorage.getItem(key) || '{}');
  } catch {
    /* reset */
  }
  const today = new Date().toDateString();
  const show = async (title, body, tag) => {
    const reg = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
    if (reg) reg.showNotification(title, { body, tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' });
    else new Notification(title, { body, tag });
  };
  const due = dueItems().length;
  if (due && log.due !== today) {
    log.due = today;
    show('Hindsight', due === 1 ? 'A page is ready for a second look.' : 'Some pages are ready for a second look.', 'due');
  }
  const [hh, mm] = (s.remindTime || '21:00').split(':').map(Number);
  const n = new Date();
  if (log.write !== today && (n.getHours() > hh || (n.getHours() === hh && n.getMinutes() >= mm))) {
    const wrote = S.entries.some((e) => new Date(e.createdAt).toDateString() === today);
    log.write = today;
    if (!wrote) show('Hindsight', 'A minute is enough. What is true right now?', 'write');
  }
  localStorage.setItem(key, JSON.stringify(log));
}

/* ---------- Boot ---------- */
async function main() {
  startSky();
  applySky();
  wireInk();
  setInterval(applySky, 10 * 60 * 1000);
  window.addEventListener('hs:theme', applySky);
  window.addEventListener('hs:changed', () => {
    const n = parse().name;
    if (!S.locked && APP_ROUTES.has(n || 'home')) chrome(n || 'home');
  });
  window.addEventListener('hashchange', render);

  try {
    await init();
    requestPersistence();
  } catch (e) {
    document.getElementById('view').innerHTML = `<div class="page"><div class="empty"><h2>Hindsight can't open its storage</h2><p>Your browser is blocking local storage, which is where pages are kept. This often happens in private browsing. Try a regular window.</p></div></div>`;
    return;
  }
  render();
  reminders();
  setInterval(reminders, 60 * 1000);

  // auto-lock after 10 minutes away
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) hiddenAt = Date.now();
    else {
      if (S.encrypted && !S.locked && hiddenAt && Date.now() - hiddenAt > 10 * 60 * 1000) {
        const { lock } = await import('./store.js');
        lock();
        render();
      }
      hiddenAt = 0;
      reminders();
    }
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    // If an older service worker was serving this page, reload once when the new one takes over so updates are not a visit late.
    const had = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (had && !reloaded) {
        reloaded = true;
        location.reload();
      }
    });
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

main();
