'use strict';
/* ============================================================
   The Dune theme: halls cut from sandstone, lit by one low sun.
   Two small tiles of stone are made once and laid over every surface; the blade
   of sun is a pair of gradients fixed to the window. Only the two carved walls,
   behind Master caution and at the foot of Done, are drawn to size.
   Nothing here runs unless the theme is on, and it takes all of it away again.
   ============================================================ */
const DuneTheme = (() => {
  const { rng, watcher } = ThemeKit;
  let on = false, frame = 0;

  /* ---- the light: low, from the upper left ---- */
  const LIGHT = (() => { const v = [-0.70, -0.57, 0.43], n = Math.hypot(...v); return v.map((x) => x / n); })();
  const FLAT = LIGHT[2], RUN = Math.hypot(LIGHT[0], LIGHT[1]), SX = LIGHT[0] / RUN, SY = LIGHT[1] / RUN, RISE = LIGHT[2] / RUN;

  /* a height field to a see-through picture: shade where the sun misses, light where it strikes.
     tint(x, y) may answer [r, g, b] for a spot of another material, which is then opaque */
  function relief(w, h, height, { tint, tone, wrap } = {}) {
    const H = new Float32Array(w * h);
    let lo = 1e9, hi = -1e9;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const z = H[i] = height(x, y); if (z < lo) lo = z; if (z > hi) hi = z; }
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data, far = Math.ceil((hi - lo + 1) / RISE);
    const at = wrap ? (x, y) => H[((y + h) % h) * w + (x + w) % w] : (x, y) => H[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
    for (let y = 0, i = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, i++, p += 4) {
      const nx = (at(x - 1, y) - at(x + 1, y)) / 2, ny = (at(x, y - 1) - at(x, y + 1)) / 2;
      let sun = Math.max(0, (nx * LIGHT[0] + ny * LIGHT[1] + LIGHT[2]) / Math.hypot(nx, ny, 1)) / FLAT;
      if (hi - lo > 2) {
        let hit = 0;
        for (let s = 2; s <= far && hit < 1; s++) {
          const px = Math.round(x + SX * s), py = Math.round(y + SY * s);
          if (px < 0 || py < 0) break;
          const over = H[py * w + px] - (H[i] + s * RISE) - 0.6;
          if (over > 0) hit = Math.max(hit, Math.min(1, over / 1.6));
        }
        sun *= 1 - hit;
      }
      const k = (0.54 + 0.46 * Math.min(1.45, sun)) * (tone ? tone(x, y) : 1), own = tint && tint(x, y);
      if (own) { d[p] = own[0] * k; d[p + 1] = own[1] * k; d[p + 2] = own[2] * k; d[p + 3] = 255; }
      else if (k < 1) { d[p] = 38; d[p + 1] = 20; d[p + 2] = 6; d[p + 3] = Math.min(255, (1 - k) * 290); }
      else { d[p] = 255; d[p + 1] = 244; d[p + 2] = 214; d[p + 3] = Math.min(255, (k - 1) * 520); }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  /* ---- two tiles that repeat without a seam ---- */
  const SIDE = 384;
  function noise(seed) {
    const next = rng(seed), N = 256, table = Float32Array.from({ length: N * N }, next);
    // value noise with `cells` across the tile, so that it meets itself at the edge
    return (x, y, across, down) => {
      const u = x / SIDE * across, v = y / SIDE * down, xi = Math.floor(u), yi = Math.floor(v), fx = u - xi, fy = v - yi;
      const a = xi % across, b = (xi + 1) % across, c = (yi % down) * N, e = ((yi + 1) % down) * N;
      const p = fx * fx * (3 - 2 * fx), q = fy * fy * (3 - 2 * fy);
      const top = table[c + a] + (table[c + b] - table[c + a]) * p, low = table[e + a] + (table[e + b] - table[e + a]) * p;
      return top + (low - top) * q - 0.5;
    };
  }
  function tiles() {
    const n = noise(7), next = rng(11), grain = Float32Array.from({ length: SIDE * SIDE }, next), of = (x, y) => grain[y * SIDE + x];
    const pit = (g) => (g > 0.9945 ? -0.3 : 0);
    const speck = (g) => (g - 0.5) * 0.055 + (g > 0.9945 ? -0.12 : g < 0.004 ? 0.09 : 0);
    const stone = relief(SIDE, SIDE, (x, y) => n(x, y, 167, 167) * 0.075 + pit(of(x, y)), { wrap: true, tone: (x, y) => 1 + speck(of(x, y)) + n(x, y, 9, 10) * 0.035 });
    // the wall outside has beds in it, like a cliff
    const strata = (x, y) => n(x, y, 3, 120) * n(x, y, 17, 77);
    const wall = relief(SIDE, SIDE, (x, y) => n(x, y, 167, 167) * 0.08 + strata(x, y) * 0.66 + pit(of(x, y)), { wrap: true, tone: (x, y) => 1 + speck(of(x, y)) + n(x, y, 5, 6) * 0.05 + strata(x, y) * 0.13 });
    return { stone, wall };
  }

  /* ---- the carving: rings stepped down to a disc, and a channel running up out of it ---- */
  function rings(cx, cy, R, step, count, drop, channel) {
    return (x, y) => {
      const round = Math.hypot(x - cx, y - cy) - R, d = y < cy ? Math.min(round, Math.abs(x - cx) - channel) : round;
      if (d < 0) return 0;
      const n = d / step, k = Math.floor(n), f = n - k;
      if (k >= count) return count * drop;
      return (k + Math.min(1, f * step / 1.7)) * drop + (f > 0.7 ? Math.sin((f - 0.7) / 0.3 * Math.PI) * 1.6 : 0);   // a tread, a rounded nose
    };
  }
  const SKY = [169, 211, 230], BRONZE = [92, 68, 45], GOLD = [201, 138, 48];
  // Master caution: the disc is the button
  function shrine(w, h, lit) {
    const cx = w / 2, cy = 104, R = 72, count = 5, drop = 7, top = count * drop, foot = h - 100;
    const carve = rings(cx, cy, R, 19, count, drop, 17), r = (x, y) => Math.hypot(x - cx, y - cy);
    const z = (x, y) => {
      if (y >= foot || x < 7 || x > w - 8 || y < 7) return top;
      const q = r(x, y);
      if (q < R - 3) return q < R - 10 ? 17 : 17 - (q - R + 10) * 1.6;
      if (y < cy && Math.abs(x - cx) < 3.5) return -8;
      return carve(x, y);
    };
    return relief(w, h, z, {
      tint: (x, y) => (y >= foot ? null : r(x, y) < R - 3 ? (lit ? GOLD : BRONZE) : y > 7 && y < cy - R && Math.abs(x - cx) < 3.5 ? SKY : null),
      tone: (x, y) => 0.8 + 0.2 * Math.max(0, Math.min(1, z(x, y) / top))
    });
  }
  // the foot of Done: a dark disc cut in nested triangles
  const FOOT = [440, 540];
  function wellhead() {
    const [w, h] = FOOT, cx = w / 2, cy = h - 215, R = 70, count = 5, drop = 7, top = count * drop;
    const carve = rings(cx, cy, R, 24, count, drop, 20), r = (x, y) => Math.hypot(x - cx, y - cy);
    const z = (x, y) => {
      const q = r(x, y);
      if (q < R - 5) {
        const t = Math.max(cy - y, (y - cy) * 0.5 + Math.abs(x - cx) * 0.866);
        return q > R - 13 ? 14 : 12 + Math.max(0, Math.min(1, ((t % 11) - 4) / 1.5)) * 3.5;
      }
      if (y < cy - R && y > 40 && Math.abs(x - cx) < 3.5) return -8;
      return top - (top - carve(x, y)) * Math.max(0, Math.min(1, (y - 8) / 110));   // the channel dies into the wall
    };
    return relief(w, h, z, {
      tint: (x, y) => (r(x, y) < R - 5 ? BRONZE : y < cy - R - 4 && y > 70 && Math.abs(x - cx) < 3.5 ? SKY : null),
      tone: (x, y) => 0.8 + 0.2 * Math.max(0, Math.min(1, z(x, y) / top))
    });
  }

  /* ---- the floor: a rust carpet with medallions down its one axis, clear of the words ---- */
  function carpet() {
    const w = 118, h = 48, ink = [61, 21, 14], pale = [168, 96, 58], red = [118, 48, 31];
    return relief(w, h, (x, y) => (((x & 3) < 2) === ((y & 3) < 2) ? 0.5 : 0), { wrap: true, tint: (x, y) => {
      const r = Math.hypot(x - w / 2 + .5, y - h / 2 + .5);
      if (r < 3 || (r > 8 && r < 10.5)) return pale;
      if (r > 10.5 && r < 13) return ink;
      return Math.abs(y - h / 2 + .5) < 1 && r > 18 ? pale : red;
    } });
  }
  function weave() {
    return relief(16, 16, (x, y) => (((x & 3) < 2) === ((y & 3) < 2) ? 0.5 : 0), { wrap: true });
  }

  /* ---- pictures, made once each and kept while the theme is on ---- */
  const kept = new Map();
  function picture(name, draw) {
    if (!kept.has(name)) kept.set(name, new Promise((done) => draw().toBlob((b) => done(URL.createObjectURL(b)))));
    return kept.get(name);
  }
  const root = document.body.style;
  const hang = (name, prop, draw) => picture(name, draw).then((u) => { if (on) root.setProperty(prop, `url(${u})`); });
  function surfaces() {
    let both = null;
    const pair = () => both || (both = tiles());
    hang('stone', '--dn-stone', () => pair().stone);
    hang('wall', '--dn-wall', () => pair().wall);
    hang('carpet', '--dn-carpet', carpet);
    hang('weave', '--dn-weave', weave);
  }

  /* ---- one blade of sun across the window: shade on either side of it ---- */
  function blade() {
    const w = innerWidth, h = innerHeight;
    // each edge as the line x / a + y / b = 1, lit on the side `way` points to
    const side = (a, b, way) => {
      const n = Math.hypot(1 / a, 1 / b), nx = way / a / n, ny = way / b / n, turn = Math.atan2(nx, -ny);
      const long = Math.abs(w * Math.sin(turn)) + Math.abs(h * Math.cos(turn));
      const at = (a - w / 2) * nx + (0 - h / 2) * ny + long / 2;
      return `linear-gradient(${(turn * 180 / Math.PI).toFixed(2)}deg, var(--dn-shade) ${(at - 1).toFixed(1)}px, transparent ${(at + 1).toFixed(1)}px)`;
    };
    root.setProperty('--dn-sun', side(w * .6, h * .82, 1) + ', ' + side(w * .9, h * .9 / .58, -1));
  }

  /* ---- the carpet's medallions, only where the bar has no words. Whole ones: a gap is cut to the pattern ---- */
  function floor() {
    const dock = document.querySelector('.dock');
    if (!on || !dock) return;
    const box = dock.getBoundingClientRect(), STEP = 118, start = box.width / 2 - STEP / 2;
    const words = [...dock.querySelectorAll('button, .dock-title, .app-version, .account-email, .sync-status')].map((n) => n.getBoundingClientRect())
      .filter((r) => r.width && r.height).map((r) => [r.left - box.left - 14, r.right - box.left + 14]).sort((a, b) => a[0] - b[0]);
    const stops = [];
    let at = 0;
    if (box.height < 90) words.forEach(([from, to]) => {
      const a = start + Math.ceil((at - start) / STEP) * STEP, b = start + Math.floor((from - start) / STEP) * STEP;
      if (b > a) stops.push(`#702b1b 0 ${a}px`, `transparent 0 ${b}px`);
      at = Math.max(at, to);
    });
    root.setProperty('--dn-cover', stops.length ? `linear-gradient(90deg, ${stops.join(', ')}, #702b1b 0)` : 'linear-gradient(#702b1b 0 0)');
  }
  const moved = new ResizeObserver(floor);

  /* ---- the draw ---- */
  function decorate() {
    if (!on) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(carvings);         // it has to measure, so it waits for the layout
  }
  function carvings() {
    if (!on) return;
    if (currentPage === 'dashboard') {
      const tile = document.querySelector('#dashGrid > [data-mod="caution"]');
      if (tile) {
        const w = tile.clientWidth, h = tile.clientHeight, fits = w >= 220 && w <= 640 && h >= 262 && h <= 420;
        tile.classList.toggle('dn-carved', fits);
        if (fits) {
          const lit = !!tile.querySelector('.nw-mb.nw-new'), name = `shrine${w}x${h}${lit ? '!' : ''}`;
          tile.dataset.dn = name;
          picture(name, () => shrine(w, h, lit)).then((u) => { if (on && tile.dataset.dn === name) { tile.style.setProperty('--dn-carving', `url(${u})`); watch.settle(); } });
        }
      }
    }
    if (currentPage === 'workflow') {
      const board = document.querySelector('.wf-board'), cols = board ? [...board.querySelectorAll(':scope > .wf-column')] : [];
      const last = board && !board.classList.contains('is-focus') && cols.length > 1 ? cols[cols.length - 1] : null;
      cols.forEach((c) => c.classList.toggle('dn-foot', c === last && c.clientHeight > 620 && c.clientWidth > 380));
      if (last && last.classList.contains('dn-foot')) hang('wellhead', '--dn-foot', wellhead);
    }
    watch.settle();
  }
  const watch = watcher(decorate);
  const resized = () => { blade(); decorate(); };

  function set(want) {
    if (want === on) { if (on) watch.later(); return; }
    on = want;
    if (on) {
      surfaces();
      blade();
      document.querySelectorAll('.dock, .dock > *, .dock button').forEach((n) => moved.observe(n));
      watch.start();
      window.addEventListener('resize', resized);
      watch.later();
      return;
    }
    watch.stop();
    moved.disconnect();
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', resized);
    ['--dn-stone', '--dn-wall', '--dn-carpet', '--dn-weave', '--dn-foot', '--dn-sun', '--dn-cover'].forEach((p) => root.removeProperty(p));
    document.querySelectorAll('.dn-carved, .dn-foot').forEach((n) => { n.classList.remove('dn-carved', 'dn-foot'); n.style.removeProperty('--dn-carving'); delete n.dataset.dn; });
    kept.forEach((p) => p.then((u) => URL.revokeObjectURL(u)));
    kept.clear();
  }
  return { set };
})();
ThemeKit.register('dune', DuneTheme);
