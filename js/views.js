/* All screens. Every piece of user text goes through esc() before it touches innerHTML. */
import { questions } from './ask.js';
import { signFor, constellationSvg } from './zodiac.js';
import {
  S, dueItems, readyItems, skipAllDue, nextUpcoming, weekDots, worryStats, yearStats, years, wordCount, sealEntry, saveEntry, addLayer, finishRevisit,
  snoozeRevisit, scheduleRevisit, removeRevisit, resolveWorry, deleteEntry, saveDraft, verifyEntry, settings, setSetting,
  exportJSON, exportMarkdown, importData, enableEncryption, disableEncryption, lock, unlock, wipeAll,
} from './store.js';
import {
  $, $$, esc, toast, ask, moon, MOODS, fmtDay, fmtLong, fmtShort, fmtTime, fmtMonth, ago, until, paragraphs, excerpt,
  sealMarkup, mountSeal, waxMarkup, reducedMotion,
} from './ui.js';

const view = () => document.getElementById('view');
/* Every screen attaches its own click and change handlers to the view container. If the same container were
   reused, those handlers would pile up across screens and a single click on "Delete page" would run once for
   every page you had opened (that deleted several pages at once). So each screen gets a fresh, empty container. */
const setView = (html) => {
  const old = view();
  const v = old.cloneNode(false);
  old.replaceWith(v);
  v.innerHTML = html;
  return v;
};
const plural = (n, w) => `${n} ${n === 1 ? w : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's'}`;
const go = (hash) => {
  location.hash = hash;
};

/* ---------- Small shared pieces ---------- */

const moodPicker = (name, legend, selected = 0) => `
  <fieldset class="mood">
    <legend>${esc(legend)}</legend>
    <div class="moods">
      ${[1, 2, 3, 4, 5]
        .map(
          (n) => `<label class="moodopt"><input type="radio" name="${name}" value="${n}" ${selected === n ? 'checked' : ''}><span>${moon(n, 28)}<em>${MOODS[n - 1]}</em></span></label>`
        )
        .join('')}
    </div>
  </fieldset>`;

const chipRadios = (name, opts, selected, legend) => `
  <div class="chips" role="radiogroup" aria-label="${esc(legend)}">
    ${opts.map(([v, l]) => `<label class="chip"><input type="radio" name="${name}" value="${v}" ${String(selected) === String(v) ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}
  </div>`;

const chipChecks = (name, opts, selected, legend) => `
  <div class="chips" role="group" aria-label="${esc(legend)}">
    ${opts.map(([v, l]) => `<label class="chip"><input type="checkbox" name="${name}" value="${v}" ${selected.includes(v) ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}
  </div>`;

function entryRow(e) {
  const open = e.worry && e.worry.status === 'open';
  const waiting = e.revisits.some((r) => !r.doneAt);
  const ready = e.revisits.some((r) => !r.doneAt && r.kind === 'look' && r.due <= Date.now());
  const d = new Date(e.createdAt);
  return `<li><a class="row" href="#/entry/${encodeURIComponent(e.id)}">
    <span class="row-day"><b>${d.getDate()}</b><i>${d.toLocaleDateString(undefined, { month: 'short' })}</i></span>
    <span class="row-main">
      <span class="row-text">${esc(excerpt(e.body, 140))}</span>
      <span class="row-meta">
        ${moon(e.mood, 16)}
        ${ready ? '<span class="tag ready-tag">Ready for a second look</span>' : ''}
        ${e.layers.length ? `<span class="tag lit">${plural(e.layers.length, 'second look')}</span>` : waiting && !ready ? '<span class="tag soft">Second look scheduled</span>' : ''}
        ${open ? '<span class="tag">Worry open</span>' : ''}
      </span>
    </span></a></li>`;
}

/* Second look composer: the page you wrote then sits on the left, a blank page for now sits on the right,
   with a Socratic question underneath. On narrow screens the two stack. */
function composer(e, actions) {
  return `<form id="lookForm" class="look-form">
    <div class="duo">
      <section class="duo-then" aria-label="What you wrote then">
        <header><span>Then</span><time>${esc(fmtShort(e.createdAt))}</time></header>
        <div class="read">${paragraphs(e.body)}</div>
      </section>
      <section class="duo-now">
        <header><label for="lookText">Now</label><time>${esc(fmtShort(Date.now()))}</time></header>
        <textarea id="lookText" class="paper now" rows="8" maxlength="100000" placeholder="What do you see now? What would you say differently, what turned out true, what didn't."></textarea>
        <p class="ink-hint">Hidden ink is on. <button type="button" class="btn ghost small" data-peek="#lookText">Show text</button></p>
      </section>
    </div>
    <aside class="socratic" aria-label="A question to think with">
      <p class="field-label">A question to sit with</p>
      <p class="q snippet" id="qText" aria-live="polite"></p>
      <button type="button" class="btn ghost small" id="qNext">Another question</button>
    </aside>
    ${moodPicker('lookMood', 'How does it feel now? (optional)', 0)}
    ${actions}
  </form>`;
}

function wireComposer(v, e) {
  const q = $('#qText', v);
  const ta = $('#lookText', v);
  if (!q || !ta) return;
  let list = questions(e);
  let i = 0;
  const show = () => {
    q.textContent = list[i % list.length];
  };
  show();
  $('#qNext', v).addEventListener('click', () => {
    list = questions(e, ta.value);
    i++;
    show();
  });
}

/* Your own constellation: one star per sealed page, from your birthday's star sign. */
function skyCard(big = false) {
  const sign = signFor(settings().birthday);
  if (!sign) {
    return `<p class="quiet sky-invite">Add your birthday in <a class="link" href="#/settings">settings</a> to grow your own constellation, one star for every page you seal.</p>`;
  }
  const n = S.entries.length;
  const lit = Math.min(n, sign.stars.length);
  const done = lit >= sign.stars.length;
  return `<figure class="sky-card ${big ? 'big' : ''}">
    ${constellationSvg(sign, lit, { size: big ? 360 : 200 })}
    <figcaption><b>${esc(sign.name)}</b>. ${done ? 'Every star is lit. Your constellation is complete.' : `${lit} of ${sign.stars.length} stars lit. Each sealed page adds one.`}</figcaption>
  </figure>`;
}

/* "Hindsight" with the "insight" letters picked out; H and d are quieter. Screen readers get the plain name. */
export const wordmarkInner = '<span class="wm-q" aria-hidden="true">H</span><span class="wm-a" aria-hidden="true">in</span><span class="wm-q" aria-hidden="true">d</span><span class="wm-a" aria-hidden="true">sight</span>';

const emptyState = (title, text, cta) => `
  <div class="empty"><h2>${esc(title)}</h2><p>${esc(text)}</p>${cta ? `<a class="btn primary" href="${cta[1]}">${esc(cta[0])}</a>` : ''}</div>`;
/* For a screen that is only an empty state, it needs the page wrapper for its side padding. */
const emptyPage = (...a) => `<div class="page">${emptyState(...a)}</div>`;

const greeting = () => {
  const h = new Date().getHours();
  if (h < 5) return 'Still up?';
  if (h < 12) return 'Good morning.';
  if (h < 17) return 'Good afternoon.';
  if (h < 22) return 'Good evening.';
  return 'Late one.';
};

/* ---------- Welcome (landing) ---------- */

export function welcome() {
  const has = S.entries.length > 0;
  const v = setView(`
  <div class="landing">
    <header class="land-head">
      <a class="wordmark" href="#/welcome" aria-label="Hindsight">${wordmarkInner}</a>
      <a class="btn ghost" href="${has ? '#/home' : '#/write'}">${has ? 'Open your journal' : 'Start writing'}</a>
    </header>

    <section class="hero">
      <div class="hero-copy">
        <h1 class="display">Say it now.<br>See it again.</h1>
        <p class="lede">Hindsight is a private journal where every page is sealed the moment you write it. Weeks later you come back and add a second look. Nothing is overwritten, so you can watch your own perspective change.</p>
        <div class="hero-cta">
          <a class="btn primary big" href="#/write">Start writing</a>
          <a class="btn ghost big" href="#" data-scroll="how">See how it works</a>
        </div>
        <p class="fine">Free. No account. Your pages stay on this device.</p>
      </div>

      <div class="hero-demo" aria-label="Interactive demo">
        <div class="sheet demo-sheet" id="demoSheet">
          <p class="sheet-meta">Tuesday night</p>
          <div class="read demo-then"><p>Nobody answered my message all day. I think I ruined it. I'm never going to hear back, and honestly I deserve that.</p></div>
          <div class="demo-lock" hidden><span class="lockdot"></span>Sealed. This part can't be edited.</div>
          <div class="demo-now" id="demoNow" hidden>
            <p class="sheet-meta">A week later, you add</p>
            <div class="read"><p>They replied on Thursday. They'd been on a flight. I wrote three more paragraphs of that story than the situation needed.</p></div>
          </div>
          <div class="demo-seal" id="demoSeal">${sealMarkup('Hold to seal')}</div>
          <button class="btn ghost small" id="demoReset" hidden type="button">Try again</button>
        </div>
      </div>
    </section>

    <section class="how" id="how">
      <h2>Three moves. The third one is the point.</h2>
      <ol class="moves">
        <li><h3>Write it</h3><p>Say what's true right now, as raw as it is. A minute is enough. Add a worry if something's on your mind.</p></li>
        <li><h3>Seal it</h3><p>Press and hold. The page locks, and Hindsight never lets you edit it. You choose when to look again: a week, a month, a year.</p></li>
        <li><h3>Look again</h3><p>When the date comes, your page returns. You add a second look beside it. Slide between then and now, and see what time did.</p></li>
      </ol>
    </section>

    <section class="ledger-sec">
      <div class="ledger-copy">
        <h2>Find out how often your worst-case guess is right.</h2>
        <p>Write down what you're worried might happen and Hindsight asks you later what actually happened. Over a few months you get your own track record, not a pep talk. That record is the thing no other journal gives you.</p>
      </div>
      <figure class="ledger-fig" aria-label="Example of Worries">
        <div class="bar" role="img" aria-label="Example: 7 didn't happen, 2 partly, 1 happened">
          <span style="flex:7" class="b-didnt">7 didn't happen</span><span style="flex:2" class="b-partly">2 partly</span><span style="flex:1" class="b-happened">1</span>
        </div>
        <figcaption>An example. Yours fills in as you check your own worries.</figcaption>
      </figure>
    </section>

    <section class="privacy">
      <h2>Private by construction.</h2>
      <ul class="facts">
        <li><b>On your device.</b> Pages live in your browser's storage. There is no account and no server holding your writing.</li>
        <li><b>No tracking.</b> No analytics, no ads, no third-party scripts, no remote fonts.</li>
        <li><b>Optional lock.</b> Turn on a passphrase and every page is encrypted with AES-256 before it is stored.</li>
        <li><b>Yours to take.</b> Export everything as a file or as Markdown at any time.</li>
      </ul>
      <p class="honest">The trade-off: with no account there is no sync between devices, and clearing your browser's data erases your pages unless you've exported a backup. Export now and then.</p>
    </section>

    <section class="faq">
      <h2>Questions</h2>
      <details><summary>Can I really not edit a sealed page?</summary><p>Not inside Hindsight. Your original stays exactly as written, and a quiet check confirms it hasn't changed. Your growth goes in the second looks. The point is to keep the honest first version so you can see the difference.</p></details>
      <details><summary>Do I have to write when things are bad?</summary><p>No. Hindsight works for ordinary days too. Second looks on good days are some of the most interesting ones.</p></details>
      <details><summary>How will I remember to come back?</summary><p>Hindsight shows what's ready each time you open it. Turn on reminders in settings, or download a calendar file with your upcoming second looks. The calendar file never contains your writing.</p></details>
      <details><summary>Is this therapy?</summary><p>No. It's a reflection tool. If you're struggling, please talk to someone you trust or a professional. In the US you can call or text 988 at any time.</p></details>
      <details><summary>What does it cost?</summary><p>Nothing right now.</p></details>
    </section>

    <section class="land-end">
      <h2>Write one page tonight.</h2>
      <p>It takes a minute. The interesting part comes later.</p>
      <a class="btn primary big" href="#/write">Start writing</a>
    </section>

    <footer class="land-foot">
      <span class="wordmark" role="img" aria-label="Hindsight">${wordmarkInner}</span>
      <p>A journal you read twice. Not a substitute for therapy or medical care.</p>
    </footer>
  </div>`);

  $$('[data-scroll]', v).forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById(a.dataset.scroll).scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
    })
  );

  const sheet = $('#demoSheet', v);
  const lockEl = $('.demo-lock', v);
  const now = $('#demoNow', v);
  const reset = $('#demoReset', v);
  const seal = mountSeal($('.seal', v), {
    holdMs: 1000,
    onSeal() {
      sheet.classList.add('is-sealed');
      lockEl.hidden = false;
      setTimeout(() => {
        now.hidden = false;
        now.classList.add('reveal');
        reset.hidden = false;
        $('#demoSeal', v).hidden = true;
      }, reducedMotion() ? 0 : 1400);
    },
  });
  reset.addEventListener('click', () => {
    sheet.classList.remove('is-sealed');
    lockEl.hidden = true;
    now.hidden = true;
    now.classList.remove('reveal');
    reset.hidden = true;
    $('#demoSeal', v).hidden = false;
    seal.reset();
  });
}

/* ---------- Home ---------- */

export function home() {
  if (S.entries.length && document.documentElement.classList.contains('hide') && !localStorage.getItem('hs.inkTip')) {
    localStorage.setItem('hs.inkTip', '1');
    setTimeout(() => toast('Your writing is blurred on purpose. Tap any line to peek, or use the eye at the top to turn it off.', 7000), 800);
  }
  const due = dueItems();
  const ready = readyItems(3);
  const dots = weekDots();
  const written = dots.filter((d) => d.n > 0).length;
  const next = nextUpcoming();
  const first = S.entries.length === 0;
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const hv = setView(`
  <div class="page home">
    <header class="page-head">
      <h1 class="display">${esc(greeting())}</h1>
      <p class="sub">${first ? 'Your first page is a good place to start. Write whatever is true right now.' : `You have ${plural(S.entries.length, 'sealed page')}.${next ? ` Your next second look is ${esc(until(next.due))}.` : ''}`}</p>
    </header>

    <div class="home-main">
      <section class="today" aria-label="Today">
        <a class="btn primary big" href="#/write">Write a page</a>
        ${
          due.length
            ? `<div class="ready-wrap"><a class="ready" href="#/revisit"><strong>${ready.length === 1 ? '1 page is' : `${ready.length} pages are`} ready for a second look.</strong><em class="ready-q">From ${esc(fmtDay(ready[0].entry.createdAt))}: “${esc(excerpt(ready[0].entry.body, 84))}”</em><span>Start revisiting</span></a><p class="quiet ready-more">${due.length > ready.length ? `${due.length - ready.length} more can wait. ` : ''}<a class="link" href="#/looks">See second looks</a> · <button class="linkish inline" type="button" data-skipall>Not now. Skip for a week.</button></p></div>`
            : first
            ? ''
            : `<p class="quiet">Nothing is waiting for a second look today.</p>`
        }
      </section>

      <section class="rhythm" aria-label="This week">
        <h2>This week</h2>
        <ol class="dots">
          ${dots.map((d, i) => `<li class="dot ${d.n ? 'on' : ''} ${d.today ? 'today' : ''} ${d.future ? 'future' : ''}"><span class="dot-mark" aria-hidden="true"></span><span class="dot-day">${dayNames[i]}</span><span class="sr-only">${d.n ? 'a page written' : 'no page'}${d.today ? ', today' : ''}</span></li>`).join('')}
        </ol>
        <p class="quiet">${written === 0 ? 'No pages yet this week. Even three lines count.' : `${plural(written, 'day')} this week. A rhythm, not a streak: gaps are fine.`}</p>
      </section>
    </div>
    ${first || !signFor(settings().birthday) ? '' : `<section class="your-sky" aria-label="Your constellation">${skyCard()}</section>`}

    ${
      S.entries.length
        ? `<section class="recent">
      <div class="sec-head"><h2>Recent pages</h2>${S.entries.length > 5 ? '<a class="link" href="#/library">See all</a>' : ''}</div>
      <ul class="rows">${S.entries.slice(0, 5).map(entryRow).join('')}</ul>
    </section>`
        : `<section class="firststeps">
      <h2>How a page works</h2>
      <ol>
        <li><span><b>Write.</b> Whatever is true right now. A minute is enough.</span></li>
        <li><span><b>Seal.</b> Press and hold. The page locks and can't be edited.</span></li>
        <li><span><b>Look again.</b> In a week or a month, add what you see now and slide between then and now.</span></li>
      </ol>
    </section>`
    }
  </div>`);
  hv.addEventListener('click', async (ev) => {
    if (!ev.target.closest('[data-skipall]')) return;
    await skipAllDue(7);
    toast('Skipped. They will be back in a week.');
    home();
  });
}

/* ---------- Write ---------- */

const PROMPTS = [
  'What is taking up the most room in your head right now?',
  'What would you tell a friend who was in your situation?',
  'What happened today that you want to remember exactly as it felt?',
  'What are you pretending not to care about?',
  'What are you sure will go wrong? Write it down so you can check later.',
  'What did you do today that you are proud of, even a little?',
  'Who do you owe a message to?',
  'What do you wish someone would just say to you?',
  'What is one thing you are looking forward to?',
  'What would make tomorrow easier?',
  'What are you angry about, and what is underneath it?',
  'What is a small thing that went right today?',
  'What do you want to be different a year from now?',
  'What are you avoiding?',
  'Describe this exact moment: where you are, what you can hear, how you feel.',
];

export function write() {
  const draft = S.draft || {};
  const days = draft.days || [7, 30];
  const worryDays = draft.worryDays || 7;
  const offered = [[3, '3 days'], [7, '1 week'], [30, '1 month'], [90, '3 months'], [365, '1 year']];
  const worryOffered = [[3, '3 days'], [7, '1 week'], [14, '2 weeks'], [30, '1 month']];
  const stamp = new Date();

  const v = setView(`
  <div class="page write" id="write">
    <div class="write-top">
      <p class="stamp">${esc(fmtDay(stamp))}, ${esc(fmtTime(stamp))}</p>
      <button class="btn ghost small" id="promptBtn" type="button">Need a prompt?</button>
    </div>
    <p class="prompt-line" id="promptLine" hidden></p>
    <label class="sr-only" for="body">Your page</label>
    <textarea id="body" class="paper" rows="9" maxlength="100000" placeholder="Write what's true right now. It gets sealed when you're done.">${esc(draft.body || '')}</textarea>
    <p class="ink-hint">Hidden ink is on, so your words are blurred as you type. <button type="button" class="btn ghost small" data-peek="#body">Show text</button></p>

    <div class="write-opts">
      ${moodPicker('mood', 'How do you feel right now?', draft.mood || 0)}

      <div class="worry">
        <label class="check"><input type="checkbox" id="worryOn" ${draft.worryOn ? 'checked' : ''}><span>Something's worrying me</span></label>
        <div id="worryBox" ${draft.worryOn ? '' : 'hidden'}>
          <p class="quiet worry-help">We'll ask you later how it actually turned out.</p>
          <label for="worryText" class="field-label">What I'm worried might happen</label>
          <input id="worryText" class="field" maxlength="200" placeholder="I'll freeze in tomorrow's meeting" value="${esc(draft.worryText || '')}">
          <p class="field-label">Check on it after</p>
          ${chipRadios('worryDays', worryOffered, worryDays, 'Ask me again after')}
        </div>
      </div>

      <fieldset class="when">
        <legend>Come back to this page in</legend>
        <p class="quiet when-help">On each date you pick, Hindsight asks you to add a second look: a note beside this page about what you see now.</p>
        ${chipChecks('days', offered, days, 'Second look dates')}
      </fieldset>
    </div>

    <div class="seal-bar">
      <p class="count" id="count" aria-live="off">0 words</p>
      <div class="seal-wrap">${sealMarkup('Hold to seal')}</div>
    </div>
  </div>`);

  const body = $('#body', v);
  const count = $('#count', v);
  const root = $('#write', v);

  const readState = () => ({
    body: body.value,
    mood: Number(($('input[name=mood]:checked', v) || {}).value) || 0,
    worryOn: $('#worryOn', v).checked,
    worryText: $('#worryText', v).value,
    worryDays: Number(($('input[name=worryDays]:checked', v) || {}).value) || 7,
    days: $$('input[name=days]:checked', v).map((i) => Number(i.value)),
  });

  const update = () => {
    count.textContent = plural(wordCount(body.value), 'word');
    saveDraft(readState());
  };
  const grow = () => {
    body.style.height = 'auto';
    body.style.height = Math.max(240, body.scrollHeight + 4) + 'px';
  };

  body.addEventListener('input', () => {
    grow();
    update();
    root.classList.add('typing');
    clearTimeout(write._t);
    write._t = setTimeout(() => root.classList.remove('typing'), 2400);
  });
  ['mousemove', 'touchstart', 'keydown'].forEach((ev) => {
    if (ev === 'keydown') return;
    root.addEventListener(ev, () => root.classList.remove('typing'), { passive: true });
  });
  v.addEventListener('change', (e) => {
    if (e.target.id === 'worryOn') $('#worryBox', v).hidden = !e.target.checked;
    update();
  });
  $('#worryText', v).addEventListener('input', update);
  grow();
  update();
  if (!draft.body) body.focus();

  let pi = Math.floor(Math.random() * PROMPTS.length);
  $('#promptBtn', v).addEventListener('click', () => {
    const line = $('#promptLine', v);
    line.hidden = false;
    line.textContent = PROMPTS[pi++ % PROMPTS.length];
    body.focus();
  });

  mountSeal($('.seal', v), {
    canSeal: () => body.value.trim().length > 0,
    onRefuse: () => toast('Write something first. Even one line is enough.'),
    async onSeal() {
      const s = readState();
      root.classList.add('sealing');
      body.readOnly = true;
      try {
        const e = await sealEntry({
          body: s.body,
          mood: s.mood,
          worry: s.worryOn && s.worryText.trim() ? { text: s.worryText, days: s.worryDays } : null,
          days: s.days,
        });
        // let the wax land and the page lock before the confirmation appears
        if (!reducedMotion()) await new Promise((r) => setTimeout(r, 1500));
        showSealed(e);
      } catch {
        toast("Couldn't save this page. Your browser may be blocking storage.");
        root.classList.remove('sealing');
        body.readOnly = false;
        $('.seal', v).classList.remove('stamped');
      }
    },
  });

  return () => clearTimeout(write._t);
}

function showSealed(e) {
  const next = e.revisits.filter((r) => r.kind === 'look' && !r.doneAt).sort((a, b) => a.due - b.due)[0];
  const o = document.createElement('div');
  o.className = 'sealed';
  o.setAttribute('role', 'dialog');
  o.setAttribute('aria-modal', 'true');
  o.setAttribute('aria-labelledby', 'sealedTitle');
  o.innerHTML = `
    <div class="sealed-inner">
      <svg class="wax-big" viewBox="0 0 120 120" aria-hidden="true">${waxMarkup(11)}</svg>
      <h2 id="sealedTitle">Sealed.</h2>
      <p>${next ? `This page is locked. Look at it again ${esc(until(next.due))}, on ${esc(fmtDay(next.due))}.` : 'This page is locked. You can schedule a second look from the page itself.'}</p>
      <p class="quiet">A second look is a note you add beside this page then. The original never changes.</p>
      <div class="sealed-actions">
        <a class="btn primary" href="#/home" data-close>Done</a>
        <a class="btn ghost" href="#/entry/${encodeURIComponent(e.id)}" data-close>See the page</a>
      </div>
      ${next ? '<button class="linkish" type="button" data-cal>Add to my calendar so it reminds me</button>' : ''}
    </div>`;
  document.body.appendChild(o);
  const close = () => o.remove();
  o.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-cal]')) download('hindsight-second-look.ics', icsFile(e), 'text/calendar');
    if (ev.target.closest('[data-close]')) close();
  });
  const esc2 = (ev) => {
    if (ev.key === 'Escape') {
      document.removeEventListener('keydown', esc2);
      close();
      go('#/home');
    }
  };
  document.addEventListener('keydown', esc2);
  $('[data-close]', o).focus();
}

/* ---------- Library ---------- */

export function library() {
  let mode = 'list';
  let filter = 'all';
  let q = '';

  const v = setView(`
  <div class="page archive">
    <header class="page-head"><h1 class="display">Library</h1><p class="sub">${S.entries.length ? `${plural(S.entries.length, 'sealed page')}. Read them as a list, or look up at the sky.` : 'Sealed pages collect here.'}</p></header>
    ${
      S.entries.length
        ? `<div class="toolbar">
        <label class="sr-only" for="q">Search pages</label>
        <input id="q" class="field" type="search" placeholder="Search your pages" autocomplete="off">
        <div class="chips" role="radiogroup" aria-label="Filter">
          ${[['all', 'All'], ['looked', 'Has a second look'], ['waiting', 'Waiting'], ['worry', 'Worries']].map(([k, l]) => `<label class="chip"><input type="radio" name="f" value="${k}" ${k === 'all' ? 'checked' : ''}><span>${l}</span></label>`).join('')}
        </div>
        <div class="chips" role="radiogroup" aria-label="View">
          <label class="chip"><input type="radio" name="m" value="list" checked><span>List</span></label>
          <label class="chip"><input type="radio" name="m" value="sky"><span>Sky</span></label>
        </div>
      </div>
      <div id="out"></div>`
        : emptyState('Nothing here yet', 'Write a page and seal it. It will appear here.', ['Write a page', '#/write'])
    }
  </div>`);
  if (!S.entries.length) return;

  const out = $('#out', v);
  const pick = () =>
    S.entries.filter((e) => {
      if (filter === 'looked' && !e.layers.length) return false;
      if (filter === 'waiting' && !(e.revisits.some((r) => !r.doneAt) && !e.layers.length)) return false;
      if (filter === 'worry' && !e.worry) return false;
      if (q) {
        const hay = (e.body + ' ' + (e.worry ? e.worry.text : '') + ' ' + e.layers.map((l) => l.text).join(' ')).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  let cleanupSky = null;
  const draw = () => {
    if (cleanupSky) cleanupSky();
    cleanupSky = null;
    const list = pick();
    if (!list.length) {
      out.innerHTML = emptyState('No matches', 'Try a different word or filter.');
      return;
    }
    if (mode === 'list') {
      const groups = new Map();
      list.forEach((e) => {
        const k = fmtMonth(e.createdAt);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(e);
      });
      out.innerHTML = [...groups]
        .map(([k, es]) => `<section class="month"><h2>${esc(k)}</h2><ul class="rows">${es.map(entryRow).join('')}</ul></section>`)
        .join('');
    } else {
      out.innerHTML = `<div class="sky-wrap"><canvas id="sky" role="img" aria-label="A night sky where each star is a sealed page. Use the list view to read them with a keyboard."></canvas><div class="sky-tip" id="skyTip" hidden></div></div>
      <p class="quiet">Higher stars were brighter days. Gold stars have a second look. Hover or tap a star to open the page.</p>`;
      cleanupSky = drawSky($('#sky', out), $('#skyTip', out), list);
    }
  };

  v.addEventListener('change', (e) => {
    if (e.target.name === 'f') filter = e.target.value;
    if (e.target.name === 'm') mode = e.target.value;
    draw();
  });
  $('#q', v).addEventListener('input', (e) => {
    q = e.target.value.trim().toLowerCase();
    draw();
  });
  draw();
  return () => cleanupSky && cleanupSky();
}

function hashNum(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

function drawSky(canvas, tip, list) {
  const css = getComputedStyle(document.documentElement);
  const star = css.getPropertyValue('--star').trim() || '#ECEAFB';
  const gold = css.getPropertyValue('--foil').trim() || '#D8B36A';
  const glow = css.getPropertyValue('--accent').trim() || '#8EA0FF';
  const ctx = canvas.getContext('2d');
  let pts = [];

  const layout = () => {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pad = 36;
    const ts = list.map((e) => e.createdAt);
    const min = Math.min(...ts);
    const max = Math.max(...ts, Date.now());
    pts = list.map((e) => {
      const x = list.length === 1 ? w / 2 : pad + ((e.createdAt - min) / (max - min || 1)) * (w - pad * 2);
      const y = pad + ((5 - e.mood) / 4) * (h - pad * 2 - 40) + hashNum(e.id) * 36;
      const r = 3.2 + Math.min(4, wordCount(e.body) / 140);
      return { e, x, y, r };
    });
    paint(null);
  };

  const paint = (hover) => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = star;
      ctx.globalAlpha = 0.1 + hashNum('b' + i) * 0.22;
      ctx.fillRect(hashNum('x' + i) * w, hashNum('y' + i) * h, 1.3, 1.3);
    }
    ctx.globalAlpha = 1;
    pts.forEach((p) => {
      const lit = p.e.layers.length > 0;
      const col = lit ? gold : star;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * (hover === p ? 9 : 6));
      g.addColorStop(0, col);
      g.addColorStop(0.25, col + '66');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (hover === p ? 9 : 6), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      if (p.e.worry && p.e.worry.status === 'open') {
        ctx.strokeStyle = glow;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    });
  };

  const near = (ev) => {
    const r = canvas.getBoundingClientRect();
    const x = ev.clientX - r.left;
    const y = ev.clientY - r.top;
    let best = null;
    let bd = 20;
    pts.forEach((p) => {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) {
        bd = d;
        best = p;
      }
    });
    return best;
  };
  const onMove = (ev) => {
    const p = near(ev);
    paint(p);
    canvas.style.cursor = p ? 'pointer' : 'default';
    if (p) {
      tip.hidden = false;
      tip.innerHTML = `<b>${esc(fmtShort(p.e.createdAt))}</b><span class="snippet">${esc(excerpt(p.e.body, 80))}</span>`;
      const w = canvas.clientWidth;
      tip.style.left = Math.min(Math.max(p.x, 90), w - 90) + 'px';
      tip.style.top = p.y + 18 + 'px';
    } else tip.hidden = true;
  };
  const onClick = (ev) => {
    const p = near(ev);
    if (p) go('#/entry/' + encodeURIComponent(p.e.id));
  };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', () => {
    tip.hidden = true;
    paint(null);
  });
  canvas.addEventListener('click', onClick);
  window.addEventListener('resize', layout);
  layout();
  return () => window.removeEventListener('resize', layout);
}

/* ---------- One page: then vs now ---------- */

export function entry(id) {
  const e = S.entries.find((x) => x.id === id);
  if (!e) {
    setView(emptyPage('That page is not here', 'It may have been deleted, or it lives on another device.', ['Back to the library', '#/library']));
    return;
  }
  const layers = [...e.layers].sort((a, b) => a.at - b.at);
  let sel = layers.length - 1;
  const upcoming = e.revisits.filter((r) => !r.doneAt).sort((a, b) => a.due - b.due);
  const offered = [[3, '3 days'], [7, '1 week'], [30, '1 month'], [90, '3 months'], [365, '1 year']];

  const worryBlock = e.worry
    ? `<section class="worry-card" aria-label="Worry">
        <h2>The worry</h2>
        <p class="worry-text">You were worried that ${esc(e.worry.text)}.</p>
        ${
          e.worry.status === 'open'
            ? `<p class="quiet">Still open. What happened?</p>
               <div class="resolve">
                 <button class="btn ghost" data-res="didnt" type="button">It didn't happen</button>
                 <button class="btn ghost" data-res="partly" type="button">Partly</button>
                 <button class="btn ghost" data-res="happened" type="button">It happened</button>
               </div>`
            : `<p class="status s-${e.worry.status}">${e.worry.status === 'didnt' ? "It didn't happen." : e.worry.status === 'partly' ? 'It partly happened.' : 'It happened.'} <span class="quiet">Checked ${esc(ago(e.worry.resolvedAt))}.</span> <button class="btn ghost small" type="button" data-change>Change</button></p>
               <div class="resolve alt" hidden>${[['didnt', "It didn't happen"], ['partly', 'Partly'], ['happened', 'It happened']].filter(([k]) => k !== e.worry.status).map(([k, l]) => `<button class="btn ghost small" data-res="${k}" type="button">${l}</button>`).join('')}</div>${e.worry.note ? `<p class="quiet snippet">${esc(e.worry.note)}</p>` : ''}`
        }
      </section>`
    : '';

  const v = setView(`
  <div class="page entry">
    <p class="crumb"><a class="link" href="#/library">Library</a></p>
    <header class="entry-head">
      <h1 class="display small">${esc(fmtDay(e.createdAt))}</h1>
      <p class="sub">${esc(fmtTime(e.createdAt))}. Written ${esc(ago(e.createdAt))}. <span class="mood-inline">${moon(e.mood, 18)} ${MOODS[e.mood - 1]}</span></p>
      <p class="sealmark" id="sealmark"><span class="lockdot"></span>Sealed. Checking that it's unchanged…</p>
    </header>

    ${
      layers.length
        ? `<section class="vellum-sec" aria-label="Then and now">
        ${layers.length > 1 ? `<div class="chips layer-pick" role="radiogroup" aria-label="Choose a second look">${layers.map((l, i) => `<label class="chip"><input type="radio" name="layer" value="${i}" ${i === sel ? 'checked' : ''}><span>${esc(fmtShort(l.at))}</span></label>`).join('')}</div>` : ''}
        <div class="vellum" id="vellum" style="--cut:50%">
          <article class="v-then"><header><span>Then</span><time>${esc(fmtShort(e.createdAt))}</time></header><div class="read">${paragraphs(e.body)}</div></article>
          <article class="v-now"><header><span>Now</span><time id="nowDate">${esc(fmtShort(layers[sel].at))}</time></header><div class="read" id="nowText">${paragraphs(layers[sel].text)}</div></article>
          <div class="v-line" aria-hidden="true"><span></span></div>
        </div>
        <label class="slider"><span>Slide between then and now</span><input type="range" id="cut" min="0" max="100" value="50"></label>
        <div class="snap" role="group" aria-label="Jump to">
          <button type="button" class="btn ghost small" data-cut="100">Read then</button>
          <button type="button" class="btn ghost small" data-cut="50">Split</button>
          <button type="button" class="btn ghost small" data-cut="0">Read now</button>
        </div>
        <p class="shift" id="shift"></p>
      </section>`
        : `<section class="sheet read-sheet"><div class="read">${paragraphs(e.body)}</div></section>
      <p class="quiet">No second look yet. ${upcoming[0] ? `Scheduled ${esc(until(upcoming[0].due))}.` : 'Schedule one below.'}</p>`
    }

    ${worryBlock}

    <section class="look-sec">
      <details id="lookBox">
        <summary class="btn primary">Add a second look</summary>
        ${composer(e, '<button class="btn primary" type="submit">Save second look</button>')}
      </details>
    </section>

    ${
      layers.length
        ? `<section class="timeline"><h2>Every second look</h2><ol>${layers
            .map(
              (l) => `<li><p class="tl-date">${esc(fmtLong(l.at))}<span class="quiet"> (${esc(ago(l.at))})</span></p><div class="read">${paragraphs(l.text)}</div>${l.mood ? `<p class="tl-mood">${moon(l.mood, 16)} ${MOODS[l.mood - 1]}${l.mood !== e.mood ? `, was ${MOODS[e.mood - 1].toLowerCase()}` : ''}</p>` : ''}</li>`
            )
            .join('')}</ol></section>`
        : ''
    }

    <section class="sched">
      <h2>Second look dates</h2>
      ${
        upcoming.length
          ? `<ul class="sched-list">${upcoming.map((r) => `<li><span>${esc(fmtDay(r.due))}<span class="quiet"> (${esc(until(r.due))})${r.kind === 'worry' ? ', worry check' : ''}</span></span><button class="btn ghost small" data-rm="${esc(r.id)}" type="button">Remove</button></li>`).join('')}</ul>`
          : '<p class="quiet">Nothing scheduled.</p>'
      }
      <div class="sched-add"><span class="field-label">Add a date</span>${chipRadios('addDays', offered, '', 'Add a second look date')}</div>
    </section>

    <section class="danger-zone">
      <details><summary class="link">Delete this page</summary>
        <p class="quiet">This removes the page and all its second looks from this device. It can't be undone unless you have an export.</p>
        <button class="btn danger" id="del" type="button">Delete page</button>
      </details>
    </section>
  </div>`);

  verifyEntry(e).then((ok) => {
    const m = $('#sealmark', v);
    if (!m) return;
    m.innerHTML = ok
      ? `<span class="lockdot"></span>Sealed ${esc(ago(e.sealedAt))}. The original is intact.`
      : `<span class="lockdot warn"></span>This page's original doesn't match its seal. It may have been changed outside Hindsight, or imported from an edited file.`;
    if (!ok) m.classList.add('warn');
  });

  const vell = $('#vellum', v);
  if (vell) {
    const cut = $('#cut', v);
    const setCut = () => vell.style.setProperty('--cut', cut.value + '%');
    cut.addEventListener('input', setCut);
    $$('[data-cut]', v).forEach((b) =>
      b.addEventListener('click', () => {
        vell.classList.add('animate');
        cut.value = b.dataset.cut;
        setCut();
        setTimeout(() => vell.classList.remove('animate'), 900);
      })
    );
    const shift = () => {
      const l = layers[sel];
      const el = $('#shift', v);
      if (l.mood && l.mood !== e.mood) {
        const up = l.mood > e.mood;
        el.textContent = `You felt ${MOODS[e.mood - 1].toLowerCase()} then and ${MOODS[l.mood - 1].toLowerCase()} now.`;
      } else el.textContent = '';
    };
    shift();
    $$('input[name=layer]', v).forEach((r) =>
      r.addEventListener('change', () => {
        sel = Number(r.value);
        $('#nowText', v).innerHTML = paragraphs(layers[sel].text);
        $('#nowDate', v).textContent = fmtShort(layers[sel].at);
        shift();
      })
    );
    // gentle intro sweep so the interaction is discoverable
    if (!reducedMotion()) {
      cut.value = 100;
      setCut();
      requestAnimationFrame(() =>
        setTimeout(() => {
          vell.classList.add('animate');
          cut.value = 50;
          setCut();
          setTimeout(() => vell.classList.remove('animate'), 900);
        }, 250)
      );
    }
  }

  v.addEventListener('click', async (ev) => {
    const chg = ev.target.closest('[data-change]');
    if (chg) {
      const alt = $('.alt', v);
      alt.hidden = !alt.hidden;
      chg.textContent = alt.hidden ? 'Change' : 'Cancel';
      return;
    }
    const res = ev.target.closest('[data-res]');
    if (res) {
      await resolveWorry(e.id, res.dataset.res);
      toast('Updated. See it under Worries.');
      entry(id);
      return;
    }
    const rm = ev.target.closest('[data-rm]');
    if (rm) {
      await removeRevisit(e.id, rm.dataset.rm);
      entry(id);
      return;
    }
    if (ev.target.id === 'del') {
      const sl = e.layers.length;
      const ok = await ask({ title: 'Delete this page?', text: `Only the page from ${fmtDay(e.createdAt)}${sl ? ` and its ${plural(sl, 'second look')}` : ''} will be deleted from this device. Your other pages are not touched. This can't be undone.`, confirm: 'Delete this page', danger: true });
      if (ok) {
        const copy = structuredClone(e);
        await deleteEntry(e.id);
        toast('Page deleted.', 9000, {
          label: 'Undo',
          run: async () => {
            await saveEntry(copy);
            toast('Page restored.');
          },
        });
        go('#/library');
      }
    }
  });

  v.addEventListener('change', async (ev) => {
    if (ev.target.name === 'addDays') {
      await scheduleRevisit(e.id, Number(ev.target.value));
      toast('Second look scheduled.');
      entry(id);
    }
  });

  wireComposer(v, e);
  $('#lookForm', v).addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const text = $('#lookText', v).value;
    if (!text.trim()) {
      toast('Write a line first.');
      return;
    }
    const mood = Number(($('input[name=lookMood]:checked', v) || {}).value) || null;
    const due = e.revisits.filter((r) => !r.doneAt && r.due <= Date.now()).sort((a, b) => a.due - b.due)[0];
    await addLayer(e.id, { text, mood, revisitId: due ? due.id : null });
    toast('Second look added.');
    entry(id);
  });
}

/* ---------- Second looks (calm list of what is ready; never "overdue") ---------- */

export function looks() {
  const due = dueItems();
  const ready = readyItems(3);
  const upcoming = [];
  for (const e of S.entries) for (const r of e.revisits) if (!r.doneAt && r.due > Date.now()) upcoming.push({ e, r });
  upcoming.sort((a, b) => a.r.due - b.r.due);
  const v = setView(`
  <div class="page looks">
    <header class="page-head">
      <h1 class="display">Second looks</h1>
      <p class="sub">Pages ready for another read, whenever you are. Nothing here is late.</p>
    </header>
    ${
      ready.length
        ? `<section aria-label="Ready now">
            <ul class="look-list">${ready
              .map(
                ({ entry: e }) =>
                  `<li><span class="look-date">${esc(fmtDay(e.createdAt))}</span><span class="row-text">${esc(excerpt(e.body, 110))}</span></li>`
              )
              .join('')}</ul>
            <div class="actions"><a class="btn primary" href="#/revisit">Take a look</a>
              <button class="btn ghost" type="button" data-skipall>Not now</button></div>
            ${due.length > ready.length ? `<p class="quiet">${due.length - ready.length} more can wait. They'll come up another day.</p>` : ''}
          </section>`
        : `<p class="quiet">Nothing is ready right now.${upcoming[0] ? ` Your next second look is ${esc(until(upcoming[0].r.due))}.` : ' When you seal a page, its second looks appear here.'}</p>`
    }
    ${
      upcoming.length
        ? `<section aria-label="Coming up"><h2>Coming up</h2><ul class="sched-list">${upcoming
            .slice(0, 5)
            .map(({ e, r }) => `<li><span>${esc(fmtDay(r.due))}<span class="quiet"> (${esc(until(r.due))})</span></span><a class="link" href="#/entry/${encodeURIComponent(e.id)}">Open the page</a></li>`)
            .join('')}</ul></section>`
        : ''
    }
  </div>`);
  v.addEventListener('click', async (ev) => {
    if (!ev.target.closest('[data-skipall]')) return;
    await skipAllDue(7);
    toast('Okay. They will be back in a week.');
    looks();
  });
}

/* ---------- Revisit ritual ---------- */

export function revisit() {
  const queue = readyItems(3);
  const waiting = dueItems().length - queue.length;
  let i = 0;
  let added = 0;

  const finish = () => {
    const ws = worryStats();
    setView(`<div class="page finish">
      <svg class="wax-big" viewBox="0 0 120 120" aria-hidden="true">${waxMarkup(11)}</svg>
      <h1 class="display small">${queue.length ? 'Done for now.' : 'Nothing is ready yet.'}</h1>
      <p class="sub">${queue.length ? `${plural(added, 'second look')} added.${waiting > 0 ? ` ${waiting} more can wait for another day.` : ''}` : 'When a page is due, it appears here and on your home screen.'}</p>
      ${ws.resolved >= 3 ? `<p class="callout">So far, ${ws.pctDidnt}% of the worries you've checked didn't happen.</p>` : ''}
      <div class="actions"><a class="btn primary" href="#/home">Back home</a>${ws.resolved ? '<a class="btn ghost" href="#/worries">See your worries</a>' : ''}</div>
    </div>`);
  };

  const step = () => {
    if (i >= queue.length) return finish();
    const { entry: e, revisit: r } = queue[i];
    const openWorry = e.worry && e.worry.status === 'open';
    const v = setView(`
    <div class="page revisit">
      <p class="progress" aria-live="polite">Page ${i + 1} of ${queue.length}</p>
      <p class="sheet-meta">You wrote this ${esc(ago(e.createdAt))}, on ${esc(fmtDay(e.createdAt))}. Then you felt ${moon(e.mood, 16)} ${MOODS[e.mood - 1].toLowerCase()}.</p>
      ${
        openWorry
          ? `<section class="worry-card"><p class="worry-text">You were worried that ${esc(e.worry.text)}.</p>
            <p class="field-label">What happened?</p>
            ${chipRadios('res', [['didnt', "It didn't happen"], ['partly', 'Partly'], ['happened', 'It happened']], '', 'What happened with the worry')}</section>`
          : ''
      }
      ${composer(
        e,
        `<div class="actions">
          <button class="btn primary" type="submit">Add second look</button>
          <button class="btn ghost" type="button" id="same">Nothing to add</button>
          <button class="btn ghost" type="button" id="later">Ask me again in a week</button>
        </div>`
      )}
    </div>`);

    wireComposer(v, e);
    const worryChoice = () => (($('input[name=res]:checked', v) || {}).value) || null;
    const applyWorry = async () => {
      const c = worryChoice();
      if (openWorry && c) await resolveWorry(e.id, c);
      return c;
    };
    const next = () => {
      i++;
      step();
      view().scrollIntoView?.({ block: 'start' });
    };

    $('#lookForm', v).addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const text = $('#lookText', v).value;
      if (!text.trim()) return toast('Write a line, or choose "Nothing to add".');
      if (r.kind === 'worry' && openWorry && !worryChoice()) return toast('Pick what happened with the worry first.');
      const mood = Number(($('input[name=lookMood]:checked', v) || {}).value) || null;
      await applyWorry();
      await addLayer(e.id, { text, mood, revisitId: r.id });
      added++;
      next();
    });
    $('#same', v).addEventListener('click', async () => {
      if (r.kind === 'worry' && openWorry && !worryChoice()) return toast('Pick what happened with the worry first.');
      await applyWorry();
      await finishRevisit(e.id, r.id);
      next();
    });
    $('#later', v).addEventListener('click', async () => {
      await snoozeRevisit(e.id, r.id, 7);
      toast('Okay. It will come back in a week.');
      next();
    });
  };

  if (!queue.length) return finish();
  step();
}

/* ---------- Worry Ledger ---------- */

export function worries() {
  const st = worryStats();
  const all = S.entries.filter((e) => e.worry);
  const open = all.filter((e) => e.worry.status === 'open').sort((a, b) => a.createdAt - b.createdAt);
  const done = all.filter((e) => e.worry.status !== 'open').sort((a, b) => b.worry.resolvedAt - a.worry.resolvedAt);
  const lab = { didnt: "Didn't happen", partly: 'Partly', happened: 'Happened' };

  const v = setView(`
  <div class="page worries">
    <header class="page-head">
      <h1 class="display">Worries</h1>
      ${
        st.resolved >= 3
          ? `<p class="callout big">${st.pctDidnt}% of the worries you've checked didn't happen.</p>
             <p class="sub">${plural(st.resolved, 'worry')} checked so far.${st.resolved < 10 ? ' That is a small sample, so treat it as a hint, not a verdict.' : ''}</p>
             <div class="bar" role="img" aria-label="${st.didnt} didn't happen, ${st.partly} partly, ${st.happened} happened">
               ${st.didnt ? `<span style="flex:${st.didnt}" class="b-didnt">${st.didnt} didn't happen</span>` : ''}${st.partly ? `<span style="flex:${st.partly}" class="b-partly">${st.partly} partly</span>` : ''}${st.happened ? `<span style="flex:${st.happened}" class="b-happened">${st.happened} happened</span>` : ''}
             </div>`
          : `<p class="sub">What you feared, and what really happened. After three checked, your track record shows up here. You've checked ${st.resolved} so far.</p>`
      }
    </header>

    <section>
      <h2>Waiting to be checked</h2>
      ${
        open.length
          ? `<ul class="ledger">${open
              .map(
                (e) => {
                  const dueAt = e.createdAt + (e.worry.days || 14) * 864e5;
                  return `<li><div><p class="worry-text">${esc(e.worry.text)}</p><p class="quiet">Written ${esc(ago(e.createdAt))}. ${dueAt <= Date.now() ? '<b class="due-now">Ready to check.</b>' : `Worth checking ${esc(until(dueAt))}.`} <a class="link" href="#/entry/${encodeURIComponent(e.id)}">Open the page</a></p></div>
              <div class="resolve">
                <button class="btn ghost small" data-id="${esc(e.id)}" data-res="didnt" type="button">Didn't happen</button>
                <button class="btn ghost small" data-id="${esc(e.id)}" data-res="partly" type="button">Partly</button>
                <button class="btn ghost small" data-id="${esc(e.id)}" data-res="happened" type="button">Happened</button>
              </div></li>`;
                }
              )
              .join('')}</ul>`
          : `<p class="quiet">Nothing waiting. When you write a page, choose "Something's worrying me".</p>`
      }
    </section>

    ${
      done.length
        ? `<section><h2>Checked</h2><ul class="ledger">${done
            .map(
              (e) => `<li><div><p class="worry-text">${esc(e.worry.text)}</p><p class="quiet">Checked ${esc(ago(e.worry.resolvedAt))}. <a class="link" href="#/entry/${encodeURIComponent(e.id)}">Open the page</a></p>${e.worry.note ? `<p class="quiet snippet">${esc(e.worry.note)}</p>` : ''}</div>
              <div class="status-box"><p class="status s-${e.worry.status}">${lab[e.worry.status]}</p><button class="btn ghost small" type="button" data-change>Change</button>
              <div class="resolve alt" hidden>${['didnt', 'partly', 'happened'].filter((k) => k !== e.worry.status).map((k) => `<button class="btn ghost small" data-id="${esc(e.id)}" data-res="${k}" type="button">${lab[k]}</button>`).join('')}</div></div></li>`
            )
            .join('')}</ul></section>`
        : ''
    }
  </div>`);

  v.addEventListener('click', async (ev) => {
    const ch = ev.target.closest('[data-change]');
    if (ch) {
      const alt = ch.parentElement.querySelector('.alt');
      alt.hidden = !alt.hidden;
      ch.textContent = alt.hidden ? 'Change' : 'Cancel';
      return;
    }
    const b = ev.target.closest('[data-res]');
    if (!b) return;
    await resolveWorry(b.dataset.id, b.dataset.res);
    toast('Updated.');
    worries();
  });
}

/* ---------- Year in reflection ---------- */

export function year(yArg) {
  const ys = years();
  const y = Number(yArg) || ys[0];
  const s = yearStats(y);
  const ws = worryStats();
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  const lines = [];
  if (s.pages) {
    lines.push(`You sealed <b>${plural(s.pages, 'page')}</b> on ${plural(s.days, 'different day')}, and wrote about <b>${s.words.toLocaleString()} words</b>.`);
    lines.push(s.secondLooks ? `You went back to <b>${plural(s.pagesRevisited, 'page')}</b> and added <b>${plural(s.secondLooks, 'second look')}</b>.` : "You haven't added a second look yet. That's where the interesting part lives.");
    if (s.avgShift !== null) lines.push(`When you rated how a page felt then and now, you felt <b>${s.avgShift > 0.05 ? 'lighter' : s.avgShift < -0.05 ? 'heavier' : 'about the same'}</b> about it on average${Math.abs(s.avgShift) > 0.05 ? ` (${s.avgShift > 0 ? '+' : ''}${s.avgShift.toFixed(1)} on a 5 point scale)` : ''}.`);
    if (s.worriesChecked) lines.push(`You checked <b>${plural(s.worriesChecked, 'worry')}</b>, and <b>${s.worriesDidnt}</b> of them didn't happen.`);
    if (s.busiestMonth >= 0) lines.push(`Your busiest month was <b>${months[s.busiestMonth]}</b>.`);
  }

  const v = setView(`
  <div class="page year">
    <header class="page-head">
      <h1 class="display">Your year in hindsight</h1>
      ${ys.length > 1 ? `<div class="chips" role="radiogroup" aria-label="Year">${ys.map((x) => `<label class="chip"><input type="radio" name="y" value="${x}" ${x === y ? 'checked' : ''}><span>${x}</span></label>`).join('')}</div>` : `<p class="sub">${y}</p>`}
    </header>
    ${
      s.pages
        ? `<ul class="year-lines">${lines.map((l) => `<li>${l}</li>`).join('')}</ul>
      <section class="your-sky" aria-label="Your constellation"><h2>Your constellation</h2>${skyCard(true)}</section>
      <section class="share">
        <h2>Share a card</h2>
        <p class="quiet">Cards show numbers only. Nothing you wrote ever appears on them.</p>
        <div class="chips" role="radiogroup" aria-label="Card">
          <label class="chip"><input type="radio" name="card" value="year" checked><span>My year</span></label>
          ${ws.resolved >= 3 ? '<label class="chip"><input type="radio" name="card" value="worry"><span>My worries</span></label>' : ''}
        </div>
        <div class="card-preview"><canvas id="card" width="1080" height="1350" role="img" aria-label="Preview of your share card"></canvas></div>
        <div class="actions"><button class="btn primary" id="saveCard" type="button">Save image</button><button class="btn ghost" id="shareCard" type="button" hidden>Share</button></div>
      </section>`
        : emptyState('No pages in ' + y, 'Seal a page and your year starts to take shape here.', ['Write a page', '#/write'])
    }
  </div>`);

  v.addEventListener('change', (ev) => {
    if (ev.target.name === 'y') go('#/year/' + ev.target.value);
    if (ev.target.name === 'card') draw();
  });
  if (!s.pages) return;

  const canvas = $('#card', v);
  const draw = () => {
    const kind = ($('input[name=card]:checked', v) || {}).value || 'year';
    drawCard(canvas, kind, { y, s, ws });
  };
  draw();

  const blob = () => new Promise((res) => canvas.toBlob(res, 'image/png'));
  $('#saveCard', v).addEventListener('click', async () => {
    const b = await blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = `hindsight-${y}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  if (navigator.canShare) {
    const sb = $('#shareCard', v);
    sb.hidden = false;
    sb.addEventListener('click', async () => {
      const b = await blob();
      const f = new File([b], `hindsight-${y}.png`, { type: 'image/png' });
      if (navigator.canShare({ files: [f] })) {
        try {
          await navigator.share({ files: [f], title: 'Hindsight' });
        } catch {
          /* cancelled */
        }
      } else toast('Sharing images is not supported here. Use Save image.');
    });
  }
}

async function drawCard(canvas, kind, { y, s, ws }) {
  try {
    await Promise.all([document.fonts.load("600 80px 'Bricolage Grotesque'"), document.fonts.load("italic 400 44px 'Newsreader'")]);
  } catch {
    /* fall back to system fonts */
  }
  const W = 1080;
  const H = 1350;
  const g = canvas.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0F0E2B');
  bg.addColorStop(1, '#2A2766');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    g.globalAlpha = 0.12 + hashNum('s' + i) * 0.45;
    g.fillStyle = '#ECEAFB';
    const r = 1 + hashNum('r' + i) * 2;
    g.fillRect(hashNum('x' + i) * W, hashNum('y' + i) * H, r, r);
  }
  g.globalAlpha = 1;
  const FONT = "'Bricolage Grotesque', system-ui, sans-serif";
  const SERIF = "'Newsreader', Georgia, serif";
  g.textAlign = 'left';
  g.fillStyle = '#ECEAFB';

  const wrap = (text, x, yy, max, lh, font, color) => {
    g.font = font;
    g.fillStyle = color || '#ECEAFB';
    const words = text.split(' ');
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (g.measureText(t).width > max && line) {
        g.fillText(line, x, yy);
        yy += lh;
        line = w;
      } else line = t;
    }
    g.fillText(line, x, yy);
    return yy + lh;
  };

  if (kind === 'worry') {
    g.font = `400 italic 46px ${SERIF}`;
    g.fillStyle = '#A9A5D6';
    g.fillText('My worries, checked', 90, 190);
    g.font = `700 400px ${FONT}`;
    g.fillStyle = '#ECEAFB';
    g.fillText(`${ws.pctDidnt}%`, 80, 600);
    wrap("of the worries I checked didn't happen.", 90, 740, 880, 84, `600 66px ${FONT}`);
    g.font = `400 italic 40px ${SERIF}`;
    g.fillStyle = '#A9A5D6';
    g.fillText(`${ws.resolved} checked so far`, 90, 1010);
  } else {
    g.font = `400 italic 46px ${SERIF}`;
    g.fillStyle = '#A9A5D6';
    g.fillText(`${y}`, 90, 190);
    wrap('My year in hindsight', 90, 330, 900, 110, `700 110px ${FONT}`);
    let yy = 620;
    const stat = (n, label) => {
      g.font = `700 120px ${FONT}`;
      g.fillStyle = '#D8B36A';
      g.fillText(String(n), 90, yy);
      g.font = `400 italic 46px ${SERIF}`;
      g.fillStyle = '#ECEAFB';
      g.fillText(label, 90 + g.measureText(String(n)).width * 0 + 330, yy - 12);
      yy += 150;
    };
    stat(s.pages, s.pages === 1 ? 'page sealed' : 'pages sealed');
    stat(s.secondLooks, s.secondLooks === 1 ? 'second look' : 'second looks');
    if (s.worriesChecked) stat(`${s.worriesDidnt}/${s.worriesChecked}`, "worries didn't happen");
  }
  // wax seal and wordmark
  g.fillStyle = '#2D46C9';
  g.beginPath();
  g.arc(130, H - 150, 52, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#D8B36A';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(130, H - 150, 36, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#D8B36A';
  g.font = `700 48px ${FONT}`;
  g.textAlign = 'center';
  g.fillText('h', 130, H - 134);
  g.textAlign = 'left';
  g.fillStyle = '#ECEAFB';
  g.font = `600 44px ${FONT}`;
  g.fillText('Hindsight', 210, H - 150);
  g.font = `400 italic 32px ${SERIF}`;
  g.fillStyle = '#A9A5D6';
  g.fillText('a journal you read twice', 210, H - 106);
}

/* ---------- Settings ---------- */

/* Alert at the moment the event starts, so the calendar actually notifies instead of just listing it. */
const ALARM = ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Hindsight', 'TRIGGER:PT0M', 'END:VALARM'];

function icsFile(only) {
  const pad = (n) => String(n).padStart(2, '0');
  const d8 = (t) => {
    const d = new Date(t);
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  };
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hindsight//EN', 'CALSCALE:GREGORIAN'];
  const now = Date.now();
  let evCount = 0;
  for (const e of only ? [only] : S.entries)
    for (const r of e.revisits)
      if (!r.doneAt && r.due >= now - 86400000 && (only || (r.due <= now + 90 * 86400000 && ++evCount <= 40))) {
        L.push('BEGIN:VEVENT', `UID:${r.id}@hindsight`, `DTSTAMP:${stamp}`, `DTSTART:${d8(r.due)}T090000`, 'DURATION:PT15M', 'SUMMARY:Hindsight: a second look is ready', 'DESCRIPTION:Open Hindsight and look again at a page you sealed.', ...ALARM, 'END:VEVENT');
      }
  if (only) {
    L.push('END:VCALENDAR');
    return L.join('\r\n') + '\r\n';
  }
  const s = settings();
  const [hh, mm] = (s.remindTime || '21:00').split(':');
  const today = new Date();
  L.push('BEGIN:VEVENT', `UID:daily@hindsight`, `DTSTAMP:${stamp}`, `DTSTART:${today.getFullYear()}${pad(today.getMonth() + 1)}${pad(today.getDate())}T${hh}${mm}00`, 'DURATION:PT10M', 'RRULE:FREQ=DAILY', 'SUMMARY:Write a page in Hindsight', ...ALARM, 'END:VEVENT', 'END:VCALENDAR');
  return L.join('\r\n');
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function settingsView(rerender) {
  const st = settings();
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';

  const v = setView(`
  <div class="page settings">
    <header class="page-head"><h1 class="display">Settings</h1></header>

    <section>
      <h2>Appearance</h2>
      <p class="field-label">The sky</p>
      ${chipRadios('theme', [['night', 'Night'], ['dusk', 'Dusk'], ['day', 'Day'], ['auto', 'Follows the time of day']], st.theme, 'Theme')}
      <label class="check"><input type="checkbox" id="sound" ${st.sound ? 'checked' : ''}><span>Play a soft sound when a page seals</span></label>
      <label class="check"><input type="checkbox" id="clickSeal" ${st.clickSeal ? 'checked' : ''}><span>Seal with a single press instead of holding</span></label>
    </section>

    <section>
      <h2>Privacy on screen</h2>
      <label class="check"><input type="checkbox" id="hide" ${st.hide ? 'checked' : ''}><span>Hidden ink: blur everything I wrote until I tap it. You can also switch this with the eye in the top bar.</span></label>
    </section>

    <section>
      <h2>Your sky</h2>
      <p class="quiet">Add your birthday and Hindsight draws your star sign's constellation, lighting one star for every page you seal. It stays on this device.</p>
      <label class="field-label" for="birthday">Birthday</label>
      <input type="date" id="birthday" class="field time" value="${esc(st.birthday || '')}" max="${new Date().toISOString().slice(0, 10)}">
      <p class="quiet" id="signLine">${signFor(st.birthday) ? `Your sign is ${esc(signFor(st.birthday).name)}.` : ''}</p>
    </section>

    <section id="reminders">
      <h2>Reminders</h2>
      <p class="quiet">Hindsight has no server, so it can't send push notifications. For now it can remind you when you open it, or through your calendar if you choose.</p>
      <label class="check"><input type="checkbox" id="remind" ${st.remind && perm === 'granted' ? 'checked' : ''} ${perm === 'unsupported' || perm === 'denied' ? 'disabled' : ''}><span>Notify me when I open Hindsight and a second look is ready, and remind me to write at</span></label>
      <input type="time" id="remindTime" class="field time" value="${esc(st.remindTime)}">
      ${perm === 'denied' ? '<p class="quiet">Notifications are blocked for this site in your browser settings.</p>' : ''}
      <details class="other-ways"><summary>Other ways: calendar file</summary>
        <p class="quiet">Adds your next 90 days of second looks to your calendar app. Open the file, then delete the events to stop. Importing again updates the same events.</p>
        <div class="actions"><button class="btn ghost" id="ics" type="button">Download calendar file</button></div>
      </details>
    </section>

    <section>
      <h2>Lock</h2>
      ${
        S.encrypted
          ? `<p>Your pages are encrypted on this device with your passphrase.</p>
             <div class="actions"><button class="btn ghost" id="lockNow" type="button">Lock now</button><button class="btn ghost" id="unencrypt" type="button">Turn off encryption</button></div>`
          : `<p class="quiet">Add a passphrase and every page is encrypted before it is stored. You will enter it each time you open Hindsight. <b>There is no recovery.</b> If you forget it, your pages cannot be read, by anyone.</p>
             <form id="encForm" class="enc-form">
               <label class="field-label" for="p1">Passphrase</label><input id="p1" class="field" type="password" autocomplete="new-password" minlength="8">
               <label class="field-label" for="p2">Type it again</label><input id="p2" class="field" type="password" autocomplete="new-password" minlength="8">
               <label class="check"><input type="checkbox" id="understand"><span>I understand a forgotten passphrase can't be recovered</span></label>
               <button class="btn primary" type="submit">Turn on encryption</button>
             </form>`
      }
    </section>

    <section>
      <h2>Your data</h2>
      <p class="quiet">Your pages live in this browser. Refreshing, even a hard refresh, never erases them. They're only lost if you clear this site's data, use a private window, or the browser clears storage on a site you haven't opened in a long while (Safari can do this), so export a backup now and then. On a phone, adding Hindsight to your Home Screen protects it best.</p>
      <p class="quiet">Exports are readable files. If you've turned on encryption, exports are not encrypted, so store them somewhere safe.</p>
      <div class="actions">
        <button class="btn ghost" id="exJson" type="button">Export backup (JSON)</button>
        <button class="btn ghost" id="exMd" type="button">Export as Markdown</button>
        <button class="btn ghost" id="imp" type="button">Import backup</button>
        <input type="file" id="impFile" accept="application/json,.json" hidden>
      </div>
      <div class="actions"><button class="btn danger" id="wipe" type="button">Erase everything</button></div>
    </section>

    <section>
      <h2>About</h2>
      <p class="quiet">Hindsight keeps everything on this device. It makes no network requests with your writing, and it uses no analytics. It is a reflection tool and not a substitute for therapy or medical care. In the US you can call or text 988 if you're in crisis.</p>
      <p class="quiet"><a class="link" href="#/welcome">About Hindsight</a></p>
    </section>
  </div>`);

  v.addEventListener('change', async (ev) => {
    const t = ev.target;
    if (t.name === 'theme') {
      setSetting('theme', t.value);
      window.dispatchEvent(new Event('hs:theme'));
    }
    if (t.id === 'hide') {
      setSetting('hide', t.checked);
      document.documentElement.classList.toggle('hide', t.checked);
      window.dispatchEvent(new Event('hs:changed'));
    }
    if (t.id === 'birthday') {
      setSetting('birthday', t.value || '');
      window.dispatchEvent(new Event('hs:birthday'));
      const sg = signFor(t.value);
      $('#signLine', v).textContent = sg ? `Your sign is ${sg.name}.` : '';
    }
    if (t.id === 'sound') setSetting('sound', t.checked);
    if (t.id === 'clickSeal') setSetting('clickSeal', t.checked);
    if (t.id === 'remindTime') setSetting('remindTime', t.value || '21:00');
    if (t.id === 'remind') {
      if (t.checked) {
        const p = await Notification.requestPermission();
        if (p !== 'granted') {
          t.checked = false;
          toast('Notifications were not allowed.');
          return;
        }
      }
      setSetting('remind', t.checked);
    }
    if (t.id === 'impFile' && t.files[0]) {
      try {
        const f = t.files[0];
        if (f.size > 50 * 1024 * 1024) throw new Error('That file is too large.');
        const res = await importData(JSON.parse(await f.text()));
        toast(`Imported ${plural(res.added, 'page')}${res.skipped ? `, skipped ${res.skipped}` : ''}.`);
      } catch (e) {
        toast(e.message && e.message.startsWith('That') ? e.message : "Couldn't read that file.");
      }
      t.value = '';
    }
  });

  v.addEventListener('click', async (ev) => {
    const id = ev.target.id;
    if (id === 'ics') download('hindsight-second-looks.ics', icsFile(), 'text/calendar');
    if (id === 'exJson') download(`hindsight-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(exportJSON(), null, 2), 'application/json');
    if (id === 'exMd') download('hindsight.md', exportMarkdown(), 'text/markdown');
    if (id === 'imp') $('#impFile', v).click();
    if (id === 'lockNow') {
      lock();
      rerender();
    }
    if (id === 'unencrypt') {
      const ok = await ask({ title: 'Turn off encryption?', text: 'Your pages will be stored without a passphrase on this device.', confirm: 'Turn off' });
      if (ok) {
        await disableEncryption();
        toast('Encryption is off.');
        settingsView(rerender);
      }
    }
    if (id === 'wipe') {
      const ok = await ask({ title: 'Erase everything?', text: 'Every page, second look and setting on this device will be deleted. Type erase to confirm.', confirm: 'Erase everything', danger: true, input: { label: 'Type erase', placeholder: 'erase', match: 'erase' } });
      if (ok) {
        await wipeAll();
        toast('Everything was erased.');
        go('#/welcome');
        rerender();
      }
    }
  });

  const enc = $('#encForm', v);
  if (enc)
    enc.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const a = $('#p1', v).value;
      const b = $('#p2', v).value;
      if (a.length < 8) return toast('Use at least 8 characters.');
      if (a !== b) return toast("The two passphrases don't match.");
      if (!$('#understand', v).checked) return toast('Please confirm you understand there is no recovery.');
      await enableEncryption(a);
      toast('Encryption is on.');
      settingsView(rerender);
    });
}

/* ---------- Lock screen ---------- */

export function lockView(onUnlocked) {
  const v = setView(`
  <div class="page lockscreen">
    <svg class="wax-big" viewBox="0 0 120 120" aria-hidden="true">${waxMarkup(11)}</svg>
    <h1 class="display small">Your pages are locked.</h1>
    <form id="unlockForm" class="enc-form">
      <label class="field-label" for="pp">Passphrase</label>
      <input id="pp" class="field" type="password" autocomplete="current-password" autofocus>
      <p class="form-error" id="err" role="alert" hidden></p>
      <button class="btn primary" type="submit">Unlock</button>
    </form>
    <details class="forgot"><summary class="link">Forgot your passphrase?</summary>
      <p class="quiet">There is no way to recover it, because your pages never leave this device. If you have an exported backup, you can erase this device's data and import the backup.</p>
      <button class="btn danger small" id="wipeLock" type="button">Erase everything and start over</button>
    </details>
  </div>`);
  $('#unlockForm', v).addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const err = $('#err', v);
    err.hidden = true;
    const btn = $('button[type=submit]', v);
    btn.disabled = true;
    try {
      await unlock($('#pp', v).value);
      onUnlocked();
    } catch (e) {
      err.textContent = e.message;
      err.hidden = false;
      btn.disabled = false;
      $('#pp', v).select();
    }
  });
  $('#wipeLock', v).addEventListener('click', async () => {
    const ok = await ask({ title: 'Erase everything?', text: 'This deletes every encrypted page on this device. Type erase to confirm.', confirm: 'Erase everything', danger: true, input: { label: 'Type erase', match: 'erase' } });
    if (ok) {
      await wipeAll();
      onUnlocked();
    }
  });
}

export function notFound() {
  setView(emptyPage('Page not found', "That address doesn't lead anywhere in Hindsight.", ['Go home', '#/home']));
}
