/* Hindsight data layer: IndexedDB storage, optional passphrase encryption, queries and stats.
   Everything stays on the device. Nothing in this file makes a network request. */

const DB_NAME = 'hindsight';
const DB_VER = 1;
const DAY = 86400000;
const PBKDF2_ITER = 310000;

export const S = { entries: [], draft: null, encrypted: false, locked: false, corrupt: 0 };

let dbp = null;
let key = null; // CryptoKey while unlocked
let cmeta = null; // { salt, iter, verifier }

/* ---------- IndexedDB ---------- */

function db() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('entries')) d.createObjectStore('entries', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'key' });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}

function run(store, mode, fn) {
  return db().then(
    (d) =>
      new Promise((resolve, reject) => {
        const t = d.transaction(store, mode);
        const req = fn(t.objectStore(store));
        t.oncomplete = () => resolve(req && 'result' in req ? req.result : undefined);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      })
  );
}

const getAll = (store) => run(store, 'readonly', (s) => s.getAll());
const getOne = (store, k) => run(store, 'readonly', (s) => s.get(k));
const putOne = (store, v) => run(store, 'readwrite', (s) => s.put(v));
const delOne = (store, k) => run(store, 'readwrite', (s) => s.delete(k));
const clearStore = (store) => run(store, 'readwrite', (s) => s.clear());

/* ---------- Crypto ---------- */

const te = new TextEncoder();
const td = new TextDecoder();

function toB64(u8) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
  return btoa(s);
}
function fromB64(b) {
  const s = atob(b);
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8;
}

async function deriveKey(pass, salt, iter) {
  const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encJSON(k, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, te.encode(JSON.stringify(obj))));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv, 0);
  out.set(ct, iv.length);
  return toB64(out);
}

async function decJSON(k, b64) {
  const all = fromB64(b64);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, k, all.slice(12));
  return JSON.parse(td.decode(pt));
}

export async function sha256hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', te.encode(str));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* The part of a page that is locked at sealing time. */
function lockedPart(e) {
  return JSON.stringify({ c: e.createdAt, b: e.body, m: e.mood, w: e.worry ? e.worry.text : '' });
}
export const hashEntry = (e) => sha256hex(lockedPart(e));
export async function verifyEntry(e) {
  return (await hashEntry(e)) === e.hash;
}

/* ---------- Load and save ---------- */

const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''));
export { uuid };

async function rowFor(e) {
  return key ? { id: e.id, enc: await encJSON(key, e) } : { id: e.id, data: e };
}

async function loadAll() {
  const rows = await getAll('entries');
  const out = [];
  S.corrupt = 0;
  for (const r of rows) {
    try {
      out.push(r.enc ? await decJSON(key, r.enc) : r.data);
    } catch {
      S.corrupt++;
    }
  }
  S.entries = out.sort((a, b) => b.createdAt - a.createdAt);
  const d = await getOne('meta', 'draft');
  try {
    S.draft = d ? (d.enc ? await decJSON(key, d.enc) : d.data) : null;
  } catch {
    S.draft = null;
  }
}

export async function init() {
  await db();
  const c = await getOne('meta', 'crypto');
  if (c) {
    cmeta = c;
    S.encrypted = true;
    S.locked = true;
    return;
  }
  await loadAll();
}

export async function unlock(pass) {
  const k = await deriveKey(pass, fromB64(cmeta.salt), cmeta.iter);
  try {
    const v = await decJSON(k, cmeta.verifier);
    if (v.ok !== 'hindsight') throw new Error('bad');
  } catch {
    throw new Error('That passphrase did not unlock your pages.');
  }
  key = k;
  S.locked = false;
  await loadAll();
}

export function lock() {
  if (!S.encrypted) return;
  key = null;
  S.entries = [];
  S.draft = null;
  S.locked = true;
}

async function rewriteAll() {
  for (const e of S.entries) await putOne('entries', await rowFor(e));
  if (S.draft) await putOne('meta', { key: 'draft', ...(key ? { enc: await encJSON(key, S.draft) } : { data: S.draft }) });
}

export async function enableEncryption(pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const k = await deriveKey(pass, salt, PBKDF2_ITER);
  const verifier = await encJSON(k, { ok: 'hindsight' });
  cmeta = { key: 'crypto', salt: toB64(salt), iter: PBKDF2_ITER, verifier };
  key = k;
  await putOne('meta', cmeta);
  S.encrypted = true;
  S.locked = false;
  await rewriteAll();
}

export async function disableEncryption() {
  if (!key) throw new Error('Unlock first.');
  key = null;
  await rewriteAll();
  await delOne('meta', 'crypto');
  cmeta = null;
  S.encrypted = false;
  S.locked = false;
}

export async function saveEntry(e) {
  await putOne('entries', await rowFor(e));
  const i = S.entries.findIndex((x) => x.id === e.id);
  if (i >= 0) S.entries[i] = e;
  else S.entries.push(e);
  S.entries.sort((a, b) => b.createdAt - a.createdAt);
  window.dispatchEvent(new Event('hs:changed'));
  requestPersistence(); // after a page is saved the data is worth protecting
  return e;
}

export async function deleteEntry(id) {
  await delOne('entries', id);
  S.entries = S.entries.filter((e) => e.id !== id);
  window.dispatchEvent(new Event('hs:changed'));
}

let draftTimer = null;
export function saveDraft(d) {
  S.draft = d;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(async () => {
    try {
      await putOne('meta', { key: 'draft', ...(key ? { enc: await encJSON(key, d) } : { data: d }) });
    } catch {
      /* draft saving is best effort */
    }
  }, 350);
}
export async function clearDraft() {
  clearTimeout(draftTimer);
  S.draft = null;
  await delOne('meta', 'draft');
}

export async function wipeAll() {
  await clearStore('entries');
  await clearStore('meta');
  S.entries = [];
  S.draft = null;
  S.encrypted = false;
  S.locked = false;
  key = null;
  cmeta = null;
  ['hs.settings', 'hs.theme', 'hs.seen', 'hs.notified'].forEach((k) => localStorage.removeItem(k));
}

/* ---------- Domain actions ---------- */

export const startOfDay = (t) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const dueAt = (from, days) => {
  const d = new Date(from);
  d.setDate(d.getDate() + days); // calendar days, so daylight saving can't shift the date
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export async function sealEntry({ body, mood, worry, days }) {
  const now = Date.now();
  const e = {
    id: uuid(),
    createdAt: now,
    sealedAt: now,
    body: body.trim(),
    mood: mood || 3,
    worry: worry && worry.text.trim() ? { text: worry.text.trim(), days: worry.days, status: 'open', resolvedAt: null, note: '' } : null,
    revisits: [],
    layers: [],
  };
  [...new Set(days)].sort((a, b) => a - b).forEach((d) => e.revisits.push({ id: uuid(), due: dueAt(now, d), doneAt: null, kind: 'look', snoozes: 0 }));
  if (e.worry) e.revisits.push({ id: uuid(), due: dueAt(now, e.worry.days), doneAt: null, kind: 'worry', snoozes: 0 });
  e.hash = await hashEntry(e);
  await saveEntry(e);
  await clearDraft();
  return e;
}

export async function addLayer(id, { text, mood, revisitId }) {
  const e = S.entries.find((x) => x.id === id);
  e.layers.push({ id: uuid(), at: Date.now(), text: text.trim(), mood: mood || null, revisitId: revisitId || null });
  if (revisitId) {
    const r = e.revisits.find((x) => x.id === revisitId);
    if (r) r.doneAt = Date.now();
  }
  return saveEntry(e);
}

export async function finishRevisit(id, revisitId) {
  const e = S.entries.find((x) => x.id === id);
  const r = e.revisits.find((x) => x.id === revisitId);
  if (r) r.doneAt = Date.now();
  return saveEntry(e);
}

export async function snoozeRevisit(id, revisitId, days = 7) {
  const e = S.entries.find((x) => x.id === id);
  const r = e.revisits.find((x) => x.id === revisitId);
  if (r) {
    r.due = dueAt(Date.now(), days);
    r.snoozes = (r.snoozes || 0) + 1;
  }
  return saveEntry(e);
}

export async function scheduleRevisit(id, days) {
  const e = S.entries.find((x) => x.id === id);
  e.revisits.push({ id: uuid(), due: dueAt(Date.now(), days), doneAt: null, kind: 'look', snoozes: 0 });
  return saveEntry(e);
}

export async function removeRevisit(id, revisitId) {
  const e = S.entries.find((x) => x.id === id);
  e.revisits = e.revisits.filter((r) => r.id !== revisitId);
  return saveEntry(e);
}

/* Passing no note keeps whatever note is already there, so changing your answer never loses what you wrote. */
export async function resolveWorry(id, status, note) {
  const e = S.entries.find((x) => x.id === id);
  if (!e.worry) return e;
  e.worry.status = status;
  if (!e.worry.resolvedAt) e.worry.resolvedAt = Date.now();
  if (typeof note === 'string') e.worry.note = note.trim().slice(0, 500);
  e.revisits.forEach((r) => {
    if (r.kind === 'worry' && !r.doneAt) r.doneAt = Date.now();
  });
  return saveEntry(e);
}

/* ---------- Queries ---------- */

export function dueItems(now = Date.now()) {
  const out = [];
  for (const e of S.entries) for (const r of e.revisits) if (!r.doneAt && r.due <= now) out.push({ entry: e, revisit: r });
  return out.sort((a, b) => a.revisit.due - b.revisit.due);
}

/* Never an inbox: show only the few most worthwhile due pages at a time.
   Worth = an open prediction, a heavy mood (very low or very high), then age. */
export function readyItems(limit = 3, now = Date.now()) {
  const score = ({ entry: e, revisit: r }) =>
    (e.worry && e.worry.status === 'open' ? 3 : 0) + (e.mood === 1 || e.mood === 5 ? 2 : 0) + Math.min(2, (now - e.createdAt) / (180 * 864e5)) + (r.kind === 'worry' ? 1 : 0);
  return dueItems(now).sort((a, b) => score(b) - score(a)).slice(0, limit);
}

export async function skipAllDue(days = 7) {
  for (const { entry, revisit } of dueItems()) {
    revisit.due = dueAt(Date.now(), days);
    revisit.snoozes = (revisit.snoozes || 0) + 1;
    await saveEntry(entry);
  }
}

export function nextUpcoming(now = Date.now()) {
  let best = null;
  for (const e of S.entries) for (const r of e.revisits) if (!r.doneAt && r.due > now && (!best || r.due < best.due)) best = r;
  return best;
}

export const wordCount = (t) => (t.trim() ? t.trim().split(/\s+/).length : 0);

export function weekDots(now = Date.now()) {
  const d = new Date(now);
  const mondayOffset = (d.getDay() + 6) % 7;
  const monday = startOfDay(now) - mondayOffset * DAY;
  const today = startOfDay(now);
  const dots = [];
  for (let i = 0; i < 7; i++) {
    const day = monday + i * DAY;
    const n = S.entries.filter((e) => startOfDay(e.createdAt) === day).length;
    dots.push({ day, n, today: day === today, future: day > today });
  }
  return dots;
}

export function worryStats() {
  const ws = S.entries.filter((e) => e.worry);
  const res = ws.filter((e) => e.worry.status !== 'open');
  const c = { didnt: 0, partly: 0, happened: 0 };
  res.forEach((e) => c[e.worry.status]++);
  return { total: ws.length, open: ws.length - res.length, resolved: res.length, ...c, pctDidnt: res.length ? Math.round((c.didnt / res.length) * 100) : 0 };
}

export function yearStats(year) {
  const es = S.entries.filter((e) => new Date(e.createdAt).getFullYear() === year);
  const words = es.reduce((n, e) => n + wordCount(e.body), 0);
  const layers = [];
  S.entries.forEach((e) => e.layers.forEach((l) => new Date(l.at).getFullYear() === year && layers.push({ e, l })));
  const shifts = layers.filter((x) => x.l.mood).map((x) => x.l.mood - x.e.mood);
  const byMonth = Array(12).fill(0);
  es.forEach((e) => byMonth[new Date(e.createdAt).getMonth()]++);
  const top = Math.max(...byMonth);
  const days = new Set(es.map((e) => startOfDay(e.createdAt))).size;
  const ws = es.filter((e) => e.worry && e.worry.status !== 'open');
  return {
    pages: es.length,
    words,
    days,
    secondLooks: layers.length,
    pagesRevisited: new Set(layers.map((x) => x.e.id)).size,
    avgShift: shifts.length >= 3 ? shifts.reduce((a, b) => a + b, 0) / shifts.length : null,
    shiftN: shifts.length,
    busiestMonth: top > 0 ? byMonth.indexOf(top) : -1,
    worriesChecked: ws.length,
    worriesDidnt: ws.filter((e) => e.worry.status === 'didnt').length,
  };
}

export function years() {
  const ys = new Set(S.entries.map((e) => new Date(e.createdAt).getFullYear()));
  ys.add(new Date().getFullYear());
  return [...ys].sort((a, b) => b - a);
}

/* ---------- Import and export ---------- */

const clampStr = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);

/* Ids end up in URLs, HTML attributes and calendar files, so only plain characters are allowed. */
const safeId = (v) => (typeof v === 'string' && /^[\w-]{1,80}$/.test(v) ? v : uuid());

function sanitizeEntry(r) {
  if (!r || typeof r !== 'object') return null;
  const id = safeId(r.id);
  if (!Number.isFinite(r.createdAt) || typeof r.body !== 'string') return null;
  const mood = Number.isInteger(r.mood) && r.mood >= 1 && r.mood <= 5 ? r.mood : 3;
  const statuses = ['open', 'didnt', 'partly', 'happened'];
  const worry =
    r.worry && typeof r.worry.text === 'string'
      ? {
          text: clampStr(r.worry.text, 300),
          days: num(r.worry.days, 7),
          status: statuses.includes(r.worry.status) ? r.worry.status : 'open',
          resolvedAt: Number.isFinite(r.worry.resolvedAt) ? r.worry.resolvedAt : null,
          note: clampStr(r.worry.note, 500),
        }
      : null;
  const revisits = (Array.isArray(r.revisits) ? r.revisits : []).slice(0, 50).map((x) => ({
    id: safeId(x && x.id),
    due: num(x && x.due, Date.now()),
    doneAt: Number.isFinite(x && x.doneAt) ? x.doneAt : null,
    kind: x && x.kind === 'worry' ? 'worry' : 'look',
    snoozes: num(x && x.snoozes, 0),
  }));
  const layers = (Array.isArray(r.layers) ? r.layers : []).slice(0, 200).map((x) => ({
    id: safeId(x && x.id),
    at: num(x && x.at, Date.now()),
    text: clampStr(x && x.text, 100000),
    mood: Number.isInteger(x && x.mood) && x.mood >= 1 && x.mood <= 5 ? x.mood : null,
    revisitId: typeof (x && x.revisitId) === 'string' && /^[\w-]{1,80}$/.test(x.revisitId) ? x.revisitId : null,
  }));
  return {
    id,
    createdAt: r.createdAt,
    sealedAt: num(r.sealedAt, r.createdAt),
    body: r.body.slice(0, 100000),
    mood,
    worry,
    revisits,
    layers,
    hash: clampStr(r.hash, 128),
  };
}

export function exportJSON() {
  return { app: 'hindsight', version: 1, exportedAt: new Date().toISOString(), entries: S.entries };
}

export async function importData(obj) {
  if (!obj || obj.app !== 'hindsight' || !Array.isArray(obj.entries)) throw new Error('That file is not a Hindsight export.');
  let added = 0;
  let skipped = 0;
  const have = new Set(S.entries.map((e) => e.id));
  for (const raw of obj.entries.slice(0, 20000)) {
    const e = sanitizeEntry(raw);
    if (!e || have.has(e.id)) {
      skipped++;
      continue;
    }
    if (!e.hash) e.hash = await hashEntry(e);
    await saveEntry(e);
    have.add(e.id);
    added++;
  }
  return { added, skipped };
}

export function exportMarkdown() {
  const fmt = (t) => new Date(t).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' });
  const asc = [...S.entries].sort((a, b) => a.createdAt - b.createdAt);
  let out = '# Hindsight\n\n';
  for (const e of asc) {
    out += `## ${fmt(e.createdAt)}\n\n${e.body}\n\n`;
    if (e.worry) out += `*Worry:* ${e.worry.text} (${e.worry.status === 'open' ? 'not checked yet' : e.worry.status === 'didnt' ? "didn't happen" : e.worry.status})\n\n`;
    for (const l of [...e.layers].sort((a, b) => a.at - b.at)) out += `### Second look, ${fmt(l.at)}\n\n${l.text}\n\n`;
    out += '---\n\n';
  }
  return out;
}

/* ---------- Settings (not sensitive, kept in localStorage) ---------- */

const DEFAULTS = { theme: 'night', hide: true, birthday: '', sound: false, clickSeal: false, remind: false, remindTime: '21:00' };
export function settings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('hs.settings') || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}
export function setSetting(k, v) {
  const s = { ...settings(), [k]: v };
  localStorage.setItem('hs.settings', JSON.stringify(s));
  if (k === 'theme') localStorage.setItem('hs.theme', v);
  return s;
}

/* Ask the browser to keep this site's storage instead of clearing it when space is tight or the site goes unused.
   A refresh never erases IndexedDB; this protects against the browser evicting it. Returns true if protected. */
export async function requestPersistence() {
  try {
    if (!navigator.storage || !navigator.storage.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
