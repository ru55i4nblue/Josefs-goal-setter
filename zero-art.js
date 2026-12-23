'use strict';
/* ============================================================
   The reliefs of the Zero theme: a field of nails in the manner of Guenther
   Uecker, with a cut in the manner of Lucio Fontana. The nails are shared out
   between the steps: a step still to do has only the holes marked, a step
   that is done has its nails in, each with a shadow away from the light.

   field(seed, steps, done, cut, dark, w, h, pitch, light, long) gives a
   background image. Four paths draw all of it, however many nails there are.
   ============================================================ */
const ZeroArt = (() => {
  const n1 = (v) => v.toFixed(1);

  // the order in which a field fills up: round a centre, outwards from it, or as a wave across
  const ORDERS = [
    (x, y, cx, cy) => Math.atan2(y - cy, x - cx),
    (x, y, cx, cy) => Math.hypot(x - cx, y - cy),
    (x, y, cx, cy, h) => x + Math.sin(y / h * 6.3) * 12
  ];

  function field(seed, steps, done, cut, dark, w, h, pitch, light, long) {
    const next = ThemeKit.rng(ThemeKit.hash(seed)), order = ORDERS[Math.floor(next() * 3)];
    while ((w / pitch) * (h / pitch) > 420) pitch += 1;
    const cols = Math.max(1, Math.floor((w - 10) / pitch)), rows = Math.max(1, Math.floor((h - 10) / pitch));
    const x0 = (w - (cols - 1) * pitch) / 2, y0 = (h - (rows - 1) * pitch) / 2;
    const cx = w * (.3 + next() * .4), cy = h * (.3 + next() * .4), turn = next() * 6.3, lean = pitch * .34;
    // the cut: a long lens, a little off upright
    const ax = w * (.56 + next() * .14), bx = w * (.34 + next() * .14), ay = h * .07, by = h * .93, fat = Math.min(9, w * .07);
    const gap = (x, y) => (cut ? Math.abs(x - (ax + (bx - ax) * (y - ay) / (by - ay))) : 99);
    let all = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = x0 + c * pitch + (r % 2 ? pitch * .22 : -pitch * .22), y = y0 + r * pitch;
        if (gap(x, y) > fat + 4) all.push([x, y, order(x, y, cx, cy, h)]);
      }
    }
    all.sort((a, b) => a[2] - b[2]);
    let shadow = '', shaft = '', rim = '', head = '', hole = '', soon = '';
    all.forEach(([x, y], i) => {
      const step = Math.floor(i * steps / all.length);
      if (step >= done) {
        const dot = `M${n1(x)} ${n1(y)}h0`;
        if (step === done) soon += dot; else hole += dot;
        return;
      }
      // each leans a little with its neighbours, like grass in wind
      const way = turn + Math.atan2(y - cy, x - cx) + Math.hypot(x - cx, y - cy) / 38, tx = x + Math.cos(way) * lean, ty = y + Math.sin(way) * lean - 1;
      shadow += `M${n1(x)} ${n1(y)}L${n1(tx + light[0] * long)} ${n1(ty + light[1] * long)}`;
      shaft += `M${n1(x)} ${n1(y)}L${n1(tx)} ${n1(ty)}`;
      rim += `M${n1(tx + light[0] * .5)} ${n1(ty + light[1] * .5)}h0`;
      head += `M${n1(tx)} ${n1(ty)}h0`;
    });
    const big = pitch * .5, line = (d, colour, width, more = '') => (d ? `<path d="${d}" stroke="${colour}" stroke-width="${n1(width)}"${more}/>` : '');
    let slit = '';
    if (cut) {
      const mx = (ax + bx) / 2, my = (ay + by) / 2, lens = (f) => `M${n1(ax)} ${n1(ay)}Q${n1(mx + f)} ${n1(my)} ${n1(bx)} ${n1(by)}Q${n1(mx - f)} ${n1(my)} ${n1(ax)} ${n1(ay)}Z`;
      const lip = dark === 'black' ? ['#5b5e63', '#f4f4f2'] : ['#00000066', '#0d0d0e'];
      slit = `<path d="${lens(fat * 1.55)}" fill="${lip[0]}" stroke="none"/><path d="${lens(fat)}" fill="${lip[1]}" stroke="none"/>`;
    }
    const mark = dark ? '#ffffff' : '#000000';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g fill="none" stroke-linecap="round">`
      + line(hole, mark, 1.7, ` stroke-opacity="${dark ? .42 : .3}"`) + line(soon, mark, 2.6, ` stroke-opacity="${dark ? .8 : .55}"`)
      + line(shadow, '#000', big * .8, ` stroke-opacity="${dark ? .5 : .2}"`) + line(shaft, dark ? '#85888d' : '#a9abb0', 1.4)
      + line(rim, dark ? '#6f7277' : '#8f9297', big + .6) + line(head, '#fdfdfc', big - .3) + slit + '</g></svg>';
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }
  return { field };
})();
