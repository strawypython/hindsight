/* Star signs and their constellations, drawn as stylised line figures (not an astronomical chart).
   The birthday lives only in localStorage settings. Each sealed page lights one star;
   the figure is complete once every star is lit. Used by views.js on Home, Year and Settings. */

/* Stars sit on a 100 x 70 grid. Lines are pairs of star indexes. */
export const SIGNS = [
  { name: 'Capricorn', from: [12, 22], stars: [[10, 22], [34, 12], [58, 18], [84, 28], [70, 48], [50, 58], [26, 46]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0]] },
  { name: 'Aquarius', from: [1, 20], stars: [[8, 30], [24, 20], [40, 28], [56, 20], [72, 28], [88, 20], [34, 46], [48, 54], [30, 58]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [2, 6], [6, 7], [6, 8]] },
  { name: 'Pisces', from: [2, 19], stars: [[10, 16], [24, 10], [30, 22], [16, 26], [44, 38], [60, 50], [74, 40], [88, 28], [82, 16]], lines: [[0, 1], [1, 2], [2, 3], [3, 0], [2, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 6]] },
  { name: 'Aries', from: [3, 21], stars: [[10, 52], [32, 40], [54, 30], [70, 26], [80, 36]], lines: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  { name: 'Taurus', from: [4, 20], stars: [[34, 44], [24, 34], [40, 32], [22, 52], [50, 38], [80, 16], [86, 36], [62, 54]], lines: [[1, 0], [2, 0], [3, 0], [0, 4], [4, 5], [4, 6], [4, 7]] },
  { name: 'Gemini', from: [5, 21], stars: [[30, 12], [46, 14], [28, 28], [26, 44], [22, 58], [46, 30], [48, 44], [56, 58], [38, 34]], lines: [[0, 2], [2, 3], [3, 4], [1, 5], [5, 6], [6, 7], [2, 8], [8, 5]] },
  { name: 'Cancer', from: [6, 21], stars: [[50, 34], [30, 16], [72, 14], [28, 54], [66, 58]], lines: [[0, 1], [0, 2], [0, 3], [0, 4]] },
  { name: 'Leo', from: [7, 23], stars: [[22, 54], [22, 42], [18, 28], [28, 16], [42, 12], [48, 24], [66, 28], [66, 44], [88, 34]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 8], [8, 7], [7, 5]] },
  { name: 'Virgo', from: [8, 23], stars: [[44, 62], [50, 46], [40, 34], [24, 24], [60, 34], [74, 26], [30, 44]], lines: [[0, 1], [1, 2], [2, 3], [1, 4], [4, 5], [2, 6]] },
  { name: 'Libra', from: [9, 23], stars: [[20, 30], [50, 14], [80, 30], [66, 52], [34, 52], [50, 34]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [0, 5], [5, 2]] },
  { name: 'Scorpio', from: [10, 23], stars: [[12, 14], [20, 22], [24, 32], [34, 38], [42, 46], [52, 54], [64, 60], [76, 58], [84, 48], [84, 36]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9]] },
  { name: 'Sagittarius', from: [11, 22], stars: [[30, 52], [30, 36], [44, 28], [58, 32], [62, 48], [46, 56], [76, 22], [44, 12]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [3, 6], [2, 7]] },
];

/* birthday is "YYYY-MM-DD" (from a date input). Returns the sign or null. */
export function signFor(birthday) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday || '');
  if (!m) return null;
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  // find the last sign whose start date is on or before the birthday (wrapping to Capricorn)
  let pick = SIGNS[SIGNS.length - 1];
  for (const s of SIGNS) {
    const [sm, sd] = s.from;
    if (month > sm || (month === sm && day >= sd)) pick = s;
  }
  // Jan 1 to Jan 19 is Capricorn, which the loop above would skip because Capricorn "starts" Dec 22
  if (month === 1 && day < 20) pick = SIGNS[0];
  // Dec 22 to Dec 31 is also Capricorn
  if (month === 12 && day >= 22) pick = SIGNS[0];
  return pick;
}

/* The figure as SVG. `lit` is how many stars are glowing. */
export function constellationSvg(sign, lit, { size = 240, label = true } = {}) {
  const n = sign.stars.length;
  const on = (i) => i < lit;
  const lines = sign.lines
    .map(([a, b]) => {
      const [x1, y1] = sign.stars[a];
      const [x2, y2] = sign.stars[b];
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="c-line ${on(a) && on(b) ? 'on' : ''}"/>`;
    })
    .join('');
  const stars = sign.stars
    .map(([x, y], i) => `<g class="c-star ${on(i) ? 'on' : ''}" style="--i:${i}"><circle cx="${x}" cy="${y}" r="${on(i) ? 2.6 : 1.7}"/>${on(i) ? `<circle class="halo" cx="${x}" cy="${y}" r="5.5"/>` : ''}</g>`)
    .join('');
  const text = label ? `${sign.name}: ${Math.min(lit, n)} of ${n} stars lit` : sign.name;
  return `<svg class="constellation" viewBox="-6 -4 112 78" width="${size}" role="img" aria-label="${text}">${lines}${stars}</svg>`;
}
