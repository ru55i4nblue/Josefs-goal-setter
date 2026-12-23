'use strict';
/* ============================================================
   The hangings of the Bauhaus theme, after the weaving workshop of Gunta
   Stoelzl and Anni Albers: a warp of bare threads, and one woven band for each
   step that is done, from the foot up. A part that is behind has a thread
   hanging loose, and a finished one has its fringe.

   weave(seed, steps, done, loose, w, h, cell) gives a background image.
   ============================================================ */
const BauhausArt = (() => {
  const INK = '#14100f', RED = '#cf3a26', YELLOW = '#f0b13c', BLUE = '#1f4f91', CREAM = '#f6ecd9', GREY = '#9d9284';
  // two colours to a band, on a third
  const YARNS = [[CREAM, INK, RED], [YELLOW, INK, RED], [BLUE, CREAM, YELLOW], [INK, CREAM, YELLOW], [RED, CREAM, INK], [CREAM, BLUE, INK], [GREY, INK, CREAM], [YELLOW, BLUE, CREAM]];
  const n1 = (v) => +v.toFixed(1);
  const box = (x, y, w, h) => `M${n1(x)} ${n1(y)}h${n1(w)}v${n1(h)}h${n1(-w)}z`;

  // each returns the shapes of its first and of its second yarn, for a band w wide and h high
  const BANDS = [
    function stripes(w, h, c) {
      let a = '', b = '';
      for (let y = c * .5, i = 0; y < h; y += c * 1.25, i++) { if (i % 3 === 1) b += box(0, y, w, c * .7); else a += box(0, y, w, c * .35); }
      return [a, b];
    },
    function checks(w, h, c) {
      let a = '', b = '';
      for (let y = 0, r = 0; y < h; y += c, r++) for (let x = 0, i = 0; x < w; x += c, i++) if ((r + i) % 2) { if (i % 6 === 1) b += box(x, y, c, Math.min(c, h - y)); else a += box(x, y, c, Math.min(c, h - y)); }
      return [a, b];
    },
    function blocks(w, h, c) {
      let a = '', b = '';
      const s = c * 4;
      for (let x = 0, i = 0; x < w; x += s, i++) {
        if (i % 2) { for (let y = c * .3; y < h; y += c * .8) a += box(x, y, s, c * .4); } else b += box(x + c * .8, h * .2, s - c * 1.6, h * .6);
      }
      return [a, b];
    },
    function posts(w, h, c) {
      let a = '', b = '';
      for (let x = c * .5, i = 0; x < w; x += c * 1.5, i++) { if (i % 4 === 2) b += box(x, 0, c * .9, h); else a += box(x, i % 2 ? h * .5 : 0, c * .55, h * .5); }
      return [a, b];
    },
    function teeth(w, h, c) {
      let a = '', b = '';
      const s = c * 2.4;
      for (let x = 0; x < w; x += s) { a += `M${n1(x)} ${n1(h)}l${n1(s / 2)} ${n1(-h * .62)}l${n1(s / 2)} ${n1(h * .62)}z`; b += box(x + s * .36, h * .08, s * .28, h * .18); }
      return [a, b];
    },
    function ladders(w, h, c) {
      let a = '', b = '';
      for (let x = 0, i = 0; x < w; x += c * 3, i++) { a += box(x, 0, c * .5, h); for (let y = c * .4; y < h; y += c) { if (i % 3 === 1) b += box(x + c * .9, y, c * 1.6, c * .45); else a += box(x + c * .9, y, c * 1.6, c * .3); } }
      return [a, b];
    }
  ];

  function weave(seed, steps, done, loose, w, h, cell) {
    const next = ThemeKit.rng(ThemeKit.hash(seed)), full = done >= steps, foot = full ? Math.min(9, h * .1) : 0;
    const start = Math.floor(next() * 48), high = (h - foot) / steps, top = h - foot - high * done;
    const id = 'w' + cell;
    let out = '', warp = '';
    // the bare warp, a thread every three pixels, a second colour now and then
    for (let x = 1.5; x < w; x += 3) warp += `M${n1(x)} 0V${n1(top)}`;
    if (!full) out += `<path d="${warp}" stroke="#8d8272" stroke-width=".9"/><path d="M0 ${n1(top * .5)}H${w}" stroke="#8d8272" stroke-width="1.6"/>`;
    for (let i = 0; i < done; i++) {
      const y = h - foot - high * (i + 1), kind = (start + i * 5) % BANDS.length, yarn = YARNS[(start + i * 3) % YARNS.length];
      const [a, b] = BANDS[kind](w, high, cell);
      out += `<svg y="${n1(y)}" width="${w}" height="${n1(high)}" overflow="hidden"><path d="${box(0, 0, w, high)}" fill="${yarn[0]}"/><path d="${a}" fill="${yarn[1]}"/><path d="${b}" fill="${yarn[2]}"/></svg>`;
    }
    if (done) out += `<path d="${box(0, top, w, high * done)}" fill="url(#${id})"/>`;
    // the edge the next band will be beaten up against, with the shuttle lying on it
    if (!full) {
      const y = Math.max(6, top - 3.5), l = Math.min(26, w * .45), x = w * (.2 + next() * .3);
      out += `<path d="M0 ${n1(top)}H${w}" stroke="${INK}" stroke-width="1.6"/><path d="M${n1(x)} ${n1(y)}q${n1(l / 2)} -6.5 ${n1(l)} 0q${n1(-l / 2)} 6.5 ${n1(-l)} 0z" fill="${RED}" stroke="${INK}" stroke-width="1.2"/>`;
    }
    if (foot) for (let x = 3; x < w; x += 5) out += `<path d="M${x} ${n1(h - foot)}v${n1(foot * .85)}" stroke="${CREAM}" stroke-width="2"/><path d="M${x} ${n1(h - foot)}v${n1(foot * .85)}" stroke="${INK}" stroke-width=".8"/>`;
    if (loose) {
      const x = w * .66, y = h * .12, d = `M${n1(x)} 0C${n1(x + w * .3)} ${n1(y)} ${n1(x - w * .42)} ${n1(h * .34)} ${n1(x - w * .05)} ${n1(h * .5)}S${n1(x + w * .3)} ${n1(h * .7)} ${n1(x - w * .12)} ${n1(h * .9)}`;
      out += `<path d="${d}" stroke="${INK}" stroke-width="5"/><path d="${d}" stroke="${RED}" stroke-width="2.6"/>`;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><pattern id="${id}" width="3" height="3" patternUnits="userSpaceOnUse"><path d="M0 0h3v.7h-3z" fill="#000" fill-opacity=".2"/><path d="M0 0h.7v3h-.7z" fill="#fff" fill-opacity=".16"/></pattern></defs><g fill="none">${out}</g></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }
  return { weave };
})();
