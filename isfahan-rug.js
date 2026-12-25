'use strict';
/* ============================================================
   The Isfahan theme's rug: every knot is a square of two pixels, dyed in
   slightly uneven lots. A border with a fringe down both sides of a large window, a
   woven stripe over each project, a quarter medallion in the corners of a tile
   with room to spare, and one whole medallion where there is a large calm space.

   Nothing here runs unless the theme is on. isfahan.js says when, and takes it
   all away again.
   ============================================================ */
const IsfahanRug = (() => {
  const K = 2;                                   // px to a knot
  const C = { ground: [21, 30, 92], walnut: [46, 27, 22], madder: [137, 45, 40], rose: [168, 78, 56], indigo: [27, 41, 90], sky: [77, 112, 148], ivory: [227, 213, 176], camel: [190, 142, 84], straw: [198, 171, 122] };
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const grid = (w, h, fill = null) => { const g = new Array(w * h).fill(fill); return { w, h, get: (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? undefined : g[y * w + x]), set: (x, y, c) => { if (c && x >= 0 && y >= 0 && x < w && y < h) g[y * w + x] = c; } }; };
  // paint a motif (fn of knot offsets -> colour) and ring it in walnut, as a weaver outlines every shape
  function stamp(g, cx, cy, rx, ry, fn, line = 'walnut') {
    const got = [];
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) { const c = fn(x, y); if (c) got.push([Math.floor(cx) + x, Math.floor(cy) + y, c]); }
    const mine = new Set(got.map(([x, y]) => x + ',' + y));
    if (line) got.forEach(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { if (!mine.has((x + a) + ',' + (y + b))) g.set(x + a, y + b, line); }));
    got.forEach(([x, y, c]) => g.set(x, y, c));
  }
  const inEll = (x, y, cx, cy, a, b, t = 0) => { const dx = x - cx, dy = y - cy, co = Math.cos(t), si = Math.sin(t), u = dx * co + dy * si, v = -dx * si + dy * co; return (u / a) ** 2 + (v / b) ** 2; };

  /* a palmette about 21 knots each way, tip up (dir -1 turns it over) */
  const palmette = (s = 1, dir = 1) => (px, py) => {
    const x = Math.abs(px) / s, y = py * dir / s;               // mirrored about its stem
    // heart: a bud in an ivory ring
    const h = inEll(x, y, 0, 1.2, 4.3, 5);
    if (h <= 1) { const i = inEll(x, y, 0, 1.6, 2.5, 3.1); if (i <= 1) return inEll(x, y, 0, 2, 1.1, 1.5) <= 1 ? 'ivory' : 'madder'; return 'indigo'; }
    // calyx: two leaves and a foot
    if (inEll(x, y, 4.6, 7.2, 5, 2.1, -.42) <= 1) return inEll(x, y, 4.8, 7.1, 3, .7, -.42) <= 1 ? 'sky' : 'camel';
    if (x <= 1.6 && y > 5 && y <= 9.6) return 'ivory';
    // the fan of petals
    const bx = 0, by = 4;
    for (const [deg, len, col, core] of [[0, 13.6, 'ivory', 'rose'], [34, 12.6, 'camel', 'walnut'], [66, 12, 'ivory', 'sky'], [97, 10.6, 'camel', 'indigo']]) {
      const t = deg * Math.PI / 180, mx = bx + Math.sin(t) * len * .62, my = by - Math.cos(t) * len * .62;
      if (inEll(x, y, mx, my, 2.35, len * .4, t) <= 1) return inEll(x, y, mx + Math.sin(t) * .8, my - Math.cos(t) * .8, .75, len * .2, t) <= 1 ? core : col;
    }
    return null;
  };
  const rosette = (R, outer = 'ivory', mid = 'indigo', eye = 'camel') => (x, y) => {
    const r = Math.hypot(x, y), t = Math.atan2(y, x), k = t / (Math.PI / 4), off = Math.abs(k - Math.round(k)) * 2;   // 0 on a petal, 1 between two
    if (r > R * (1 - .3 * off * off)) return null;
    if (r > R * .5) return off > .78 ? 'walnut' : r > R * .68 || off > .4 ? outer : 'rose';
    if (r > R * .3) return mid;
    return r > R * .14 ? eye : 'walnut';
  };
  const leaf = (t, col, sz = 3.6) => (x, y) => (inEll(x, y, 0, 0, sz, sz * .42, t) <= 1 ? col : null);

  /* ---------- the border ---------- */
  const TREFOIL = ['00011000', '01111110', '00111100', '00011000', '01111110'];
  function border(W) {
    const H = 37, g = grid(W, H, 'madder'), EDGE = 7;
    const half = Math.ceil(W / 2);
    // ---- main border: half is drawn, then turned over about the middle
    const mid = 18, x0 = EDGE + 12, span = half - x0, n = 2 * Math.max(2, Math.round(span / 62)), step = span / n;
    // the vine under everything, swinging from one flower to the next
    for (let x = EDGE; x < half; x++) {
      const at = (x - x0) / step, y = mid + Math.round(7.2 * Math.sin(at * Math.PI));
      const y2 = mid + Math.round(7.2 * Math.sin((x + 1 - x0) / step * Math.PI));
      for (let k = Math.min(y, y2); k <= Math.max(y, y2); k++) { g.set(x, k, 'camel'); g.set(x, k + 1, 'walnut'); }
    }
    for (let i = 0; i < n; i++) {                        // leaves on the vine between flowers
      const cx = x0 + step * (i + .5), up = i % 2 === 0 ? 1 : -1;
      stamp(g, cx - 5, mid + up * 2.5, 5, 5, leaf(up * .75, 'sky'));
      stamp(g, cx + 5, mid + up * 2.5, 5, 5, leaf(-up * .75, 'sky'));
      stamp(g, cx, mid - up * 6, 4, 4, rosette(3.6, 'ivory', 'rose', 'ivory'));
    }
    for (let i = 0; i <= n; i++) {                       // palmette, rosette, palmette...
      const cx = x0 + step * i;
      if (i % 2 === 0) stamp(g, cx, mid + (i % 4 === 0 ? 1 : -1), 13, 12, palmette(.92, i % 4 === 0 ? 1 : -1));
      else { stamp(g, cx, mid, 9, 9, rosette(8.6)); }
    }
    for (let y = 0; y < H; y++) for (let x = half; x < W; x++) g.set(x, y, g.get(W - 1 - x, y));
    // ---- guards, running round both ends, with a square at each corner
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const ex = Math.min(x, W - 1 - x), ey = Math.min(y, H - 1 - y);
      if (ex >= EDGE && ey >= EDGE) continue;
      const d = Math.min(ex, ey), along = ex < EDGE && ey >= EDGE ? y - EDGE : ex - EDGE;
      let c = 'walnut';
      if (ex < EDGE && ey < EDGE) { const u = Math.abs(ex - 3), v = Math.abs(ey - 3); c = ex === 0 || ey === 0 || ex === 6 || ey === 6 ? 'walnut' : u + v <= 0 ? 'walnut' : u + v <= 2 ? 'madder' : 'straw'; }
      else if (d >= 1 && d <= 5) c = TREFOIL[d - 1][((along % 8) + 8) % 8] === '1' ? 'straw' : 'indigo';
      g.set(x, y, c);
    }
    return g;
  }

  /* ---------- the medallion: a lobed almond, a pendant at each end ---------- */
  function medallion(b = 92) {
    const a = 66, drop = 37, W = a * 2 + 5, H = (b + drop) * 2 + 3, cx = (W - 1) / 2, cy = (H - 1) / 2;
    const g = grid(W, H);
    const almond = (x, y, ra, rb, lobes, depth) => {       // knots inside the lobed edge (negative outside)
      const e = Math.hypot(x / ra, y / rb), t = Math.atan2(Math.abs(y) / rb, Math.abs(x) / ra);
      return (1 - depth + depth * Math.sqrt(Math.abs(Math.sin(t * lobes + (lobes % 2 ? Math.PI / 2 : 0)))) - e) * Math.min(ra, rb);
    };
    // pendants: stem, bead, palmette
    for (const s of [-1, 1]) {
      for (let y = b - 8; y < b + 14; y++) { g.set(cx, cy + s * y, 'camel'); g.set(cx - 1, cy + s * y, 'walnut'); g.set(cx + 1, cy + s * y, 'walnut'); }
      stamp(g, cx, cy + s * (b + 6), 6, 6, (x, y) => (Math.abs(x) + Math.abs(y) > 5 ? null : Math.abs(x) + Math.abs(y) > 2 ? 'ivory' : 'madder'));
      stamp(g, cx, cy + s * (b + 23), 16, 15, palmette(1.12, -s));
    }
    // the ground and its two guard stripes
    for (let y = -b - 2; y <= b + 2; y++) for (let x = -a - 2; x <= a + 2; x++) {
      const d = almond(x, y, a, b, 9, .09);
      if (d < 0) continue;
      const bead = (Math.round(Math.atan2(y / b, x / a) * 46) & 1);
      g.set(cx + x, cy + y, d < 1.4 ? 'walnut' : d < 4.6 ? 'ivory' : d < 5.8 ? 'walnut' : d < 9 ? (bead ? 'indigo' : 'sky') : d < 10.2 ? 'walnut' : 'madder');
    }
    // a vine ring carrying four palmettes and four rosettes
    const ra = a * .6, rb = b * .65;
    const vine = [];
    for (let i = 0; i < 1400; i++) {
      const t = i / 1400 * 2 * Math.PI, w = 1 + .075 * Math.sin(t * 16);
      vine.push([Math.floor(cx) + Math.round(Math.cos(t) * ra * w), Math.floor(cy) + Math.round(Math.sin(t) * rb * w)]);
    }
    vine.forEach(([x, y]) => { for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) g.set(x + i, y + j, 'walnut'); });
    vine.forEach(([x, y]) => { for (let j = 0; j <= 1; j++) for (let i = 0; i <= 1; i++) g.set(x + i, y + j, 'camel'); });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      for (const [t, col] of [[.42, 'ivory'], [1.06, 'sky']]) stamp(g, cx + sx * Math.cos(t) * ra * 1.08, cy + sy * Math.sin(t) * rb * 1.04, 7, 7, leaf(sx * sy * (t < .7 ? 1.1 : .45), col, 5.4));
      stamp(g, cx + sx * ra * .72, cy + sy * rb * .7, 10, 10, rosette(9));
    }
    for (const s of [-1, 1]) {
      stamp(g, cx, cy + s * rb * 1.0, 13, 13, palmette(.95, -s));
      stamp(g, cx + s * ra * .99, cy, 9, 9, rosette(8.4, 'camel', 'indigo', 'ivory'));
    }
    // the heart: an eight-lobed star with its own rim, and a sixteen-petalled flower
    for (let y = -46; y <= 46; y++) for (let x = -34; x <= 34; x++) {
      const d = almond(x, y, 30, 41, 6, .2);
      if (d < 0) continue;
      g.set(cx + x, cy + y, d < 1.3 ? 'walnut' : d < 3.8 ? 'ivory' : d < 5 ? 'walnut' : 'indigo');
    }
    stamp(g, cx, cy, 20, 26, (x, y) => {
      const r = Math.hypot(x / .82, y / 1.06), t = Math.atan2(y, x), e = 19 * (.72 + .28 * Math.abs(Math.cos(4 * t)));
      if (r > e) return null;
      if (r > e - 3.2) return 'ivory';
      if (r > 11) return 'rose';
      if (r > 5.5 + 3 * Math.abs(Math.sin(4 * t))) return 'camel';
      return r > 4 ? 'walnut' : r > 2 ? 'ivory' : 'madder';
    });
    return g;
  }

  /* ---------- a quarter medallion for a corner ---------- */
  function spandrel() {
    const N = 52, g = grid(N, N), R = 51;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x, v = N - 1 - y, t = Math.atan2(v, u), d = R * (.89 + .11 * Math.sqrt(Math.abs(Math.sin(t * 6)))) - Math.hypot(u, v);
      if (d < 0) continue;
      g.set(x, y, d < 1.3 ? 'walnut' : d < 4 ? 'ivory' : d < 5.2 ? 'walnut' : d < 7.8 ? 'indigo' : d < 9 ? 'walnut' : 'madder');
    }
    for (let i = 0; i <= 120; i++) {                        // the vine, an arc from edge to edge
      const t = i / 120 * Math.PI / 2, r = 29 + 2.5 * Math.sin(t * 8), x = Math.round(r * Math.cos(t)), y = N - 1 - Math.round(r * Math.sin(t));
      g.set(x, y, 'camel'); g.set(x + 1, y, 'camel'); g.set(x, y + 1, 'walnut');
    }
    stamp(g, 10, N - 33, 6, 6, leaf(-.5, 'sky', 4.6));
    stamp(g, 33, N - 10, 6, 6, leaf(-1.05, 'sky', 4.6));
    stamp(g, 21.5, N - 22, 11, 11, rosette(10.5));
    stamp(g, 0, N - 1, 11, 11, (x, y) => (x < 0 || y > 0 ? null : rosette(11, 'camel', 'indigo', 'ivory')(x, y)));
    return g;
  }
  /* ---------- wool: each knot a small tuft, dyed in slightly uneven lots, lit from the upper left ---------- */
  function abrash(rows) {                               // slow soft bands of dye
    const out = []; let y = 0, cur = 0;
    while (y < rows) {
      const len = 14 + Math.floor(rnd() * 46), next = (rnd() - .5) * 2, soft = 7;
      for (let i = 0; i < len && y < rows; i++, y++) out[y] = i < soft ? cur + (next - cur) * (i / soft) : next;
      cur = next;
    }
    return out;
  }
  function weave(g, { band = .045, jit = .05, light = .07, pile = 1, plain = false } = {}) {
    const cv = document.createElement('canvas'); cv.width = g.w * K; cv.height = g.h * K;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(cv.width, cv.height), bands = abrash(g.h + 40);
    const hue = abrash(g.h + 40), wave = (x) => plain ? 0 : Math.round(2.4 * Math.sin(x / 71) + 1.3 * Math.sin(x / 23));
    const tuft = [[1.085, 1.0], [.975, .89]].map((r) => r.map((v) => 1 + (v - 1) * pile));
    let streak = 0;
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      if (rnd() < .2) streak = (rnd() - .5);
      const c = C[g.get(x, y)];
      if (!c) continue;
      const by = Math.max(0, y + 8 + wave(x)), m = 1 + bands[by] * band + streak * jit + (rnd() - .5) * jit + light * (.5 - (x / g.w * .5 + y / g.h * .5));
      const warm = hue[by] * band * .5;
      for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) {
        const o = ((y * K + j) * cv.width + x * K + i) * 4, f = m * tuft[j][i];
        img.data[o] = c[0] * f * (1 - warm); img.data[o + 1] = c[1] * f; img.data[o + 2] = c[2] * f * (1 + warm); img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  const url = (cv) => `url(${cv.toDataURL()})`;

  /* ---------- the pieces, each woven once ---------- */
  function side(tall) {
    seed = 23;
    const strip = weave(border(Math.max(120, Math.floor(tall / K))), { band: .075, jit: .1, light: .14 });
    const cv = document.createElement('canvas');           // the strip, stood on end
    cv.width = strip.height; cv.height = strip.width;
    const g = cv.getContext('2d');
    g.translate(cv.width, 0); g.rotate(Math.PI / 2); g.drawImage(strip, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    seed = 31;
    for (const low of [false, true]) for (let x = 1; x < cv.width - 1; x += 3) {     // the fringe
      const len = 9 + rnd() * 5, y = low ? cv.height : 0;
      g.fillStyle = '#17122a'; g.fillRect(x - 1, low ? y - 15 : 0, 3, 15);
      g.fillStyle = rnd() < .5 ? '#e3d5b0' : '#c9b78c'; g.fillRect(x, low ? y - 14 : 14 - len, 2, len);
    }
    return url(cv);
  }
  // the stripe repeats every sixteen knots
  function stripe() {
    const g = grid(16, 7);
    for (let y = 0; y < 7; y++) for (let x = 0; x < 16; x++) g.set(x, y, y === 0 || y === 6 ? 'walnut' : TREFOIL[y - 1][x % 8] === '1' ? 'straw' : x < 8 ? 'indigo' : 'madder');
    seed = 5;
    return url(weave(g, { band: .05, jit: .1, light: 0 }));
  }
  function wool() {
    seed = 11;
    return url(weave(grid(160, 600, 'ground'), { band: .085, jit: .07, light: 0, pile: .55, plain: true }));
  }
  function corner() { seed = 57; return url(weave(spandrel(), { band: .07, jit: .1, light: .12 })); }
  const MEDAL = [137 * K, 261 * K], CORNER = 52 * K;
  function medal() { seed = 41; return url(weave(medallion(), { band: .085, jit: .11, light: .2 })); }

  /* ---------- laid on the page ---------- */
  let sides = [], tall = 0, wait = 0, woven = false;
  const look = () => document.body.style;
  function edges(host) {
    const h = host.clientHeight;
    if (!sides.length) {
      sides = ['', ' is-right'].map((c) => {
        const n = ThemeKit.make('i', 'if-side' + c, host);
        n.setAttribute('aria-hidden', 'true');
        return n;
      });
    }
    if (h === tall || !h || !sides[0].offsetWidth) return;
    const again = () => { wait = 0; if (sides.length) look().setProperty('--if-side', side(tall)); };
    const first = !tall;
    tall = h;
    clearTimeout(wait);
    if (first) again(); else wait = setTimeout(again, 180);      // not at every step of a window being pulled
  }
  // where the words of a tile end
  function lowest(host, box) {
    let low = box.top;
    host.querySelectorAll('*').forEach((n) => {
      if (n.childElementCount || n.matches('.if-corner, .if-medal')) return;
      if (n.tagName === 'DIV' && !n.textContent.trim() && !n.parentNode.closest('.if-week, .if-anchors')) return;
      const r = n.getBoundingClientRect();
      if (r.height && r.width) low = Math.max(low, r.bottom);
    });
    return low;
  }
  // {host, kind, size}: what fits, measured first and laid after
  function room(host, kind) {
    const box = host.getBoundingClientRect(), low = lowest(host, box), free = box.bottom - low;
    if (kind === 'medal') {
      // in the part of the tile that shows before the page is scrolled, when it fits there
      const page = host.closest('.page'), fold = page.getBoundingClientRect().top - page.scrollTop + page.clientHeight;
      const seen = Math.min(box.bottom, fold) - low, tall = seen > MEDAL[1] * .7 ? seen : free;
      const size = Math.min(1, (box.width - 20) / MEDAL[0], (tall - 24) / MEDAL[1]);
      return { host, kind, size: size < .55 ? 0 : size, top: low - box.top + (tall - MEDAL[1] * size) / 2 };
    }
    const size = Math.min(1, (free - 10) / CORNER, box.width / 2.7 / CORNER);
    return { host, kind, size: size < .5 ? 0 : size };
  }
  function lay({ host, kind, size, top }) {
    const has = [...host.querySelectorAll(':scope > .if-corner, :scope > .if-medal')];
    const names = !size ? [] : kind === 'medal' ? ['if-medal'] : ['if-corner', 'if-corner is-right'];
    if (has.map((n) => n.className).join() !== names.join()) {
      has.forEach((n) => n.remove());
      names.forEach((c) => ThemeKit.make('i', c, host).setAttribute('aria-hidden', 'true'));
    }
    host.classList.toggle('if-laid', !!size);
    if (size) host.style.setProperty('--if-size', size.toFixed(3));
    if (size && top) host.style.setProperty('--if-top', Math.round(top) + 'px');
  }
  function weaveAll() {
    if (woven) return;
    woven = true;
    const s = look();
    s.setProperty('--if-wool', wool());
    s.setProperty('--if-stripe', stripe());
    s.setProperty('--if-corner', corner());
    s.setProperty('--if-medal', medal());
  }
  function draw() {
    weaveAll();
    edges(document.querySelector('.app-body'));
    const all = (q, kind) => [...document.querySelectorAll(q)].filter((n) => n.offsetParent).map((n) => room(n, kind));
    if (currentPage === 'dashboard') {
      const plans = [...all('#dashGrid > :is([data-mod="habits"], [data-mod="ratings"])', 'corner'), ...all('#dashRail > .dash-panel:last-child', 'medal')];
      plans.forEach(lay);
    }
    if (currentPage === 'workflow') all('.wf-board > .wf-column:last-child', 'corner').forEach(lay);
  }
  function clear() {
    clearTimeout(wait);
    sides.forEach((n) => n.remove());
    sides = []; tall = 0; woven = false;
    document.querySelectorAll('.if-corner, .if-medal').forEach((n) => n.remove());
    document.querySelectorAll('.if-laid').forEach((n) => { n.classList.remove('if-laid'); n.style.removeProperty('--if-size'); n.style.removeProperty('--if-top'); });
    ['wool', 'stripe', 'corner', 'medal', 'side'].forEach((n) => look().removeProperty('--if-' + n));
  }
  return { draw, clear };
})();
