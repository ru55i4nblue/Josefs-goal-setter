'use strict';
/* ============================================================
   The Hardware theme's opening: a run of printed pictures made from the
   owner's own projects and tasks, with one for each state a task can be in,
   and the cards themselves flashed between them. Around forty seconds with
   ten tasks, longer with more states.

   One canvas, and every frame is worked out from the time alone, so it can
   be stopped, skipped or looked at anywhere. It reads what it is given and
   changes nothing. The screen must never flash more than three times in a
   second, because that can bring on a seizure: check that after any change
   to the lengths or the colours.
   ============================================================ */
const HwOpening = (() => {
  // the theme's own colours
  const INK = '#0b0b09', CREAM = '#fbfbe9', ORANGE = '#ff9a1f', SPACE = '#070809', GLOW = '#52e0ec';
  const COLOUR = { black: '#ff3b2b', red: '#ff5a4b', orange: ORANGE, yellow: '#ffc60a', blue: '#62b4d8', green: '#86c255', none: '#cfccab', done: '#8b8768' };
  // four tones of each: lit, plain, in shade, turned away
  const TONES = { cream: ['#fbfbe9', '#dddabd', '#a5a07b', '#66624a'], orange: ['#ffb752', '#ff9a1f', '#c46a00', '#7a4200'], dark: ['#62625a', '#43433d', '#2b2b27', '#191917'], khaki: ['#d6d2ab', '#b7b28a', '#87835f', '#4f4c39'] };
  const BLACK = '"Arial Black", "Arial Bold", Arial, sans-serif', NARROW = '"Bahnschrift SemiBold Condensed", "Bahnschrift Condensed", Bahnschrift, "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", sans-serif';
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (v) => 1 - (1 - clamp(v)) ** 3, both = (v) => { v = clamp(v); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k, over = (v) => { v = clamp(v) - 1; return 1 + v * v * (2.4 * v + 1.4); };
  const rnd = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  let g, W, H, U, D;                       // the pen, the screen, a hundredth of its height, and the data
  const tall = () => W < H;
  const face = (size, font = NARROW, weight = 600) => { g.font = `${weight} ${size}px ${font}`; };
  let SMALL = [], WORDS = null, MUTE = false, INLINE = false, SPARE = null, M = 0, SEC = 0;      // where the small words are: they are printed with more care
  // words are drawn on a sheet of their own, which stays still while the camera drifts. INLINE keeps them in the picture
  function onto(f) { if (INLINE) return f(); if (MUTE) { g.save(); g.globalAlpha = 0; const v = f(); g.restore(); return v; } const was = g, m = g.getTransform(); g = WORDS; g.save(); g.setTransform(m); try { return f(); } finally { g.restore(); g = was; } }
  const inline = (f) => { INLINE = true; try { return f(); } finally { INLINE = false; } };
  function careful(x, y, w, h, much) { if (MUTE || INLINE) return; const m = g.getTransform(), p = m.transformPoint({ x, y }); SMALL.push([p.x, p.y, w * Math.hypot(m.a, m.b), h * Math.hypot(m.c, m.d), Math.round(255 * clamp(much))]); }
  const say = (...a) => onto(() => sayOn(...a));
  function sayOn(text, x, y, size, colour = CREAM, align = 'left', font = NARROW, weight = 600) { face(size, font, weight); const w = g.measureText(text).width, l = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x; careful(l - U, y - size * 1.1, w + 2 * U, size * 1.5, 1); g.fillStyle = colour; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(text, x, y); }
  const short = (text, room, size) => { face(size); if (g.measureText(text).width <= room) return text; let t = text; while (t && g.measureText(t + '\u2026').width > room) t = t.slice(0, -1); return t.trimEnd() + '\u2026'; };
  const fact = (p) => (p.n === '0' || p.n === '?' ? p.unit : `${p.n} ${p.unit}`).toUpperCase();
  // a word on a plate, like the state of a card
  const plate = (...a) => onto(() => plateOn(...a));
  function plateOn(text, x, y, size, fill = INK, colour = CREAM, align = 'left') { face(size); const w = g.measureText(text).width + size * .9, l = align === 'right' ? x - w : x; g.fillStyle = fill; g.fillRect(l, y, w, size * 1.36); say(text, l + size * .45, y + size * 1.04, size, colour); return w; }
  const ground = (colour) => { g.fillStyle = colour; g.fillRect(0, 0, W, H); };
  function hazard(x, y, w, h, shift = 0, a = ORANGE, b = INK, s = h * 1.3) {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = b; g.fillRect(x, y, w, h); g.fillStyle = a; g.beginPath();
    for (let q = x - h * 2 - s * 2 + ((shift % (s * 2)) + s * 2) % (s * 2); q < x + w + h; q += s * 2) { g.moveTo(q, y + h); g.lineTo(q + h * .6, y); g.lineTo(q + h * .6 + s, y); g.lineTo(q + s, y + h); }
    g.fill(); g.restore();
  }
  const hexagon = (x, y, r, turn = 0) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = turn + i * 1.0472; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); };
  /* ---- three dimensions: x to the right, y up, z towards the camera. Solids are all convex, so only their near sides are drawn, and whole solids are put in order ---- */
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mid = (list) => list.reduce((s, p) => add(s, p, 1 / list.length), [0, 0, 0]);
  const go = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]], turn = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[4] * p[0] + m[5] * p[1] + m[6] * p[2], m[8] * p[0] + m[9] * p[1] + m[10] * p[2]];
  // moved to `at`, then turned: about y, then x, then z
  function joint(m, at, [x = 0, y = 0, z = 0] = []) {
    const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z), r = [c * e + d * b * f, -c * f + d * b * e, d * a, a * f, a * e, -b, -d * e + c * b * f, d * f + c * b * e, c * a], o = go(m, at), out = [];
    for (let i = 0; i < 3; i++) out.push(m[i * 4] * r[0] + m[i * 4 + 1] * r[3] + m[i * 4 + 2] * r[6], m[i * 4] * r[1] + m[i * 4 + 1] * r[4] + m[i * 4 + 2] * r[7], m[i * 4] * r[2] + m[i * 4 + 1] * r[5] + m[i * 4 + 2] * r[8], o[i]);
    return out;
  }
  const STILL = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  let E, X, Y, Z, K, CX, CY;               // the camera: where it is, its right, up and forward, its lens, the middle of its picture
  function camera(eye, at, lens = 1.5, roll = 0, cx = .5, cy = .5) {
    E = eye; Z = unit(sub(at, eye)); X = unit(cross(Z, [0, 1, 0])); Y = cross(X, Z);
    const c = Math.cos(roll), s = Math.sin(roll), x = X; X = add([x[0] * c, x[1] * c, x[2] * c], Y, s); Y = add([Y[0] * c, Y[1] * c, Y[2] * c], x, -s);
    K = lens * Math.min(H, W * 1.15); CX = W * cx; CY = H * cy;
  }
  const see = (p) => { const d = sub(p, E), z = dot(d, Z); return [CX + dot(d, X) / z * K, CY - dot(d, Y) / z * K, z]; };
  // an outline on one plane, pushed along the third axis; the far end may be narrower and shifted
  function solid(axis, outline, a, b, { end = 1, end2 = end, shift = [0, 0], tone = 'cream', marks = [], lit = 0 } = {}) {
    const n = outline.length, cx = outline.reduce((s, p) => s + p[0], 0) / n, cy = outline.reduce((s, p) => s + p[1], 0) / n, put = ([p, q], r) => (axis === 'z' ? [p, q, r] : axis === 'y' ? [p, r, q] : [r, q, p]);
    const v = [...outline.map((p) => put(p, a)), ...outline.map(([p, q]) => put([cx + (p - cx) * end + shift[0], cy + (q - cy) * end2 + shift[1]], b))], m = mid(v);
    const faces = [[...outline.keys()], [...outline.keys()].map((i) => i + n), ...outline.map((_, i) => [i, (i + 1) % n, (i + 1) % n + n, i + n])].map((at) => { let nn = unit(cross(sub(v[at[1]], v[at[0]]), sub(v[at[2]], v[at[0]]))); if (dot(nn, sub(v[at[0]], m)) < 0) nn = nn.map((q) => -q); return { at, n: nn, marks: [] }; });
    marks.forEach(([dir, ...list]) => {
      const f = faces.reduce((s, x) => (dot(x.n, dir) > dot(s.n, dir) + 1e-6 ? x : s)), up = Math.abs(f.n[1]) > .9 ? [0, 0, -1] : [0, 1, 0], u = unit(cross(up, f.n)), w = cross(f.n, u), o = v[f.at[0]], us = f.at.map((i) => dot(sub(v[i], o), u)), ws = f.at.map((i) => dot(sub(v[i], o), w)), u0 = Math.min(...us), u1 = Math.max(...us), w0 = Math.min(...ws), w1 = Math.max(...ws);
      const on = (p, q) => add(add(add(o, u, lerp(u0, u1, p)), w, lerp(w0, w1, q)), f.n, .01);
      list.forEach(([kind, ...x]) => {
        if (kind === 'text') f.marks.push({ text: x[0], colour: x[4], at: [on(x[1], x[2]), add(on(x[1], x[2]), u, x[3] / 10), add(on(x[1], x[2]), w, x[3] / 10)] });
        else if (kind === 'shape') f.marks.push({ colour: x[0], points: x[1].map(([p, q]) => on(p, q)) });
        else if (kind === 'strip') { const [p0, q0, p1, q1, count = 5] = x, s = (p1 - p0) / (count * 2 + 1); f.marks.push({ colour: INK, points: [on(p0, q0), on(p1, q0), on(p1, q1), on(p0, q1)] }); for (let i = 0; i < count; i++) f.marks.push({ colour: ORANGE, points: [on(p0 + s * i * 2, q0), on(p0 + s * (i * 2 + 1), q0), on(p0 + s * (i * 2 + 2), q1), on(p0 + s * (i * 2 + 1), q1)] }); }
        else { const [p0, q0, p1, q1, colour = INK] = x; f.marks.push({ colour, points: [on(p0, q0), on(p1, q0), on(p1, q1), on(p0, q1)] }); }
      });
    });
    return { v, faces, tone, lit };
  }
  const block = (x0, x1, y0, y1, z0, z1, more) => solid('y', [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y0, y1, more);
  const wheel = (axis, x, y, r, a, b, more, n = 8) => solid(axis, Array.from({ length: n }, (_, i) => { const q = (i + .5) / n * 6.2832; return [x + Math.cos(q) * r, y + Math.sin(q) * r]; }), a, b, more);
  // which of two solids is nearer: whichever face parts them best says so
  function nearer(a, b) {
    let best = -1e9, front = 0;
    for (const [p, q, sign] of [[a, b, 1], [b, a, -1]]) for (const f of p.f) { let low = 1e9; for (const v of q.w) { const d = f.n[0] * v[0] + f.n[1] * v[1] + f.n[2] * v[2] - f.d; if (d < low) { low = d; if (low <= best) break; } } if (low > best) { best = low; front = (dot(f.n, E) - f.d > 0 ? 1 : -1) * sign; } }
    return best > -.35 ? front : a.far > b.far ? 1 : -1;       // 1: b is in front of a
  }
  // look: { wire } draws lines only; { light } is where the light comes from; { tones } swaps the colours
  function render(list, { light = [.5, .75, .6], wire = '', back = SPACE, visor = GLOW, plain = false, shade = 0, edge = 1, only = null } = {}) {
    const sun = unit(light), all = [];
    for (const { s, m, part } of list) {
      const w = s.v.map((p) => go(m, p)), p = w.map(see);
      if (p.some((q) => q[2] < .5)) continue;
      const f = s.faces.map((x) => { const n = turn(m, x.n); return { n, d: dot(n, w[x.at[0]]), at: x.at, marks: x.marks }; }), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      if (box[2] < 0 || box[3] < 0 || box[0] > W || box[1] > H) continue;
      all.push({ s, m, part, w, p, f, box, far: Math.hypot(...sub(mid(w), E)), after: [], wait: 0 });
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (a.box[2] < b.box[0] || b.box[2] < a.box[0] || a.box[3] < b.box[1] || b.box[3] < a.box[1]) continue;
      if (nearer(a, b) > 0) { a.after.push(b); b.wait++; } else { b.after.push(a); a.wait++; }
    }
    const left = all.sort((a, b) => b.far - a.far);
    g.lineJoin = 'round'; g.lineCap = 'round';
    while (left.length) {
      let i = left.findIndex((x) => x.wait <= 0);
      if (i < 0) i = 0;
      const [o] = left.splice(i, 1);
      o.after.forEach((x) => { x.wait--; });
      one(o, sun, wire, back, visor, shade, plain, edge * clamp(K / o.far * .0042 / U * 1.6, .5, 1.5) * U * .34, only);
    }
  }
  const EDGE = '#050505';
  const trace = (p, at) => { at.forEach((i, n) => (n ? g.lineTo(p[i][0], p[i][1]) : g.moveTo(p[i][0], p[i][1]))); g.closePath(); };
  function one(o, sun, wire, back, visor, shade, plain, width, only) {
    const seen = o.f.filter((f) => dot(f.n, E) - f.d > 0), hot = only && o.part === only;
    g.beginPath(); seen.forEach((f) => trace(o.p, f.at));
    if (wire) {
      g.fillStyle = hot ? wire : back; g.fill(); g.strokeStyle = hot ? back : wire; g.lineWidth = Math.max(1, width * .8); g.stroke();
      if (o.s.lit) { g.fillStyle = wire; g.fill(); }
      return;
    }
    g.strokeStyle = EDGE; g.lineWidth = width * 2.6; g.stroke();
    for (const f of seen) {
      const d = dot(f.n, sun), tone = Math.min(3, (d > .62 ? 0 : d > .12 ? 1 : d > -.4 ? 2 : 3) + shade);
      g.beginPath(); trace(o.p, f.at);
      g.fillStyle = o.s.lit ? visor : TONES[o.s.tone][tone]; g.fill();
      for (const k of plain ? [] : f.marks) {
        if (k.text) { const [a, b, c] = k.at.map((q) => see(go(o.m, q))); g.save(); g.transform((b[0] - a[0]) / 10, (b[1] - a[1]) / 10, -(c[0] - a[0]) / 10, -(c[1] - a[1]) / 10, a[0], a[1]); face(100, BLACK, 900); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = k.colour; g.fillText(k.text, 0, 0); g.restore(); continue; }
        g.beginPath(); k.points.forEach((q, i) => { const [x, y] = see(go(o.m, q)); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath();
        g.fillStyle = k.colour === 'visor' ? visor : k.colour; g.fill();
        if (tone > 1 && k.colour !== 'visor') { g.fillStyle = `rgb(11 11 9 / ${tone === 2 ? .3 : .58})`; g.fill(); }
      }
      g.beginPath(); trace(o.p, f.at); g.strokeStyle = EDGE; g.lineWidth = width; g.stroke();
    }
  }
  const at = (x = 0, y = 0, z = 0) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
  const kept = new Map(), once = (key, make) => { if (!kept.has(key)) kept.set(key, make()); return kept.get(key); };
  // still water at height nought: what stands in it is seen again below
  const over2 = (m) => [m[0], m[1], m[2], m[3], -m[4], -m[5], -m[6], -m[7], m[8], m[9], m[10], m[11]];
  // a door with nothing behind it but light
  const DOOR = () => once('door', () => [block(-1.25, -.95, 0, 3.7, -.2, .2, { tone: 'dark' }), block(.95, 1.25, 0, 3.7, -.2, .2, { tone: 'dark' }), block(-1.25, 1.25, 3.72, 4.05, -.2, .2, { tone: 'dark' }), block(-.93, .93, 0, 3.7, -.05, .05, { lit: 1 }), block(0, 1.86, .02, 3.66, -.07, .07, { tone: 'orange', marks: [[[0, 0, 1], ['strip', .1, .86, .9, .94, 5]]] })]);
  const doorway = (x, y, z, turned, ajar) => { const [a, b, c, d, leaf] = DOOR(), m = joint(STILL, [x, y, z], [0, turned, 0]); return [...[a, b, c, d].map((s) => ({ s, m })), { s: leaf, m: joint(m, [-.93, 0, .1], [0, -ajar, 0]) }]; };
  // the time there is, on the doors, and the doors open
  const SEGMENTS = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g' };
  function digit(d, x, y, h, colour, off) {
    const w = h * .54, b = h * .13, e = b * .12, l = w - b, v = h / 2 - b / 2, bar = (dx, dy, len, down) => [[0, 0], [b / 2, -b / 2], [len - b / 2, -b / 2], [len, 0], [len - b / 2, b / 2], [b / 2, b / 2]].map(([a, c]) => (down ? [x + dx + c, y + dy + a] : [x + dx + a, y + dy + c]));
    const at = { a: bar(b / 2 + e, b / 2, l - e * 2), g: bar(b / 2 + e, h / 2, l - e * 2), d: bar(b / 2 + e, h - b / 2, l - e * 2), f: bar(b / 2, b / 2 + e, v - e * 2, 1), b: bar(w - b / 2, b / 2 + e, v - e * 2, 1), e: bar(b / 2, h / 2 + e, v - e * 2, 1), c: bar(w - b / 2, h / 2 + e, v - e * 2, 1) };
    Object.entries(at).forEach(([s, p]) => { g.fillStyle = SEGMENTS[d].includes(s) ? colour : off; g.beginPath(); p.forEach(([a, c], i) => (i ? g.lineTo(a, c) : g.moveTo(a, c))); g.fill(); });
  }
  const SERIF = '"Times New Roman", "Liberation Serif", Tinos, Times, serif';
  const card = (...a) => onto(() => cardOn(...a));
  function cardOn(text, x, y, w, h, colour = CREAM, valign = 'middle') {
    const words = text.toUpperCase().split(/\s+/).filter(Boolean); if (!words.length) return;
    face(100, SERIF, 700); const wide = (s) => g.measureText(s).width; let best = null;
    for (let n = 1; n <= Math.min(4, words.length); n++) {
      const goal = wide(words.join(' ')) / n, lines = ['']; words.forEach((q) => { const now = lines[lines.length - 1], next = now ? `${now} ${q}` : q; if (now && lines.length < n && wide(next) > goal * 1.15) lines.push(q); else lines[lines.length - 1] = next; });
      let size = lines.map((s) => Math.min(h * .75, 100 * w / (wide(s) * .56))); const all = size.reduce((a, b) => a + b, 0) * .74, k = Math.min(1, h / all); size = size.map((s) => s * k);
      const low = Math.min(...size); if (!best || low > best.low * 1.04) best = { low, lines, size };
    }
    const all = best.size.reduce((a, b) => a + b, 0) * .74; let top = valign === 'top' ? y : valign === 'bottom' ? y + h - all : y + (h - all) / 2;
    best.lines.forEach((s, i) => { const z = best.size[i]; g.save(); face(z, SERIF, 700); g.translate(x, top + z * .69); g.scale(Math.min(.86, w / g.measureText(s).width), 1); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = colour; if (!i) card.top = top + z * .02; careful(0, -z * .8, g.measureText(s).width, z * .95, 1.25 - z / U / 20); g.fillText(s, 0, 0); g.restore(); top += z * .74; }); return top;
  }
  const horizon = () => { const f = unit([Z[0], 0, Z[2]]); return CY - dot(f, Y) / dot(f, Z) * K; };
  // what sleeps under the hill
  const SHAPE = [[-1.3, 2], [-1.22, .62], [-1.16, -.02], [-1.02, -.16], [-.86, .02], [-.8, .4], [-.52, .32], [-.37, .14], [-.35, -.14], [-.2, -.33], [.2, -.33], [.35, -.14], [.37, .14], [.52, .32], [.8, .4], [.86, .02], [1.02, -.16], [1.16, -.02], [1.22, .62], [1.3, 2]];
  const shape = (x, y, s) => { g.beginPath(); SHAPE.forEach(([a, b], i) => (i ? g.lineTo(x + a * s, y + b * s) : g.moveTo(x + a * s, y + b * s))); g.closePath(); };

  /* ---- small helpers of the pictures ---- */
  const BLK = '#0a0a0a', RED = '#a92318', RUST = '#5b140e', WINE = '#43131f', TEAL = '#0e4249', ACID = '#d3cf45', SAND = '#dfd2a2', PALE = '#efe4b4', FIRE = '#e07a1f', NIGHT = '#141c38', DUSK = '#150d22';
  const same = (a) => ({ cream: a, dark: a, orange: a, khaki: a });
  function mass(list, tones, light, visor = PALE) { const was = { ...TONES }; Object.assign(TONES, tones); render(list, { light, visor }); Object.keys(TONES).forEach((k) => delete TONES[k]); Object.assign(TONES, was); }
  const poly = (colour, ...p) => { g.fillStyle = colour; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  const round = (x, y, r, colour) => { g.fillStyle = colour; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.fill(); };
  const box = (x, y, w, h, colour) => { g.fillStyle = colour; g.fillRect(x, y, w, h); };
  // words that are not there, and then are
  const slam = (t, from, x, y, draw) => { if (t >= from) draw(); };
  // a crack: never the same width twice
  function crack(x0, y0, x1, y1, w, seed, colour) {
    const n = 13, up = [], low = [], dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    for (let i = 0; i <= n; i++) { const k = i / n, bend = (rnd(seed + i) - .5) * w * .9, s = w * Math.sin(Math.PI * clamp(k * .94 + .03)) ** .6, a = s * (.35 + rnd(seed + i * 3.3) * .8), b = s * (.2 + rnd(seed + i * 5.1) * .6), x = x0 + dx * k, y = y0 + dy * k; up.push([x + nx * (bend + a), y + ny * (bend + a)]); low.unshift([x + nx * (bend - b), y + ny * (bend - b)]); }
    poly(colour, ...up, ...low);
  }
  // somebody very small: a long coat, a hood, a lamp. Never seen to move
  function figure(x, y, h, { lamp = '', way = 1, colour = BLK } = {}) {
    [[[-.06, .84], [-.14, .76], [-.155, .45], [-.19, 0], [-.02, .02], [0, .3], [.03, .02], [.17, 0], [.145, .45], [.135, .76], [.06, .84]], [[-.075, .82], [-.085, .92], [-.03, 1.03], [.05, 1], [.08, .9], [.07, .82]]].forEach((list) => poly(colour, ...list.map(([a, b]) => [x + a * h * way, y - b * h])));
    if (lamp) box(x + h * .24 * way - h * .05, y - h * .42, h * .1, h * .15, lamp);
  }
  function halo(x, y, r, tilt, colour, front) { g.save(); g.translate(x, y); g.rotate(tilt); g.beginPath(); g.rect(-r * 3, front ? 0 : -r * 3, r * 6, r * 3); g.clip(); [[1.42, 1.78, 1], [1.86, 2.08, .6]].forEach(([a, b, k]) => { g.globalAlpha = k; g.fillStyle = colour; g.beginPath(); g.ellipse(0, 0, r * b, r * b * .2, 0, 0, 7); g.moveTo(r * a, 0); g.ellipse(0, 0, r * a, r * a * .17, .01, 0, 7); g.fill('evenodd'); }); g.restore(); }
  function globe(x, y, r, colour, shade, t = 0) {
    round(x, y, r, colour); g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); g.translate(x, y); g.rotate(-.34); g.fillStyle = shade;
    [[-.72, .05], [-.4, .12], [-.1, .04], [.18, .2], [.5, .07]].forEach(([a, h], i) => g.fillRect(-r + (rnd(i) * .3 - t * .12 * (.4 + rnd(i + 4))) * r + .1 * r, a * r, r * 2.6, h * r));
    g.rotate(.34); g.fillStyle = BLK; g.beginPath(); g.rect(-r * 2, -r * 2, r * 4, r * 4); g.moveTo(-r * .42 + r * 1.05, -r * .36); g.arc(-r * .42, -r * .36, r * 1.05, 0, 7); g.fill('evenodd'); g.restore();
  }
  function beam(x, y, h, w, lean, colour) { g.save(); g.translate(x, y); g.rotate(lean); poly(colour, [-w, 0], [-w * .72, -h * .7 + w * .7], [-h * .24, -h * .7 + w * .62], [-h * .25, -h * .7 - w * .5], [-w * .66, -h * .7 - w * .6], [-w * .45, -h], [w * .5, -h * .985], [w * .62, -h * .7 - w * .75], [h * .27, -h * .7 - w * .5], [h * .255, -h * .7 + w * .6], [w * .8, -h * .7 + w * .8], [w * 1.1, 0]); g.restore(); }

  /* ---- the scenes. Each is drawn at k from 0 to 1, after t seconds, and gives back the ink that shows where the black has slipped ---- */
  // a black room, one small lamp, and then a crack of light
  function wake(k, t) {
    const up = tall(), wide = clamp((t - 1.8) / .75), down = wide ** 3 * H * .4, fy = H * .77 + down, cy = H * .42, blink = t > 1.14 && t < 1.24 ? .35 : 1, open = ease((t - 1) / .45) * blink, w = 1.7 * U * open * (2.6 * H / (1.7 * U)) ** (wide ** 1.4), half = W * lerp(.44, 1.4, wide);
    ground(BLK);
    if (open > 0) { crack(W / 2 - half * (wide ? 1 : open), cy + U, W / 2 + half * (wide ? 1 : open), cy - U, w * 1.9, 11, RED); if (wide < .8) crack(W / 2 - half * open * .96, cy + U, W / 2 + half * open * .96, cy - U, Math.min(w, 5 * U) * (1 - wide / .8), 11, PALE); }
    box(0, fy, W, H, BLK); if (open > 0) poly(wide > .1 ? RED : RUST, [W * .5 - W * .3 * open, fy], [W * .5 + W * .3 * open, fy], [W * .5 + W * .52 * open, H + down], [W * .5 - W * .52 * open, H + down]);
    const x = W * .5; if (open > .3) poly(BLK, [x - U, fy + 2.5 * U], [x + 2 * U, fy + 2.5 * U], [x + 9 * U, H + down], [x - 6 * U, H + down]); figure(x, fy + 3 * U, 11 * U, { walk: t < 1.2 ? t : 0, lamp: FIRE });
    const n = D.open + D.done; if (wide < .3) [`${n} TASK${n === 1 ? '' : 'S'}`, `${D.projects.length} PROJECT${D.projects.length === 1 ? '' : 'S'}`, `${D.stepsDone || D.done} ${D.stepsDone ? 'STEP' : 'TASK'}${(D.stepsDone || D.done) === 1 ? '' : 'S'} DONE`].forEach((s, i) => { if (t > .25 + i * .22) say(s, 7 * U, up ? 12 * U + i * 7 * U : H - 19 * U + i * 6 * U + down, 5 * U, SAND); });
    return RUST;
  }
  // the day, on red
  function day(k, t) {
    const up = tall(), m = up ? 6 * U : 11 * U, y = H * (up ? .3 : .1), [week, ...rest] = D.date.split(', '); ground(RED);
    card(D.episode.replace(':', ' '), m, y, W - m * 2, 38 * U, BLK, 'bottom'); slam(t, .3, m, y + 60 * U, () => card(week, m, y + 41 * U, (W - m * 2) * (up ? 1 : .6), 34 * U, SAND, 'top'), .3);
    if (t > .5) say(rest.join(', ').toUpperCase(), up ? m : m + (W - m * 2) * .64, y + (up ? 71 : 54) * U, 5.6 * U, BLK); hazard(-W * .1, H - 11 * U, W * 1.2, 6 * U, 0, BLK, RED, 8 * U); return RUST;
  }
  // a slab for every project comes up out of a red sea
  function sea(k, t) {
    const up = tall(), n = Math.min(6, D.projects.length), most = Math.max(1, ...D.projects.map((p) => p.parts.length)), a = lerp(-.12, .08, k), when = (i) => .2 + i * Math.min(.4, 1.9 / n);
    camera([Math.sin(a) * 28 + 1, 3.6, Math.cos(a) * 28], [0, 5, 0], up ? .9 : 1.12, .02, up ? .5 : .56, up ? .76 : .66); const hy = horizon(); ground(WINE); round(W * (up ? .56 : .7), hy + lerp(20, -12, ease(k * 1.2)) * U, 33 * U, '#d2701f'); box(-9, hy, W + 18, H, RED);
    const list = D.projects.slice(0, n).map((p, i) => { const rise = over((t - when(i)) / .5), h = (4 + p.parts.length / most * 11) * rise - .9 * (1 - M) * [1, .7, 1.2][i % 3], x = lerp(up ? -6.6 : -4.5, up ? 6.6 : 13.5, n === 1 ? .6 : i / (n - 1)), z = -7 + ((i * 2) % 3) * 3.4, sway = i % 2 ? .05 : -.06; return h > .1 && t > when(i) ? { x, z, v: t - when(i), s: block(-1.7, 1.7, -.3, h, -1.1, 1.1, {}), m: joint(STILL, [x, 0, z], [sway, .5 + sway * 3, [.13, -.07, .1, -.12, .05, -.09][i]]) } : null; }).filter(Boolean);
    const top = g; g = SPARE; g.clearRect(0, 0, W, H); mass(list.map((o) => ({ s: o.s, m: over2(o.m) })), same([RUST, RUST, RUST, RUST]), [-.7, .4, .4]); g = top;
    const row = Math.max(2, Math.round(1.3 * U)); for (let y = Math.floor(hy), j = 0; y < H; y += row, j++) g.drawImage(SPARE.canvas, 0, y, W, Math.min(row, H - y), Math.sin(j * .8 - SEC * 1.5) * (.25 + j * .012) * U, y, W, Math.min(row, H - y));
 box(-9, H * .985, W + 18, H, RED); mass(list, same([SAND, '#17120f', BLK, BLK]), [-.8, .25, .1]);
    for (let i = 0; i < 18; i++) { const w = (6 + rnd(i + 8) * 26) * U, v = Math.sin(SEC * 1.3 + i * 2.1); box((rnd(i) * (W + w * 2) + t * (2 + rnd(i + 3) * 5) * U) % (W + w) - w + v * U, hy + rnd(i + 30) ** 1.5 * (H - hy), w * (1 + v * .07), (.4 + rnd(i + 5) * .8) * U, RUST); }
    list.forEach((o, i) => { if (o.v > .55) return; const [x, y] = see([o.x, 0, o.z + 1.6]), v = o.v / .55; for (let j = -3; j <= 3; j++) { const e = x + j * (2.2 + v * 2.4) * U, h = Math.sin(Math.PI * v) * (13 - Math.abs(j) * 3) * U * (.6 + rnd(i * 9 + j + 4) * .6); poly(SAND, [e - U, y + U], [e + j * .8 * U, y - h], [e + U, y + U]); } });
    const size = Math.min(13, (up ? 44 : 52) / n) * U; D.projects.slice(0, n).forEach((p, i) => slam(t, when(i) + .28, 7 * U, (7 + size / U * i) * U, () => card(p.name, 7 * U, 7 * U + i * size * .9, up ? W - 14 * U : 74 * U, size * .8, SAND, 'top')));
    const fx = W * lerp(up ? .12 : .16, up ? .24 : .3, k), fy = hy + 17 * U; figure(fx, fy, 10 * U, { walk: t, lamp: '' }); box(fx - 5 * U, fy - .6 * U, 10 * U, 1.4 * U, RED); box(fx - 5 * U, fy - .7 * U, 10 * U, .5 * U, SAND); return '#d2701f';
  }
  // each task is a step in its own colour, and the last one has a door on it
  const STEP = .6;
  function stair(k, t) {
    const list = D.urgent.slice(0, 7), n = list.length, i = Math.min(n - 1, Math.floor(t / STEP)), q = t - i * STEP, p = list[i], up = tall(), climb = clamp((i + ease(q / .4)) / 7), a = -.38 + t * .03, spot = (j) => [(j - 2.6) * 1.75, 6 - j * 2.3], high = (j) => 1 + j * 1.15;
    camera([Math.sin(a) * 22, 5.8 + climb * 2.8, Math.cos(a) * 22], [0, 2.8 + climb * 1.9, 0], up ? .98 : 1.3, .02, up ? .5 : .69, up ? .72 : .6); const hy = horizon(), [dx, dz] = spot(n - 1), last = i === n - 1 ? q : -1, grow = over((last - .3) / .3); ground(TEAL);
    const d = see([dx, high(n - 1) + 2, dz]); round(d[0] + 5 * U, Math.min(d[1], hy) + lerp(16, 0, climb) * U, 20 * U, SAND); box(-9, hy, W + 18, H, BLK); const tones = { ...same([BLK, BLK, BLK, BLK]) };
    const solids = list.slice(0, i + 1).map((o, j) => { const c = COLOUR[o.key], v = [1, 3, 5].map((e) => parseInt(c.slice(e, e + 2), 16)), mix = (e) => `rgb(${v.map((r) => Math.round(r * e + 12)).join(' ')})`, f = Math.max(.03, j === i ? over(q / .28) : 1) - ((n > 5 ? [2, 4] : [n - 2]).includes(j) ? (1 - M) * .75 / high(j) : 0); TONES[c] = tones[c] = [c, mix(.34), mix(.2), BLK]; return { s: once(`step ${j}`, () => wheel('y', ...spot(j), 2.05, 0, high(j), { tone: c }, 6)), m: [1, 0, 0, 0, 0, f, 0, 0, 0, 0, 1, 0] }; });
    const gate = last > .3 ? doorway(dx, high(n - 1), dz, a, .2 + (last - .3) * 1.8).map((o) => { const m = [...o.m]; m[4] *= grow; m[5] *= grow; m[6] *= grow; m[7] = high(n - 1) + (m[7] - high(n - 1)) * grow; return { s: o.s, m }; }) : []; mass([...solids, ...gate], tones, [-.62, .78, .1]); Object.keys(tones).forEach((c) => { if (c[0] === '#') delete TONES[c]; });
    const jump = clamp((q - .2) / .22), from = Math.max(0, i - 1), A = [spot(from)[0], high(from), spot(from)[1]], B = [spot(i)[0], high(i), spot(i)[1]], at3 = i ? A.map((v, e) => lerp(v, B[e], jump)) : B; if (i || q > .2) { if (i) at3[1] += Math.sin(Math.PI * jump) * 1.3; const e = last > .3 ? .9 * ease((last - .3) / .3) : 0, s = see([at3[0] + Math.sin(a) * e - e * .8, at3[1], at3[2] + Math.cos(a) * e]); figure(s[0], s[1], 1.6 * K / s[2], { walk: 0 }); }
    const w = up ? W - 14 * U : 76 * U, y = up ? 8 * U : H * .1; slam(q, 0, 7 * U, y, () => card(p.name, 7 * U, y, w, 32 * U, SAND, 'top'), .14); const py = up ? 42 * U : H * .1 + 35 * U, pw = plate(p.label.toUpperCase(), 7 * U, py, 5.6 * U, COLOUR[p.key], BLK); say(short(fact(p), w - pw - 3 * U, 5.6 * U), 7 * U + pw + 2.5 * U, py + 5.8 * U, 5.6 * U, SAND);
    say(short(p.project.toUpperCase(), up ? W * .6 : 70 * U, 5 * U), 7 * U, up ? py + 14.5 * U : H - 7 * U, 5 * U, '#5b9196'); say(`${i + 1} OF ${D.urgent.length}`, W - 7 * U, H - 7 * U, 5 * U, '#5b9196', 'right'); return '#2c6d72';
  }
  // inside the number of days, and then outside it
  function time(k, t) {
    const up = tall(), late = D.time.late, now = Math.max(0, D.time.n + (late ? -1 : 1) * k), text = String(now).padStart(3, '0').slice(-4), n = text.length, out = both((t - .25) / 1.25), h = Math.min(up ? 36 : 60, (W / U - 14) / (n * .7 - .16)) * U, s = lerp(3, 1, out) * 1, wide = h * (n * .7 - .16); ground('#cc7420');
    g.save(); g.translate(W / 2, H * lerp(.5, .43, out)); g.rotate(lerp(-.13, 0, out)); g.scale(s, s); g.translate(-(wide / 2 - h * .35) * (1 - out), 0); [...text].forEach((d, j) => digit(d, -wide / 2 + j * h * .7, -h / 2, h, BLK, '#b3651c')); g.restore();
    const y = H - (up ? 23 : 14) * U * ease((t - .95) / .25), z = 5.8 * U; hazard(-9, y - 7 * U * ease((t - .95) / .25), W + 18, 7 * U, t * 14 * U, BLK, '#cc7420', 9 * U); box(0, y, W, H, BLK); say(late ? 'TIME OVERRUN' : 'TIME REMAINING', 7 * U, y + 9 * U, z, SAND); if (up) say(short(D.time.words.toUpperCase(), W - 14 * U, z), 7 * U, y + 17.5 * U, z, FIRE); else say(short(D.time.words.toUpperCase(), W * .55, z), W - 7 * U, y + 9 * U, z, FIRE, 'right'); return RUST;
  }
  // a crooked cross of light for every step that is finished
  function crosses(k, t) {
    const up = tall(), hy = H * .68, total = D.stepsDone || D.done, n = Math.min(up ? 3 : 7, total), order = (i) => (n < 3 ? i + .3 : (i * (n % 3 ? 3 : 2) + 1) % n), gap = Math.min(.32, 1.7 / n), hit = (i) => .45 + i * gap, lit = [0, n - 1].some((i) => t >= hit(i) && t < hit(i) + .09), wave = (y, seed, colour) => poly(colour, [0, H * y], [W * .3, H * (y - .03)], [W * .62, H * (y + .02 - seed * .01)], [W, H * (y - .05)], [W, H], [0, H]);
    ground(lit ? '#7b2f6c' : '#1f1236'); wave(.42 - t * .012, 0, lit ? '#a8478a' : '#4a2468'); wave(.58 - t * .006, 1, lit ? '#d3789a' : '#7b2f6c');
    const seen = () => { for (let i = 0; i < n; i++) { const v = t - hit(i); if (v < 0) continue; const h = (up ? 27 : 32) * (1 + rnd(i + 9) * .95) * U * over(v / .22), w = (1.2 + rnd(i + 3) * 1.4) * U * (1 + 1.6 * (1 - ease(v / .3))); beam(W * lerp(up ? .27 : .08, up ? .73 : .59, n === 1 ? .6 : (order(i) + (rnd(i + 2) - .5) * .5) / Math.max(1, n - 1)), hy + U + M * 7 * U, h, w, (rnd(i + 4) - .5) * .14, v < .07 ? PALE : ACID); } };
    seen(); box(0, hy, W, H, BLK); const top = g; g = SPARE; g.clearRect(0, 0, W, H); g.save(); g.translate(0, hy * 2); g.scale(1, -1); seen(); g.restore(); g = top;
    for (let y = 0, j = 0; y < H - hy; j++) { const q = (1.6 + y / U * .1) * U, tall2 = q * (.25 + rnd(j + 50) * .35); if (hy + y + tall2 < H) g.drawImage(SPARE.canvas, 0, hy + y, W, tall2, Math.sin(j * .75 - SEC * 1.6) * (.3 + j * .02) * U, hy + y, W, tall2); y += q; }
    const step = Math.floor(clamp((t - .45) / gap + 1, 0, n)), count = Math.round(total * step / n), one = count === 1, words = D.stepsDone ? (one ? 'STEP DONE' : 'STEPS DONE') : one ? 'TASK DONE' : 'TASKS DONE'; figure(W * (up ? .1 : .88), hy + 2 * U, 10 * U, { way: -1 }); if (!step) return '#7b2f6c'; face(5.8 * U); const ww = g.measureText(words).width; if (up) box(W - ww - 40 * U, H - 28 * U, W, H, BLK); say(words, W - 7 * U, H - 6 * U, 5.8 * U, SAND, 'right'); onto(() => { face(27 * U, SERIF, 700); g.translate(W - 10 * U - ww, H - 6 * U); g.scale(.7, 1); g.textAlign = 'right'; g.fillStyle = ACID; g.fillText(String(count), 0, 0); }); return '#7b2f6c';
  }
  // a planet, far too close, with the name of what comes first
  function planet(k, t) {
    const up = tall(), p = D.top, r = lerp(up ? 24 : 34, up ? 34 : 45, ease(k)) * U, x = W * (up ? .62 : lerp(.8, .78, ease(k))), y = H * (up ? .68 : lerp(.7, .61, ease(k))), tilt = -.34; ground(DUSK);
    halo(x, y, r, tilt, SAND, false); globe(x, y, r, '#cf6418', '#7a2a12', t); const a = 2.1 - t * .22, q = [Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.6 * .19]; halo(x, y, r, tilt, SAND, true); figure(x + q[0] * Math.cos(tilt) - q[1] * Math.sin(tilt), y + q[0] * Math.sin(tilt) + q[1] * Math.cos(tilt), 8 * U, { walk: t });
    for (let i = 0; i < 9; i++) { const s = (.8 + rnd(i + 2) * 3) * U, px = (rnd(i + 6) * W * 1.3 - t * (6 + rnd(i) * 22) * U + W * 1.3) % (W * 1.3) - W * .1, py = rnd(i + 41) * H; if (up ? py < H * .45 : px < W * .52) continue; poly(i % 2 ? '#3a2a4e' : '#7a2a12', ...[0, 1, 2, 3, 4].map((j) => [px + Math.cos(j * 1.26 + i + t) * s * (.5 + rnd(i * 7 + j)), py + Math.sin(j * 1.26 + i + t) * s * (.5 + rnd(i * 9 + j))])); }
    const w = up ? W - 14 * U : 74 * U, pw = plate((p.label || 'NEXT').toUpperCase(), 7 * U, 9 * U, 5.8 * U, COLOUR[p.key] || SAND, BLK); if (p.unit) say(short(fact(p), w - pw - 3 * U, 5.6 * U), 7 * U + pw + 2.5 * U, 15 * U, 5.6 * U, '#a08cab'); slam(t, .35, 7 * U, 22 * U, () => card(p.name, 7 * U, 21 * U, w, 48 * U, SAND, 'top')); return '#7a2a12';
  }
  // one name on a card
  function named(i) {
    const up = tall(), m = up ? 5 * U : 9 * U, a = D.projects.map((x) => x.name), b = D.urgent.map((x) => x.name), list = i % 2 && b.length ? b : a.length ? a : b, [back, ink] = [[BLK, SAND], [RED, BLK], [BLK, FIRE], [TEAL, SAND], ['#1f1236', ACID]][i % 5];
    ground(back); card(list[(i >> 1) % list.length] || 'Goal Setter', m, H * .1, W - m * 2, H * .8, ink); return RUST;
  }
  // the very next step, and the door it is behind
  function next(k, t) {
    const up = tall(), hy = H * (up ? .78 : .74), p = D.top, shut = both((t - 2.05) / .35), x = W * (up ? .56 : .75), w = (up ? 12 : 11) * U, h = 37 * U, by = hy + 6 * U, L = x - w, R = x - w + w * 2 * (1 - shut); ground(RED); poly('#7e170f', [0, H * (hy / H - .24)], [W * .25, hy - H * .27], [W * .5, hy - H * .21], [W, hy - H * .3], [W, H], [0, H]); box(0, hy, W, H, BLK);
    const far = H * 1.03 - by; if (R - L > .5) poly(SAND, [L, by], [R, by], [R + far * 1.7 * (1 - shut * .6), by + far], [L + far * .3, by + far]); poly(BLK, [x - w - 2 * U, by], [x - w - 2 * U, by - h - 2 * U], [x + w + 2 * U, by - h - 2 * U], [x + w + 2 * U, by]); if (R - L > .5) box(L, by - h, R - L, h, PALE);
    const go = both((t - .2) / 1.6), fx = lerp(x + 13 * U, x, go), fy = lerp(by + far * .42, by + .4 * U, go), fh = lerp(17, 13, go) * U * (1 - clamp((t - 1.85) / .25)); if (fh > U) { figure(fx, fy, fh, { walk: go > 0 && go < 1 ? t : 0, way: -1 }); }
    const m = 7 * U, z = 5.2 * U; slam(t, .12, m, 11 * U, () => card(p.step || p.name, m, 9 * U, up ? W - m * 2 : 78 * U, up ? 62 * U : 52 * U, BLK, 'top'), .3); if (up) [p.step ? p.name : '', p.project].filter(Boolean).forEach((q, i, l) => say(short(q.toUpperCase(), 32 * U, z), m, H - (l.length - i) * 7 * U, z, SAND)); else say(short(((p.step ? p.name + '  /  ' : '') + p.project).toUpperCase(), W * .5, z), m, H - 7 * U, z, SAND); return FIRE;
  }
  // the title. It looks back once, and shuts
  function name(k, t) {
    const up = tall(), x = W * (up ? .56 : .73), y = H * (up ? .66 : .46), r = (up ? 27 : 40) * U * (1.12 - .12 * ease(t / 1.4)), tilt = -.42 + (1 - ease(t / 1.6)) * .2, o = ease((t - 1.75) / .14) * (t > 2.05 && t < 2.13 ? .25 : 1); ground(BLK); halo(x, y, r, tilt, SAND, false); globe(x, y, r, RED, RUST, t); halo(x, y, r, tilt, SAND, true);
    if (o > 0) crack(x - r * .84, y + r * .02, x + r * .5, y - r * .16, 2.6 * U, 23, PALE);
    const m = 7 * U, w = up ? W - m * 2 : 64 * U; slam(t, .15, m, H * .3, () => card('Goal', m, up ? 9 * U : H * .12, w, 44 * U, SAND, 'top')); slam(t, .5, m, H * .5, () => card('Setter', m, up ? 36 * U : H * .12 + 34 * U, w, 44 * U, SAND, 'top'));
    const z = 5 * U; if (t > .8) { say(D.episode.replace(':', ' '), m, H - (up ? 14 : 7) * U, z, FIRE); face(z); const e = up ? 0 : g.measureText(D.episode.replace(':', ' ')).width + 5 * U; say(short(`${D.open ? 'NEXT: ' : ''}${D.top.name.toUpperCase()}`, W - m * 2 - e, z), m + e, H - 7 * U, z, SAND); }
    const shut = both((t - 3.15) / .28); if (shut > 0) { box(0, 0, W, H * .5 * shut + 1, BLK); box(0, H - H * .5 * shut - 1, W, H, BLK); } return RUST;
  }

  /* ---- one place for each state a task can be in. It is only visited when there is a task like that ---- */
  // the name of the state, and the tasks in it
  function sign(t, word, list, { ink = SAND, note = ink, w = tall() ? W - 14 * U : 74 * U, y = 8 * U, say2 = fact, row = tall() ? W - 14 * U : 92 * U } = {}) {
    const x = 7 * U, z = (tall() ? 5 : 5.8) * U, end = careful2(() => card(word, x, y, w, 30 * U, 'rgb(0 0 0 / 0)', 'top')); slam(t, .06, x, y + 10 * U, () => card(word, x, y, w, 30 * U, ink, 'top'), .3);
    list.slice(0, 4).forEach((p, i) => { if (t > .32 + i * .13) { const f = say2(p); face(z); const room = row - g.measureText(f).width - 3 * U; const name = short(p.name.toUpperCase(), room, z); say(name, x, end + (8 + i * 7.6) * U, z, note); face(z); say(f, x + g.measureText(name).width + 3 * U, end + (8 + i * 7.6) * U, z, ink === note ? note : ink); } });
    if (list.length > 4 && t > .9) say(`AND ${list.length - 4} MORE`, x, end + 38.4 * U, z, note);
  }
  const careful2 = (f) => { const n = SMALL.length, end = f(); SMALL.length = n; return end; }, side = () => W * (tall() ? .5 : .72);
  // past its date: the sea has come up over its name
  function overdue(t, list) {
    const up = tall(), p = list[0], m = 7 * U, ly = H * lerp(.93, up ? .62 : .6, ease(t / 1.7)), wave = (x) => ly + Math.sin(x / U * .16 + t * 4) * .9 * U + Math.sin(x / U * .07 - t * 3) * U + Math.sin(x / U * .12 - SEC * 1.4) * .5 * U, letters = (c) => inline(() => card(p.name, m, up ? H * .3 : H * .26, W - m * 2, H * (up ? .5 : .62), c, 'bottom')); ground(BLK);
    hazard(-9, 0, W + 18, 7 * U, 0, COLOUR.black, BLK, 8 * U); letters(SAND); const top = card.top;
    const pts = []; for (let x = -U; x <= W + 3 * U; x += 3 * U) pts.push([x, wave(x)]); poly(RED, ...pts, [W + 9, H + 9], [-9, H + 9]); g.save(); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y + U) : g.moveTo(x, y + U))); g.lineTo(W + 9, H + 9); g.lineTo(-9, H + 9); g.clip(); for (let y = ly - 2 * U, j = 0; y < H; j++, y += 2.4 * U) { g.save(); g.beginPath(); g.rect(-9, y, W + 18, 2.5 * U); g.clip(); g.translate((Math.sin(j * .9 + t * 5) * 1.4 + Math.sin(j * .7 - SEC * 1.5) * .5) * U, 0); letters(RUST); g.restore(); } g.restore();
    figure(m + 13 * U, top + .6 * U, 10 * U, { colour: '#c43226' }); const z = (up ? 5.8 : 7) * U, pw = plate('OVERDUE', m, 10 * U, z, COLOUR.black, BLK); say(short(fact(p), W - m * 2 - pw - 3 * U, z), m + pw + 3 * U, 10 * U + z * 1.04, z, SAND); list.slice(1, up ? 3 : 4).forEach((q, i) => { if (t > .3 + i * .15) say(short(`${q.name.toUpperCase()}   ${fact(q)}`, W - m * 2, 5 * U), up ? m : W - m, (up ? 27 : 16) * U + i * 6.6 * U, 5 * U, COLOUR.black, up ? 'left' : 'right'); }); return RUST;
  }
  // more work than days: it runs, and the door gets further away
  function behind(t, list) {
    const up = tall(), vx = W * (up ? .56 : .72), vy = H * (up ? .56 : .5), dh = lerp(42, 11, ease(t / 1.9)) * lerp(1.25, .8, M) * U; ground('#2c0b13'); poly('#7e170f', [vx, vy], [W * 1.6, H * 1.05], [W * -.6, H * 1.05]); box(0, 0, W, vy + dh * .06, '#2c0b13');
    for (let i = 0; i < 12; i++) { const a = (i * 2 - (t * 9) % 2 + 24) % 24 / 24, b = a + 1 / 24, q = (v) => vy + dh * .06 + (H * 1.05 - vy) * v ** 2.4, ex = (y, s) => vx + s * (y - vy) * 1.55; if (a <= 0) continue; const y0 = q(a), y1 = q(Math.min(1, b)); poly(RED, [ex(y0, -1), y0], [ex(y0, 1), y0], [ex(y1, 1), y1], [ex(y1, -1), y1]); }
    poly(BLK, [vx - dh * .3, vy + dh * .08], [vx - dh * .3, vy - dh], [vx + dh * .3, vy - dh], [vx + dh * .3, vy + dh * .08]); box(vx - dh * .23, vy - dh * .93, dh * .46, dh * 1.01, PALE); const fy = H * (up ? .9 : .93), fx = vx - 3 * U + 0; figure(fx, fy, 17 * U, {}); sign(t, 'Behind', list, { ink: SAND, note: '#ff8a7c' }); return FIRE;
  }
  // today: a lamp turns, and finds you
  function now(t, list) {
    const up = tall(), x = side() + (up ? 12 : 10) * U, y = H * (up ? .5 : .36), a = 3.3 - t * .62 + lerp(.24, -.02, M), gy = H * .84; ground(BLK); poly('#2a1214', [0, gy], [W * .3, gy - 3 * U], [W * .6, gy], [W, gy - 5 * U], [W, H], [0, H]);
    [Math.PI, 0].forEach((q) => { const w = .2, e = a + q, far = 260 * U, near = (c, d) => poly(c, [x, y], [x + Math.cos(e - d) * far, y + Math.sin(e - d) * far], [x + Math.cos(e + d) * far, y + Math.sin(e + d) * far]); near(q ? '#5e1712' : '#8a231a', w); if (!q) near('#c23a2e', w * .6); });
    poly('#2a1214', [x - 7 * U, y + 9 * U], [x + 7 * U, y + 9 * U], [x + 13 * U, H], [x - 13 * U, H]); hazard(x - 10 * U, y + 9 * U, 20 * U, 4 * U, t * 20 * U, COLOUR.red, BLK, 5 * U); g.fillStyle = COLOUR.red; hexagon(x, y, 11 * U, a); g.fill(); g.fillStyle = PALE; hexagon(x, y, 5.5 * U, a); g.fill();
    figure(x - (up ? 34 : 46 - t * 6) * U, gy + 4 * U, 17 * U, { walk: t, lamp: FIRE }); sign(t, list[0].label, list, { ink: SAND, note: '#ff9d92' }); return RUST;
  }
  // not a day to lose: two walls close, a notch at a time
  function tight(t, list) {
    const up = tall(), step = [.25, .75, 1.25].reduce((s, a) => s + over((t - a) / .16) / 3, 0), notch = clamp((SEC - 1) / .5) ** 2, gap = (lerp(up ? 58 : 50, 15, step) + 8 * (1 - notch)) * U, x = W * (up ? .5 : .7) + 0, hit = [.25, .75, 1.25].some((a) => t > a + .06 && t < a + .16) ? Math.sin(t * 160) * .8 * U : SEC >= 1.5 && SEC < 1.58 ? .4 * U : 0, top = up ? H * .4 : 0, fl = H * .88; g.translate(hit, 0); ground(ORANGE); round(x, H * .5, 24 * U, PALE); box(-W, fl, W * 3, H, BLK);
    [-1, 1].forEach((s) => { const e = x + s * gap / 2; box(s < 0 ? -W : e, top, s < 0 ? e + W : W * 2, H, '#17130c'); g.save(); g.translate(e + (s < 0 ? -7 * U : 0), top); g.beginPath(); g.rect(0, 0, 7 * U, H); g.clip(); g.fillStyle = BLK; g.fillRect(0, 0, 7 * U, H); g.fillStyle = ORANGE; for (let y = -16 * U; y < H; y += 16 * U) { g.beginPath(); g.moveTo(0, y + 8 * U); g.lineTo(7 * U, y + 8 * U - 5 * U * s); g.lineTo(7 * U, y + 16 * U - 5 * U * s); g.lineTo(0, y + 16 * U); g.fill(); } g.restore(); });
    if (up) box(-W, 0, W * 3, top + 1, '#17130c'); figure(x, fl + .5 * U, 21 * U, {}); sign(t, list[0].label, list, { ink: ORANGE, note: SAND, w: up ? W - 14 * U : 76 * U, row: up ? W - 14 * U : 84 * U }); return '#7a4200';
  }
  // nobody has touched it: ash comes down until only the hat is left
  function stale(t, list) {
    const up = tall(), p = list[0], x = side() + 6 * U, pile = ease(t / 1.9), base = H * lerp(.93, up ? .84 : .8, pile), dune = (c, y, a, seed) => { const pts = []; for (let i = -1; i <= 13; i++) pts.push([W * i / 12, y - Math.sin(i * .8 + seed) * a * U - rnd(i + seed) * 1.5 * U]); poly(c, ...pts, [W * 1.1, H + 9], [-W * .1, H + 9]); }; ground('#2a2631'); round(x + 6 * U, H * (up ? .53 : .36), 25 * U, '#4a4456'); round(x + 6 * U, H * (up ? .53 : .36), 21 * U, BLK);
    dune('#4a4456', base - 8 * U, 4, 1); const fy = H * .93; g.save(); g.translate(x - 16 * U, fy); g.scale(1.15, 1); figure(0, 0, 30 * U, { colour: '#14121a' }); g.restore(); poly('#8a8296', [x - 21.2 * U, fy - 22.4 * U], [x - 18.4 * U, fy - 25.6 * U], [x - 13.4 * U, fy - 25.6 * U], [x - 10.8 * U, fy - 22.4 * U]);
    dune('#6d6578', base, 3, 4); dune('#8a8296', base + 9 * U, 3, 8); for (let i = 0; i < 46; i++) { let s = (.6 + rnd(i) * 1.3) * U; const fx = rnd(i + 3) * W + Math.sin(t * 1.4 + SEC * .5 + i) * 3 * U, y = (rnd(i + 11) * H * 1.1 + (t + SEC * .36) * (10 + rnd(i + 5) * 12) * U) % (H * 1.1) - 5 * U; if (rnd(i + 3) * W < (up ? W : 104 * U)) s *= clamp((y - H * .45) / (7 * U)); if (s <= 0) continue; poly(i % 3 ? '#8a8296' : SAND, [fx - s, y], [fx, y - s * .7], [fx + s, y + s * .2], [fx, y + s * .8]); }
    sign(t, 'Gone stale', list, { ink: SAND, note: '#b3aabf', say2: (q) => `${q.quiet} DAYS${up ? '' : ' UNTOUCHED'}` }); return '#6d6578';
  }
  // nearly time: the sun is about to come over the edge, and somebody is there already
  function soon(t, list) {
    const up = tall(), x = side(), c = COLOUR.yellow, gy = H * (up ? .8 : .78), ry = 44 * U; ground('#23200c'); poly('#3a3512', [0, H * .5], [W, H * .42], [W, H], [0, H]); const sun = lerp(4, -1.5, M) * U; round(x, gy + 13 * U + sun, ry, '#7d5f0b'); round(x, gy + 17 * U + sun, ry * .93, c); poly(BLK, [0, gy], [W * .4, gy - 1.5 * U], [W * .7, gy + .5 * U], [W, gy - 2 * U], [W, H], [0, H]); poly('#3a3512', [x - 5 * U, gy + 3 * U], [x + 5 * U, gy + 3 * U], [x + 34 * U, H], [x - 34 * U, H]); poly(BLK, [x - 10.4 * U, gy + 1 * U], [x - 7.5 * U, gy + 1 * U], [x - 17 * U, H], [x - 27 * U, H]); figure(x - 9 * U, gy + 1.4 * U, 11 * U, {}); sign(t, list[0].label, list, { ink: c, note: SAND }); return '#7d5f0b';
  }
  // on track: a bridge with a stone for every step. The ones that are done hold
  function track(t, list) {
    const up = tall(), p = list[0], n = clamp(p.steps || 5, 2, 9), done = p.steps ? Math.min(n, Math.round(p.stepsDone / p.steps * n)) : 3, y = H * (up ? .76 : .7), x0 = W * (up ? .04 : .1), w = (W * (up ? .7 : .78) - x0) / n; ground('#1d4d69'); round(W * (up ? .7 : .78), H * (up ? .5 : .4), 25 * U, '#a9d3df'); [[.5, .3], [.58, .7], [.46, .8]].forEach(([a, b], i) => box((W * b + t * (4 + i * 3) * U) % (W * 1.4) - W * .3, H * a, 60 * U, 3.4 * U, '#2f6f8f')); const at = lerp(-.3, Math.max(.4, done - .45), both(t / 1.7));
    for (let i = 0; i < n; i++) { const x = x0 + i * w, held = i < done, drop = held ? 0 : (1 - ease((t - .6 - i * .08) / .4)) * 14 * U; if (!held && t < .6 + i * .08) continue; if (held) { const press2 = Math.max(0, 1 - Math.abs(at - i - .4)) * .8 * U; box(x, y + press2, w - 1.4 * U, 6 * U, BLK); box(x + w * .32, y + 6 * U, w * .28, H, '#0d2937'); } else { g.strokeStyle = '#62b4d8'; g.lineWidth = .8 * U; g.setLineDash([2.4 * U, 1.8 * U]); g.strokeRect(x, y - drop, w - 1.4 * U, 6 * U); g.setLineDash([]); } }
    const ex = x0 + n * w + 1 * U; box(ex, y, W, H, BLK); box(ex + 3 * U, y - 23 * U, 13 * U, 23 * U, BLK); box(ex + 5 * U, y - 21 * U, 9 * U, 21 * U, PALE); const leaf = lerp(8.2, 3, M) * U, back = lerp(.2, 1.7, M) * U; poly('#143a50', [ex + 14 * U, y - 21 * U], [ex + 14 * U - leaf, y - 21 * U + back], [ex + 14 * U - leaf, y - back * .6], [ex + 14 * U, y]); round(ex + 14 * U - leaf * .84, y - 10 * U, .55 * U, PALE); figure(x0 + (at + .4) * w, y + .4 * U, 14 * U, { walk: t < 1.7 ? t : 0, lamp: '' }); sign(t, 'On track', list, { ink: PALE, note: '#a9d3df' }); return '#2f6f8f';
  }
  // later: something is asleep under the hill
  function later(t, list) {
    const up = tall(), x = side(), s = 40 * U, y = H * (up ? .72 : .62) + Math.sin(t * 1.9) * .9 * U, c = COLOUR.green; ground('#0d2016'); round(x + 24 * U, H * (up ? .42 : .24), 12 * U, SAND); round(x + 29 * U, H * (up ? .42 : .24) - 3 * U, 11 * U, '#0d2016'); for (let i = 0; i < 16; i++) { const q = (.4 + rnd(i) * .5) * U; const sx = rnd(i + 2) * W, sy = rnd(i + 8) * H * .5; if (up ? sy > H * .3 : sx > W * .5) box(sx, sy, q * 2, q * 2, SAND); }
    [[c, 0], ['#4d7d38', 1.8], ['#1f3d22', 7]].forEach(([q, d]) => { g.fillStyle = q; shape(x, y + d * U, s); g.fill(); }); poly('#1f3d22', [0, H * .84], [W * .3, H * .8], [W * .62, H * .87], [W, H * .82], [W, H + 9], [0, H + 9]); poly('#142a18', [0, H * .92], [W * .4, H * .89], [W, H * .94], [W, H + 9], [0, H + 9]); for (let i = 0; i < 40; i++) { const a = rnd(i + 21) * W, b = H * (.86 + rnd(i + 60) * .13); poly('#4d7d38', [a, b], [a + .5 * U + Math.sin(t * 2 + i) * .5 * U, b - 3.4 * U], [a + 1.1 * U, b]); }
    line2(x - s * .22, y + s * .1, x + s * .22, y + s * .1, '#0d2016', 1.3 * U); figure(x - s * .05, y - s * .325, 8 * U, { colour: '#4d7d38' }); sign(t, 'Starts later', list, { ink: c, note: SAND }); return '#4d7d38';
  }
  const line2 = (x0, y0, x1, y1, colour, w) => { g.strokeStyle = colour; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  // no dates: a desert, and a clock that says nothing
  function undated(t, list) {
    const up = tall(), x = side(), h = (up ? 36 : 44) * U, hy = H * (up ? .68 : .66), wide = h * 1.94; ground('#35322a'); g.save(); g.translate(x - wide / 2 + 0, hy - h * .9 - t * 0); [0, 1, 2].forEach((j) => { g.save(); g.translate(j * h * .7 + h * .27, h * .5); g.rotate([-.07, .03, .1][j]); digit('-', -h * .27, -h * .5, h, t > .25 + j * .16 ? SAND : '#25231c', '#25231c'); g.restore(); }); g.restore();
    poly('#b8ab7c', [0, hy + 1 * U], [W * .4, hy - 2 * U], [W * .75, hy + 2 * U], [W, hy - U], [W, H], [0, H]); poly('#8f8560', [0, hy + 14 * U], [W * .5, hy + 9 * U], [W, hy + 16 * U], [W, H], [0, H]); const fx = lerp(x - 26 * U, x + 4 * U, t / 2), fy = hy + 13 * U; poly('#35322a', [fx - 2 * U, fy], [fx + 3 * U, fy], [fx + 46 * U, fy + 9 * U], [fx + 38 * U, fy + 8 * U]); for (let i = 1; i < 12; i++) { const px = fx - i * 4.4 * U; box(px, fy + (i % 2 ? 0 : 1.2 * U), 1.6 * U, .8 * U, '#5a543c'); } figure(fx, fy, 13 * U, { walk: t }); sign(t, 'No dates', list, { ink: SAND, note: '#c9bd92' }); return '#5a543c';
  }
  // finished: it is let go, and stays up there
  function finished(t, list) {
    const up = tall(), x = side(), gy = H * .86, n = Math.min(9, list.length), star = (i) => [x + (rnd(i + 5) - .5) * (up ? 60 : 78) * U, H * (up ? .42 : .1) + rnd(i + 14) * H * .3]; ground(NIGHT); poly('#26325c', [0, H * .7], [W * .4, H * .64], [W * .7, H * .7], [W, H * .62], [W, H], [0, H]); poly(BLK, [0, gy], [W * .5, gy - 3 * U], [W, gy + 2 * U], [W, H], [0, H]); let was = null;
    for (let i = 0; i < n; i++) { const v = ease((t - .2 - i * Math.min(.18, 1 / n)) / .9), [sx, sy] = star(i); if (v <= 0) continue; const px = lerp(x - 6 * U, sx, v), py = lerp(gy - 12 * U, sy, v); if (was && v > .97) line2(was[0], was[1], px, py, '#4d5f9c', .6 * U); if (v > .97) was = [px, py]; g.fillStyle = v < .97 ? COLOUR.green : PALE; hexagon(px, py, lerp(5, 2.6, v) * U, t * 2 + i); g.fill(); } figure(x - 9 * U, gy - 1.5 * U, 17 * U, {}); sign(t, 'Finished', list, { ink: PALE, note: '#a9b5dd', say2: (q) => q.project.toUpperCase() }); return '#4d5f9c';
  }
  // the way the camera drifts over each, and the moment that is held
  const VIEW = { overdue: ['near', 1.7], behind: ['far', 1.1], now: ['left', 1.62], tight: ['near', 1.6], stale: ['left', 1.5], soon: ['near', 1.5], track: ['right', 1.8], later: ['left', 1.4], undated: ['right', 1.2], finished: ['rise', 1.8] };
  const STATES = { overdue, behind, now, tight, stale, soon, track, later, undated, finished };
  function sorted() {
    const out = Object.fromEntries(Object.keys(STATES).map((k) => [k, []]));
    D.urgent.forEach((p) => { out[p.key === 'black' ? (/over$/.test(p.unit) ? 'overdue' : 'behind') : { red: 'now', orange: 'tight', yellow: 'soon', blue: 'track', green: 'later' }[p.key] || 'undated'].push(p); if (p.quiet >= 14) out.stale.push(p); });
    out.stale.sort((a, b) => b.quiet - a.quiet); out.finished = D.projects.flatMap((p) => p.parts.filter((q) => q.done)); return Object.entries(out).filter(([, l]) => l.length);
  }

  /* ---- the real cards, flashed between the pictures: the owner's own projects and tasks, the way the Hardware theme draws them ---- */
  const CASE = '#2a2a25', slab = (x, y, w, h, tr, bl, colour) => { g.fillStyle = colour; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w - tr, y); g.arcTo(x + w, y, x + w, y + tr, tr); g.lineTo(x + w, y + h); g.lineTo(x + bl, y + h); g.arcTo(x, y + h, x, y + h - bl, bl); g.closePath(); g.fill(); };
  const toned = (p) => (p.done ? '#cfccab' : p.key === 'black' ? BLK : p.key === 'none' ? PALE : COLOUR[p.key] || PALE);
  // where a card lands: never quite in the same place twice
  const lands = (w, h, i) => { const up = tall(); return [(W - w) / 2 + [-8, 6, -3, 9][i % 4] * (up ? .2 : 1) * U, (H - h) / 2 + [-3, 5, 2, -5][i % 4] * (up ? 3 : 1) * U]; };
  // a name in as few lines as it needs, as big as they allow
  function lines(text, room, size, most, least) {
    for (let z = size; ; z *= .94) { face(z, NARROW, 700); const out = []; let row = ''; text.split(/\s+/).forEach((word) => { const more = row ? `${row} ${word}` : word; if (row && g.measureText(more).width > room) { out.push(row); row = word; } else row = more; }); out.push(row); if (z < least) return [out.slice(0, most).map((s) => short(s, room, z)), z]; if (out.length <= most && out.every((s) => g.measureText(s).width <= room)) return [out, z]; }
  }
  function task(p, i) {
    const up = tall(), dark = p.key === 'black' && !p.done, fill = toned(p), ink = dark ? PALE : BLK, w = up ? W - 10 * U : 126 * U, h = (up ? 110 : 78) * U, [x, y] = lands(w, h, i), e = 2.4 * U, q = 8 * U, z = 6.6 * U, word = (p.done ? 'Done' : p.label).toUpperCase();
    ground(CASE); slab(x + 3 * U, y + 4 * U, w, h, 13 * U, 0, BLK); slab(x, y, w, h, 13 * U, 0, dark ? COLOUR.black : BLK); slab(x + e, y + e, w - e * 2, h - e * 2, 13 * U - e, 0, fill);
    g.save(); g.beginPath(); g.rect(x + e, y + e, w - e * 2, h - e * 2); g.clip(); face(30 * U, BLACK, 900); const big = Math.min(30, 30 * w * .96 / g.measureText(word).width); face(big * U, BLACK, 900); g.fillStyle = dark ? 'rgb(255 59 43 / .32)' : 'rgb(0 0 0 / .15)'; g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.fillText(word, x + w - e, y + h - e + big * .04 * U); g.restore();
    if (dark) hazard(x + e, y + e, w - e - 14 * U, 4 * U, 0, COLOUR.black, BLK, 6 * U); let at = y + q + (dark ? 3 * U : 0); const pw = plate(word, x + q, at, z, dark ? COLOUR.black : BLK, dark ? BLK : fill); if (up) { at += z * 1.36 + 2 * U; say(short(fact(p), w - q * 2, z), x + q, at + z, z, ink); at += z + 3 * U; } else { const f = fact(p); say(f, x + q + pw + 3 * U, at + z * 1.04, z, ink); face(z); const left = w - q * 2 - pw - g.measureText(f).width - 9 * U; const home = p.project.toUpperCase(); face(5.4 * U); const zz = Math.min(5.4 * U, 5.4 * U * left / (g.measureText(home).width || 1)); if (home && zz > 4 * U) say(home, x + w - q, at + z * 1.02, zz, ink, 'right'); at += z * 1.36 + 3 * U; }
    const [rows, s] = lines(p.name.toUpperCase(), w - q * 2, (up || dark ? 15 : 17) * U, up ? 3 : 2, 8 * U); rows.forEach((row) => { at += s * .96; say(row, x + q, at, s, ink, 'left', NARROW, 700); }); if (up && p.project) say(short(p.project.toUpperCase(), w - q * 2, 5.4 * U), x + q, at + 7.6 * U, 5.4 * U, ink);
    const n = Math.min(p.steps, 14), base = y + h - q; if (n) { const done = Math.round(p.stepsDone / p.steps * n), each = (w - q * 2 + 1.4 * U) / n; for (let j = 0; j < n; j++) { const l = x + q + j * each, r = each - 1.4 * U; box(l, base - 4.4 * U, r, 4.4 * U, ink); if (j >= done) box(l + U, base - 3.4 * U, r - 2 * U, 2.4 * U, fill); } }
    if (p.step && !p.done) { const b = base - (n ? 8 : 0) * U; box(x + q, b - 5.4 * U, 5.4 * U, 5.4 * U, ink); box(x + q + 1.2 * U, b - 4.2 * U, 3 * U, 3 * U, fill); say(short(p.step, w - q * 2 - 8.4 * U, 6 * U), x + q + 8.4 * U, b - .7 * U, 6 * U, ink); }
    return FIRE;
  }
  // on a phone there is only room for the number
  const brief = (f) => f.replace(/ STEPS? DONE$/, '').replace(/^(\d+) DAYS? TO START$/, 'IN $1').replace(/ DAYS?/, '');
  function project(p, i) {
    const up = tall(), w = up ? W - 8 * U : 132 * U, row = 9 * U, h = 37 * U + Math.max(2, Math.min(up ? 12 : 5, p.parts.length)) * row, [x, y] = lands(w, h, i), e = 2.8 * U, q = 8 * U, z = 5.8 * U, room = w - q * 2;
    ground(CASE); slab(x + 3 * U, y + 4 * U, w, h, 14 * U, 14 * U, BLK); slab(x, y, w, h, 14 * U, 14 * U, BLK); slab(x + e, y + e, w - e * 2, h - e * 2, 14 * U - e, 14 * U - e, '#a4a496'); slab(x + e + U, y + e + U, w - e * 2 - 2 * U, h - e * 2 - 2 * U, 13 * U - e, 13 * U - e, PALE); hazard(x + w - (up ? 38 : 52) * U, y + e, (up ? 22 : 34) * U, 4 * U, 0, ORANGE, BLK, 4 * U);
    let s = 12 * U; const name = p.name.toUpperCase(); face(s, BLACK, 900); s = Math.max(6 * U, Math.min(s, s * room / g.measureText(name).width)); let title = name; face(s, BLACK, 900); while (title.length > 1 && g.measureText(title).width > room) title = `${title.replace(/\u2026$/, '').slice(0, -1).trimEnd()}\u2026`; let at = y + q + 13 * U; say(title, x + q, at, s, BLK, 'left', BLACK, 900); box(x + q, at + 3 * U, room, 1.4 * U, BLK); at += 7 * U;
    const list = [...p.parts].sort((a, b) => a.done - b.done), fits = up ? 12 : 5, rows = list.length > fits ? list.slice(0, fits - 1) : list; rows.forEach((o) => { const dark = o.key === 'black' && !o.done, ink = dark ? PALE : BLK, f = o.done ? 'DONE' : up ? brief(fact(o)) : fact(o); box(x + q, at, room, row, dark ? COLOUR.black : BLK); box(x + q + .9 * U, at + .9 * U, room - 1.8 * U, row - (dark ? 1.8 : .9) * U, toned(o)); face(z); const fw = g.measureText(f).width; say(short(o.name.toUpperCase(), room - fw - 10 * U, z), x + q + 3 * U, at + 6.7 * U, z, ink); say(f, x + q + room - 3 * U, at + 6.7 * U, z, ink, 'right'); at += row; });
    if (list.length > rows.length) say(`AND ${list.length - rows.length} MORE`, x + q + 3 * U, at + 6.7 * U, z, BLK); else if (!list.length) say('NO TASKS YET', x + q, at + 6 * U, z, BLK); return FIRE;
  }

  /* ---- the cut. Each picture is held while the camera drifts across it, and then it is gone. In a few, one thing moves, very slowly ----
     a shot is its name, its seconds, the way the camera drifts, and what is held: [from this second, picture, the moment it shows, the moment its words show] */
  const PAN = { still: [1, 0, 0, 1, 0, 0], right: [1.07, -.024, 0, 1.07, .024, 0], left: [1.07, .024, 0, 1.07, -.024, 0], rise: [1.07, 0, .028, 1.07, 0, -.028], sink: [1.07, 0, -.028, 1.07, 0, .028], near: [1.01, 0, 0, 1.055, 0, 0], far: [1.055, 0, 0, 1.01, 0, 0] };
  const CUT = .22, BEAT = .14, PACE = 1.1;
  // the shots with one slow thing in them. Everything else in the picture stays as it is
  const LIVE = new Set(['sea', 'stair', 'overdue', 'behind', 'now', 'tight', 'stale', 'soon', 'track', 'crosses']);
  function plan(data) {
    D = { ...data }; kept.clear(); const list = [['wake', 3, 'near', [0, (t) => wake(0, t), .95], [1, (t) => wake(0, t), 1.6]], ['day', 1.4, 'still', [0, (t) => day(0, t), .2], [.4, (t) => day(0, t), .9]]], add2 = (...x) => list.push(x), n = Math.min(7, D.urgent.length);
    // the cards that belong to the pictures just seen, one after the other
    const flash = (key, cards, draw, each = BEAT) => { const some = [...new Map(cards.filter(Boolean).map((p) => [`${p.project}/${p.name}`, p])).values()].slice(0, 4); if (some.length) add2(`cards ${key}`, some.length * each, 'still', ...some.map((p, i) => [i * each, () => draw(p, i), 0])); };
    if (D.projects.length) { add2('sea', 3.8, 'right', [0, (t) => sea(.75, t), 3]); flash('projects', D.projects, project, .2); }
    if (n) add2('stair', n * .45 + .5, 'left', ...Array.from({ length: n }, (_, i) => [i * .45, (t) => stair(0, t), n * STEP + .7, i * STEP + .1]));
    const places = sorted(); let seen = []; places.forEach(([k, l], i) => { const [way, when] = VIEW[k]; add2(k, 2.6, way, [0, (t) => STATES[k](t, l), when]); seen.push(l); if (i % 2 || i === places.length - 1) { flash('tasks', [0, 1, 2, 3].flatMap((e) => seen.map((o) => o[e])), task); seen = []; } });
    if (D.time) add2('time', 3.3, 'far', [0, (t) => time(1, t), .2], [.7, (t) => time(1, t), 2.2], [1.8, (t) => time(0, t), 2.2]);
    if (D.stepsDone || D.done) add2('crosses', 2.8, 'left', [0, (t) => crosses(0, t), 2.8]);
    flash('steps', [D.time && D.urgent.find((p) => D.time.words.endsWith(`: ${p.name}`)), ...D.projects.flatMap((p) => p.parts).filter((p) => p.stepsDone).sort((a, b) => b.stepsDone - a.stepsDone)], task);
    if (D.top) add2('planet', 2.7, 'left', [0, (t) => planet(.7, t), 1.8]); else D.top = { name: 'Nothing left to do', project: '', label: '' };
    const quick = [(t) => planet(.7, 1.8), (t) => crosses(0, 2.8), (t) => name(0, 2.6)].filter((_, i) => i !== 1 || D.stepsDone || D.done); add2('cuts', CUT * 7, 'still', ...Array.from({ length: 7 }, (_, i) => (i % 2 ? [i * CUT, quick[(i >> 1) % quick.length], 0, null] : [i * CUT, () => named(i >> 1), 0])));
    if (D.urgent.length) add2('next', 2.6, 'near', [0, (t) => next(0, t), 1.25], [2.1, (t) => next(0, t), 2.5]);
    add2('name', 3.4, 'far', [0, (t) => name(0, t), 1.7], [1.5, (t) => name(0, t), 2.6], [3.15, () => { ground(BLK); return BLK; }, 0]);
    return list.map(([key, len, way, ...holds]) => [key, len / PACE, way, ...holds.map(([at, ...rest]) => [at / PACE, ...rest])]);
  }

  /* ---- the ink: every picture is printed badly, in the same way each time. The black has slipped a little against the colours, edges are chipped and the ink is thin in places ---- */
  const VERT = 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x+1.,1.-a.y)*.5;gl_Position=vec4(a,0.,1.);}';
  const FRAG = `precision highp float;varying vec2 v;uniform sampler2D pic,words,dots,fine;uniform vec2 size;uniform float unit;uniform vec3 gap,pan;
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(dots,(i+f+.5)/256.).r;}
    vec2 chip(vec2 p){float s=n(p/2.6+vec2(0.,80.))-.5;return (vec2(n(p/60.+vec2(0.,9.)),n(p/60.+vec2(40.,0.)))-.5)*3.6+(vec2(n(p/8.+vec2(50.,0.)),n(p/8.+vec2(0.,60.)))-.5)*6.+vec2(s,-s)*2.8;}
    bool dark(vec3 c){return c.r+c.g+c.b<.26;}
    void main(){
      vec2 k=size*8.6/unit,to=1./k,w=(v-.5)/pan.x+.5+pan.yz,slip=vec2(4.,-3.);float q=1.-.8*texture2D(fine,v).r;
      vec2 a=chip(v*k)*q,b=chip(w*k);vec4 A=texture2D(words,v+a*to),B=texture2D(words,v+(a+slip*q)*to);
      vec3 one=A.a>.5?A.rgb:texture2D(pic,w+b*to).rgb,two=B.a>.5?B.rgb:texture2D(pic,w+(b+slip)*to).rgb;
      bool ink=dark(one);vec3 c=ink?vec3(.043,.039,.039):dark(two)?gap:two;vec2 p=A.a>.5?v*k:w*k;
      float worn=n(p/vec2(5.,3.2)+9.)*.6+n(p/1.7+33.)*.4,bald=n(p/vec2(130.,90.)+7.);
      if(worn>.82-max(0.,bald-.45)*.5)c=ink?vec3(.133,.118,.11):c*.62;
      gl_FragColor=vec4(c,1.);}`;
  function press(canvas) {
    const G = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false }), [pic, text, fine, spare] = Array.from({ length: 4 }, () => document.createElement('canvas')), f = fine.getContext('2d'); fine.width = 256; fine.height = 144; g = pic.getContext('2d', { alpha: false }); WORDS = text.getContext('2d'); SPARE = spare.getContext('2d');
    const area = () => { f.fillStyle = '#000'; f.fillRect(0, 0, 256, 144); SMALL.forEach(([x, y, w, h, v]) => { f.fillStyle = `rgb(${v} ${v} ${v})`; f.fillRect(x / W * 256, y / H * 144, w / W * 256, h / H * 144); }); };
    if (!G) { const plain = canvas.getContext('2d'); return { pic, text, ready() {}, load() {}, print(colour, [s, x, y]) { if (!plain) return; plain.drawImage(pic, (.5 - .5 / s + x) * W, (.5 - .5 / s + y) * H, W / s, H / s, 0, 0, W, H); plain.drawImage(text, 0, 0); }, end() {} }; }
    const part = (kind, text) => { const s = G.createShader(kind); G.shaderSource(s, text); G.compileShader(s); if (!G.getShaderParameter(s, G.COMPILE_STATUS) && !G.isContextLost()) throw new Error(G.getShaderInfoLog(s)); return s; }, P = G.createProgram(); G.attachShader(P, part(G.VERTEX_SHADER, VERT)); G.attachShader(P, part(G.FRAGMENT_SHADER, FRAG)); G.linkProgram(P); G.useProgram(P);
    G.bindBuffer(G.ARRAY_BUFFER, G.createBuffer()); G.bufferData(G.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), G.STATIC_DRAW); const a = G.getAttribLocation(P, 'a'); G.enableVertexAttribArray(a); G.vertexAttribPointer(a, 2, G.FLOAT, false, 0, 0); G.pixelStorei(G.UNPACK_ALIGNMENT, 1);
    const at = (s) => G.getUniformLocation(P, s), sheet = (i, wrap) => { G.activeTexture(G.TEXTURE0 + i); G.bindTexture(G.TEXTURE_2D, G.createTexture()); [G.TEXTURE_MIN_FILTER, G.TEXTURE_MAG_FILTER].forEach((x) => G.texParameteri(G.TEXTURE_2D, x, G.LINEAR)); [G.TEXTURE_WRAP_S, G.TEXTURE_WRAP_T].forEach((x) => G.texParameteri(G.TEXTURE_2D, x, wrap)); };
    sheet(0, G.CLAMP_TO_EDGE); sheet(1, G.REPEAT); G.texImage2D(G.TEXTURE_2D, 0, G.LUMINANCE, 256, 256, 0, G.LUMINANCE, G.UNSIGNED_BYTE, Uint8Array.from({ length: 65536 }, (_, i) => rnd(i * 1.37 + 5) * 255)); sheet(2, G.CLAMP_TO_EDGE); sheet(3, G.CLAMP_TO_EDGE); ['pic', 'dots', 'fine', 'words'].forEach((s, i) => G.uniform1i(at(s), i)); const size = at('size'), unit = at('unit'), gap = at('gap'), pan = at('pan');
    return { pic, text, end() { const x = G.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }, ready() { G.readPixels(0, 0, 1, 1, G.RGBA, G.UNSIGNED_BYTE, new Uint8Array(4)); }, load(only) {
      if (only) { G.activeTexture(G.TEXTURE0); G.texImage2D(G.TEXTURE_2D, 0, G.RGB, G.RGB, G.UNSIGNED_BYTE, pic); return; }
      area(); G.activeTexture(G.TEXTURE0); G.texImage2D(G.TEXTURE_2D, 0, G.RGB, G.RGB, G.UNSIGNED_BYTE, pic); G.activeTexture(G.TEXTURE2); G.texImage2D(G.TEXTURE_2D, 0, G.RGB, G.RGB, G.UNSIGNED_BYTE, fine); G.activeTexture(G.TEXTURE3); G.texImage2D(G.TEXTURE_2D, 0, G.RGBA, G.RGBA, G.UNSIGNED_BYTE, text);
    }, print(colour, view) { G.viewport(0, 0, W, H); G.uniform2f(size, W, H); G.uniform1f(unit, U); G.uniform3f(gap, ...[1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255)); G.uniform3f(pan, ...view); G.drawArrays(G.TRIANGLES, 0, 3); } };
  }

  /* ---- at a given second ---- */
  let P = null, drawn = null, slipped = RUST, ticked = 0;
  // the picture and its words are drawn once, when they are cut to. After that only the camera moves
  function hold(what) {
    const [, picture, t, words = t] = what, take = (at) => { g.setTransform(1, 0, 0, 1, 0, 0); g.save(); const gap = picture(at); g.restore(); return gap; }; SMALL.length = 0; WORDS.setTransform(1, 0, 0, 1, 0, 0); WORDS.clearRect(0, 0, W, H); MUTE = words === null; slipped = take(words === null ? t : words) || RUST; if (words !== null && words !== t) { MUTE = true; take(t); } MUTE = false; P.load(); drawn = what;
  }
  // the same picture a moment later. Its words are not touched
  function creep([, picture, t]) { MUTE = true; g.setTransform(1, 0, 0, 1, 0, 0); g.save(); picture(t); g.restore(); MUTE = false; P.load(true); }
  function show([name, len, way, ...holds], t) { const what = holds.filter(([from]) => t >= from - 1e-6).pop(), k = clamp(t / len), p = PAN[way], slow = LIVE.has(name), tick = slow ? Math.floor(t * 24 + 1e-6) : 0; SEC = tick / 24 * PACE; M = clamp(SEC / len / PACE); if (what !== drawn) hold(what); else if (slow && tick !== ticked) creep(what); ticked = tick; P.print(slipped, [0, 1, 2].map((i) => lerp(p[i], p[i + 3], k))); }
  function draw(list, t) { let from = 0; for (const x of list) { if (t < from + x[1]) { show(x, t - from); return true; } from += x[1]; } return false; }
  const lasts = (list) => list.reduce((sum, [, len]) => sum + len, 0);
  function size(canvas) {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    W = canvas.width = P.pic.width = P.text.width = SPARE.canvas.width = Math.round(innerWidth * dpr);
    H = canvas.height = P.pic.height = P.text.height = SPARE.canvas.height = Math.round(innerHeight * dpr);
    // a tall, narrow screen would make everything measured by its height too wide
    U = Math.min(H, W * 1.25) / 100; drawn = null;
  }
  // `calm`: one still picture of each scene, held for longer
  function play(canvas, data, calm, done) {
    P = press(canvas); size(canvas);
    const list = plan(data), total = lasts(list), mine = P;
    let raf = 0, timer = 0, start = 0, over = false, i = 0;
    const stop = () => { if (!over) { over = true; cancelAnimationFrame(raf); clearTimeout(timer); window.removeEventListener('resize', again); } mine.end(); };
    const held = () => show(list[i - 1], list[i - 1][1] * (list[i - 1][0] === 'name' ? .7 : .95));
    function again() { size(canvas); if (calm && i) held(); }
    const tick = (now) => {
      if (over) return;
      start = start || now;
      if (draw(list, (now - start) / 1000)) raf = requestAnimationFrame(tick); else { stop(); done(); }
    };
    const page = () => {
      if (over) return;
      if (i >= list.length) { stop(); done(); return; }
      i++; held();
      timer = setTimeout(page, Math.max(1300, list[i - 1][1] * 1000));
    };
    window.addEventListener('resize', again); draw(list, 0); P.ready();
    if (calm) page(); else raf = requestAnimationFrame(tick);
    return { stop, total, scenes: list.map(([n, len, , ...h]) => [n, len, h.map((x) => x[0])]), at: (s) => { cancelAnimationFrame(raf); return draw(list, s); } };
  }
  return { play };
})();
