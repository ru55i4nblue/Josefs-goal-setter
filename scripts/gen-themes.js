// Generates the palette theme blocks (Polymet "10 palettes", Dec 2026) into
// styles.css and widget.css between the GEN markers. Run: node scripts/gen-themes.js
const fs = require('fs');
const P = [
  ['ember',  'Ember',  1, '#140E0A', '#221813', '#FF6A1A', '#FFC36B', '#FBF1E8'],
  ['tide',   'Tide',   0, '#EDF5F7', '#FFFFFF', '#1F5AD8', '#2EC5B6', '#0E1B2B'],
  ['moss',   'Moss',   1, '#0F1511', '#1A241C', '#A4E360', '#F2D466', '#EEF4EA'],
  ['clay',   'Clay',   0, '#F8F1E7', '#FFFCF7', '#C3410D', '#2F6D5E', '#1E1B16'],
  ['dusk',   'Dusk',   1, '#15112A', '#221A3F', '#9278FF', '#FF7EB7', '#F3EFFE'],
  ['fern',   'Fern',   0, '#EDF7EF', '#FCFEFB', '#0B7952', '#93EAC0', '#0E1F17'],
  ['cherry', 'Cherry', 1, '#170B0F', '#27141A', '#FF3356', '#FFB3BF', '#FFF0F3'],
  ['saffron','Saffron',0, '#FFF8E5', '#FEFDF8', '#ECA400', '#2B3991', '#231B0E'],
  ['abyss',  'Abyss',  1, '#07111B', '#0D1D2C', '#21C7ED', '#FF8A78', '#E8F7FC'],
  ['bloom',  'Bloom',  0, '#FFF1F6', '#FFFFFF', '#D92A75', '#FF9B43', '#2B0F1E'],
];
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const cr = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05); };
const a = (h, o) => { const [r, g, b] = rgb(h); return `rgba(${r}, ${g}, ${b}, ${o})`; };
// move `c` toward `to` until it reaches `min`:1 against `bg`
const reach = (c, to, bg, min) => { let t = 0, o = c; while (cr(o, bg) < min && t < 1) { t += .05; o = mix(c, to, t); } return o; };
const best = (bg, ...opts) => opts.sort((x, y) => cr(y, bg) - cr(x, bg))[0];

function tokens(p) {
  const [id, , dark, bg, sf, pr, ac, tx] = p;
  const lo = (s) => s.toLowerCase();
  const T = { bg: lo(bg), sf: lo(sf), pr: lo(pr), ac: lo(ac), tx: lo(tx) };
  const soft = mix(T.tx, T.bg, dark ? .34 : .30), faint = mix(T.tx, T.bg, dark ? .56 : .50);
  const accText = reach(T.pr, T.tx, T.bg, 4.5);
  const solid = dark ? T.pr : reach(T.pr, T.tx, T.sf, 3.2);
  const chipBg = mix(T.bg, T.tx, dark ? .14 : .08);
  return {
    id, dark, T, soft, faint, accText, solid,
    solidText: best(solid, T.bg, T.tx, '#ffffff', '#000000'),
    chipBg, chipText: reach(mix(T.tx, T.bg, .2), T.tx, chipBg, 4.5),
    hover: mix(T.bg, T.tx, dark ? .08 : .06),
    track: mix(T.bg, T.tx, dark ? .14 : .10),
    neonText: reach(T.ac, T.tx, T.bg, 4.5),
  };
}
function mainBlock(k) {
  const { T } = k;
  const [r, g, b] = rgb(T.tx).join(' ').split(' ');
  return `body[data-theme="${k.id}"] {
  --bg: ${T.bg};
  --bg-elev: ${T.sf};
  --bg-sidebar: ${k.dark ? T.sf : mix(T.bg, T.tx, .03)};
  --text: ${T.tx};
  --text-soft: ${k.soft};
  --text-faint: ${k.faint};
  --border: rgb(${r} ${g} ${b} / ${k.dark ? .09 : .10});
  --border-strong: rgb(${r} ${g} ${b} / ${k.dark ? .16 : .18});
  --hover: ${k.hover};
  --track: ${k.track};
  --modal-backdrop: ${a(k.dark ? '#000000' : mix(T.tx, '#000000', .5), k.dark ? .6 : .38)};

  --purple: ${T.pr};
  --purple-glow: ${a(T.pr, .5)};
  --neon: ${T.ac};
  --neon-glow: ${a(T.ac, .5)};
  --neon-deep: ${mix(T.ac, k.dark ? '#000000' : T.tx, .25)};
  --purple-deep: ${mix(T.pr, k.dark ? '#000000' : T.tx, .25)};

  --shadow: ${k.dark ? `0 0 0 1px rgb(${r} ${g} ${b} / .05), 0 1px 3px rgba(0, 0, 0, .4), 0 6px 22px rgba(0, 0, 0, .45)` : `0 1px 3px ${a(T.tx, .09)}, 0 6px 20px ${a(T.tx, .08)}`};

  --chip-bg: ${k.chipBg};
  --chip-text: ${k.chipText};
  --accent-text: ${k.accText};
  --accent-tint: ${a(T.pr, k.dark ? .22 : .14)};
  --accent-line: ${a(T.pr, .42)};
  --accent-solid: ${k.solid};
  --accent-solid-text: ${k.solidText};
}`;
}
function widgetBlock(k) {
  const { T } = k;
  const [r, g, b] = rgb(T.tx);
  return `body[data-theme="${k.id}"] {
  --bg: ${T.sf};
  --text: ${T.tx};
  --text-soft: ${k.soft};
  --text-faint: ${k.faint};
  --border: rgb(${r} ${g} ${b} / ${k.dark ? .12 : .10});
  --border-strong: rgb(${r} ${g} ${b} / ${k.dark ? .18 : .18});
  --track: ${k.track};
  --purple: ${T.pr};
  --neon: ${T.ac};
  --chip-text: ${k.chipText};
  --accent-text: ${k.accText};
  --accent-tint: ${a(T.pr, k.dark ? .22 : .14)};
}`;
}
function splice(file, body) {
  let s = fs.readFileSync(file, 'utf8');
  const S = '/* GEN:themes-start (scripts/gen-themes.js) */', E = '/* GEN:themes-end */';
  const blk = `${S}\n${body}\n${E}`;
  const i = s.indexOf(S);
  if (i >= 0) s = s.slice(0, i) + blk + s.slice(s.indexOf(E) + E.length);
  else s = s.replace(/\s*$/, '\n') + '\n' + blk + '\n';
  fs.writeFileSync(file, s);
}
// The gallery previews need [background, surface, primary, accent] per theme.
// They come from the same table as the themes themselves: a hand-kept copy in
// model.js would drift the moment a palette is regenerated, and a missing entry
// used to throw inside wire(), which runs before render() — a boot failure, not
// a missing preview.
function swatchBlock() {
  const rows = P.map(([id, , , bg, sf, pr, ac]) =>
    `  ${id}: ['${bg.toLowerCase()}', '${sf.toLowerCase()}', '${pr.toLowerCase()}', '${ac.toLowerCase()}'],`);
  return 'const THEME_SWATCH_GEN = {\n' + rows.join('\n') + '\n};';
}

const ks = P.map(tokens);
splice('styles.css', '/* Palette themes: Ember, Tide, Moss, Clay, Dusk, Fern, Cherry, Saffron, Abyss, Bloom.\n   Dark ones also wear body.dark (see DARK_FAMILY in model.js). */\n' + ks.map(mainBlock).join('\n'));
splice('widget.css', ks.map(widgetBlock).join('\n'));
splice('model.js', swatchBlock());
ks.forEach((k) => console.log(k.id, 'accText', cr(k.accText, k.T.bg).toFixed(1), 'solid', cr(k.solidText, k.solid).toFixed(1), 'chip', cr(k.chipText, k.chipBg).toFixed(1), 'text', cr(k.T.tx, k.T.bg).toFixed(1)));
