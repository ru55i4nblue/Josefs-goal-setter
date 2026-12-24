'use strict';
/* ============================================================
   The metalwork of the Needle theme: brushed plates cut apart by blades, a
   needle star on each, and a slot with a quill for every step. Drawn on small
   canvases from the pictures in needle/, once for each size and state.
   ============================================================ */
const NeedleArt = (() => {
  const FILES = { sheet: 'jpg', dial4: 'jpg', dial8: 'jpg', star: 'webp', burst: 'webp', hub: 'webp', on: 'webp', off: 'webp' };
  const pics = {};
  let loading = null;
  const load = () => loading || (loading = Promise.all(Object.keys(FILES).map((name) => {
    pics[name] = new Image();
    pics[name].src = 'needle/' + name + '.' + FILES[name];
    return pics[name].decode().catch(() => {});
  })));
  const has = (name) => pics[name] && pics[name].naturalWidth > 0;

  const TINT = { black: '#4e515a', red: '#c8141c', orange: '#f4a855', yellow: '#ead052', blue: '#2f62b8', green: '#1f7a4c', none: '#b9bdca', done: '#e6e7ec' };
  const STEEL = '#8b8d97', PALE = new Set(['orange', 'yellow', 'none', 'done']);
  const between = (lo, v, hi) => Math.max(lo, Math.min(hi, v));
  const EDGE = 9;                          // room round the plates for their shadow

  // the canvas a drawing goes on, in screen pixels, with 0,0 at the plate's corner
  function board(canvas, w, h, x = EDGE, y = EDGE) {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round((w + x * 2) * dpr);
    canvas.height = Math.round((h + y * 2) * dpr);
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr);
    g.imageSmoothingQuality = 'high';
    return g;
  }

  /* a sheet: straight along the top and the foot, each end hollowed so its corners are points.
     `cut` is a leaning edge instead of a hollow end: [x at the top, x at the foot] */
  function sheet(x, y, w, h, d, left, right) {
    const p = new Path2D(), t = Math.min(h * .3, 15), r = x + w, f = y + h;
    p.moveTo(left ? left[0] : x, y);
    p.lineTo(right ? right[0] : r, y);
    if (right) p.lineTo(right[1], f);
    else { p.quadraticCurveTo(r - d, y + 1, r - d, y + t); p.lineTo(r - d, f - t); p.quadraticCurveTo(r - d, f - 1, r, f); }
    p.lineTo(left ? left[1] : x, f);
    if (left) p.closePath();
    else { p.quadraticCurveTo(x + d, f - 1, x + d, f - t); p.lineTo(x + d, y + t); p.quadraticCurveTo(x + d, y + 1, x, y); }
    return p;
  }

  function metal(g, path, x, y, w, h, tint, pic) {
    // its shadow on the felt
    g.save();
    g.shadowColor = 'rgba(12,0,0,.66)';
    g.shadowBlur = 7 * g.getTransform().a;
    g.shadowOffsetX = -2.5 * g.getTransform().a;
    g.shadowOffsetY = 4 * g.getTransform().a;
    g.fillStyle = tint;
    g.fill(path);
    g.restore();
    g.save();
    g.clip(path);
    if (pic) pic();
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = tint;
    g.fillRect(x - 2, y - 2, w + 4, h + 4);
    g.restore();
  }
  // light on the top edge and the hollow ends, dark along the foot
  function rim(g, path, y, h, bright) {
    g.save();
    g.clip(path);
    const l = g.createLinearGradient(0, y, 0, y + h);
    l.addColorStop(0, `rgba(255,255,255,${bright})`);
    l.addColorStop(.25, `rgba(255,255,255,${bright * .45})`);
    l.addColorStop(.8, 'rgba(255,255,255,.1)');
    l.addColorStop(.9, 'rgba(0,0,0,.55)');
    l.addColorStop(1, 'rgba(0,0,0,.6)');
    g.strokeStyle = l;
    g.lineWidth = 2.6;
    g.stroke(path);
    g.restore();
  }
  // the bright metals carry dark words, so their dark streaks are softened
  const lift = (g, w, h) => { g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, 0, w, h); };
  const texture = (g, name, x, y, w, h) => { if (has(name)) g.drawImage(pics[name], x, y, w, h); };

  /* a needle cross from one picture, its arms drawn out to whatever length they need */
  function cross(g, name, x, y, up, down, left, right, scale, core = 16, size = 160) {
    if (!has(name)) return;
    const im = pics[name], k = im.naturalWidth / size, c = core * scale, m = size / 2, a = m - core;
    const put = (sx, sy, sw, sh, dx, dy, dw, dh) => { if (dw > .5 && dh > .5) g.drawImage(im, sx * k, sy * k, sw * k, sh * k, dx, dy, dw, dh); };
    put(m - core, 0, core * 2, a, x - c, y - up, c * 2, up - c);
    put(m - core, m + core, core * 2, a, x - c, y + c, c * 2, down - c);
    put(0, m - core, a, core * 2, x - left, y - c, left - c, c * 2);
    put(m + core, m - core, a, core * 2, x + c, y - c, right - c, c * 2);
    put(m - core, m - core, core * 2, core * 2, x - c, y - c, c * 2, c * 2);
  }

  // a plate cut into wedges that all point at the star
  function dial(g, path, x, y, w, h, hx, hy, cuts) {
    const r = Math.max(hx - x, x + w - hx, hy - y, y + h - hy) * 1.05;
    metal(g, path, x, y, w, h, STEEL, () => texture(g, cuts === 8 ? 'dial8' : 'dial4', hx - r, hy - r, r * 2, r * 2));
    rim(g, path, y, h, .75);
    g.save();
    g.clip(path);
    for (let i = 0; i < cuts; i++) {
      const a = i * Math.PI * 2 / cuts, cos = Math.cos(a), sin = Math.sin(a), far = r * 1.6;
      g.lineWidth = 1;
      g.strokeStyle = 'rgba(255,255,255,.42)';
      g.beginPath(); g.moveTo(hx - sin * 1.2, hy + cos * 1.2); g.lineTo(hx + cos * far - sin * 1.2, hy + sin * far + cos * 1.2); g.stroke();
      g.strokeStyle = '#3d0306';
      g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + cos * far, hy + sin * far); g.stroke();
    }
    g.restore();
  }

  // the slot the quills stand in: a point at the left, open at the cut
  function slot(g, x, cy, r, half, slope, tint) {
    const p = new Path2D(), n = Math.min(half * 1.15, 26);
    p.moveTo(x, cy);
    p.quadraticCurveTo(x + n * .35, cy - half, x + n, cy - half);
    p.lineTo(r + slope * half, cy - half);
    p.lineTo(r - slope * half, cy + half);
    p.lineTo(x + n, cy + half);
    p.quadraticCurveTo(x + n * .35, cy + half, x, cy);
    g.save();
    g.translate(0, 1.2);
    g.fillStyle = 'rgba(255,255,255,.34)';
    g.fill(p);
    g.restore();
    g.fillStyle = tint;
    g.fill(p);
    g.save();
    g.clip(p);
    const s = g.createLinearGradient(0, cy - half, 0, cy + half);
    s.addColorStop(0, 'rgba(0,0,0,.93)');
    s.addColorStop(.32, 'rgba(0,0,0,.79)');
    s.addColorStop(1, 'rgba(0,0,0,.72)');
    g.fillStyle = s;
    g.fillRect(x - 2, cy - half - 2, r - x + half + 4, half * 2 + 4);
    g.restore();
  }
  // tall and bright when a step is done, a short stub while it is not
  function quills(g, x, r, cy, half, count, done) {
    if (!count) return;
    const k = between(.56, half / 23, 1.15), most = Math.max(1, Math.floor((r - x) / (5.4 + 5 * k)) + 1);
    const n = Math.min(count, most), on = count <= most ? done : done >= count ? n : Math.min(n - 1, done && Math.max(1, Math.round(done / count * n)));
    const gap = n > 1 ? Math.min(30 * k, (r - x) / (n - 1)) : 0, wide = between(1, 2 - k, 1.45);
    for (let i = 0; i < n; i++) {
      const name = i < on ? 'on' : 'off', w = 20 * k * wide, h = (i < on ? 56 : 33) * k;
      if (has(name)) g.drawImage(pics[name], x + gap * i - w / 2, cy - h / 2, w, h);
    }
  }
  function wire(g, x, r, cy) {
    g.fillStyle = 'rgba(0,0,0,.6)';
    g.fillRect(x, cy + .5, r - x, 1);
    g.fillStyle = 'rgba(232,228,230,.85)';
    g.fillRect(x, cy - .5, r - x, 1);
  }
  function screw(g, x, y, turn) {
    const l = g.createLinearGradient(x, y - 2.6, x, y + 2.6);
    l.addColorStop(0, '#f1f1f3'); l.addColorStop(1, '#55565c');
    g.fillStyle = 'rgba(0,0,0,.55)';
    g.beginPath(); g.arc(x, y + .7, 3.1, 0, 7); g.fill();
    g.fillStyle = l;
    g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill();
    g.strokeStyle = 'rgba(20,18,20,.85)';
    g.lineWidth = .9;
    g.beginPath(); g.moveTo(x - Math.cos(turn) * 2, y - Math.sin(turn) * 2); g.lineTo(x + Math.cos(turn) * 2, y + Math.sin(turn) * 2); g.stroke();
  }
  // the bright sliver of a blade, broad at the top
  function blade(g, top, foot, h, wide) {
    const at = (t) => top + (foot - top) * t, end = .8, l = g.createLinearGradient(top - wide, 0, top, 0);
    l.addColorStop(0, '#fff'); l.addColorStop(.5, '#c9c6ca'); l.addColorStop(.55, '#6f6c72'); l.addColorStop(1, '#f6f3f4');
    g.fillStyle = l;
    g.beginPath(); g.moveTo(top - wide, 0); g.lineTo(top, 0); g.lineTo(at(end), h * end); g.closePath(); g.fill();
  }

  /* ---- a card: the coloured plate for the words, a blade, and the star's own plate ----
     the numbers the words' room is worked out from are in needle.css as well */
  const slotHeight = (h) => between(14, h * .34 - 14, 50), side = (w) => between(24, w * .36 - 20, 104);
  function card(canvas, w, h, state, count, done, open = true) {
    const g = board(canvas, w, h), k = between(.46, Math.min(h / 168, w / 288), 1.1), d = 2.5 + 4.5 * k;
    const tint = TINT[state] || TINT.none, urgent = state === 'black' || state === 'red' || state === 'orange';
    const right = side(w), lean = Math.min(h * .11, right * .3), top = w - right + lean / 2, foot = top - lean, wide = 2.5 + 7 * k;
    const tall = open ? slotHeight(h) : 0, cy = open ? h - Math.max(3, h * .08 - 3) - tall / 2 : h * .56, hx = w - (right - d) / 2 - d + 1;
    const words = sheet(0, 0, w, h, d, null, [top - wide, foot - 1.5]), at = (y) => top - lean * y / h;

    metal(g, words, 0, 0, w, h, tint, () => { texture(g, 'sheet', -w * .16, 0, w * 1.05, h); if (PALE.has(state)) lift(g, w, h); });
    g.save();
    g.clip(words);
    const shine = g.createRadialGradient(top - wide, 0, 0, top - wide, 0, w * .3);
    shine.addColorStop(0, 'rgba(255,255,255,.46)'); shine.addColorStop(.35, 'rgba(255,255,255,.16)'); shine.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = shine;
    g.fillRect(0, 0, w, h);
    g.restore();
    rim(g, words, 0, h, PALE.has(state) ? .9 : .62);
    dial(g, sheet(0, 0, w, h, d, [top, foot], null), foot, 0, w - foot, h, hx, cy, urgent ? 8 : 4);
    blade(g, top - 1.2, foot - 1, h, wide - 1.5);
    if (open) {
      const x = d + 3 + 4 * k, end = at(cy) - wide * .3 - 1.5, half = tall / 2;
      slot(g, x, cy, end, half, lean / h, tint);
      wire(g, x + 1, hx, cy);
      quills(g, x + half * .9 + 4, end - half * .4 - 4, cy, half, count, done);
    }
    const reach = Math.min(cy - 3, h * .74), arm = right * .46;
    if (urgent) cross(g, 'burst', hx, cy, arm, arm, arm, arm, k * 1.05, 40, 96);
    cross(g, 'star', hx, cy, reach, Math.min(h - cy + 3, h * .4), Math.min(arm, right * .5), w - hx + 1, .42 + .62 * k);
    if (h > 118 && w > 200) [[w - d - 7, 9, 2.2], [w - d - 7, h - 9, 1.4]].forEach(([x, y, a]) => screw(g, x, y, a));
  }

  /* ---- what comes first: beside its words, the slot of its steps and the great star ---- */
  function first(canvas, w, h, state, count, done) {
    const g = board(canvas, w, h), tint = TINT[state] || TINT.none;
    if (w < 300) {                          // the star over the slot
      const low = between(34, h * .24, 50), up = h - low - 3, hx = w / 2, hy = up * .54;
      const under = sheet(0, h - low, w, low, 7, null, null), cy = h - low / 2;
      metal(g, under, 0, h - low, w, low, tint, () => texture(g, 'sheet', 0, h - low, w, low));
      rim(g, under, h - low, low, PALE.has(state) ? .9 : .62);
      slot(g, 14, cy, w - 14, low * .34, 0, tint);
      wire(g, 15, w - 15, cy);
      quills(g, 34, w - 26, cy, low * .36, count, done);
      dial(g, sheet(0, 0, w, up, 7, null, null), 0, 0, w, up, hx, hy, 8);
      great(g, hx, hy, Math.min(w, up) * .5, hy + 6, up - hy + 12, w / 2 - 3);
      return;
    }
    const top = Math.max(0, h * .16), tall = h - top * 1.7, split = w - Math.min(w * .42, tall * 1.18), cy = top + tall / 2, hx = (split + w) / 2 - 2;
    const left = sheet(0, top, w, tall, 7, null, [split - 2, split - 2]);
    metal(g, left, 0, top, split, tall, tint, () => texture(g, 'sheet', 0, top, split, tall));
    rim(g, left, top, tall, PALE.has(state) ? .9 : .62);
    slot(g, 14, cy, split - 2, tall * .29, 0, tint);
    wire(g, 15, hx, cy);
    quills(g, 48, split - 26, cy, Math.min(34, tall * .3), count, done);
    dial(g, sheet(0, top, w, tall, 7, [split, split], null), split, top, w - split, tall, hx, cy, 8);
    if (tall > 100) [[17, top + 10], [split - 11, top + 10], [17, top + tall - 10], [split - 11, top + tall - 10]].forEach(([x, y], i) => screw(g, x, y, .7 + i * 1.3));
    great(g, hx, cy, Math.min(w - split, tall) * .5, cy + 4, h - cy + 4, (w - split) / 2);
  }
  // the reference's own star: long arms up and down, four short ones between
  function great(g, x, y, r, up, down, side) {
    cross(g, 'hub', x, y, up, down, side, side, between(.42, r / 98, 1.1), 96, 300);
  }

  /* ---- needles on the felt: along the top of a project, and down between its cards ---- */
  function wires(canvas, w, h, across, gaps, low) {
    const g = board(canvas, w, h, 0), y = 0;
    const needle = (x0, y0, x1, y1) => {
      const flat = y0 === y1, m = flat ? (x0 + x1) / 2 : (y0 + y1) / 2;
      [['rgba(10,0,0,.55)', -1.5, 2.5, 1.2], ['#fbf6f6', 0, 0, .95], ['#54474b', flat ? 0 : .6, flat ? .7 : 0, .5]].forEach(([colour, dx, dy, half]) => {
        g.fillStyle = colour;
        g.beginPath();
        if (flat) { g.moveTo(x0 + dx, y0 + dy); g.lineTo(m + dx, y0 - half + dy); g.lineTo(x1 + dx, y0 + dy); g.lineTo(m + dx, y0 + half + dy); }
        else { g.moveTo(x0 + dx, y0 + dy); g.lineTo(x0 + half + dx, m + dy); g.lineTo(x0 + dx, y1 + dy); g.lineTo(x0 - half + dx, m + dy); }
        g.closePath();
        g.fill();
      });
    };
    needle(0, y, w, y);
    gaps.forEach((x) => needle(x, y - 9, x, h));
    cross(g, 'star', across, y, low ? 9 : 26, 34, 60, 60, low ? .42 : .62);
  }

  return { load, card, first, wires, EDGE };
})();
