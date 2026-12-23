'use strict';
/* ============================================================
   The Op art theme's pictures: eight things done to the same black squares.
   Behind is a whirl, Start now a bulge, No time to spare a page closing on
   itself; ease is a slow wave. Geometry only, the same every time: it knows a
   status and a size, never anything the owner wrote.
   ============================================================ */
const OpArt = (() => {
  const INK = '#16161f', WHITE = '#f3f3f0', RED = '#c4304f';
  // the colour behind the squares, and how hard this status pulls at the page's lines
  const STATUS = {
    black: [WHITE, 1], red: [RED, .72], orange: ['#ef8a2c', .86], yellow: ['#f0e45a', .34],
    blue: ['#3d55c8', 0], green: ['#8fc7b4', 0], none: ['#c9c9cf', 0], done: [WHITE, 0]
  };
  const pull = (key) => (STATUS[key] || STATUS.none)[1];
  const n1 = (n) => n.toFixed(1);
  const shape = (points) => 'M' + points.map(([x, y]) => n1(x) + ' ' + n1(y)).join('L') + 'Z';
  const ink = (d, fill = INK) => `<path fill="${fill}" d="${d}"/>`;
  const span = (from, to, step) => { const out = []; for (let x = from; x <= to + .01; x += step) out.push(x); return out; };

  // a checkerboard on the given columns and rows, every corner moved by bend
  function checks(xs, ys, bend) {
    let d = '';
    for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
      if (!((i + j) % 2)) continue;
      const corners = [[xs[i], ys[j]], [xs[i + 1], ys[j]], [xs[i + 1], ys[j + 1]], [xs[i], ys[j + 1]]], edge = [];
      corners.forEach(([x, y], k) => {
        const [x1, y1] = corners[(k + 1) % 4], cuts = bend ? 3 : 1;
        for (let t = 0; t < cuts; t++) edge.push(bend ? bend(x + (x1 - x) * t / cuts, y + (y1 - y) * t / cuts) : [x, y]);
      });
      d += shape(edge);
    }
    return d;
  }

  // w, h: the picture. g: how big its squares are
  const DRAW = {
    black(w, h, g) {
      const cx = w / 2, cy = h / 2, far = Math.hypot(w, h) * .56, count = g > 25 ? 26 : g > 14 ? 20 : 16, step = 6.28318 / count;
      const at = (r, a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
      let d = '', turn = 0, r = far;
      for (let ring = 0; r > far * .07; ring++) {
        const next = r * .8, twist = (ring % 2 ? -1 : 1) * step * 1.25;
        for (let i = 0; i < count; i++) { const a = turn + i * step; d += shape([at(r, a), at(r, a + step / 2), at(next, a + step / 2 + twist), at(next, a + twist)]); }
        turn += twist;
        r = next;
      }
      return ink(d) + `<circle cx="${cx}" cy="${cy}" r="${n1(r * 1.02)}" fill="${RED}"/>`;
    },
    red(w, h, g) {
      const cx = w / 2, cy = h / 2, r = Math.min(w, h) * .52;
      const bulge = (x, y) => {
        const a = x - cx, b = y - cy, far = Math.hypot(a, b) / r;
        if (far >= 1 || !far) return [x, y];
        const by = Math.sin(far * 1.5708) / far * .98;
        return [cx + a * by, cy + b * by];
      };
      return ink(checks(span(cx - g * Math.ceil(cx / g), w + g, g), span(cy - g * Math.ceil(cy / g), h + g, g), bulge));
    },
    orange(w, h, g) {
      const xs = [0];
      for (let x = 0; x < w;) { x += 1.6 + (g * 1.9 - 1.6) * Math.pow(Math.min(1, Math.abs(x - w * .56) / (w * .5)), 1.5); xs.push(Math.min(x, w + 4)); }
      return ink(checks(xs, span(0, h + g, g * 1.25)));
    },
    yellow(w, h, g) {
      const s = g * 1.25;
      let d = '';
      for (let y = s / 2; y < h + s; y += s) for (let x = s / 2; x < w + s; x += s) {
        const r = s * (.49 - .41 * Math.min(1, Math.hypot(x - w * .62, y - h / 2) / (Math.max(w, h) * .6)));
        d += `M${n1(x - r)} ${n1(y)}a${n1(r)} ${n1(r)} 0 1 0 ${n1(2 * r)} 0a${n1(r)} ${n1(r)} 0 1 0 ${n1(-2 * r)} 0`;
      }
      return ink(d);
    },
    blue(w, h, g) {
      const s = g * 1.2;
      let d = '';
      for (let x = -s * 3; x < w + s * 2; x += s) {
        const left = [], right = [];
        for (let y = -4; y <= h + 8; y += 6) { const by = Math.sin(y / h * 6.283 + x * .012) * s * .9; left.push([x + by, y]); right.unshift([x + by + s / 2, y]); }
        d += shape(left.concat(right));
      }
      return ink(d, WHITE);
    },
    green(w, h, g) {
      let d = '';
      for (let x = w + 2, wide = 1.5, i = 0; x > -20; i++) {
        d += `M${n1(x)} 0h${n1(wide)}V${h}h${n1(-wide)}Z`;
        x -= g * 1.5 - Math.min(g * .6, i * 1.1);
        wide = Math.min(g * .55, wide * 1.14);
      }
      return ink(d);
    },
    none(w, h, g) {
      let d = '';
      for (let y = g * .75; y < h + g; y += g * 1.5) for (let x = g * .75; x < w + g; x += g * 1.5) d += `M${n1(x - 1.7)} ${n1(y - 1.7)}h3.4v3.4h-3.4Z`;
      return ink(d);
    },
    done: (w, h) => `<circle cx="${w / 2}" cy="${h / 2}" r="${n1(Math.min(w, h) * .3)}" fill="${INK}"/>`
  };
  const picture = (key, w, h, g) => {
    const known = DRAW[key] ? key : 'none';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><rect width="${w}" height="${h}" fill="${STATUS[known][0]}"/>${DRAW[known](w, h, g)}</svg>`;
  };

  /* ---- the warning sign: rings that slide towards you. A flat ring when all is clear ---- */
  const RINGS = [[92, 0, 0], [78, 3, -2], [64, 8, -5], [50, 14, -9], [36, 20, -12], [22, 25, -14], [9, 29, -15]];
  const target = (how) => '<svg viewBox="-94 -94 188 188">' + RINGS.map(([r, x, y], i) => (how === 'off'
    ? `<circle r="${r}" fill="none" stroke="${INK}" stroke-width="2"/>`
    : `<circle cx="${x}" cy="${y}" r="${r}" fill="${i === 6 && how === 'new' ? RED : i % 2 ? WHITE : INK}"/>`)).join('') + '</svg>';

  /* ---- the page's lines ----
     Straight and thin, 13 px apart, until something pulls. pulls: { x, y, rx, ry, a }.
     Each line is moved away from the middle of a pull and swells near it. */
  const GAP = 13, STEP = 14;
  function lines(g, w, h, pulls) {
    g.beginPath();
    for (let y = -GAP * 8; y < h + GAP * 8; y += GAP) {
      const near = pulls.filter((p) => ((y - p.y) / p.ry) ** 2 < 8);
      if (!near.length) { g.rect(0, y - GAP * .075, w, GAP * .15); continue; }
      const under = [];
      for (let x = -10; x <= w + 20; x += STEP) {
        let by = 0, all = 0, swell = 1;
        near.forEach((p) => {
          const across = (x - p.x) / p.rx, down = (y - p.y) / p.ry, far = across * across + down * down;
          if (far > 8) return;
          const force = Math.exp(-far) * p.a;
          by += down * force * p.ry * .62;
          swell += (1 - 2 * down * down) * force * .62;
          all += force;
        });
        const half = GAP * Math.max(.35, swell) * (.15 + Math.min(.4, all * .75)) / 2;
        if (x < 0) g.moveTo(x, y + by - half); else g.lineTo(x, y + by - half);
        under.push(x, y + by + half);
      }
      for (let i = under.length - 2; i >= 0; i -= 2) g.lineTo(under[i], under[i + 1]);
      g.closePath();
    }
    g.fill();
  }

  return { pull, picture, target, lines, GAP };
})();
if (typeof module !== 'undefined') module.exports = OpArt;
