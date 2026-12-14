/* The living star field behind everything. Twinkles, drifts with the pointer, and sends an
   occasional shooting star. Fully static when the user prefers reduced motion. */

import { SIGNS, signFor } from './zodiac.js';
import { settings } from './store.js';

/* Two faint, fixed constellations sit in the background: yours if a birthday is set, plus one more.
   They are drawn once per frame with no motion of their own. */
function pickFigures() {
  const byName = (n) => SIGNS.find((x) => x.name === n);
  const first = signFor(settings().birthday) || byName('Sagittarius');
  const second = first.name === 'Gemini' ? byName('Scorpio') : byName('Gemini');
  return [
    { sign: first, fx: 0.8, fy: 0.2, w: 0.2 },
    { sign: second, fx: 0.12, fy: 0.76, w: 0.17 },
  ];
}

export function startSky() {
  const canvas = document.createElement('canvas');
  canvas.id = 'stars';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const ctx = canvas.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  let W = 0;
  let H = 0;
  let stars = [];
  let shoot = null;
  let nextShoot = performance.now() + 5000 + Math.random() * 6000;
  let raf = 0;
  let lastFrame = 0;

  const css = () => getComputedStyle(document.documentElement);

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(260, (W * H) / 6500));
    stars = Array.from({ length: n }, () => {
      const depth = Math.random();
      return {
        x: Math.random() * W,
        y: Math.random() * H,
        r: 0.35 + Math.pow(Math.random(), 2.4) * 1.9,
        phase: Math.random() * Math.PI * 2,
        speed: 0.5 + Math.random() * 1.6,
        depth,
        warm: Math.random() < 0.16,
      };
    });
    draw(performance.now());
  }

  let figs = pickFigures();
  window.addEventListener('hs:changed', () => (figs = pickFigures()));
  window.addEventListener('hs:birthday', () => (figs = pickFigures()));

  function drawFigures(col, density) {
    if (W < 760) return; // on a phone the figures would sit behind text
    for (const f of figs) {
      const sc = (Math.min(W, 1400) * f.w) / 100;
      const ox = f.fx * W - 50 * sc;
      const oy = f.fy * H - 35 * sc;
      ctx.strokeStyle = col;
      ctx.lineWidth = 0.7;
      ctx.globalAlpha = 0.17 * density;
      ctx.beginPath();
      for (const [a, b] of f.sign.lines) {
        ctx.moveTo(ox + f.sign.stars[a][0] * sc, oy + f.sign.stars[a][1] * sc);
        ctx.lineTo(ox + f.sign.stars[b][0] * sc, oy + f.sign.stars[b][1] * sc);
      }
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.6 * density;
      for (const [x, y] of f.sign.stars) {
        ctx.beginPath();
        ctx.arc(ox + x * sc, oy + y * sc, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function draw(ts) {
    const cs = css();
    const density = parseFloat(cs.getPropertyValue('--stars')) || 0;
    const col = cs.getPropertyValue('--star').trim() || '#eceafb';
    ctx.clearRect(0, 0, W, H);
    if (density <= 0) return;
    const t = ts / 1000;
    const still = reduce.matches;
    for (const s of stars) {
      const tw = still ? 0.8 : 0.5 + 0.5 * Math.sin(t * s.speed + s.phase);
      const a = density * (0.25 + 0.75 * tw) * (0.4 + 0.6 * s.depth);
      const x = s.x;
      const y = s.y;
      ctx.globalAlpha = Math.min(1, a);
      ctx.fillStyle = s.warm ? '#f4dda8' : col;
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (s.r > 1.5) {
        // brighter stars get a soft four-point glint
        ctx.globalAlpha = Math.min(1, a * 0.55);
        ctx.strokeStyle = s.warm ? '#f4dda8' : col;
        ctx.lineWidth = 0.6;
        const l = s.r * 4 * (0.6 + 0.4 * tw);
        ctx.beginPath();
        ctx.moveTo(x - l, y);
        ctx.lineTo(x + l, y);
        ctx.moveTo(x, y - l);
        ctx.lineTo(x, y + l);
        ctx.stroke();
      }
    }
    drawFigures(col, density);
    if (shoot) {
      const k = (ts - shoot.t0) / shoot.dur;
      if (k >= 1) shoot = null;
      else {
        const hx = shoot.x + shoot.dx * k;
        const hy = shoot.y + shoot.dy * k;
        const tail = 130;
        const len = Math.hypot(shoot.dx, shoot.dy);
        const g = ctx.createLinearGradient(hx, hy, hx - (shoot.dx / len) * tail, hy - (shoot.dy / len) * tail);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = density * (1 - k * k);
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx - (shoot.dx / len) * tail, hy - (shoot.dy / len) * tail);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (ts - lastFrame < 33) return; // about 30fps is plenty for twinkling
    lastFrame = ts;
    if (!shoot && ts > nextShoot) {
      const fromLeft = Math.random() < 0.5;
      shoot = {
        x: fromLeft ? Math.random() * W * 0.5 : W * 0.5 + Math.random() * W * 0.5,
        y: Math.random() * H * 0.4,
        dx: (fromLeft ? 1 : -1) * (260 + Math.random() * 220),
        dy: 120 + Math.random() * 120,
        t0: ts,
        dur: 900 + Math.random() * 500,
      };
      nextShoot = ts + 9000 + Math.random() * 12000;
    }
    draw(ts);
  }

  function start() {
    cancelAnimationFrame(raf);
    if (reduce.matches) draw(performance.now());
    else raf = requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  window.addEventListener('hs:sky', () => draw(performance.now()));
  document.addEventListener('visibilitychange', () => (document.hidden ? cancelAnimationFrame(raf) : start()));
  if (reduce.addEventListener) reduce.addEventListener('change', start);

  resize();
  start();
}
