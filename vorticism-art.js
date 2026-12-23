'use strict';
/* ============================================================
   The Vorticism theme's pictures: striped shards, and the vortex whose arms
   run on across the page. Geometry only: it knows a status and a number, never
   anything the owner wrote. Everything comes out the same every time.
   ============================================================ */
const VorticismArt = (() => {
  const INK = '#111111', PAPER = '#f1ead8', PINK = '#e76b88';
  /* The more trouble a task is in, the more pieces it cracks into:
     cuts, then the pairs of colours the pieces are striped in. */
  const STATUS = {
    done: [0, [[INK, INK]]],
    green: [0, [[PAPER, '#1f5c4d'], [INK, '#8fc0a6']]],
    none: [1, [[PAPER, '#a9a69b'], [INK, '#a9a69b']]],
    blue: [1, [[PAPER, '#274b8e'], [INK, '#8fb0dc'], [PAPER, INK]]],
    yellow: [3, [[INK, '#f0c23b'], [PAPER, INK], [PAPER, '#f0c23b']]],
    orange: [5, [[INK, PAPER], [PAPER, '#ef8a24'], [INK, '#ef8a24'], ['#274b8e', PAPER]]],
    red: [7, [[PAPER, INK], [INK, '#e2503a'], [PAPER, '#e2503a'], [PINK, INK]]],
    black: [11, [[INK, PAPER], [PAPER, INK], [PINK, INK], [INK, '#e2503a']]]
  };

  // the side of a flat shape where a*x + b*y + c is not negative
  function half(shape, a, b, c) {
    const out = [];
    shape.forEach((p, i) => {
      const q = shape[(i + 1) % shape.length], d = a * p[0] + b * p[1] + c, e = a * q[0] + b * q[1] + c;
      if (d >= 0) out.push(p);
      if (d * e < 0) { const t = d / (d - e); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    });
    return out;
  }
  const path = (s) => (s.length < 3 ? '' : 'M' + s.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z');
  const area = (s) => Math.abs(s.reduce((sum, p, i) => { const q = s[(i + 1) % s.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
  const middle = (s) => [0, 1].map((k) => s.reduce((sum, p) => sum + p[k], 0) / s.length);

  // stripes that narrow towards a point somewhere outside the piece
  function fan(shape, next, count) {
    const c = middle(shape), turn = next() * 6.283, far = 70 + next() * 170;
    const o = [c[0] + Math.cos(turn) * far, c[1] + Math.sin(turn) * far], base = Math.atan2(c[1] - o[1], c[0] - o[0]);
    const angles = shape.map((p) => {
      let a = Math.atan2(p[1] - o[1], p[0] - o[0]) - base;
      while (a > Math.PI) a -= 2 * Math.PI;
      while (a < -Math.PI) a += 2 * Math.PI;
      return a;
    });
    const lo = Math.max(-1.4, Math.min(...angles)), hi = Math.min(1.4, Math.max(...angles)), step = (hi - lo) / count;
    let out = '';
    for (let i = 0; i < count; i++) {
      const u = base + lo + i * step, v = u + step * .5;
      let s = half(shape, -Math.sin(u), Math.cos(u), Math.sin(u) * o[0] - Math.cos(u) * o[1]);
      if (s.length) s = half(s, Math.sin(v), -Math.cos(v), -Math.sin(v) * o[0] + Math.cos(v) * o[1]);
      out += path(s);
    }
    return out;
  }

  /* The shards at a card's edge. They lean, as everything here does: narrow at
     the top, where the name is, and wide at the foot. */
  const kept = new Map();
  function shards(seed, key, w = 150, h = 140) {
    const id = [seed, key, w, h].join('|');
    if (kept.has(id)) return kept.get(id);
    const [cuts, pairs] = STATUS[key] || STATUS.none;
    const next = ThemeKit.rng(ThemeKit.hash(seed + 'vortex'));
    next();
    const y = h * (.34 + next() * .32), x = w * (.3 + next() * .14);
    let list = key === 'done' ? [[[w * .72, 0], [w, 0], [w, h], [w * .5, h]]]
      : [[[w * (.42 + next() * .16), 0], [w, 0], [w, y + 12], [x, y]], [[x, y], [w, y + 12], [w, h], [w * (.02 + next() * .12), h]]];
    for (let i = 0; i < cuts; i++) {
      list.sort((a, b) => area(b) - area(a));
      const piece = list.splice(next() < .25 && list[1] ? 1 : 0, 1)[0], c = middle(piece);
      const turn = [.35, .8, 1.2, 1.9, 2.35, 2.8][Math.floor(next() * 6)] + next() * .25;
      const a = Math.cos(turn), b = Math.sin(turn), d = -(a * (c[0] + next() * 14 - 7) + b * (c[1] + next() * 14 - 7));
      list.push(half(piece, a, b, d), half(piece, -a, -b, -d));
    }
    let k = Math.floor(next() * 9);
    const pieces = list.filter((s) => s.length > 2 && area(s) > 25).map((s) => {
      const [under, over] = pairs[k++ % pairs.length], c = middle(s), size = area(s);
      const away = [(c[0] - w * .6) / w, (c[1] - h / 2) / h].map((n) => Math.round(n * 112)).join();
      return `<g data-away="${away}"><path fill="${under}" d="${path(s)}"/>` +
        (under === over || next() < .13 ? '' : `<path fill="${over}" d="${fan(s, next, size > 2600 ? 7 : size > 900 ? 5 : 4)}"/>`) + '</g>';
    }).join('');
    const svg = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${pieces}</svg>`;
    if (kept.size > 400) kept.clear();
    kept.set(id, svg);
    return svg;
  }

  /* ---- the vortex, and the rays its outer arms become ---- */
  const ARMS = (() => {
    const next = ThemeKit.rng(41), out = [];
    let a = 0;
    for (let i = 0; i < 6; i++) next();
    while (a < 352) { const wide = 3.5 + next() * 8, gap = 8 + next() * 12; out.push([a, a + wide]); a += wide + gap; }
    return out.map((arm) => arm.map((n) => n * 360 / a));
  })();
  let drawn = '';
  function vortex() {
    if (drawn) return drawn;
    const rings = [9, 22, 40, 64, 96, 140, 196, 640], under = [PAPER, '#e2503a', PAPER, '#f0c23b', PAPER, PINK, PINK];
    const twist = rings.map((r, i) => (i > 5 ? 0 : -7.2 * Math.pow(6 - i, 1.55)));
    const at = (i, a) => [Math.cos((a + twist[i]) * Math.PI / 180) * rings[i], Math.sin((a + twist[i]) * Math.PI / 180) * rings[i]];
    const cell = (i, a, b) => path([at(i - 1, a), at(i, a), at(i, b), at(i - 1, b)]);
    let arms = '', out = '';
    for (let i = rings.length - 1; i > 0; i--) {
      let gaps = '';
      ARMS.forEach(([a, b], n) => {
        arms += cell(i, a, b);
        gaps += cell(i, b, n + 1 < ARMS.length ? ARMS[n + 1][0] : 360);
      });
      out += `<path fill="${under[i - 1]}" stroke="${under[i - 1]}" d="${gaps}"/>`;
    }
    return (drawn = `<svg viewBox="-640 -640 1280 1280" width="1280" height="1280">${out}<path fill="${INK}" stroke="${INK}" d="${arms}"/><path fill="${INK}" d="M-10 -3L3 -10L11 2L-2 10Z"/></svg>`);
  }
  // the same arms as rays from a point, for the ground of a page
  function rays(x, y) {
    const e = .07;                             // a hair of softness, or far edges look like stairs
    const stops = ARMS.map(([a, b]) => `transparent ${(a - (a ? e : 0)).toFixed(2)}deg, var(--vo-ray) ${(a + e).toFixed(2)}deg ${(b - e).toFixed(2)}deg, transparent ${(b + e).toFixed(2)}deg`);
    return `conic-gradient(from 90deg at ${x}px ${y}px, ${stops.join(', ')}, transparent 360deg)`;
  }

  return { STATUS, shards, vortex, rays };
})();
if (typeof module !== 'undefined') module.exports = VorticismArt;
