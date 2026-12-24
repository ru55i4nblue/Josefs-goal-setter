'use strict';
/* ============================================================
   The Isfahan theme's tilework: an arch whose tiles turn gold from the foot up,
   a dome that turns gold from the middle outward, and a row of arches with one
   for each step. Where a part is behind, the tiles that are not done have come
   away and the bare brick shows.
   Geometry only: it knows numbers, never anything the owner wrote. The same
   part always gets the same dome.
   ============================================================ */
const IsfahanArt = (() => {
  // the tile and the line round it
  const TILE = { lit: ['#e6b754', '#f3d58f'], dim: ['#22388f', '#3a53ad'], gone: ['#a98058', '#8a6440'] };
  const BED = { lit: '#e6b754', dim: '#182a78', gone: '#8a6440' };          // what is behind them
  const n = (v) => +v.toFixed(1), P = (x, y) => `${n(x)} ${n(y)}`, TAU = Math.PI * 2;
  const rest = (late) => (late ? 'gone' : 'dim');

  // too many steps to show each: some gold as soon as one is done, all of it only when all are
  const share = (steps, done, most) => {
    if (steps <= most) return [Math.max(1, steps), done];
    return [most, done >= steps ? most : done ? Math.min(most - 1, Math.max(1, Math.round(done / steps * most))) : 0];
  };

  const out = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${n(w)} ${n(h)}' preserveAspectRatio='none'>${body}</svg>`)}")`;

  // a four-centred arch: quick at the shoulder, nearly straight to the point
  function arch(x, y, w, h) {
    const rise = Math.min(w * .56, h * .5), s = y + rise, half = w / 2, m = x + half;
    return `M${P(x, y + h)}L${P(x, s)}C${P(x, s - rise * .52)} ${P(x + half * .3, s - rise * .66)} ${P(m, y)}`
      + `C${P(x + w - half * .3, s - rise * .66)} ${P(x + w, s - rise * .52)} ${P(x + w, s)}L${P(x + w, y + h)}Z`;
  }
  const frame = (d, line) => `<path d='${d}' fill='none' stroke='#0b1344' stroke-width='${n(line + 2)}'/><path d='${d}' fill='none' stroke='#3fb2bf' stroke-width='${n(line * .55)}'/>`;

  // one tile: an almond that locks into its neighbours
  function tile(x, y, w, h, kind, line) {
    const m = x + w / 2, c = y + h / 2, a = h * .27;
    const d = `M${P(m, y)}C${P(m, y + a)} ${P(x + w, c - a)} ${P(x + w, c)}C${P(x + w, c + a)} ${P(m, y + h - a)} ${P(m, y + h)}`
      + `C${P(m, y + h - a)} ${P(x, c + a)} ${P(x, c)}C${P(x, c - a)} ${P(m, y + a)} ${P(m, y)}Z`;
    return `<path d='${d}' fill='${TILE[kind][0]}' stroke='${TILE[kind][1]}' stroke-width='${line}'/>`;
  }

  /* a card: a row of tiles for each step, up to four */
  function niche(steps, done, late, w, h, line) {
    const [rows, lit] = share(steps, done, 4), all = lit >= rows, off = rest(late);
    const edge = line * .9, d = arch(edge, edge, w - 2 * edge, h - 2 * edge + 20);
    const th = (h - edge - (w - 2 * edge) * .3) / rows, tw = Math.min(w * .74, th * 1.15), half = Math.ceil(w / tw) + 1;
    const row = (from, i, kind, thin) => {
      let s = '';
      for (let c = -half; c <= half; c++) s += tile(w / 2 - tw / 2 + (c + from) * tw, h - (i + 1) * th - 1, tw, th, kind, thin);
      return s;
    };
    let s = `<rect width='${n(w)}' height='${n(h)}' fill='${BED[all ? 'lit' : off]}'/>`;
    for (let i = -1; i <= rows; i++) s += row(.5, i + .5, all || i + 1 < lit ? 'lit' : off, .8);
    for (let i = 0; i <= rows; i++) s += row(0, i, all || i < lit ? 'lit' : off, 1.1);
    return out(w, h, `<defs><clipPath id='c'><path d='${d}'/></clipPath></defs><g clip-path='url(#c)'>${s}</g>${frame(d, line)}`);
  }

  /* what comes first: an arch with the dome seen from below */
  function dome(seed, steps, done, late, w, h, line) {
    const [count, lit] = share(steps, done, 8), next = ThemeKit.rng(ThemeKit.hash(seed + 'dome'));
    const x = line * .9, y = line * .9, wide = w - 2 * x, R = wide * .5, cx = w / 2, cy = y + wide * .2 + R;
    const d = arch(x, y, wide, h - y + 20), rings = Math.max(5, count - 1), across = 16, turn = TAU / across;
    const r0 = R * .2, grow = Math.pow(1.02 / .2, 1 / rings), radius = (i) => r0 * Math.pow(grow, i - 1);
    // the gold covers as much of the dome as is done, and each step moves it by a ring at least
    const upTo = [0];
    upTo[count] = rings + 1;
    for (let j = count - 1; j > 0; j--) upTo[j] = Math.max(j, Math.min(upTo[j + 1] - 1, Math.round(Math.log(Math.sqrt(j / count) * R / r0) / Math.log(grow) + .5)));
    const at = (r, a) => P(cx + r * Math.cos(a), cy + r * Math.sin(a));
    const curve = (r1, a1, r2, a2) => `C${at((r1 + r2) / 2, a1)} ${at((r1 + r2) / 2, a2)} ${at(r2, a2)}`;
    // rings past the last one only fill the corners: they turn gold with it
    let far = rings;
    while (radius(far) < Math.hypot(w / 2, h - cy)) far++;
    let s = `<rect width='${n(w)}' height='${n(h)}' fill='${late ? BED.gone : '#0f1950'}'/>`;
    for (let i = far; i >= 0; i--) {
      const r1 = radius(i), r2 = radius(i + 1), r3 = radius(i + 2), on = i < upTo[lit] || lit === count;
      for (let j = 0; j < across; j++) {
        const a = (j + (i % 2) / 2) * turn, gone = late && !on && next() < .62;
        const [fill, edge] = on ? [i % 2 ? '#e0ae48' : '#eec56c', '#f8e6b8'] : gone ? TILE.gone : [i % 2 ? '#1d3288' : '#253f9f', '#4a63bd'];
        s += `<path d='M${at(r1, a)}${curve(r1, a, r2, a + turn / 2)}${curve(r2, a + turn / 2, r3, a)}${curve(r3, a, r2, a - turn / 2)}${curve(r2, a - turn / 2, r1, a)}Z' fill='${fill}' stroke='${edge}'/>`;
      }
    }
    // the flower in the middle
    let petals = '';
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU, b = .49, r = r0 * .9;
      petals += `M${P(cx, cy)}Q${at(r, a - b)} ${at(r, a)}Q${at(r, a + b)} ${P(cx, cy)}`;
    }
    s += `<circle cx='${n(cx)}' cy='${n(cy)}' r='${n(r0)}' fill='#f4ead0'/><path d='${petals}' fill='#2fa3b1'/><circle cx='${n(cx)}' cy='${n(cy)}' r='${n(r0 * .24)}' fill='#f4ead0'/>`;
    return out(w, h, `<defs><clipPath id='c'><path d='${d}'/></clipPath></defs><g clip-path='url(#c)'>${s}</g>${frame(d, line)}`);
  }

  /* the side panel: an arch for each step, up to eight */
  function arcade(steps, done, late, w, h, line) {
    const [count, lit] = share(steps, done, 8), pitch = Math.min(w / count, h * .82), from = (w - pitch * count) / 2;
    let s = '';
    for (let i = 0; i < count; i++) {
      const kind = i < lit ? 'lit' : rest(late), x = from + i * pitch + line, aw = pitch - 2 * line, d = arch(x, line, aw, h + 20), tw = aw * .74, th = Math.min(tw * 1.3, h * .62);
      s += `<path d='${d}' fill='${BED[kind]}'/>${tile(x + (aw - tw) / 2, h - th - h * .06, tw, th, kind, 1.2)}${frame(d, line)}`;
    }
    return out(w, h, s);
  }
  return { niche, dome, arcade };
})();
