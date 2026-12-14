/* Shared UI helpers: escaping, dates, toasts, dialogs, moon glyphs and the seal control. */
import { settings } from './store.js';

const DAY = 86400000;

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export const esc = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Dates ---------- */
const startOfDay = (t) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
export const fmtLong = (t) => new Date(t).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const fmtDay = (t) => new Date(t).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
export const fmtShort = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
export const fmtTime = (t) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
export const fmtMonth = (t) => new Date(t).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const plural = (n, w) => `${n} ${n === 1 ? w : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's'}`;

export function ago(t, now = Date.now()) {
  const d = Math.round((startOfDay(now) - startOfDay(t)) / DAY);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 14) return `${d} days ago`;
  if (d < 60) return `${plural(Math.round(d / 7), 'week')} ago`;
  if (d < 700) return `${plural(Math.round(d / 30.4), 'month')} ago`;
  return `${plural(Math.round(d / 365), 'year')} ago`;
}

export function until(t, now = Date.now()) {
  const d = Math.round((startOfDay(t) - startOfDay(now)) / DAY);
  if (d <= 0) return 'today';
  if (d === 1) return 'tomorrow';
  if (d < 14) return `in ${d} days`;
  if (d < 60) return `in ${plural(Math.round(d / 7), 'week')}`;
  if (d < 700) return `in ${plural(Math.round(d / 30.4), 'month')}`;
  return `in ${plural(Math.round(d / 365), 'year')}`;
}

export function paragraphs(text) {
  return String(text)
    .split(/\n{2,}/)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

export const excerpt = (t, n = 120) => {
  const s = String(t).replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s;
};

/* ---------- Moon glyphs for mood (1 heavy to 5 bright) ---------- */
export const MOODS = ['Heavy', 'Low', 'Even', 'Good', 'Bright'];
export function moon(level, size = 22) {
  const f = [0, 0.25, 0.5, 0.75, 1][level - 1] ?? 0.5;
  let lit = '';
  if (f >= 1) lit = '<circle cx="12" cy="12" r="9" fill="currentColor"/>';
  else if (f > 0) {
    const rx = Math.abs(1 - 2 * f) * 9;
    const sweep = f < 0.5 ? 0 : 1;
    lit = `<path d="M12 3 A9 9 0 0 1 12 21 A${rx} 9 0 0 ${sweep} 12 3Z" fill="currentColor"/>`;
  }
  return `<svg class="moon" width="${size}" height="${size}" viewBox="0 0 24 24" role="img" aria-label="${MOODS[level - 1] || 'Even'}"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.5"/>${lit}</svg>`;
}

/* ---------- Toasts and dialogs ---------- */
export function toast(msg, ms = 3400, action = null) {
  const host = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast';
  el.append(document.createTextNode(msg));
  const gone = () => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 300);
  };
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-action';
    b.textContent = action.label;
    b.addEventListener('click', () => {
      action.run();
      gone();
    });
    el.append(b);
  }
  host.appendChild(el);
  setTimeout(gone, ms);
}

/* Modal question. Returns true, false, or the typed text when `input` is set. */
export function ask({ title, text = '', confirm = 'Confirm', cancel = 'Cancel', danger = false, input = null }) {
  const dlg = $('#dlg');
  dlg.innerHTML = `
    <form method="dialog" class="dlg-body">
      <h2>${esc(title)}</h2>
      ${text ? `<p>${esc(text)}</p>` : ''}
      ${input ? `<label class="sr-only" for="dlgInput">${esc(input.label)}</label><input id="dlgInput" class="field" autocomplete="off" placeholder="${esc(input.placeholder || '')}">` : ''}
      <div class="dlg-actions">
        <button class="btn ghost" value="cancel" type="submit" formnovalidate>${esc(cancel)}</button>
        <button class="btn ${danger ? 'danger' : 'primary'}" value="ok" type="submit" id="dlgOk" ${input ? 'disabled' : ''}>${esc(confirm)}</button>
      </div>
    </form>`;
  return new Promise((resolve) => {
    const inp = $('#dlgInput', dlg);
    if (inp)
      inp.addEventListener('input', () => {
        $('#dlgOk', dlg).disabled = input.match ? inp.value.trim() !== input.match : !inp.value;
      });
    dlg.addEventListener(
      'close',
      () => {
        const ok = dlg.returnValue === 'ok';
        resolve(ok ? (input ? inp.value : true) : false);
      },
      { once: true }
    );
    dlg.returnValue = 'cancel';
    dlg.showModal();
    (inp || $('#dlgOk', dlg)).focus();
  });
}

/* ---------- Sound (off by default) ---------- */
let actx;
export function thump() {
  if (!settings().sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime;
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.18);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(g).connect(actx.destination);
    o.start(t);
    o.stop(t + 0.3);
  } catch {
    /* sound is optional */
  }
}

/* ---------- The seal ---------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* An irregular closed blob, like poured wax. */
export function blobPath(seed = 7, r = 40, n = 14, j = 0.07, cx = 60, cy = 60) {
  const rand = rng(seed);
  const p = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rad = r * (1 + (rand() - 0.5) * 2 * j);
    p.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
  }
  let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = p[(i - 1 + n) % n];
    const p1 = p[i];
    const p2 = p[(i + 1) % n];
    const p3 = p[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + 'Z';
}

export function waxMarkup(seed = 7) {
  return `
    <path class="wax-body" d="${blobPath(seed, 40, 14, 0.07)}"/>
    <circle class="wax-ring" cx="60" cy="60" r="27" fill="none"/>
    <text class="wax-glyph" x="60" y="71" text-anchor="middle">h</text>`;
}

export function sealMarkup(label = 'Hold to seal') {
  const body = blobPath(11, 40, 14, 0.07);
  return `
    <button class="seal" type="button" aria-label="${esc(label)}">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle class="seal-track" cx="60" cy="60" r="54" pathLength="100"/>
        <circle class="seal-prog" cx="60" cy="60" r="54" pathLength="100"/>
        <circle class="drip d1" cx="54" cy="14" r="3.2"/><circle class="drip d2" cx="61" cy="14" r="2.6"/><circle class="drip d3" cx="67" cy="14" r="3"/>
        <g class="seal-wax"><g class="wax-jig">
          <path class="wax-body" d="${body}"/>
          <path class="wax-hot" d="${body}"/>
          <circle class="wax-ring" cx="60" cy="60" r="27" fill="none"/>
          <text class="wax-glyph" x="60" y="71" text-anchor="middle">h</text>
        </g></g>
        <circle class="seal-wave" cx="60" cy="60" r="40" fill="none"/>
      </svg>
      <span class="seal-label">${esc(label)}</span>
    </button>`;
}

/* A spray of gold flecks when the wax lands. */
function burst(btn) {
  if (reducedMotion()) return;
  const n = 20;
  for (let i = 0; i < n; i++) {
    const f = document.createElement('i');
    f.className = 'fleck';
    f.style.setProperty('--a', (i / n) * 360 + Math.random() * 14 + 'deg');
    f.style.setProperty('--d', 50 + Math.random() * 40 + 'px');
    f.style.setProperty('--s', 2.5 + Math.random() * 4 + 'px');
    f.style.animationDelay = 0.26 + Math.random() * 0.1 + 's';
    btn.appendChild(f);
    setTimeout(() => f.remove(), 1500);
  }
}

/* Wires up hold-to-seal. Returns { reset, setLabel }. */
export function mountSeal(btn, { onSeal, canSeal = () => true, onRefuse = () => {}, holdMs = 1250 }) {
  const label = $('.seal-label', btn);
  const baseLabel = () => (settings().clickSeal || reducedMotion() ? 'Press to seal' : 'Hold to seal');
  const say = (t) => {
    if (label) label.textContent = t;
  };
  let raf = 0;
  let t0 = 0;
  let p = 0;
  let holding = false;
  let done = false;

  const paint = () => btn.style.setProperty('--p', p.toFixed(3));

  function tick(now) {
    p = Math.min(1, (now - t0) / holdMs);
    paint();
    if (p >= 1) return finish();
    raf = requestAnimationFrame(tick);
  }

  function finish() {
    holding = false;
    done = true;
    cancelAnimationFrame(raf);
    btn.classList.remove('holding');
    btn.classList.add('stamped');
    say('Sealed');
    burst(btn);
    if (navigator.vibrate) navigator.vibrate([10, 40, 18]);
    thump();
    onSeal();
  }

  function start() {
    if (done || holding) return;
    if (!canSeal()) {
      onRefuse();
      btn.classList.add('refuse');
      setTimeout(() => btn.classList.remove('refuse'), 450);
      return;
    }
    if (settings().clickSeal || reducedMotion()) {
      p = 1;
      paint();
      return finish();
    }
    holding = true;
    say('Keep holding');
    btn.classList.add('holding');
    t0 = performance.now() - p * holdMs;
    raf = requestAnimationFrame(tick);
  }

  function cancel() {
    if (!holding) return;
    holding = false;
    say(baseLabel());
    btn.classList.remove('holding');
    cancelAnimationFrame(raf);
    const from = p;
    const s = performance.now();
    const back = (now) => {
      const k = Math.min(1, (now - s) / 280);
      p = from * (1 - k);
      paint();
      if (k < 1 && !holding) raf = requestAnimationFrame(back);
    };
    raf = requestAnimationFrame(back);
  }

  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    try {
      btn.setPointerCapture(e.pointerId);
    } catch {
      /* capture is a nicety, not required */
    }
    start();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => btn.addEventListener(ev, cancel));
  btn.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault();
      start();
    }
  });
  btn.addEventListener('keyup', (e) => {
    if (e.key === ' ' || e.key === 'Enter') cancel();
  });
  btn.addEventListener('blur', cancel);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());

  say(baseLabel());

  return {
    reset() {
      done = false;
      holding = false;
      p = 0;
      paint();
      say(baseLabel());
      btn.classList.remove('stamped', 'holding');
    },
  };
}
