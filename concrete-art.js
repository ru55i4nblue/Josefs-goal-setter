'use strict';
/* ============================================================
   The typed pictures of the Concrete poetry theme, after Gomringer, Finlay and
   Houedard: the words are the picture. A part's steps are typed one after the
   other into a shape, over and over: what is done in dark ink, the step that is
   next in colour, the rest faint. The letters of a part that is behind have
   fallen in a heap, and a part that is done is a full stop.

   type(shape, words, done, inks, w, h, size) gives a background image.
   ============================================================ */
const ConcreteArt = (() => {
  const n1 = (v) => +v.toFixed(1);
  // letters and figures only: it is for the look, and the names are the owner's to spell
  const plain = (s) => (String(s).normalize('NFC').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).join(' ');

  // is the point inside? x and y go from -1 to 1 over the shape
  const SHAPES = {
    circle: (x, y) => x * x + y * y <= 1.02,
    fallen: (x, y) => x * x + y * y <= 1.02,
    diamond: (x, y) => Math.abs(x) + Math.abs(y) <= 1.04,
    hourglass: (x, y) => Math.abs(x) <= Math.max(.14, Math.abs(y) * 1.05),
    pyramid: (x, y) => Math.abs(x) <= (y + 1.1) / 2,
    right: (x, y) => (x < .08 ? Math.abs(y) < .36 : Math.abs(y) <= 1.05 - (x - .08) / .92),
    down: (x, y) => (y < .08 ? Math.abs(x) < .42 : Math.abs(x) <= 1.05 - (y - .08) / .92),
    field: () => true
  };
  // how high each may be for its width
  const TALL = { hourglass: 1.7, down: 1.5, pyramid: 1.1, right: .8, field: 99 };
  // and how wide for its height
  const WIDE = { circle: 1, fallen: 1, diamond: 1, hourglass: 1.1, pyramid: 1.5, right: 1.35, down: 1 };

  function type(shape, words, done, inks, w, h, size, seed) {
    const svg = (body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g font-family="Courier New, Courier, monospace" font-size="${size}" font-weight="700">${body}</g></svg>`)}")`;
    if (shape === 'stop') { const r = Math.min(w, h) * .2; return svg(`<circle cx="${n1(w / 2)}" cy="${n1(h * .6)}" r="${n1(r)}" fill="${inks[0]}"/>`); }
    if (shape === 'arrow') shape = h > w * 1.25 ? 'down' : 'right';
    const cw = size * .6, lh = size * .86, cols = Math.max(3, Math.floor(w / cw)), rows = Math.max(2, Math.floor((h - 2) / lh));
    const left = (w - cols * cw) / 2, top = (h - rows * lh) / 2, inside = SHAPES[shape];
    const high = Math.min(rows * lh, cols * cw * (TALL[shape] || 1)), wide = Math.min(cols * cw, high * (WIDE[shape] || 99));
    const half = wide / 2 + cw * .1;
    const mid = shape === 'fallen' ? Math.max(high / 2, rows * lh * .42) : rows * lh / 2;
    // the places a letter goes, in the order they are read
    const places = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (Math.abs((c + .5) * cw - cols * cw / 2) <= half && inside(((c + .5) * cw - cols * cw / 2) / (wide / 2), ((r + .5) * lh - mid) / (high / 2)) && Math.abs((r + .5) * lh - mid) <= high / 2 + 1) places.push([r, c]);
    const texts = words.map((s) => plain(s) || 'word'), each = places.length / texts.length, grid = Array.from({ length: rows }, () => []);
    const letters = places.map(([r, c], i) => {
      const n = Math.min(texts.length - 1, Math.floor(i / each)), text = size < 10 ? texts[n].replace(/ /g, '') : texts[n] + ' ';
      return { r, c, ch: [...text][(i - Math.ceil(n * each)) % [...text].length], ink: n < done ? 0 : n === done ? 1 : 2 };
    });
    if (shape === 'fallen') {
      // what was not done in time comes off the page, the lowest letters first
      const next = ThemeKit.rng(ThemeKit.hash(seed)), heap = Array(cols).fill(0);
      letters.filter((l) => !l.ink).forEach((l) => { grid[l.r][l.c] = l; });
      letters.filter((l) => l.ink).reverse().forEach((l) => {
        const luck = next();
        if (luck > .3) {
          let c = Math.min(cols - 1, Math.max(0, l.c + Math.round((next() - .5) * 5)));
          [c - 1, c + 1].forEach((k) => { if (k >= 0 && k < cols && heap[k] < heap[c] - 1) c = k; });
          l.c = c;
          l.r = Math.max(l.r, rows - 1 - heap[c]++);
        } else if (luck > .16) l.r = Math.min(rows - 1, l.r + 1 + Math.floor(next() * rows * .4));
        if (l.ch !== ' ' && !grid[l.r][l.c]) grid[l.r][l.c] = l;
      });
    } else letters.forEach((l) => { grid[l.r][l.c] = l; });
    let out = '';
    grid.forEach((line, r) => {
      for (let c = 0; c < cols; c++) {
        const ink = line[c]?.ink;
        if (ink === undefined) continue;
        let run = '', from = c;
        while (c < cols && line[c]?.ink === ink) run += line[c++].ch;
        c--;
        const n = [...run].length;
        if (run.trim()) out += `<text x="${n1(left + from * cw)}" y="${n1(top + (r + .78) * lh)}"${n > 1 ? ` textLength="${n1(n * cw)}"` : ''} xml:space="preserve" fill="${inks[ink]}"${ink === 2 && inks[3] ? ` fill-opacity="${inks[3]}"` : ''}>${run}</text>`;
      }
    });
    return svg(out);
  }
  return { type };
})();
