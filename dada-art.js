'use strict';
/* ============================================================
   The Dada theme's collages: a cutting for each step. A step that is done is
   pasted on; the others are still dashed lines to cut along. A part that is
   behind is torn across.
   Printers' ornaments, letters and paper: it knows numbers, never anything the
   owner wrote. The same part always gets the same collage.
   ============================================================ */
const DadaArt = (() => {
  const INK = '#12100c', WHITE = '#f3efe4', RED = '#c23a2a', KRAFT = '#b08a50', PINK = '#eccbc0', BLUE = '#2c5878', MUSTARD = '#e2a833', MOST = 12;
  const PAPER = [[WHITE, INK], [RED, WHITE], [INK, WHITE], [PINK, RED], [KRAFT, INK], [MUSTARD, INK], [WHITE, RED], [BLUE, WHITE]];
  const SIGNS = [...'☛✂☂♞⚙☎✈⚓♛☠♫⚖✒♟⌛☯✪☞'], LETTERS = [...'dAD&8R?M5a7ß'];
  const FACES = ["Georgia,serif", "Impact,'Arial Narrow',sans-serif", "'Courier New',monospace", "'Arial Black',Arial,sans-serif", "'Palatino Linotype',Palatino,serif"];
  const n1 = (n) => +n.toFixed(1), P = (x, y) => `${n1(x)} ${n1(y)}`;
  const plan = (steps, done) => {
    const all = Math.min(MOST, Math.max(1, steps));
    return { all, pasted: steps > MOST ? Math.floor(done / steps * MOST) : steps ? done : 0 };
  };
  const paperOf = (seed, i) => (ThemeKit.hash(seed + 'paper') + i * 3) % PAPER.length;
  // beside the step's name, where black would not show on a black card
  const colour = (seed, i) => { const paper = PAPER[paperOf(seed, i)][0]; return paper === INK ? WHITE : paper; };

  // four corners cut by hand
  function cut(next, x, y, w, h, wild) {
    const j = () => (next() - .5) * wild;
    return [[x - w / 2 + j() * w, y - h / 2 + j() * h], [x + w / 2 + j() * w, y - h / 2 + j() * h], [x + w / 2 + j() * w, y + h / 2 + j() * h], [x - w / 2 + j() * w, y + h / 2 + j() * h]];
  }
  const shape = (pts) => `M${pts.map((p) => P(...p)).join('L')}Z`;
  // columns of print too small to read
  function print(next, x, y, w, h, tone) {
    let d = '';
    for (let r = 0; r < Math.floor(h / 4); r++) d += `M${P(x - w / 2, y - h / 2 + r * 4 + 2)}h${n1(w * (.7 + next() * .3))}`;
    return `<path stroke='${tone}' stroke-opacity='.55' stroke-width='1.5' stroke-dasharray='7 1.5 4 1.5 10 2' fill='none' d='${d}'/>`;
  }

  function collage(seed, steps, done, torn, w, h) {
    const next = ThemeKit.rng(ThemeKit.hash(seed + 'dada'));
    next();
    const { all, pasted } = plan(steps, done);
    let cols = 1, r = 0;
    for (let c = 1; c <= all; c++) {
      const rr = Math.min(w / c, h / Math.ceil(all / c));
      if (rr > r + .5) { r = rr; cols = c; }
    }
    const rows = Math.ceil(all / cols), first = Math.floor(next() * SIGNS.length);
    // what was on the table already: a corner of newspaper and a sheet of dots
    const a = cut(next, w * (.3 + next() * .4), h * .3, w * .95, h * .62, .16), b = cut(next, w * (.4 + next() * .3), h * .72, w * .8, h * .55, .2);
    let body = `<path fill='#000' fill-opacity='.28' transform='translate(1.5 2)' d='${shape(b)}'/><path fill='${KRAFT}' d='${shape(b)}'/><path fill='url(#o)' d='${shape(b)}'/><path fill='#000' fill-opacity='.28' transform='translate(1.5 2)' d='${shape(a)}'/><path fill='#ded8c8' d='${shape(a)}'/><g clip-path='url(#n)'>${print(next, w * .5, h * .3, w * .9, h * .6, INK)}</g>`;
    for (let i = 0; i < all; i++) {
      const row = Math.floor(i / cols), inRow = Math.min(cols, all - row * cols);
      const x = w / 2 + (i % cols - (inRow - 1) / 2) * w / cols + (next() - .5) * r * .12, y = (row + .5) * h / rows + (next() - .5) * r * .12;
      const s = Math.min(r, Math.max(w / cols, h / rows) * .8) * .92, turn = (next() - .5) * 26, [paper, ink] = PAPER[paperOf(seed, i)];
      const box = shape(cut(next, 0, 0, s * (.84 + next() * .14), s * (.84 + next() * .14), .13)), letter = next() < .34, face = FACES[Math.floor(next() * FACES.length)];
      const sign = letter ? LETTERS[Math.floor(next() * LETTERS.length)] : SIGNS[(first + i * 5) % SIGNS.length] + '\uFE0E';
      body += `<g transform='translate(${P(x, y)}) rotate(${n1(turn)})'>` + (i < pasted
        ? `<path fill='#000' fill-opacity='.35' transform='translate(1.5 2.2)' d='${box}'/><path fill='${paper}' d='${box}'/><text text-anchor='middle' dominant-baseline='central' font-size='${n1(s * (letter ? .92 : .8))}' font-weight='${letter ? 700 : 400}' font-family="${letter ? face : "'Segoe UI Symbol','Apple Symbols','Noto Sans Symbols 2',sans-serif"}" fill='${ink}'>${sign === '&' ? '&amp;' : sign}</text>`
        : `<path fill='#f3efe4' fill-opacity='.82' stroke='${INK}' stroke-width='1.4' stroke-dasharray='4 3' d='${box}'/>${i === pasted && s > 20 ? `<text text-anchor='middle' dominant-baseline='central' font-size='${n1(Math.min(30, s * .5))}' font-family="'Segoe UI Symbol','Apple Symbols',sans-serif" fill='${INK}'>✂\uFE0E</text>` : ''}`) + `</g>`;
    }
    if (torn) {
      // torn across, and put back not quite together
      const up = [], down = [], y0 = h * (.3 + next() * .15), y1 = h * (.55 + next() * .2), n = 12;
      for (let i = 0; i <= n; i++) {
        const x = w * i / n, y = y0 + (y1 - y0) * i / n + (next() - .5) * h * .07;
        up.push([x, y - 1.5 - next() * 3]);
        down.push([x, y + 3 + next() * 4]);
      }
      body += `<path fill='${WHITE}' d='M${up.map(([x, y]) => P(x, y - 2.5)).join('L')}L${down.slice().reverse().map(([x, y]) => P(x, y + 2.5)).join('L')}Z'/><path fill='${INK}' d='M${up.map((p) => P(...p)).join('L')}L${down.slice().reverse().map((p) => P(...p)).join('L')}Z'/>`;
    }
    const defs = `<defs><pattern id='o' width='5' height='5' patternUnits='userSpaceOnUse' patternTransform='rotate(28)'><circle cx='2.5' cy='2.5' r='1.35' fill='${INK}' fill-opacity='.7'/></pattern><clipPath id='n'><path d='${shape(a)}'/></clipPath></defs>`;
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' preserveAspectRatio='none'>${defs}${body}</svg>`)}")`;
  }

  // a sheet's edges as a CSS shape, cut by hand and never quite square
  function edges(seed, wild, far = wild) {   // far: at the right and the foot
    const next = ThemeKit.rng(ThemeKit.hash(seed + 'edge'));
    next();
    const j = () => (next() * wild).toFixed(1) + 'px', k = () => `calc(100% - ${(next() * far).toFixed(1)}px)`, mid = () => (30 + next() * 40).toFixed(0) + '%';
    return `polygon(${j()} ${j()}, ${mid()} ${j()}, ${k()} ${j()}, ${k()} ${mid()}, ${k()} ${k()}, ${mid()} ${k()}, ${j()} ${k()}, ${j()} ${mid()})`;
  }
  // letters or words, each from another box: a paper, an ink, a face and a slant
  function scrap(seed) {
    const next = ThemeKit.rng(ThemeKit.hash(seed + 'scrap'));
    next(); next();
    const [paper, ink] = PAPER[[0, 2, 1, 0, 3, 5, 2, 0][Math.floor(next() * 8)]];
    return { paper, ink, face: Math.floor(next() * 5), turn: ((next() - .5) * 9).toFixed(1) };
  }
  return { collage, edges, scrap, colour, FACES };
})();
if (typeof module !== 'undefined') module.exports = DadaArt;
