'use strict';
/* The flaps of the Station board theme: what fits on them, what they pass on
   the way, and the turn itself. Nothing here reads the app. */
const Flaps = (() => {
  const ROLL = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  // the order the status flaps are stacked in
  const LABELS = ['Behind', 'Start now', 'Do today', 'No time to spare', 'Starts soon', 'Due', 'On track', 'Starts later', 'No dates', 'Done'];

  /* timeLeft()'s own words, split: '9 days left' -> 9 and 'days left',
     'Starts in 28 days' -> 28 and 'days to start'. Anything else stays words. */
  function time(words) {
    let m = /^(\d+) (days? (?:left|over))$/.exec(words);
    if (m) return { n: m[1], unit: m[2] };
    m = /^Starts in (\d+) (days?)$/.exec(words);
    return m ? { n: m[1], unit: m[2] + ' to start' } : { n: '', unit: words };
  }
  // one flap a digit: two flaps, three from 100, none past 999 (use the words)
  const digits = (n) => (!n || n.length > 3 ? [] : [...n.padStart(2, ' ')]);

  /* the largest flap that shows the whole text, words unbroken, in this box.
     null: no size fits, or letters a flap can't hold; use one wide flap. */
  const GAP = 3, ROW = 5, TALL = 1.42;
  function fit(text, width, height) {
    const all = text.toUpperCase().trim().replace(/\s+/g, ' ');
    if (!all || !/^[\p{Script=Latin}\p{N}\p{P}\p{Sc}\p{Sm} ]+$/u.test(all)) return null;
    for (const size of [74, 66, 58, 50, 43, 37, 32, 27, 23]) {
      const cols = Math.floor((width + GAP) / (size + GAP)), room = Math.min(3, Math.floor((height + ROW) / (Math.ceil(size * TALL) + ROW)));
      const lines = [''];
      all.split(' ').forEach((w) => {
        const last = lines[lines.length - 1];
        if (!last) lines[lines.length - 1] = w;
        else if ([...last, ' ', ...w].length <= cols) lines[lines.length - 1] = last + ' ' + w;
        else lines.push(w);
      });
      if (lines.length > room || lines.some((l) => [...l].length > cols)) continue;
      while (lines.length < Math.min(2, room)) lines.push('');
      return { size, cols, tall: Math.ceil(size * TALL), lines };
    }
    return null;
  }

  /* what a flap passes on its way. A real board only turns forwards. */
  function between(from, to) {
    if (from === to) return [];
    if (/^[\d ]$/.test(from) && /^[\d ]$/.test(to)) {
      const x = +from || 0, away = (+to || 0) - x + (+to < x ? 10 : 0);
      return Array.from({ length: Math.min(3, Math.max(0, away - 1)) }, (_, i) => String((x + i + 1) % 10));
    }
    const i = ROLL.indexOf(from), j = ROLL.indexOf(to);
    if (i < 0 || j < 0) return [];
    const away = (j - i + ROLL.length) % ROLL.length;
    return [.35, .7].map((q) => ROLL[(i + Math.round(away * q)) % ROLL.length]).filter((c, k, a) => c !== from && c !== to && c !== a[k - 1]);
  }
  function labelsBetween(from, to) {
    const i = LABELS.indexOf(from), j = LABELS.indexOf(to), out = [];
    if (i < 0 || j < 0) return out;
    for (let k = 1; k < LABELS.length && out.length < 2; k++) { const l = LABELS[(i + k) % LABELS.length]; if (l === to) break; out.push(l); }
    return out;
  }

  /* The flip. Every leaf is made at once and taken away at once, so there is one
     timer and two changes to the page, not one a step.
     over: the element the flap lies on. host: a positioned ancestor to put it in.
     states: [{ text, fc, fk }], first is what was there, last is what is there now. */
  function flip(over, host, states, delay = 0, box = null) {
    const n = states.length - 1;
    if (n < 1) return null;
    const step = Math.max(75, Math.min(150, 430 / n));
    const a = box || over.getBoundingClientRect(), b = host.getBoundingClientRect(), cs = getComputedStyle(over);
    const wrap = document.createElement('span');
    wrap.className = 'sb-flip';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.style.cssText = `left:${a.left - b.left - host.clientLeft}px;top:${a.top - b.top - host.clientTop}px;width:${a.width}px;height:${a.height}px;font-family:${cs.fontFamily};font-size:${cs.fontSize};font-weight:${cs.fontWeight};line-height:1;padding:${cs.padding};letter-spacing:${cs.letterSpacing};justify-content:${over.classList.contains('sb-c') ? 'center' : 'flex-start'}`;
    const leaf = (s, half, z) => {
      const l = document.createElement('i');
      l.className = half;
      l.textContent = s.text;
      l.style.cssText = `z-index:${z};background-color:${s.fc};color:${s.fk}`;
      wrap.appendChild(l);
      return l;
    };
    const flat = 'perspective(320px) rotateX(0)', up = 'perspective(320px) rotateX(-90deg)', down = 'perspective(320px) rotateX(90deg)', moves = [];
    states.forEach((s, k) => {
      const top = leaf(s, 'up', n - k), low = leaf(s, 'lo', k);
      if (k < n) moves.push([top, [{ transform: flat }, { transform: up }], delay + k * step, 'ease-in', 'forwards']);
      if (k > 0) moves.push([low, [{ transform: down }, { transform: flat }], delay + (k - .5) * step, 'ease-out', 'both']);
    });
    return { host, wrap, moves, step, ends: delay + n * step };
  }
  // read every place first, then add everything: one layout for the lot
  function play(list, settled) {
    const go = list.filter(Boolean);
    if (!go.length) return;
    go.forEach((f) => { f.host.appendChild(f.wrap); });
    go.forEach((f) => f.moves.forEach(([node, frames, delay, easing, fill]) => node.animate(frames, { duration: f.step / 2, delay, easing, fill })));
    settled?.();
    setTimeout(() => { go.forEach((f) => f.wrap.remove()); settled?.(); }, Math.max(...go.map((f) => f.ends)) + 30);
  }
  return { LABELS, time, digits, fit, between, labelsBetween, flip, play };
})();
if (typeof module !== 'undefined') module.exports = Flaps;
