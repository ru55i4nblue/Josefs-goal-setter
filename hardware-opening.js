'use strict';
/* ============================================================
   The Hardware theme's opening: the owner's own projects and tasks, cut like
   the title sequence of a nineties robot series. About twenty-three seconds.

   One canvas, and every frame is worked out from the time alone, so it can
   be stopped, skipped or looked at anywhere. It reads what it is given and
   changes nothing. Cuts of the whole screen never come faster than three a
   second, and none of them flashes white.
   ============================================================ */
const HwOpening = (() => {
  const RED = '#e5201b', ORANGE = '#ff9a1f', CREAM = '#fbfbe9', BLUE = '#2f6fd6', BLACK = '#050507';
  const COLOUR = { black: '#ff3b2f', red: '#ff5a4b', orange: ORANGE, yellow: '#ffd21a', blue: '#62b4d8', green: '#86c255', none: '#cfccab', done: '#8f8c78' };
  const SERIF = '"Times New Roman", "Nimbus Roman", "Liberation Serif", Tinos, serif', SANS = '"Arial Narrow", "Franklin Gothic Medium Cond", Arial, sans-serif', KANJI = '"Yu Mincho", "Hiragino Mincho ProN", "Yu Gothic UI", "Yu Gothic", "MS PGothic", serif';
  const clamp = (v) => Math.max(0, Math.min(1, v)), ease = (v) => 1 - (1 - clamp(v)) ** 3, lerp = (a, b, k) => a + (b - a) * k;
  let g, W, H, U, D;                       // the pen, the screen, a hundredth of its height, and the data

  /* ---- words ---- */
  function face(size, font = SERIF, weight = 700) { g.font = `${weight} ${size}px ${font}`; }
  // the lines and the size that fill a box best, squeezed sideways the way those titles are
  const fitted = new Map();
  function fit(text, w, h, font) {
    const key = [text, Math.round(w), Math.round(h), font].join('|');
    if (fitted.has(key)) return fitted.get(key);
    const words = text.split(/\s+/).filter(Boolean), base = 100;
    face(base, font);
    const wide = (t) => g.measureText(t).width;
    let best = { size: 0 };
    for (let n = 1; n <= Math.min(5, words.length); n++) {
      const goal = wide(text) / n, lines = [''];
      words.forEach((word) => {
        const now = lines[lines.length - 1], next = now ? now + ' ' + word : word;
        if (now && lines.length < n && wide(next) > goal * 1.12) lines.push(word); else lines[lines.length - 1] = next;
      });
      const longest = Math.max(...lines.map(wide)), size = Math.min(h / (lines.length * .86), base * w / (longest * .54));
      if (size > best.size) best = { size, lines, squeeze: Math.min(.8, w / (longest * size / base)) };
    }
    fitted.set(key, best);
    return best;
  }
  // text in a box, from its top left corner (or right, or middle)
  function title(text, x, y, w, h, { colour = '#fff', align = 'left', font = SERIF, valign = 'top' } = {}) {
    if (!text) return 0;
    const { size, lines, squeeze } = fit(text, w, h, font), tall = lines.length * size * .86;
    const top = valign === 'bottom' ? y + h - tall : valign === 'middle' ? y + (h - tall) / 2 : y;
    face(size, font);
    g.fillStyle = colour;
    g.textAlign = align;
    g.textBaseline = 'alphabetic';
    lines.forEach((line, i) => {
      g.save();
      g.translate(align === 'left' ? x : align === 'right' ? x + w : x + w / 2, top + size * .74 + i * size * .86);
      g.scale(squeeze, 1);
      g.fillText(line, 0, 0);
      g.restore();
    });
    return tall;
  }
  function small(text, x, y, size, colour = '#fff', align = 'left', font = SANS, squeeze = 1, weight = 700) {
    face(size, font, weight);
    g.save();
    g.translate(x, y);
    g.scale(squeeze, 1);
    g.fillStyle = colour;
    g.textAlign = align;
    g.textBaseline = 'alphabetic';
    g.fillText(text, 0, 0);
    g.restore();
  }
  const short = (text, room, size, font = SANS) => { face(size, font); if (g.measureText(text).width <= room) return text; let t = text; while (t && g.measureText(t + '\u2026').width > room) t = t.slice(0, -1); return t.trimEnd() + '\u2026'; };
  const ground = (colour) => { g.fillStyle = colour; g.fillRect(0, 0, W, H); };
  const line = (x0, y0, x1, y1, colour, width) => { g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  const ring = (x, y, r, colour, width, from = 0, to = 1) => { g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); g.arc(x, y, Math.max(0, r), -Math.PI / 2 + from * 6.2832, -Math.PI / 2 + to * 6.2832); g.stroke(); };

  /* ---- the scenes: [seconds, what is drawn at k from 0 to 1 and after t seconds] ---- */
  // a point of light, and rings going out over dark water
  function dawn(k, t) {
    ground(BLACK);
    const x = W / 2, y = H * .5, glow = g.createRadialGradient(x, y, 0, x, y, H * .75 * ease(k));
    glow.addColorStop(0, 'rgb(190 225 255 / .9)'); glow.addColorStop(.08, 'rgb(70 130 240 / .55)'); glow.addColorStop(1, 'rgb(10 20 60 / 0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i++) {
      const r = (t * 26 - i * 5) * U;
      if (r > 0) { g.save(); g.translate(x, y); g.scale(1, .3); ring(0, 0, r, `rgb(150 200 255 / ${(.8 * (1 - r / (110 * U))).toFixed(3)})`, .5 * U); g.restore(); }
    }
    line(x - W * .5 * ease(k * 1.6), y, x + W * .5 * ease(k * 1.6), y, 'rgb(230 245 255 / .9)', .25 * U);
    small(D.date, x, H * .9, 3.6 * U, `rgb(255 255 255 / ${clamp(k * 2 - .6)})`, 'center', SERIF, .8);
  }
  // every project as a circle, joined up; its tasks go round it and the finished ones are lit
  function tree(k, t) {
    ground('#0a0502');
    const n = D.projects.length, mid = [W / 2, H * .5], tall = W < H;
    const at = D.projects.map((_, i) => { const a = -Math.PI / 2 + i / n * 6.2832 + (n === 2 ? Math.PI / 2 : 0); return [mid[0] + Math.cos(a) * (tall ? W * .3 : W * .33), mid[1] + Math.sin(a) * H * .31]; });
    g.save(); g.translate(...mid); g.scale(1 + k * .07, 1 + k * .07); g.translate(-mid[0], -mid[1]);
    for (let i = 0; i < 24; i++) line(mid[0], mid[1], mid[0] + Math.cos(i / 24 * 6.2832) * W, mid[1] + Math.sin(i / 24 * 6.2832) * W, 'rgb(255 154 31 / .09)', .15 * U);
    at.forEach((p, i) => { const q = ease(k * 3 - i * .15), r = at[(i + 1) % n]; line(mid[0], mid[1], lerp(mid[0], p[0], q), lerp(mid[1], p[1], q), ORANGE, .5 * U); if (n > 2) line(p[0], p[1], lerp(p[0], r[0], q), lerp(p[1], r[1], q), 'rgb(255 154 31 / .6)', .3 * U); });
    ring(mid[0], mid[1], 9 * U, ORANGE, .5 * U, 0, ease(k * 2)); ring(mid[0], mid[1], 7.6 * U, 'rgb(255 154 31 / .5)', .2 * U);
    at.forEach((p, i) => {
      const { name, parts } = D.projects[i], q = clamp(k * 3 - .3 - i * .15);
      if (!q) return;
      const R = Math.min(11 * U, W * .13);
      g.fillStyle = '#0a0502'; g.beginPath(); g.arc(p[0], p[1], R, 0, 7); g.fill();
      ring(p[0], p[1], R, ORANGE, .6 * U, 0, ease(q));
      parts.slice(0, 24).forEach((part, j, all) => {
        const a = j / all.length * 6.2832 - 1.57 + t * .25, x = p[0] + Math.cos(a) * R, y = p[1] + Math.sin(a) * R;
        if (q < j / all.length) return;
        g.fillStyle = part.done ? CREAM : '#0a0502'; g.beginPath(); g.arc(x, y, 1.1 * U, 0, 7); g.fill(); ring(x, y, 1.1 * U, part.done ? CREAM : COLOUR[part.key], .35 * U);
      });
      if (q > .5) title(name.toUpperCase(), p[0] - R * .74, p[1] - R * .55, R * 1.48, R * 1.1, { align: 'center', valign: 'middle', colour: CREAM });
    });
    g.restore();
    small(D.open + (D.open === 1 ? ' TASK OPEN' : ' TASKS OPEN'), 5 * U, H - 5 * U, 4 * U, ORANGE, 'left', SERIF, .75);
    small(D.done + ' DONE', W - 5 * U, H - 5 * U, 4 * U, ORANGE, 'right', SERIF, .75);
  }
  // a project's name, as large as the screen allows, on black
  const CORNERS = [['left', 'top'], ['right', 'bottom'], ['left', 'bottom'], ['right', 'top']];
  const card = (i) => (k) => {
    ground(BLACK);
    const p = D.projects[i], [align, valign] = CORNERS[i % 4], m = 6 * U, s = 1 + k * .025, open = p.parts.filter((t) => !t.done).length;
    g.save(); g.translate(align === 'left' ? 0 : W, valign === 'top' ? 0 : H); g.scale(s, s); g.translate(align === 'left' ? 0 : -W, valign === 'top' ? 0 : -H);
    title(p.name.toUpperCase(), m, m, W - m * 2, H - m * 2 - 14 * U, { align, valign: 'top' });
    small(open ? `${open} TO GO` : 'COMPLETE', align === 'left' ? W - m : m, H - m, 9 * U, open ? '#fff' : ORANGE, align === 'left' ? 'right' : 'left', SERIF, .6);
    g.restore();
  };
  // a low sun behind pylons and wires, and what comes first
  function dusk(k, t) {
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#3a0a1e'); sky.addColorStop(.45, '#b3261b'); sky.addColorStop(.8, '#ff8a1f'); sky.addColorStop(1, '#ffc65a');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(W * .66, H * (.79 - k * .05), 25 * U, 0, 7); g.fill();
    for (let i = 0; i < 6; i++) { g.fillStyle = '#ff8a1f'; g.fillRect(W * .66 - 27 * U, H * .8 + i * 2.6 * U, 54 * U, (.4 + i * .28) * U); }
    // three rows of pylons, the near ones moving fastest
    [[.5, '#7c1a16', 9], [.72, '#470d12', 17], [1.1, '#0c0407', 34]].forEach(([size, colour, speed], row) => {
      const gap = 58 * U * size, foot = H * (.86 + row * .07), high = 46 * U * size, shift = -(t * speed * .32 * U) % gap;
      for (let x = shift - gap; x < W + gap; x += gap) {
        const top = foot - high;
        g.strokeStyle = colour; g.lineWidth = .7 * U * size; g.beginPath();
        g.moveTo(x - 6 * U * size, foot + H); g.lineTo(x - 6 * U * size, foot); g.lineTo(x - 1 * U * size, top); g.lineTo(x + 1 * U * size, top); g.lineTo(x + 6 * U * size, foot); g.lineTo(x + 6 * U * size, foot + H);
        for (let j = 0; j < 5; j++) { const a = j / 5, b = (j + 1) / 5, wa = lerp(6, 1, a) * U * size, wb = lerp(6, 1, b) * U * size; g.moveTo(x - wa, foot - high * a); g.lineTo(x + wb, foot - high * b); g.moveTo(x + wa, foot - high * a); g.lineTo(x - wb, foot - high * b); }
        [.98, .8, .62].forEach((h, j) => { const w = [10, 13, 10][j] * U * size, y = foot - high * h; g.moveTo(x - w, y); g.lineTo(x + w, y); });
        g.stroke();
        g.lineWidth = .28 * U * size; g.beginPath();
        [.98, .8, .62].forEach((h, j) => [-1, 1].forEach((side) => { const w = [10, 13, 10][j] * U * size * side, y = foot - high * h; g.moveTo(x + w, y); g.quadraticCurveTo(x + w + gap / 2, y + 9 * U * size, x + w + gap, y); }));
        g.stroke();
      }
      g.fillStyle = colour; g.fillRect(0, foot + (row === 2 ? 0 : 2 * U), W, H);
    });
    title(D.top.name, 6 * U, 6 * U, W < H ? W * .7 : W * .56, H * .38, { colour: '#fff' });
    small(short(D.top.project, W / .8 - 14 * U, 4 * U, SERIF), 6 * U, H - 4 * U, 4 * U, '#fff', 'left', SERIF, .8);
    if (D.top.kanji) [...D.top.kanji].slice(0, 5).forEach((c, i) => small(c, W - 7 * U, (13 + i * 11.5) * U, 11 * U, '#fff', 'right', KANJI, .9, 700));
  }
  // one task at a time, as a reading on an instrument
  const reading = (i) => (k, t) => {
    ground(BLACK);
    const p = D.urgent[i], c = COLOUR[p.key], x = W < H ? W * .5 : W * .7, y = W < H ? H * .3 : H * .5, turn = t * .8 + i;
    for (let j = 0; j < 60; j++) { const a = j / 60 * 6.2832 + turn * .3, r = j % 5 ? 33 : 30.5; line(x + Math.cos(a) * r * U, y + Math.sin(a) * r * U, x + Math.cos(a) * 35 * U, y + Math.sin(a) * 35 * U, c, .3 * U); }
    ring(x, y, 28 * U, c, .35 * U); ring(x, y, 24 * U, c, 3 * U, turn * .1, turn * .1 + Math.max(.04, p.steps ? p.stepsDone / p.steps : +p.done));
    line(x - 42 * U, y, x - 20 * U, y, c, .3 * U); line(x + 20 * U, y, x + 42 * U, y, c, .3 * U); line(x, y - 42 * U, x, y - 20 * U, c, .3 * U); line(x, y + 20 * U, x, y + 42 * U, c, .3 * U);
    title(p.n, x - 16 * U, y - 15 * U, 32 * U, 24 * U, { align: 'center', valign: 'middle', colour: c });
    small(p.unit.toUpperCase(), x, y + 14 * U, 3 * U, c, 'center', SANS, .9);
    const w = W < H ? W - 12 * U : W * .42, top = W < H ? H * .56 : H * .16;
    const f = W < H ? H * .97 : H * .92;
    title(p.name.toUpperCase(), 6 * U, top, w, Math.min(H * .4, f - 15 * U - top), { colour: '#fff' });
    small(p.label.toUpperCase(), 6 * U, f - 6 * U, 6.4 * U, c, 'left', SERIF, .7);
    small(short((p.steps ? `STEP ${Math.min(p.steps, p.stepsDone + 1)} OF ${p.steps}   ` : '') + p.project.toUpperCase(), w, 2.4 * U), 6 * U, f - 1 * U, 2.4 * U, CREAM, 'left', SANS);
    small(String(i + 1).padStart(3, '0'), W - 5 * U, 7 * U, 3.4 * U, c, 'right', SANS);
  };
  // the time there is, on a counter that runs down to the real number
  const SEGMENTS = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
  function digit(d, x, y, h, colour) {
    const w = h * .54, b = h * .115, at = { a: [b * .6, 0, w - b * 1.2, b], g: [b * .6, h / 2 - b / 2, w - b * 1.2, b], d: [b * .6, h - b, w - b * 1.2, b], f: [0, b * .6, b, h / 2 - b * .9], b: [w - b, b * .6, b, h / 2 - b * .9], e: [0, h / 2 + b * .3, b, h / 2 - b * .9], c: [w - b, h / 2 + b * .3, b, h / 2 - b * .9] };
    Object.entries(at).forEach(([s, [dx, dy, dw, dh]]) => { g.fillStyle = SEGMENTS[d].includes(s) ? colour : 'rgb(255 154 31 / .1)'; g.fillRect(x + dx, y + dy, dw, dh); });
  }
  function counter(k, t) {
    ground('#080604');
    const late = D.time.late, c = late ? RED : ORANGE, run = clamp(k * 1.7), shown = Math.round(lerp(D.time.n + 60, D.time.n, ease(run))), text = String(Math.min(999, shown)).padStart(3, '0');
    // hazard stripes above and below, sliding
    [[0, 1], [H - 9 * U, -1]].forEach(([y, way]) => { g.save(); g.beginPath(); g.rect(0, y, W, 9 * U); g.clip(); g.fillStyle = c; const s = 12 * U, o = (t * 6 * U * way) % (s * 2); for (let x = -s * 4 + o; x < W + s * 4; x += s * 2) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + s, y); g.lineTo(x + s - 9 * U, y + 9 * U); g.lineTo(x - 9 * U, y + 9 * U); g.fill(); } g.restore(); });
    const h = Math.min(40 * U, W * .36), wide = h * .54 * 3 + h * .3, x = (W - wide) / 2, y = H * .5 - h * .46;
    title(late ? 'TIME OVERRUN' : 'TIME REMAINING', W * .08, H * .13, W * .84, 13 * U, { colour: c, align: 'center', valign: 'middle' });
    [...text].forEach((d, i) => digit(d, x + i * (h * .54 + h * .15), y, h, c));
    title(D.time.words, W * .08, H * .74, W * .84, 8 * U, { colour: '#fff', align: 'center', valign: 'middle' });
  }
  // a pillar of light for every task that is finished, or for every step while no task is
  function lights(k, t) {
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#02040f'); sky.addColorStop(.7, '#10275c'); sky.addColorStop(1, '#3b6fc0');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.save(); g.translate(W * .24, H * .28); g.rotate(-.55); g.fillStyle = '#dfe9ff'; g.beginPath();
    g.arc(0, 0, 13 * U, 1.05, 5.23); g.arc(9 * U, 0, 11.5 * U, 4.37, 1.91, true); g.fill(); g.restore();
    const floor = H * .8, n = Math.min(60, D.done || D.stepsDone);
    for (let i = 0; i < n; i++) {
      const q = ease(k * 2.4 - i / n * .9);
      if (!q) continue;
      const x = W * (.08 + .84 * (n === 1 ? .5 : (i * .618) % 1)), w = (1 + (i * .37 % 1) * 1.1) * U, high = floor * (.45 + (i * .71 % 1) * .5) * q;
      const beam = g.createLinearGradient(0, floor, 0, floor - high);
      beam.addColorStop(0, 'rgb(255 250 220 / .95)'); beam.addColorStop(1, 'rgb(255 170 60 / 0)');
      g.fillStyle = beam; g.fillRect(x - w / 2, floor - high, w, high);
      const flare = g.createRadialGradient(x, floor, 0, x, floor, 9 * U * q);
      flare.addColorStop(0, 'rgb(255 236 180 / .8)'); flare.addColorStop(1, 'rgb(255 170 60 / 0)');
      g.fillStyle = flare; g.fillRect(x - 9 * U, floor - 9 * U, 18 * U, 9 * U);
    }
    g.fillStyle = '#03050c'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, floor);
    for (let x = 0, i = 0; x <= W; i++) { const w = (5 + (i * 7 % 5) * 2.2) * U, h = (3 + (i * 5 % 7) * 1.8) * U; g.lineTo(x, floor - h + 5 * U); g.lineTo(x + w, floor - h + 5 * U); x += w; }
    g.lineTo(W, H); g.fill();
    title(D.done ? `${D.done} FINISHED` : D.stepsDone + (D.stepsDone === 1 ? ' STEP DONE' : ' STEPS DONE'), 6 * U, H * .84, W - 12 * U, 12 * U, { colour: '#fff', align: 'right', valign: 'middle' });
  }
  // every open task, going by
  function roll(k, t) {
    ground(BLACK);
    const size = 5.4 * U, cols = W < H ? 1 : 2, colW = W / cols, list = D.all, rows = Math.ceil(H / size) + 2;
    for (let c = 0; c < cols; c++) for (let r = -1; r < rows; r++) {
      const move = t * (22 + c * 6) * U * (c ? -1 : 1), i = Math.floor(move / size) + r, y = r * size - ((move % size) + size) % size + size, p = list[(((i + c * 7) % list.length) + list.length) % list.length];
      small(short(p.name.toUpperCase(), (colW - 8 * U) / .72, size * .94, SERIF), c * colW + 4 * U, y, size * .94, (((i % 5) + 5) % 5) ? 'rgb(255 255 255 / .82)' : COLOUR[p.key], 'left', SERIF, .72);
    }
  }
  // what comes first, on red
  function first(k) {
    ground(RED);
    const m = 6 * U, s = 1 + k * .03;
    g.save(); g.translate(W / 2, H / 2); g.scale(s, s); g.translate(-W / 2, -H / 2);
    small(D.top.label.toUpperCase(), m, m + 6.6 * U, 9 * U, BLACK, 'left', SERIF, .62);
    title((D.top.step || D.top.name).toUpperCase(), m, H * .2, W - m * 2, H * .6, { colour: BLACK, valign: 'middle' });
    small(short((D.top.step ? D.top.name + '   ' : '') + D.top.project, (W - m * 2) / .8, 4.4 * U, SERIF), W - m, H - m, 4.4 * U, BLACK, 'right', SERIF, .8);
    g.restore();
  }
  // the title, and today's episode
  function name(k) {
    ground(BLACK);
    const m = 7 * U, on = ease(k * 5), tall = W < H;
    g.globalAlpha = on;
    title('GOAL', m, m, tall ? W - m * 2 : W * .5, H * .34);
    title('SETTER', tall ? m : W * .34, H * .36, tall ? W - m * 2 : W * .66 - m, H * .36, { align: 'right' });
    g.globalAlpha = clamp(k * 5 - 1.2);
    small(D.episode, m, H - m - 6.5 * U, 5 * U, '#fff', 'left', SERIF, .75);
    small(short(D.top.name, (W - m * 2) / .75, 5 * U, SERIF), m, H - m, 5 * U, '#fff', 'left', SERIF, .75);
    g.globalAlpha = 1;
  }

  function plan(data) {
    D = data;
    const list = [[2.2, dawn]];
    if (D.projects.length) {
      list.push([3, tree]);
      D.projects.slice(0, 6).forEach((_, i) => list.push([.62, card(i)]));
    }
    if (D.top) list.push([2.8, dusk]);
    D.urgent.slice(0, 7).forEach((_, i) => list.push([.56, reading(i)]));
    if (D.time) list.push([2.2, counter]);
    if (D.done || D.stepsDone) list.push([2.2, lights]);
    if (D.all.length > 3) list.push([1.8, roll]);
    if (D.top) list.push([1.5, first]); else D.top = { name: 'Nothing left to do', project: '', label: '' };
    list.push([2.8, name]);
    return list;
  }

  /* ---- at a given second ---- */
  function draw(list, t) {
    let at = 0;
    for (const [len, scene] of list) {
      if (t < at + len) { g.save(); scene((t - at) / len, t - at); g.restore(); return true; }
      at += len;
    }
    return false;
  }
  const lasts = (list) => list.reduce((sum, [len]) => sum + len, 0);
  function size(canvas) {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    W = canvas.width = Math.round(innerWidth * dpr);
    H = canvas.height = Math.round(innerHeight * dpr);
    // a tall, narrow screen would make everything measured by its height too wide
    U = Math.min(H, W * 1.25) / 100;
    fitted.clear();
  }
  // `calm`: the same pictures, each held still for longer
  function play(canvas, data, calm, done) {
    g = canvas.getContext('2d', { alpha: false });
    size(canvas);
    const list = plan(data), total = lasts(list);
    let raf = 0, timer = 0, start = 0, over = false, i = 0;
    const stop = () => { over = true; cancelAnimationFrame(raf); clearTimeout(timer); window.removeEventListener('resize', again); };
    function again() { size(canvas); if (calm && i) list[i - 1][1](.6, 1.2); }
    const tick = (now) => {
      if (over) return;
      start = start || now;
      if (draw(list, (now - start) / 1000)) raf = requestAnimationFrame(tick); else { stop(); done(); }
    };
    const page = () => {
      if (over) return;
      if (i >= list.length) { stop(); done(); return; }
      const [len, scene] = list[i++];
      g.save(); scene(.6, 1.2); g.restore();
      timer = setTimeout(page, Math.max(1300, len * 1000));
    };
    window.addEventListener('resize', again);
    if (calm) page(); else raf = requestAnimationFrame(tick);
    return { stop, total, at: (s) => { cancelAnimationFrame(raf); over = true; return draw(list, s); } };
  }
  return { play };
})();
