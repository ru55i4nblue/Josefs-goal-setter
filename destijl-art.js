'use strict';
/* ============================================================
   The De Stijl theme's paintings: a rectangle cut into planes by black lines,
   one plane for each step, and a step that is done has its colour. A part that
   is behind hangs on the diagonal, as Van Doesburg's did.
   Geometry only: it knows numbers, never anything the owner wrote. The same
   part always gets the same painting.
   ============================================================ */
const DeStijlArt = (() => {
  const INK = '#131313', WHITE = '#f7f6f2', GREY = '#d5d6d3', RED = '#d8291c', BLUE = '#1d3f94', YELLOW = '#f3c81b';
  const PAINT = [YELLOW, RED, BLUE], MOST = 12;
  const n1 = (n) => +n.toFixed(1);

  // cut the largest plane, along its longer side, never in the middle
  function cut(w, h, count, next) {
    const planes = [[0, 0, w, h]];
    while (planes.length < count) {
      let at = 0;
      planes.forEach((p, i) => { if (p[2] * p[3] > planes[at][2] * planes[at][3]) at = i; });
      const [x, y, pw, ph] = planes.splice(at, 1)[0], part = [.34, .4, .6, .66][Math.floor(next() * 4)];
      if (pw * (.8 + next() * .4) > ph) planes.push([x, y, pw * part, ph], [x + pw * part, y, pw * (1 - part), ph]);
      else planes.push([x, y, pw, ph * part], [x, y + ph * part, pw, ph * (1 - part)]);
    }
    return planes;
  }
  // more steps than planes: the planes stand for shares of them
  const plan = (steps, done) => {
    const planes = Math.min(MOST, Math.max(1, steps));
    return { planes, filled: steps > MOST ? Math.floor(done / steps * MOST) : steps ? done : 0 };
  };
  // the colour of a step's plane, the same in the painting and beside the step's name
  const colour = (seed, i) => PAINT[(ThemeKit.hash(seed + 'plane') + i) % 3];

  function painting(seed, steps, done, tilt, w, h, line) {
    const next = ThemeKit.rng(ThemeKit.hash(seed + 'stijl'));
    next();
    const { planes, filled } = plan(steps, done), side = tilt ? (w + h) * .71 : 0, pw = side || w, ph = side || h;
    const all = cut(pw, ph, planes + (tilt ? 5 : planes < 3 ? 3 : 2), next);
    // the steps get the largest planes, or on the diagonal the middle ones: its corners hang outside the frame
    const rank = all.map((p, i) => [tilt ? Math.hypot(p[0] + p[2] / 2 - pw / 2, p[1] + p[3] / 2 - ph / 2) : -p[2] * p[3], i]).sort((a, b) => a[0] - b[0]);
    const mine = rank.slice(0, planes).map(([, i]) => i).sort((a, b) => all[a][1] - all[b][1] || all[a][0] - all[b][0]);
    let quiet = 0;
    const out = all.map(([x, y, rw, rh], i) => {
      const step = mine.indexOf(i), l = x > .5 ? line / 2 : 0, t = y > .5 ? line / 2 : 0;
      const r = x + rw < pw - .5 ? line / 2 : 0, b = y + rh < ph - .5 ? line / 2 : 0;
      const fill = step >= 0 ? (step < filled ? colour(seed, step) : WHITE) : tilt && quiet++ % 3 === 2 ? INK : GREY;
      return `<path fill="${fill}" d="M${n1(x + l)} ${n1(y + t)}H${n1(x + rw - r)}V${n1(y + rh - b)}H${n1(x + l)}Z"/>`;
    }).join('');
    const hung = tilt ? `<g transform="translate(${n1(w / 2)} ${n1(h / 2)}) rotate(45) translate(${n1(-pw / 2)} ${n1(-ph / 2)})">${out}</g>` : out;
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' preserveAspectRatio='none'><path fill='${INK}' d='M0 0H${w}V${h}H0Z'/>${hung}</svg>`.replace(/"/g, "'"))}")`;
  }

  return { painting, colour, INK, WHITE, GREY, RED, BLUE, YELLOW };
})();
if (typeof module !== 'undefined') module.exports = DeStijlArt;
