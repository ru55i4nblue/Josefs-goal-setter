/* ============================================================
   The Station board theme: an old New York platform late at night. Riveted
   green columns, enamel signs, station names in mosaic, and each project a
   piece of the subway map with its cards as stops on one line.

   station.js calls in here only while the theme is on. Pictures are painted
   once and handed to platform.css as custom properties; the app's words are
   never changed, and nothing here adds to the part of the page it draws.
   ============================================================ */
'use strict';
const Platform = (() => {
  const WIDE = 1100;                     // narrower than this: no lamps or mosaic
  const IRON = 1360;                     // narrower than this: no columns, the page needs the room
  const LINES = ['#c8362c', '#1c55a0', '#1d7f45', '#8c3b8f', '#b34e0c', '#7a5c0a', '#0d6b7f'];
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  /* ---- painting ---- */
  let seed = 1;
  const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return [c, c.getContext('2d')];
  }
  const box = (x, colour, X, Y, w, h) => { x.fillStyle = colour; x.fillRect(X, Y, w, h); };
  const shade = (g, stops) => { stops.forEach(([at, colour]) => g.addColorStop(at, colour)); return g; };
  const linear = (x, x0, y0, x1, y1, stops) => shade(x.createLinearGradient(x0, y0, x1, y1), stops);
  const radial = (x, cx, cy, r, stops) => shade(x.createRadialGradient(cx, cy, 0, cx, cy, r), stops);
  function disc(x, cx, cy, r, fill) {
    x.beginPath();
    x.arc(cx, cy, r, 0, 7);
    x.fillStyle = fill;
    x.fill();
  }
  function grain(x, W, H, count, alpha) {
    for (let i = 0; i < count; i++) {
      box(x, rnd() < .5 ? `rgb(0 0 0/${alpha})` : `rgb(255 255 255/${alpha * .7})`, rnd() * W, rnd() * H, 1.4, 1.4);
    }
  }
  function blob(x, cx, cy, r, colour) {
    x.beginPath();
    for (let i = 0; i < 11; i++) {
      const a = i / 11 * Math.PI * 2, k = r * (.55 + rnd() * .75);
      x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * k, cy + Math.sin(a) * k * .8);
    }
    x.closePath();
    x.fillStyle = colour;
    x.fill();
  }
  // enamel knocked off down to the iron, with rust creeping out around it
  function chip(x, cx, cy, r) {
    blob(x, cx, cy, r * 1.4, 'rgb(150 82 32/.55)');
    blob(x, cx, cy, r, '#5a2c14');
    blob(x, cx + .5, cy + .5, r * .55, '#1c110b');
  }
  // a rivet or bolt head, lit from the upper left
  function dome(x, cx, cy, r, base) {
    disc(x, cx + 1, cy + 1.5, r, 'rgb(0 0 0/.5)');
    disc(x, cx, cy, r, base);
    disc(x, cx, cy, r, radial(x, cx - r * .35, cy - r * .4, r * 1.6,
      [[0, 'rgb(255 255 255/.55)'], [.35, 'rgb(255 255 255/.08)'], [1, 'rgb(0 0 0/.6)']]));
  }
  const url = (c, type, quality) => `url("${c.toDataURL(type, quality)}")`;

  /* ---- small pictures, painted once ---- */
  function bolt() {
    const [c, x] = canvas(10, 10);
    disc(x, 5, 5, 5, 'rgb(60 30 12/.55)');
    dome(x, 4.6, 4.6, 3.4, '#8d8a80');
    box(x, '#2b2925', 2, 4.1, 5, 1);
    return url(c);
  }
  function chips(n) {
    const [c, x] = canvas(22, 14);
    seed = 60 + n * 13;
    chip(x, 9 + n, 7, 4.5);
    chip(x, 18, 9, 2);
    return url(c);
  }
  function speckle() {
    const [c, x] = canvas(128, 128);
    seed = 8;
    grain(x, 128, 128, 420, .07);
    return url(c);
  }
  // beige land, grey water, a park, thin streets and the scratches on the glass over it
  function mapTile() {
    const S = 960, [c, x] = canvas(S, S);
    seed = 101;
    box(x, '#bcb5a6', 0, 0, S, S);
    const shape = (points, colour) => {
      x.beginPath();
      points.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a, b));
      x.closePath();
      x.fillStyle = colour;
      x.fill();
    };
    shape([[330, 20], [410, 80], [410, 210], [455, 250], [455, 330], [420, 330], [375, 280], [375, 140], [300, 70]], '#adb4b1');
    shape([[960, 520], [860, 600], [700, 600], [620, 680], [620, 900], [680, 900], [680, 705], [725, 660], [885, 660], [960, 600]], '#adb4b1');
    shape([[40, 260], [160, 260], [200, 300], [200, 380], [40, 380]], '#b0b299');
    shape([[690, 110], [850, 110], [850, 270], [730, 270], [690, 230]], '#b0b299');
    shape([[250, 690], [330, 690], [330, 870], [250, 870]], '#b0b299');
    x.strokeStyle = 'rgb(255 250 235/.28)';
    x.lineWidth = 1;
    for (let k = 0; k <= S; k += 40) {
      x.beginPath();
      x.moveTo(k, 0); x.lineTo(k, S);
      x.moveTo(0, k); x.lineTo(S, k);
      x.stroke();
    }
    grain(x, S, S, 12800, .07);
    x.lineWidth = .7;
    for (let i = 0; i < 100; i++) {
      const a = rnd() * (S - 80), b = 30 + rnd() * (S - 40), l = 12 + rnd() * 60;
      x.strokeStyle = `rgb(255 255 255/${.12 + rnd() * .18})`;
      x.beginPath();
      x.moveTo(a, b);
      x.quadraticCurveTo(a + l / 2, b - l * .15, a + l, b - l * .42);
      x.stroke();
    }
    return url(c, 'image/jpeg', .9);
  }
  // the rail seen from the side, on its sleepers
  function rail(w, h) {
    const [c, x] = canvas(w, h);
    box(x, '#4a3626', 6, h - 5, 13, 5);
    box(x, '#7a5c40', 6, h - 5, 13, 1);
    box(x, linear(x, 0, h - 10, 0, h - 3,
      [[0, '#eef1f0'], [.25, '#aab1b0'], [.45, '#5a6061'], [.75, '#7a5a45'], [1, '#3a2b20']]), 0, h - 10, w, 7);
    return url(c);
  }
  function train() {
    const [c, x] = canvas(120, 24);
    box(x, '#c9d0cf', 2, 1, 112, 17);
    box(x, '#ffffff', 2, 1, 112, 2);
    box(x, '#c62d22', 2, 14, 112, 4);
    for (const X of [8, 34, 60, 86]) box(x, '#ffd970', X, 5, 12, 7);
    for (const X of [24, 50, 76]) box(x, '#4b5453', X, 4, 6, 14);
    box(x, '#ffd970', 103, 5, 8, 6);
    disc(x, 114, 15, 2, '#fffbe6');
    for (const X of [14, 28, 90, 104]) {
      disc(x, X, 20, 3.5, '#8a9291');
      disc(x, X, 20, 1.4, '#15191a');
    }
    return url(c);
  }
  // the yellow strip along the platform edge, worn
  function edge() {
    const [c, x] = canvas(330, 10);
    seed = 41;
    box(x, '#a9861d', 0, 0, 330, 10);
    for (let X = 5; X < 330; X += 11) {
      dome(x, X, 3, 2, '#b9952a');
      dome(x, X + 5, 7, 2, '#b9952a');
    }
    for (let i = 0; i < 46; i++) blob(x, 8 + rnd() * 314, rnd() * 10, 1 + rnd() * rnd() * 6, `rgb(62 52 34/${.25 + rnd() * .5})`);
    box(x, '#121210', 0, 9, 330, 1);
    return url(c);
  }
  function tessera(x, i, j, t, rgb) {
    const v = (rnd() - .5) * 17;
    box(x, `rgb(${rgb.map((n) => n + v).join(' ')})`, i * t + .4, j * t + .4, t - .8, t - .8);
    box(x, 'rgb(255 255 255/.13)', i * t + .4, j * t + .4, t - .8, .8);
  }
  const BLUE = [24, 46, 92], CREAM = [227, 216, 184], OX = [112, 34, 32], OCHRE = [176, 132, 62];
  function frieze() {
    const T = 4, [c, x] = canvas(12 * T, 2 * T);
    seed = 31;
    box(x, '#3e3a32', 0, 0, c.width, c.height);
    for (let i = 0; i < 12; i++) {
      tessera(x, i, 0, T, (i < 2 ? CREAM : i < 4 ? OCHRE : BLUE).map((n) => n * .85));
      tessera(x, i, 1, T, OX);
    }
    return url(c);
  }
  let made = null;
  function pictures() {
    made = made || {
      '--pf-bolt': bolt(), '--pf-chip1': chips(1), '--pf-chip2': chips(2), '--pf-grain': speckle(),
      '--pf-map': mapTile(), '--pf-rail': rail(26, 12), '--pf-track': rail(46, 12), '--pf-train': train(),
      '--pf-edge': edge(), '--pf-frieze': frieze()
    };
    return made;
  }

  /* ---- the station name in small square tiles ----
     Letters are six tiles wide and nine high, strokes two tiles thick. */
  const GLYPHS = {
    A: '001100 011110 110011 110011 110011 111111 110011 110011 110011',
    B: '111110 110011 110011 110110 111110 110011 110011 110011 111110',
    C: '011110 110011 110000 110000 110000 110000 110000 110011 011110',
    D: '111100 110110 110011 110011 110011 110011 110011 110110 111100',
    E: '111111 110000 110000 110000 111110 110000 110000 110000 111111',
    F: '111111 110000 110000 110000 111110 110000 110000 110000 110000',
    G: '011110 110011 110000 110000 110111 110011 110011 110011 011110',
    H: '110011 110011 110011 110011 111111 110011 110011 110011 110011',
    I: '1111 0110 0110 0110 0110 0110 0110 0110 1111',
    J: '001111 000110 000110 000110 000110 000110 110110 110110 011100',
    K: '110011 110110 111100 111000 111000 111000 111100 110110 110011',
    L: '110000 110000 110000 110000 110000 110000 110000 110000 111111',
    M: '1100011 1110111 1111111 1101011 1100011 1100011 1100011 1100011 1100011',
    N: '110011 111011 111011 111111 110111 110111 110011 110011 110011',
    O: '011110 110011 110011 110011 110011 110011 110011 110011 011110',
    P: '111110 110011 110011 110011 111110 110000 110000 110000 110000',
    Q: '011110 110011 110011 110011 110011 110011 110111 011110 000011',
    R: '111110 110011 110011 110011 111110 111100 110110 110011 110011',
    S: '011111 110001 110000 111000 011110 000111 000011 100011 111110',
    T: '111111 001100 001100 001100 001100 001100 001100 001100 001100',
    U: '110011 110011 110011 110011 110011 110011 110011 110011 011110',
    V: '110011 110011 110011 110011 110011 110011 011110 011110 001100',
    W: '1100011 1100011 1100011 1100011 1101011 1101011 1111111 1110111 1100011',
    X: '110011 110011 011110 001100 001100 001100 011110 110011 110011',
    Y: '110011 110011 110011 011110 001100 001100 001100 001100 001100',
    Z: '111111 000011 000110 000110 001100 011000 011000 110000 111111',
    0: '011110 110011 110011 110111 111111 111011 110011 110011 011110',
    1: '001100 011100 001100 001100 001100 001100 001100 001100 111111',
    2: '011110 110011 000011 000011 000110 001100 011000 110000 111111',
    3: '111110 000011 000011 000011 011110 000011 000011 000011 111110',
    4: '000110 001110 011110 110110 110110 111111 000110 000110 000110',
    5: '111111 110000 110000 111110 000011 000011 000011 110011 011110',
    6: '011110 110000 110000 111110 110011 110011 110011 110011 011110',
    7: '111111 000011 000011 000110 000110 001100 001100 001100 001100',
    8: '011110 110011 110011 110011 011110 110011 110011 110011 011110',
    9: '011110 110011 110011 110011 011111 000011 000011 000011 011110',
    ' ': '000 000 000 000 000 000 000 000 000',
    '-': '0000 0000 0000 0000 1111 0000 0000 0000 0000',
    "'": '11 11 01 00 00 00 00 00 00',
    '\u2019': '11 11 01 00 00 00 00 00 00'
  };
  const tablets = new Map();
  function tablet(text) {
    let out = tablets.get(text);
    if (out) return out;
    const T = 3.5, letters = [...text.toUpperCase()].map((ch) => GLYPHS[ch].split(' '));
    const inner = letters.reduce((sum, rows) => sum + rows[0].length + 1, -1), cols = inner + 12, rows = 15;
    const [c, x] = canvas(cols * T, rows * T);
    seed = 9;
    box(x, '#6d675a', 0, 0, c.width, c.height);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const ring = Math.min(i, j, cols - 1 - i, rows - 1 - j);
        tessera(x, i, j, T, ring === 0 ? OX : ring === 1 ? ((i + j) % 4 < 2 ? CREAM : OCHRE) : BLUE);
      }
    }
    let at = 6;
    letters.forEach((glyph) => {
      glyph.forEach((row, j) => [...row].forEach((v, i) => { if (v === '1') tessera(x, at + i, j + 3, T, CREAM); }));
      at += glyph[0].length + 1;
    });
    out = { picture: url(c), w: c.width, h: c.height };
    tablets.set(text, out);
    return out;
  }
  // only a short name we have every letter of; any other keeps its own lettering
  const spellable = (text) => text.length > 0 && text.length <= 13 && text.toUpperCase().length === text.length
    && [...text.toUpperCase()].every((ch) => GLYPHS[ch]);

  /* ---- taking custom properties and our marks back off ---- */
  function unset(node, names) {
    names.forEach((name) => node.style.removeProperty(name));
    if (!node.getAttribute('style')) node.removeAttribute('style');
  }
  const TITLE = ['--pf-tile', '--pf-w', '--pf-h'];
  function untile(title) {
    delete title.dataset.pfName;
    unset(title, TITLE);
  }

  /* ---- the draw: names and bullets, which need no measuring ---- */
  function titles() {
    $$('.page:not(.hidden) :is(.archive-title, .proj-title)').forEach((title) => {
      const text = title.textContent.trim();
      if (window.innerWidth < WIDE || title.children.length || !spellable(text)) { untile(title); return; }
      if (title.dataset.pfName === text) return;
      const t = tablet(text);
      title.dataset.pfName = text;
      title.style.setProperty('--pf-tile', t.picture);
      title.style.setProperty('--pf-w', t.w + 'px');
      title.style.setProperty('--pf-h', t.h + 'px');
    });
  }
  function bullets() {
    $$('#dashGrid > .pbox').forEach((tile) => {
      const id = (tile.dataset.mod || '').slice('project:'.length);
      const at = Math.max(0, state.projects.findIndex((p) => p.id === id));
      const head = tile.querySelector(':scope > .pbox-head'), name = head?.querySelector('.pbox-name');
      if (!name) return;
      tile.dataset.pfLine = at % LINES.length;
      head.dataset.pfLetter = (Array.from(name.textContent.trim())[0] || '').toUpperCase();
    });
  }
  function draw() {
    if (!document.body.style.getPropertyValue('--pf-map')) {
      Object.entries(pictures()).forEach(([name, value]) => document.body.style.setProperty(name, value));
    }
    titles();
    bullets();
    recall();
  }

  /* ---- the wall across the track: painted again only when the window changes ---- */
  let wallSize = '', waiting = 0;
  function column(x, X, H) {
    box(x, linear(x, X, 0, X + 54, 0, [
      [0, '#132e23'], [.04, '#47775f'], [.1, '#2b5a45'], [.26, '#214936'], [.28, '#06100c'], [.3, '#0b1c15'], [.44, '#17362a'],
      [.62, '#1d4332'], [.72, '#112a20'], [.73, '#6a9a80'], [.76, '#336650'], [.93, '#234c39'], [1, '#08130e']]), X, 0, 54, H);
    for (let y = 70; y < H; y += 58) {
      for (const dx of [8, 46]) {
        if (rnd() < .28) {
          box(x, linear(x, 0, y, 0, y + 40, [[0, 'rgb(140 70 26/.6)'], [1, 'rgb(140 70 26/0)']]), X + dx - 2.5, y + 3, 4, 40);
          chip(x, X + dx + 2, y + 2, 6);
        }
        dome(x, X + dx, y, 5.5, '#2c5b46');
      }
    }
    for (let i = 0; i < H / 28; i++) chip(x, X + [1, 14, 40, 53][rnd() * 4 | 0], rnd() * H, 1 + rnd() * rnd() * 7);
  }
  function wall() {
    const W = window.innerWidth, H = window.innerHeight, size = W + 'x' + H;
    if (size === wallSize) return;
    wallSize = size;
    const [c, x] = canvas(W, H);
    seed = 5;
    box(x, linear(x, 0, 0, 0, H, [[0, '#080a0b'], [.55, '#101314'], [1, '#08090a']]), 0, 0, W, H);
    for (let i = 0; i < 16; i++) {
      const X = 40 + i * W / 15.4;
      box(x, linear(x, X, 0, X + 22, 0, [[0, '#0b0d0e'], [.35, '#1b2021'], [.6, '#131718'], [1, '#070809']]), X, 0, 22, H);
    }
    box(x, 'rgb(5 7 8/.45)', 0, 0, W, H);
    for (const k of [.11, .17]) {
      box(x, '#1a1e1f', 0, H * k, W, 5);
      box(x, '#050606', 0, H * k + 5, W, 3);
    }
    box(x, radial(x, W + 40, H * .8, W * .5, [[0, 'rgb(255 226 170/.2)'], [.35, 'rgb(220 190 140/.07)'], [1, 'rgb(0 0 0/0)']]), 0, 0, W, H);
    grain(x, W, H, W * H / 80, .06);
    if (W >= IRON) {
      for (const X of [0, W - 64]) {
        box(x, 'rgb(0 0 0/.55)', X - 6, 0, 66, H);
        column(x, X, H);
      }
    }
    document.body.style.setProperty('--pf-wall', url(c, 'image/jpeg', .9));
  }

  /* ---- an oncoming train's headlamps, only where nothing is in front of them ---- */
  const BARE = 'html, body, .app-body, .main, .page, .dash-body, .dash-grid, .dash-rail, .wf-board, .wf-column, .pf-lamps';
  let lamps = null, looking = 0;
  function look() {
    looking = 0;
    if (!lamps) return;
    lamps.hidden = window.innerWidth < WIDE;
    if (lamps.hidden) return;
    const r = lamps.getBoundingClientRect();
    const open = [0, .33, .66, 1].every((a) => [0, .5, 1].every((b) => {
      const there = document.elementFromPoint(r.left + r.width * a, r.top + r.height * b);
      return !there || there.matches(BARE);
    }));
    lamps.hidden = !open;
  }
  const lookSoon = () => { if (!looking) looking = requestAnimationFrame(look); };

  /* ---- the line: one stroke through a box's cards, from where they really are ---- */
  const CARDS = ':is(.part, .prow, .drag-placeholder)';
  let watched = new Set(), sizes = null, routing = 0;
  // where a card sits inside its box, not counting a slide still under way
  function place(card, holder) {
    let x = 0, y = 0;
    for (let n = card; n && n !== holder; n = n.offsetParent) {
      x += n.offsetLeft;
      y += n.offsetTop;
    }
    return { x: x + 17, y: y + Math.min(21, card.offsetHeight / 2), top: y, bottom: y + card.offsetHeight };
  }
  function path(columns) {
    const B = 11;
    if (columns.length === 1) {
      const [first, last] = [columns[0][0], columns[0][columns[0].length - 1]];
      return `M${first.x} ${first.y - 14}V${last.y + 14}`;
    }
    const all = columns.flat();
    const top = Math.max(6, Math.min(...all.map((s) => s.top)) - 10), bottom = Math.max(...all.map((s) => s.bottom)) + 9;
    // up the first column, across, down the next, and back again
    let at = columns[0][0].x;
    let d = `M${at} ${columns[0][columns[0].length - 1].y + 14}`;
    for (let i = 1; i < columns.length; i++) {
      const next = columns[i][0].x, over = i % 2 === 1;
      const y = over ? top : bottom, bend = over ? B : -B;
      d += `V${y + bend}L${at + B} ${y}H${next - B}L${next} ${y + bend}`;
      at = next;
    }
    const end = columns[columns.length - 1];
    return d + `V${(columns.length - 1) % 2 ? end[end.length - 1].y + 14 : end[0].y - 14}`;
  }
  // across the top of a project's cards and down the left of each column, clear of every word
  function comb(columns) {
    if (!columns.length) return '';
    const B = 11, end = (c) => Math.max(...c.map((s) => s.bottom)) - 8;
    const first = columns[0], last = columns[columns.length - 1];
    if (first === last) return `M${first[0].x} ${first[0].y - 14}V${end(first)}`;
    const top = Math.min(...columns.map((c) => c[0].top)) - 10;
    return `M${first[0].x} ${end(first)}V${top + B}L${first[0].x + B} ${top}H${last[0].x - B}L${last[0].x} ${top + B}V${end(last)}`
      + columns.slice(1, -1).map((c) => `M${c[0].x} ${top}V${end(c)}`).join('');
  }
  function inColumns(cards, holder) {
    const columns = [];
    cards.map((c) => place(c, holder)).sort((a, b) => a.x - b.x || a.y - b.y).forEach((spot) => {
      const column = columns[columns.length - 1];
      if (column && spot.x - column[0].x < 24) column.push(spot);
      else columns.push([spot]);
    });
    columns.forEach((c) => c.sort((a, b) => a.y - b.y));
    return columns;
  }
  // measures only: every line is drawn after the last one is measured
  function route(holder, colour) {
    const cards = $$(CARDS, holder).filter((c) => c.offsetWidth && !c.closest('.is-lifted'));
    const columns = inColumns(cards, holder), blocks = $$(':scope .wf-block', holder);
    /* Focus sets its projects side by side, in columns that do not line up from one
       row to the next: there each project has a line of its own. */
    const d = !columns.length ? '' : columns.length === 1 || !blocks.length ? path(columns)
      : blocks.map((block) => comb(inColumns(cards.filter((c) => block.contains(c)), holder))).join('');
    const w = holder.scrollWidth, h = holder.scrollHeight, sign = [d, colour, w, h].join('|');
    return holder.dataset.pfRoute === sign ? null : { holder, colour, d, w, h, sign };
  }
  /* A redraw makes new boxes that nearly always come out as the last ones did, so
     they start as those were left: measuring then finds nothing to change. */
  const HOLDERS = '.page:not(.hidden) :is(#dashGrid > .pbox > .pbox-parts, .wf-list, .plist)';
  const left = new Map();
  const nameOf = (holder) => currentPage + '|' + (holder.closest('[data-mod]')?.dataset.mod || holder.closest('[data-col]')?.dataset.col || currentProjectId);
  function recall() {
    $$(HOLDERS).forEach((holder) => {
      const was = left.get(nameOf(holder));
      if (!was || holder.dataset.pfRoute) return;
      holder.classList.toggle('pf-across', was.across);
      holder.dataset.pfRoute = was.sign;
      holder.style.setProperty('--pf-route', was.line);
    });
    $$('#dashGrid .nw-hero .nw-name').forEach((name) => {
      const was = left.get('step|' + name.textContent);
      if (!was || name.dataset.pfFit) return;
      name.dataset.pfFit = was.sign;
      name.style.setProperty('--pf-size', was.size);
    });
  }
  function lay({ holder, colour, d, w, h, sign }) {
    holder.dataset.pfRoute = sign;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">`
      + `<path d="${d}" fill="none" stroke="${colour}" stroke-width="8" stroke-linejoin="round"/></svg>`;
    const line = d ? `url("data:image/svg+xml,${encodeURIComponent(svg)}")` : 'none';
    holder.style.setProperty('--pf-route', line);
    if (left.size > 120) left.clear();
    left.set(nameOf(holder), { sign, line, across: holder.classList.contains('pf-across') });
  }
  const FLOW = { todo: '#1c55a0', doing: '#1d7f45', done: '#55585a' };
  function colourOf(holder) {
    const tile = holder.closest('[data-pf-line]');
    if (tile) return LINES[tile.dataset.pfLine];
    const lane = holder.closest('.wf-column');
    if (lane) return FLOW[lane.dataset.col] || FLOW.todo;
    return LINES[Math.max(0, state.projects.findIndex((p) => p.id === currentProjectId)) % LINES.length];
  }
  function routes() {
    /* A box out of sight is not laid out until it is scrolled to, and measuring it
       would make the browser do that work each time: it is drawn when it appears. */
    const holders = $$(HOLDERS).filter((holder) => holder.checkVisibility({ contentVisibilityAuto: true }));
    // room for the line to cross over, wherever cards stand side by side
    const across = holders.map((holder) => new Set($$(':scope > .part, .wf-card > .part', holder).map((c) => place(c, holder).x)).size > 1);
    holders.forEach((holder, i) => holder.classList.toggle('pf-across', across[i]));
    holders.map((holder) => route(holder, colourOf(holder))).filter(Boolean).forEach(lay);
    holders.forEach((holder) => {
      if (!watched.has(holder)) {
        watched.add(holder);
        sizes.observe(holder);
      }
    });
    watched.forEach((holder) => {
      if (holder.isConnected) return;
      sizes.unobserve(holder);
      watched.delete(holder);
    });
  }
  const routeSoon = () => { if (!routing) routing = requestAnimationFrame(() => { routing = 0; if (sizes) routes(); }); };
  const appeared = (e) => { if (!e.skipped) routeSoon(); };

  /* ---- a long step on the enamel sign is set smaller until all of it shows ---- */
  function fitNames() {
    $$('#dashGrid .nw-hero .nw-name').forEach((name) => {
      const sign = [name.textContent, name.clientWidth, name.clientHeight].join('|');
      if (!name.clientWidth || name.dataset.pfFit === sign) return;
      name.dataset.pfFit = sign;
      // the sign grows with its words, so a sentence starts smaller than a few words do
      const letters = name.textContent.trim().length;
      let size = letters > 48 ? 28 : letters > 28 ? 40 : 52;
      name.style.setProperty('--pf-size', size + 'px');
      while (size > 17 && (name.scrollHeight > name.clientHeight + 1 || name.scrollWidth > name.clientWidth + 1)) {
        size -= 3;
        name.style.setProperty('--pf-size', size + 'px');
      }
      left.set('step|' + name.textContent, { sign, size: size + 'px' });
    });
  }

  function measured() {
    if (!lamps) {
      lamps = document.createElement('div');
      lamps.className = 'pf-lamps';
      lamps.setAttribute('aria-hidden', 'true');
      document.body.appendChild(lamps);
      sizes = new ResizeObserver(routeSoon);
      document.addEventListener('scroll', lookSoon, { capture: true, passive: true });
      document.addEventListener('contentvisibilityautostatechange', appeared, true);
    }
    if (!waiting) wall();
    fitNames();
    routes();
    lookSoon();
  }
  function resized() {
    clearTimeout(waiting);
    waiting = setTimeout(() => {
      waiting = 0;
      wall();
      lookSoon();
    }, 180);
  }
  function clear() {
    clearTimeout(waiting);
    cancelAnimationFrame(looking);
    cancelAnimationFrame(routing);
    waiting = looking = routing = 0;
    wallSize = '';
    sizes?.disconnect();
    sizes = null;
    watched = new Set();
    left.clear();
    document.removeEventListener('scroll', lookSoon, { capture: true });
    document.removeEventListener('contentvisibilityautostatechange', appeared, true);
    lamps?.remove();
    lamps = null;
    $$('[data-pf-name]').forEach(untile);
    $$('[data-pf-line]').forEach((n) => delete n.dataset.pfLine);
    $$('[data-pf-letter]').forEach((n) => delete n.dataset.pfLetter);
    $$('[data-pf-route]').forEach((n) => { delete n.dataset.pfRoute; unset(n, ['--pf-route']); });
    $$('[data-pf-fit]').forEach((n) => { delete n.dataset.pfFit; unset(n, ['--pf-size']); });
    $$('.pf-across').forEach((n) => n.classList.remove('pf-across'));
    unset(document.body, ['--pf-wall', ...Object.keys(made || {})]);
  }
  return { draw, measured, resized, clear };
})();
