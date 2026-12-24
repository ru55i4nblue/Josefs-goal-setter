// Generates the palette theme blocks (Polymet "10 palettes", Dec 2026) into
// styles.css and widget.css between the GEN markers. Run: node scripts/gen-themes.js
const fs = require('fs');
const P = [
  ['ember',  'Ember',  1, '#140E0A', '#221813', '#FF6A1A', '#FFC36B', '#FBF1E8'],
  ['tide',   'Tide',   0, '#C9E3F6', '#F4FAFF', '#1F5AD8', '#2EC5B6', '#0E1B2B', ['#1746B0', '#5FE3D3']],
  ['moss',   'Moss',   1, '#0F1511', '#1A241C', '#A4E360', '#F2D466', '#EEF4EA'],
  ['clay',   'Clay',   0, '#EFCFB0', '#FFF8EE', '#C3410D', '#2F6D5E', '#1E1B16', ['#A93A10', '#FFD27A']],
  ['dusk',   'Dusk',   1, '#15112A', '#221A3F', '#9278FF', '#FF7EB7', '#F3EFFE'],
  ['fern',   'Fern',   0, '#CDEBB4', '#F8FDF1', '#0B7952', '#7CC142', '#0E1F17', ['#0B6243', '#B9F27C']],
  ['cherry', 'Cherry', 1, '#170B0F', '#27141A', '#FF3356', '#FFB3BF', '#FFF0F3'],
  ['saffron','Saffron',0, '#FFE08A', '#FFFBEC', '#ECA400', '#2B3991', '#231B0E', ['#F2AE00', '#2B3991']],
  ['abyss',  'Abyss',  1, '#07111B', '#0D1D2C', '#21C7ED', '#FF8A78', '#E8F7FC'],
  ['bloom',  'Bloom',  0, '#FFC9DF', '#FFF6FA', '#D92A75', '#FF9B43', '#2B0F1E', ['#C91F68', '#FFC168']],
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

/* Text is held to 12:1, soft text to 7:1 and faint text to 4.5:1 on every
   surface it sits on: the page, the tile gradient and an upkeep-washed part
   box. Those surfaces are color-mix()es in oklab, so they are rebuilt here. */
const linear = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
const gamma = (v) => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055);
const toLab = (h) => {
  const [r, g, b] = rgb(h).map(linear);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + .4505937099 * s,
    .0259040371 * l + .7827717662 * m - .808675766 * s];
};
const fromLab = ([L, A, B]) => {
  const l = (L + .3963377774 * A + .2158037573 * B) ** 3;
  const m = (L - .1055613458 * A - .0638541728 * B) ** 3;
  const s = (L - .0894841775 * A - 1.291485548 * B) ** 3;
  return hex([4.0767416621 * l - 3.3077115913 * m + .2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
    -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map((v) => gamma(Math.max(0, Math.min(1, v)))));
};
const okmix = (a, b, p) => { const x = toLab(a), y = toLab(b); return fromLab(x.map((v, i) => v * p + y[i] * (1 - p))); };
// --ok-text, --warn-text and --danger-text come from the family blocks in styles.css
const UP = { light: ['#0b7a44', '#8a5300', '#b02a1e'], dark: ['#4ade80', '#f5bb42', '#ff9c92'] };
const worst = (c, list) => Math.min(...list.map((s) => cr(c, s)));
function textTokens(dark, bg, sf, tx) {
  const tile = (t) => [bg, okmix(t, sf, .07), okmix(t, sf, .02)];
  let text = tx;
  for (let k = .02; k <= 1 && worst(text, tile(text)) < 12.4; k += .02) text = mix(tx, dark ? '#ffffff' : '#000000', k);
  const all = [...tile(text), ...UP[dark ? 'dark' : 'light'].flatMap((u) => [okmix(u, sf, .09), okmix(u, sf, .03)])];
  // the most muted step from the text colour that still clears the floor
  const muted = (min) => { let out = text; for (let k = .01; k <= 1; k += .01) { const c = mix(text, bg, k); if (worst(c, all) < min) break; out = c; } return out; };
  return { text, soft: muted(7.1), faint: muted(4.6) };
}

function tokens(p) {
  const [id, , dark, bg, sf, pr, ac, tx, bar] = p;
  const lo = (s) => s.toLowerCase();
  const T = { bg: lo(bg), sf: lo(sf), pr: lo(pr), ac: lo(ac), tx: lo(tx) };
  const { text, soft, faint } = textTokens(dark, T.bg, T.sf, T.tx);
  const accText = reach(T.pr, T.tx, T.bg, 4.5);
  const solid = dark ? T.pr : reach(T.pr, T.tx, T.sf, 3.2);
  const chipBg = mix(T.bg, T.tx, dark ? .14 : .08);
  return {
    id, dark, T, text, soft, faint, accText, solid,
    solidText: best(solid, T.bg, T.tx, '#ffffff', '#000000'),
    chipBg, chipText: reach(mix(T.tx, T.bg, .2), T.tx, chipBg, 4.5),
    hover: mix(T.bg, T.tx, dark ? .08 : .06),
    track: mix(bar ? T.sf : T.bg, T.tx, dark ? .14 : .10),
    neonText: reach(T.ac, T.tx, T.bg, 4.5),
    bar: bar && { bg: lo(bar[0]), fill: lo(bar[1]), text: best(lo(bar[0]), '#ffffff', T.tx) },
  };
}
function mainBlock(k) {
  const { T } = k;
  const [r, g, b] = rgb(T.tx).join(' ').split(' ');
  return `body[data-theme="${k.id}"] {
  --bg: ${T.bg};
  --bg-elev: ${T.sf};
  --bg-sidebar: ${k.dark ? T.sf : mix(T.bg, T.tx, .03)};
  --text: ${k.text};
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
${k.bar ? `
  --bar: ${k.bar.bg};
  --bar-text: ${k.bar.text};
  --bar-fill: ${k.bar.fill};
` : ''}}`;
}
function widgetBlock(k) {
  const { T } = k;
  const [r, g, b] = rgb(T.tx);
  return `body[data-theme="${k.id}"] {
  --bg: ${T.sf};
  --text: ${k.text};
  --text-soft: ${k.soft};
  --text-faint: ${k.faint};
  --border: rgb(${r} ${g} ${b} / ${k.dark ? .12 : .10});
  --border-strong: rgb(${r} ${g} ${b} / ${k.dark ? .18 : .18});
  --track: ${k.track};
  --purple: ${T.pr};
  --neon: ${T.ac};
  --chip-text: ${k.chipText};
  --accent-text: ${k.accText};
  --accent-tint: ${a(T.pr, k.dark ? .22 : .14)};${k.bar ? `
  --bar: ${k.bar.bg};
  --bar-text: ${k.bar.text};
  --bar-fill: ${k.bar.fill};` : ''}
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
