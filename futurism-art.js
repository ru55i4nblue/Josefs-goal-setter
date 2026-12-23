'use strict';
/* ============================================================
   The Futurism theme's pictures: spikes for heat, curves for ease, all thrown
   from one point at a card's right edge. Geometry only: it knows a status and
   a number, never anything the owner wrote. The same every time.
   ============================================================ */
const FuturismArt = (() => {
  const INK = '#0f1128', RED = '#ea5226', ORANGE = '#ee8a1c', SAND = '#f0c05a', TEAL = '#3fb08e', CREAM = '#f5e6c6';
  /* how hot each status is, and what it is drawn in */
  const STATUS = {
    black: [1, [RED, ORANGE, SAND, CREAM]],
    orange: [.78, ['#c93a12', CREAM, SAND, INK]],
    red: [.66, [INK, SAND, CREAM, ORANGE]],
    yellow: [.42, [ORANGE, CREAM, RED]],
    blue: [.26, [INK, CREAM, SAND]],
    green: [.12, [INK, CREAM]],
    none: [0, ['#8f8a80']],
    done: [.05, [RED, ORANGE, TEAL]]
  };
  const heat = (key) => (STATUS[key] || STATUS.none)[0];
  const n1 = (n) => n.toFixed(1);

  // a ring of spikes round a point: how many, how long, how fat
  function spikes(at, next, count, short, long, colour, from = 1.7, to = 4.6, fat = 1) {
    const step = (to - from) / count;
    let d = '';
    for (let i = 0; i < count; i++) {
      const a = from + (i + .5) * step + (next() - .5) * step * .5, tip = short + (long - short) * Math.pow(next(), .7);
      const half = step * fat * (.55 + next() * .5), foot = short * .42;
      d += 'M' + [[a - half, foot], [a, tip], [a + half, foot]].map(([t, r]) => n1(at[0] + Math.cos(t) * r) + ' ' + n1(at[1] + Math.sin(t) * r)).join('L') + 'Z';
    }
    return `<path fill="${colour}" d="${d}"/>`;
  }

  function force(key, w, h, next) {
    const [hot, c] = STATUS[key] || STATUS.none, at = [w * 1.02, h * .56], far = Math.min(w * .86, h * 1.35);
    let out = '';
    if (key === 'none') return `<path d="M${n1(w * .3)} ${n1(h * 1.05)}A${n1(w * .9)} ${n1(w * .9)} 0 0 1 ${n1(w * 1.05)} ${n1(h * .25)}" fill="none" stroke="${c[0]}" stroke-width="3"/>`;
    if (key === 'done') {
      for (let i = 0; i < 6; i++) out += `<path d="M${n1(w * (.15 + i * .06))} ${n1(h * (.16 + i * .1))}H${w}" stroke="${c[i % 3]}" stroke-width="${7 - i}"/>`;
      return out;
    }
    if (key === 'green') {
      for (let i = 0; i < 4; i++) out += `<path d="M${n1(w * (.32 + i * .09))} ${n1(h * (.6 + i * .08))}H${w}" stroke="${c[i % 2]}" stroke-width="${n1(3.8 - i * .6)}"/>`;
      return out + `<circle cx="${n1(w * .74)}" cy="${n1(h * .36)}" r="${n1(Math.min(w, h) * .14)}" fill="${c[1]}"/>`;
    }
    if (hot > .5) {
      out = spikes(at, next, Math.round(6 + hot * 7), far * .62, far, c[0], 1.65, 4.65, 1.05) +
        spikes(at, next, Math.round(6 + hot * 5), far * .46, far * .78, c[1], 1.7, 4.6, .95) +
        spikes(at, next, Math.round(6 + hot * 4), far * .32, far * .56, c[2], 1.7, 4.6, .95) +
        spikes(at, next, 9, far * .18, far * .32, c[3], 1.6, 4.7, 1);
      for (let i = 0; i < 3; i++) out += `<circle cx="${n1(at[0])}" cy="${n1(at[1])}" r="${n1(far * (.88 - i * .2))}" fill="none" stroke="${c[(i + 1) % 4]}" stroke-width="${n1(2.2 - i * .3)}" opacity=".85"/>`;
      return out;
    }
    // ease: the same curve, a moment later, and a moment later
    const count = key === 'yellow' ? 6 : 8;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1), x = w * (.1 + t * .55), wide = h * .056 * (1 - t * .55);
      out += `<path d="M${n1(x)} ${h + 10}C${n1(x + w * .05)} ${n1(h * .55)} ${n1(x + w * .3)} ${n1(h * .2)} ${n1(w * 1.1)} ${n1(h * (.02 + t * .3))}" fill="none" stroke="${c[i % c.length]}" stroke-width="${n1(wide)}"/>`;
    }
    return out;
  }

  // as a picture's address, so that a redraw has one box to place and not a dozen shapes
  const address = (box, shapes, how) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${box}' preserveAspectRatio='${how}'>${shapes.replace(/"/g, "'")}</svg>`)}")`;
  const kept = new Map();
  function burst(seed, key, w = 130, h = 130) {
    const id = [seed, key, w, h].join('|');
    if (kept.has(id)) return kept.get(id);
    const next = ThemeKit.rng(ThemeKit.hash(seed + 'zang'));
    next();
    const picture = address(`0 0 ${w} ${h}`, force(key, w, h, next), 'xMaxYMid slice');
    if (kept.size > 400) kept.clear();
    kept.set(id, picture);
    return picture;
  }

  // the explosion behind the warning sign, with a hole left for the words
  let boomed = '';
  function boom() {
    if (boomed) return boomed;
    const next = ThemeKit.rng(77), at = [150, 90], all = [0, 6.283, 1.05];
    return (boomed = address('0 0 300 180',
      spikes(at, next, 26, 112, 215, RED, ...all) + spikes(at, next, 24, 104, 172, ORANGE, ...all) + spikes(at, next, 20, 98, 142, SAND, 0, 6.283, 1.1) +
      `<ellipse cx="150" cy="90" rx="122" ry="72" fill="${INK}"/>`, 'none'));
  }

  return { STATUS, heat, burst, boom };
})();
if (typeof module !== 'undefined') module.exports = FuturismArt;
