'use strict';
/* ============================================================
   The maps of the Situationist theme, after Debord's Naked City of 1957: a
   city map cut up into islands, with thick arrows for the way between them.
   A part has one island for each step. What is done is printed dark and has an
   arrow leading on from it, the step that is next has the mark for "you are
   here", and the rest is faint. When a part is behind, the way runs off the
   map; when it is done, the map is whole again.

   way(seed, steps, done, lost, w, h, look) and
   strip(list, cell, h) give a background image.
   ============================================================ */
const SituArt = (() => {
  const INK = '#1b1917', PAPER = '#fbf6ea', RED = '#c8120f', RIVER = '#b4bfce';
  const n1 = (v) => +v.toFixed(1);
  const areaOf = (p) => Math.abs(p.reduce((sum, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return sum + x * v - u * y; }, 0)) / 2;
  const middle = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
  const line = (p) => 'M' + p.map(([x, y]) => n1(x) + ' ' + n1(y)).join('L') + 'z';
  const image = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`)}")`;

  // the side of a shape that lies left of a line through (px, py)
  function half(p, px, py, dx, dy) {
    const out = [], side = ([x, y]) => (x - px) * dy - (y - py) * dx;
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length], s = side(a), t = side(b);
      if (s >= 0) out.push(a);
      if (s * t < 0) { const k = s / (s - t); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
    });
    return out;
  }
  // streets: a shape is cut across its longest side, over and over, until the blocks are small
  function blocks(shape, goal, street, next) {
    const out = [], todo = [shape];
    while (todo.length) {
      const p = todo.pop(), size = areaOf(p);
      if (p.length < 3 || size < 2) continue;
      if (size < goal * (.7 + next())) {
        const [x, y] = middle(p), k = Math.max(.25, 1 - street / Math.sqrt(size));
        out.push(p.map(([u, v]) => [x + (u - x) * k, y + (v - y) * k]));
        continue;
      }
      let long = 0, turn = 0;
      p.forEach(([x, y], i) => { const [u, v] = p[(i + 1) % p.length], l = Math.hypot(u - x, v - y); if (l > long) { long = l; turn = Math.atan2(v - y, u - x); } });
      const [x, y] = middle(p), a = turn + Math.PI / 2 + (next() - .5) * .7, off = (next() - .5) * long * .25, px = x + Math.cos(turn) * off, py = y + Math.sin(turn) * off;
      todo.push(half(p, px, py, Math.cos(a), Math.sin(a)), half(p, px, py, -Math.cos(a), -Math.sin(a)));
    }
    return out;
  }
  // a piece cut out with scissors
  function island(x, y, rx, ry, next) {
    const n = 6 + Math.floor(next() * 3), from = next() * 6;
    return Array.from({ length: n }, (_, i) => { const a = from + (i + (next() - .5) * .5) / n * Math.PI * 2; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; });
  }
  function arrow([x, y], [u, v], bend, thick, colour) {
    const long = Math.hypot(u - x, v - y) || 1, mx = (x + u) / 2 - (v - y) * bend, my = (y + v) / 2 + (u - x) * bend;
    const a = Math.atan2(v - my, u - mx), head = Math.min(thick * 2.6, long * .5), bx = u - Math.cos(a) * head, by = v - Math.sin(a) * head, wide = head * .62;
    const shaft = `M${n1(x)} ${n1(y)}Q${n1(mx)} ${n1(my)} ${n1(bx)} ${n1(by)}`, tip = line([[u, v], [bx - Math.sin(a) * wide, by + Math.cos(a) * wide], [bx + Math.sin(a) * wide, by - Math.cos(a) * wide]]);
    return `<path d="${shaft}" fill="none" stroke="${PAPER}" stroke-width="${n1(thick + 2)}"/><path d="${tip}" fill="${colour}" stroke="${PAPER}" stroke-width="2" paint-order="stroke"/><path d="${shaft}" fill="none" stroke="${colour}" stroke-width="${thick}"/>`;
  }
  const here = ([x, y], r, colour) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" fill="${colour}" stroke="${PAPER}" stroke-width="${n1(r * .45)}"/>`;
  const piece = (shape, goal, street, next) => `<path d="${line(shape)}" fill="${PAPER}"/><path d="${blocks(shape, goal, street, next).map(line).join('')}" fill="${INK}"/>`;

  function whole(w, h, look, next) {
    const y = h * (.25 + next() * .3), t = Math.min(w, h) * .13, d = `M-4 ${n1(y)}C${n1(w * .35)} ${n1(y - h * .22)} ${n1(w * .5)} ${n1(y + h * .5)} ${n1(w + 4)} ${n1(y + h * .28)}`;
    return `${piece([[0, 0], [w, 0], [w, h], [0, h]], look.goal * 1.3, look.street, next)}<path d="${d}" fill="none" stroke="${PAPER}" stroke-width="${n1(t + look.street * 2.4)}"/><path d="${d}" fill="none" stroke="${RIVER}" stroke-width="${n1(t)}"/>`;
  }

  function way(seed, steps, done, lost, w, h, look) {
    const next = ThemeKit.rng(ThemeKit.hash(seed));
    if (done >= steps) return image(w, h, whole(w, h, look, next));
    const n = Math.max(1, Math.min(steps, look.most, Math.floor(w * h / look.room))), at = Math.min(n - 1, Math.floor(done / steps * n));
    const across = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * w / h)))), down = Math.ceil(n / across), high = h / down;
    const spots = Array.from({ length: n }, (_, i) => {
      const r = Math.floor(i / across), m = Math.min(across, n - r * across), j = r % 2 ? m - 1 - i % across : i % across, wide = w / m;
      const x = across === 1 && n > 1 ? w * (.5 + (i % 2 ? .13 : -.13)) : (j + .5) * wide + (next() - .5) * wide * .1, y = (r + .5) * high + (next() - .5) * high * .08;
      const ry = Math.min(high * .46, wide * .62), rx = Math.min(wide * (across === 1 && n > 1 ? .36 : .46), ry * 1.75);
      return { x, y, rx, ry };
    });
    let map = '', arrows = '';
    spots.forEach(({ x, y, rx, ry }, i) => {
      const drawn = piece(island(x, y, rx, ry, next), look.goal, look.street, next);
      const adrift = lost && i > at ? ` transform="rotate(${n1((next() - .5) * 70)} ${n1(x)} ${n1(y)}) translate(${n1((next() - .5) * rx * .8)} ${n1(ry * .3)})"` : '';
      map += i > at ? `<g opacity=".4"${adrift}>${drawn}</g>` : drawn;
      if (i && i <= at) arrows += arrow([spots[i - 1].x, spots[i - 1].y], [x, y], (i % 2 ? .22 : -.22), look.thick, look.colour);
    });
    const { x, y, rx } = spots[at];
    // the way out of a part that is behind goes off the edge
    if (lost) arrows += arrow([x, y], x > w / 2 ? [-look.thick, y + rx * .5] : [w + look.thick, y + rx * .5], x > w / 2 ? -.4 : .4, look.thick, look.colour);
    return image(w, h, map + arrows + here([x, y], look.thick * .95, RED));
  }

  // one island for each project in a row: as much of it dark as is done
  function strip(list, cell, h) {
    let out = '', before = null;
    list.forEach(([seed, share], i) => {
      const next = ThemeKit.rng(ThemeKit.hash(seed)), x = i * cell + 22, y = h / 2, shape = island(x, y, 21, h * .47, next);
      const all = blocks(shape, 22, 1.1, next).sort((a, b) => middle(b)[1] - middle(a)[1]), dark = Math.round(all.length * share);
      out += `<path d="${line(shape)}" fill="${PAPER}" stroke="${INK}" stroke-width="1"/><path d="${all.slice(0, dark).map(line).join('')}" fill="${INK}"/><path d="${all.slice(dark).map(line).join('')}" fill="${INK}" fill-opacity=".34"/>`;
      if (before) out += arrow([before + 25, y + 3], [x - 24, y + 1], -.22, 3.6, RED);
      before = x;
    });
    return image(list.length * cell, h, out + here([22, h / 2], 4, RED));
  }
  return { way, strip };
})();
