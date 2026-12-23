'use strict';
/* ============================================================
   The Stained glass theme's windows: a medallion for each step, and a rose
   window for what comes first. A step that is done has light behind it. The
   glass of a part that is behind is cracked.
   Geometry only: it knows numbers, never anything the owner wrote. The same
   part always gets the same window.
   ============================================================ */
const GlassArt = (() => {
  const LEAD = '#1b1a1f', EDGE = '#74737d', MOST = 12;
  // for each glass: with the light behind it (middle, body, rim), and without
  const GLASS = [
    ['#ff8a7a', '#dd1434', '#9c0a26', '#63202d'],
    ['#8db8ff', '#1f5be0', '#103a9c', '#203a74'],
    ['#ffe58a', '#f8ab14', '#cf7c05', '#75581b'],
    ['#86efb0', '#12a25c', '#08703d', '#1c5641'],
    ['#d9a4ff', '#8c35cf', '#5e1c96', '#482a6b'],
    ['#9cf0f0', '#13a3b8', '#087285', '#1c5762'],
  ];
  const n1 = (n) => +n.toFixed(1), P = (x, y) => `${n1(x)} ${n1(y)}`;
  const plan = (steps, done) => {
    const panes = Math.min(MOST, Math.max(1, steps));
    return { panes, lit: steps > MOST ? Math.floor(done / steps * MOST) : steps ? done : 0 };
  };
  // the glass of a step's pane, the same in the window and beside the step's name
  const glassOf = (seed, i) => (ThemeKit.hash(seed + 'glass') + i * (1 + ThemeKit.hash(seed) % 2 * 4)) % 6;
  const colour = (seed, i) => GLASS[glassOf(seed, i)][1];
  const fill = (g, lit) => (lit ? `url(#g${g})` : GLASS[g][3]);
  const defs = (used) => `<defs>${used.map((g) => `<radialGradient id='g${g}' r='.62'><stop offset='0' stop-color='${GLASS[g][0]}'/><stop offset='.55' stop-color='${GLASS[g][1]}'/><stop offset='1' stop-color='${GLASS[g][2]}'/></radialGradient>`).join('')}</defs>`;
  const ring = (x, y, r, paint, line) => `<circle cx='${n1(x)}' cy='${n1(y)}' r='${n1(r)}' fill='${paint}' stroke='${LEAD}' stroke-width='${line}'/>`;

  // a round, four-lobed or lozenge pane
  function pane(kind, x, y, r, paint, line) {
    if (kind === 0) return ring(x, y, r, paint, line);
    if (kind === 1) {
      const a = r * .52, b = r * .5;
      return `<path fill='${paint}' stroke='${LEAD}' stroke-width='${line}' d='M${P(x - a, y - a)}A${n1(b * 1.06)} ${n1(b * 1.06)} 0 0 1 ${P(x + a, y - a)}A${n1(b * 1.06)} ${n1(b * 1.06)} 0 0 1 ${P(x + a, y + a)}A${n1(b * 1.06)} ${n1(b * 1.06)} 0 0 1 ${P(x - a, y + a)}A${n1(b * 1.06)} ${n1(b * 1.06)} 0 0 1 ${P(x - a, y - a)}Z'/>`;
    }
    return `<path fill='${paint}' stroke='${LEAD}' stroke-width='${line}' stroke-linejoin='round' d='M${P(x, y - r)}Q${P(x + r * .25, y - r * .25)} ${P(x + r, y)}Q${P(x + r * .25, y + r * .25)} ${P(x, y + r)}Q${P(x - r * .25, y + r * .25)} ${P(x - r, y)}Q${P(x - r * .25, y - r * .25)} ${P(x, y - r)}Z'/>`;
  }
  // a crack from edge to edge, with a splinter gone
  function crack(next, w, h, cx, cy, s, edge) {
    const line = (a, b, n) => {
      let d = `M${P(...a)}`;
      for (let i = 1; i <= n; i++) {
        const t = i / n, off = i < n ? (next() - .5) * s * .32 : 0;
        d += `L${P(a[0] + (b[0] - a[0]) * t + off, a[1] + (b[1] - a[1]) * t - off * .6)}`;
      }
      return d;
    };
    const up = [cx + s * (.3 + next() * .5), 0], down = [cx - s * (.4 + next() * .6), h], side = [w, cy + s * (.2 + next() * .6)], other = [0, cy - s * (.1 + next() * .5)];
    const d = line([cx, cy], up, 4) + line([cx, cy], down, 5) + line([cx, cy], side, 4) + line([cx, cy], other, 4);
    const k = s * .19, bit = [[-1, -.35], [-.2, -.95], [.75, -.55], [.5, .15], [.95, .75], [-.15, .5]].map(([x, y]) => P(cx + x * k * (.75 + next() * .5), cy + y * k * (.75 + next() * .5)));
    return `<clipPath id='e'>${edge}</clipPath><g clip-path='url(#e)'><path fill='none' stroke='#000' stroke-opacity='.75' stroke-width='3' d='${d}'/><path fill='none' stroke='#f4f1ff' stroke-width='1.2' stroke-linejoin='round' d='${d}'/><path fill='#050507' stroke='#f4f1ff' stroke-width='.9' stroke-linejoin='round' d='M${bit.join('L')}Z'/></g>`;
  }
  const out = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' preserveAspectRatio='none'>${body}</svg>`)}")`;

  /* ---- a window of medallions, with a pointed top when it is tall enough ---- */
  function light(seed, steps, done, broken, w, h, line) {
    const next = ThemeKit.rng(ThemeKit.hash(seed + 'light'));
    next();
    const { panes, lit } = plan(steps, done), all = lit >= panes, m = line * .7;
    const W = w - 2 * m, rise = h > w * 1.35 ? W * .72 : 0, top = m + rise * .62, H = h - m - top;
    let cols = 1, r = 0;
    for (let c = 1; c <= panes; c++) {
      const rr = Math.min(W / (2 * c), H / (2 * Math.ceil(panes / c)));
      if (rr > r + .5) { r = rr; cols = c; }
    }
    const rows = Math.ceil(panes / cols), kind = ThemeKit.hash(seed + 'k') % 3, ground = glassOf(seed, 1 + panes % 2 * 2), used = new Set([ground]);
    const frame = rise
      ? `M${P(m, h - m)}V${n1(m + rise)}Q${P(m, m + rise * .42)} ${P(w / 2, m)}Q${P(w - m, m + rise * .42)} ${P(w - m, m + rise)}V${n1(h - m)}Z`
      : `M${P(m, m)}H${n1(w - m)}V${n1(h - m)}H${n1(m)}Z`;
    // small quarries between the medallions
    const q = Math.max(9, r * .55), dim = GLASS[ground][3], glow = GLASS[ground][2];
    const net = `<pattern id='q' width='${n1(q)}' height='${n1(q * 1.4)}' patternUnits='userSpaceOnUse'><path fill='${all ? glow : dim}' d='M0 0H${n1(q)}V${n1(q * 1.4)}H0Z'/><path fill='${all ? GLASS[ground][1] : dim}' fill-opacity='${all ? 1 : .6}' d='M${n1(q / 2)} 0L${n1(q)} ${n1(q * .7)}L${n1(q / 2)} ${n1(q * 1.4)}L0 ${n1(q * .7)}Z'/><path fill='none' stroke='${LEAD}' stroke-width='${line * .32}' d='M${n1(q / 2)} 0L${n1(q)} ${n1(q * .7)}L${n1(q / 2)} ${n1(q * 1.4)}L0 ${n1(q * .7)}Z'/></pattern>`;
    let body = `<path fill='url(#q)' stroke='${LEAD}' stroke-width='${line}' d='${frame}'/>`, at = null;
    if (rise) { const g = glassOf(seed, panes); used.add(g); body += ring(w / 2, m + rise * .55, Math.max(3, rise * .17), fill(g, all), line * .5); }
    for (let i = 0; i < panes; i++) {
      const row = Math.floor(i / cols), inRow = Math.min(cols, panes - row * cols);
      const x = w / 2 + (i % cols - (inRow - 1) / 2) * W / cols, y = top + (row + .5) * H / rows, g = glassOf(seed, i), g2 = (g + 2) % 6, on = i < lit;
      if (i === lit) at = [x, y];
      if (on) { used.add(g); used.add(g2); }
      body += ring(x, y, r * .9, fill(g2, on), line * .55) + pane(kind, x, y, r * (kind === 1 ? .78 : .66), fill(g, on), line * .5);
      if (r > 15) body += ring(x, y, r * .17, on ? '#fff3c4' : LEAD, line * .35);
    }
    if (broken) body += crack(next, w, h, ...(at || [w / 2, h / 2]), Math.min(w, h), `<path d='${frame}'/>`);
    return out(w, h, defs([...used]).replace('</defs>', net + '</defs>') + body + `<path fill='none' stroke='${EDGE}' stroke-width='.8' d='${frame}'/>`);
  }

  /* ---- a rose window: every step has its share of the petals ---- */
  function rose(seed, steps, done, broken, w, h, line) {
    const next = ThemeKit.rng(ThemeKit.hash(seed + 'rose'));
    next();
    const { panes, lit } = plan(steps, done), all = lit >= panes, share = panes < 6 ? Math.ceil(6 / panes) + (panes < 3 ? 2 : 0) : 1, n = panes * share;
    // room left under it: lancets, as below the roses of the big churches
    const under = h > w * 1.22, R = (under ? w : Math.min(w, h)) / 2 - line, cx = w / 2, cy = under ? R + line : h / 2, turn = -Math.PI / 2, wide = Math.PI * 2 / n;
    const at = (a, d) => [cx + Math.cos(a) * d * R, cy + Math.sin(a) * d * R], used = new Set([0, 1, 2]);
    let body = ring(cx, cy, R, all ? 'url(#g1)' : GLASS[1][3], line), hit = null;
    for (let i = 0; i < n; i++) {
      const step = Math.floor(i / share), on = step < lit, a = turn + (i + .5) * wide, g = glassOf(seed, step), g2 = (g + 2) % 6;
      if (on) { used.add(g); used.add(g2); }
      if (step === lit && !hit) hit = at(a, .55);
      const half = wide * .5, tip = Math.min(.2, Math.sin(half) * .56);
      const p0 = at(a, .235), l = at(a - half * .84, .6), r = at(a + half * .84, .6);
      body += `<path fill='${fill(g, on)}' stroke='${LEAD}' stroke-width='${n1(line * .55)}' stroke-linejoin='round' d='M${P(...p0)}L${P(...l)}A${n1(tip * R * 1.12)} ${n1(tip * R * 1.12)} 0 0 1 ${P(...r)}Z'/>`;
      body += ring(...at(a + half, .845), Math.min(.115, Math.sin(half) * .5) * R, fill(g2, on), n1(line * .45));
      if (n < 9) body += ring(...at(a, .575), R * .055, on ? '#fff3c4' : LEAD, n1(line * .3));
    }
    body += ring(cx, cy, R * .245, fill(0, all || lit > 0), n1(line * .55)) + pane(1, cx, cy, R * .185, fill(2, all || lit > 0), n1(line * .4));
    if (under) {
      const top = cy + R + line, H = h - top - line * .6, k = 4, ww = w / k, rise = Math.min(H * .5, ww * .9);
      for (let i = 0; i < k; i++) {
        const g = glassOf(seed, i + 2), on = lit / panes >= (i + 1) / k, x0 = i * ww + line * .5, x1 = (i + 1) * ww - line * .5;
        if (on) used.add(g);
        if (H > 14) body += `<path fill='${fill(g, on)}' stroke='${LEAD}' stroke-width='${n1(line * .6)}' d='M${P(x0, top + H)}V${n1(top + rise)}Q${P(x0, top + rise * .4)} ${P((x0 + x1) / 2, top)}Q${P(x1, top + rise * .4)} ${P(x1, top + rise)}V${n1(top + H)}Z'/>`;
      }
    }
    if (broken) body += crack(next, w, h, ...(hit || [cx, cy]), R, `<circle cx='${n1(cx)}' cy='${n1(cy)}' r='${n1(R)}'/>`);
    return out(w, h, defs([...used]) + body + `<circle cx='${n1(cx)}' cy='${n1(cy)}' r='${n1(R)}' fill='none' stroke='${EDGE}' stroke-width='1'/>`);
  }

  /* ---- the light that falls on the wall: one patch for each part that is done ---- */
  function cast(done, w, h) {
    const n = Math.min(done, 16), each = Math.min(46, w / 16);
    let body = '';
    for (let i = 0; i < n; i++) {
      const x = w - (i + 1) * each, g = GLASS[[1, 0, 2, 3, 4, 5][i % 6]], a = each * .84;
      body += `<path fill='${g[1]}' d='M${P(x, h)}V${n1(h * .34)}Q${P(x, h * .1)} ${P(x + a / 2, h * .02)}Q${P(x + a, h * .1)} ${P(x + a, h * .34)}V${h}Z'/><circle cx='${n1(x + a / 2)}' cy='${n1(h * .5)}' r='${n1(a * .28)}' fill='${g[0]}'/>`;
    }
    return out(w, h, `<defs><filter id='b' x='-10%' y='-20%' width='120%' height='140%'><feGaussianBlur stdDeviation='3.2'/></filter></defs><g filter='url(#b)'>${body}</g>`);
  }

  return { light, rose, cast, colour };
})();
if (typeof module !== 'undefined') module.exports = GlassArt;
