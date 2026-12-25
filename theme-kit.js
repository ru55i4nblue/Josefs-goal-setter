'use strict';
/* ============================================================
   What the hand-made themes share. A theme with its own drawing registers here
   as { set(on), listDrawn?(), groups?() }; it adds to what the app has drawn
   and takes all of it away again when another theme is chosen.
   ============================================================ */
const ThemeKit = (() => {
  const themes = new Map();
  let current = '';

  const make = (tag, cls, parent) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (parent) parent.appendChild(n);
    return n;
  };
  const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- numbers that come out the same every time ---- */
  function rng(seed) {
    let q = seed;
    return () => (q = (q * 16807) % 2147483647) / 2147483647;
  }
  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return (h >>> 0) % 2147483646 + 1;
  }

  /* ---- the page watcher: one draw for each batch of changes ---- */
  // the warning panel's flash is a class on its tile, twice in a bit over a second: nothing to draw
  const onlyFlash = (r) => r.type === 'attributes' && r.target.classList.contains('nw-mc');
  // the counts in the header are the app's own, and each theme draws them in its stylesheet alone
  const counts = (n) => n.nodeType === 1 && n.classList.contains('counts');
  const onlyCounts = (r) => r.type === 'childList' && (counts(r.target) || [...r.addedNodes, ...r.removedNodes].every(counts));
  function watcher(draw) {
    let observer = null, queued = false, live = false;
    const run = () => {
      queued = false;
      if (!live) return;
      draw();
      observer.takeRecords();              // our own additions are not news
    };
    const later = () => {
      if (queued) return;
      queued = true;
      queueMicrotask(run);
    };
    return {
      later,
      // forget changes a theme made outside its draw
      settle() { if (observer) observer.takeRecords(); },
      start() {
        live = true;
        observer = observer || new MutationObserver((list) => { if (!list.every((r) => onlyFlash(r) || onlyCounts(r))) later(); });
        observer.observe(document.querySelector('.app-body'),
          { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
      },
      stop() { live = false; if (observer) observer.disconnect(); }
    };
  }

  /* ---- pixel lettering ----
     Drawn once at low resolution and shown with hard pixels. The words stay in
     the page, out of sight, for screen readers and for anything that reads them.
     Classes are <prefix>-px for the drawing and <prefix>-words for the text. */
  function lettering(prefix, font) {
    const glyphs = new Map();
    function pixels(text, colour, size) {
      const key = text + '|' + colour + '|' + size;
      let made = glyphs.get(key);
      if (!made) {
        const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
        const face = `bold ${size}px ${font}`;
        g.font = face;
        c.width = Math.ceil(g.measureText(text).width) + 1;
        c.height = Math.ceil(size * 1.2);
        g.font = face;
        g.fillStyle = '#000';
        g.fillText(text, 0, size);
        const data = g.getImageData(0, 0, c.width, c.height);
        const rgb = [1, 3, 5].map((i) => parseInt(colour.substr(i, 2), 16));
        for (let i = 0; i < data.data.length; i += 4) {
          const solid = data.data[i + 3] > 105;
          data.data[i] = rgb[0]; data.data[i + 1] = rgb[1]; data.data[i + 2] = rgb[2]; data.data[i + 3] = solid ? 255 : 0;
        }
        g.putImageData(data, 0, 0);
        made = c;
        glyphs.set(key, made);
      }
      const out = document.createElement('canvas');
      out.width = made.width; out.height = made.height;
      out.getContext('2d').drawImage(made, 0, 0);
      out.className = prefix + '-px';
      out.setAttribute('aria-hidden', 'true');
      return out;
    }
    const markKey = prefix + 'Mark';
    function letter(node, colour, size, text) {
      const word = (text || node.textContent).trim();
      if (!word) return;
      const mark = word + colour + size;
      if (node.dataset[markKey] === mark && node.querySelector(`:scope > canvas.${prefix}-px`)) return;
      node.querySelectorAll(`:scope > canvas.${prefix}-px, :scope > .${prefix}-sr`).forEach((n) => n.remove());
      const loose = [...node.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
      if (loose) {
        const span = make('span', prefix + '-words');
        span.textContent = loose.textContent;
        node.replaceChild(span, loose);
      }
      node.appendChild(pixels(word.toUpperCase(), colour, size));
      node.dataset[markKey] = mark;
    }
    function unletter() {
      document.querySelectorAll(`canvas.${prefix}-px`).forEach((n) => n.remove());
      document.querySelectorAll(`.${prefix}-words`).forEach((n) => n.replaceWith(document.createTextNode(n.textContent)));
      document.querySelectorAll(`[data-${prefix}-mark]`).forEach((n) => delete n.dataset[markKey]);
    }
    return { pixels, letter, unletter };
  }

  /* ---- daily anchors as squares: a row an anchor, a square a day ---- */
  function anchors(prefix) {
    const host = document.getElementById('dashHabits');
    if (!host || host.querySelector(`.${prefix}-anchors`)) return;
    const bools = activeMetrics().filter((m) => m.kind === 'bool');
    const days = tileWeekDays('habits');
    if (!bools.length || !host.querySelector('.stack-wrap')) return;
    const box = make('div', prefix + '-anchors', host);
    bools.forEach((m) => {
      make('span', prefix + '-anchor-name', box).textContent = m.name;
      days.forEach((date) => {
        const done = bools.filter((x) => logValue(x.id, date) === 1).length;
        const b = make('button', prefix + '-square' + (logValue(m.id, date) === 1 ? ' on' : ''), box);
        b.type = 'button';
        b.textContent = 'SMTWTFS'[weekdayOf(date)];
        b.title = `${prettyDate(date)} \u2014 ${done} of ${bools.length}`;
        b.setAttribute('aria-label', `${m.name}, ${prettyDate(date)}: ${logValue(m.id, date) === 1 ? 'done' : 'not done'}`);
        b.onclick = () => { logDay = date; showPage('log'); };
      });
    });
  }

  // the seven days of the ratings tile, as the chart there works them out
  function weekRatings() {
    const rated = activeMetrics().filter((m) => m.kind === 'scale');
    const keys = tileWeekDays('ratings');
    const series = rated.map((m) => ({ metric: m, points: metricSeries(m.id, 7, tileWeekEnd('ratings')) }));
    const { lo, hi } = chartBounds(series) || { lo: 1, hi: 10 };
    return { rated, keys, series, lo, hi };
  }

  /* ---- ratings as bars: a row a rating, a bar a day, only where they fit ----
     Classes are <prefix>-week, -week-name, -week-row, -slot and -week-days, with
     <prefix>-barred on the box while the bars stand in for the app's chart. */
  function weekBars(prefix) {
    const host = document.getElementById('dashRatings');
    if (!host) return;
    const { rated, keys, series, lo, hi } = weekRatings();
    const fits = rated.length > 0 && rated.length <= 3 && host.closest('[data-mod]').clientHeight - 62 >= rated.length * 44;
    let box = host.querySelector(`:scope > .${prefix}-week`);
    host.classList.toggle(prefix + '-barred', fits);
    if (!fits) { box?.remove(); return; }
    const sign = JSON.stringify([keys, series.map((s) => [s.metric.name, s.points.map((p) => p.value)])]);
    if (box && box.dataset.sign === sign) return;
    box?.remove();
    box = make('div', prefix + '-week', host);
    box.dataset.sign = sign;
    series.forEach((s) => {
      make('span', prefix + '-week-name', box).textContent = s.metric.name;
      const row = make('div', prefix + '-week-row', box);
      s.points.forEach((p, i) => {
        const slot = make('span', prefix + '-slot', row), none = p.value === null;
        slot.title = `${s.metric.name}: ${none ? 'not logged' : niceNum(p.value)}, ${prettyDate(keys[i])}`;
        if (none) return;
        slot.setAttribute('role', 'img');
        slot.setAttribute('aria-label', slot.title);
        make('i', '', slot).style.height = 22 + 78 * ((p.value - lo) / Math.max(1e-6, hi - lo)) + '%';
      });
    });
    make('span', '', box);
    const days = make('div', prefix + '-week-days', box);
    keys.forEach((key) => { const d = make('span', '', days); d.textContent = dayNum(key); d.title = prettyDate(key); });
  }

  /* ---- the registry ---- */
  function register(id, theme) { themes.set(id, theme); }
  // the others clear away before the chosen one builds
  function apply(id) {
    current = id;
    themes.forEach((theme, key) => { if (key !== id) theme.set(false); });
    if (themes.has(id)) themes.get(id).set(true);
  }
  const listDrawn = () => themes.get(current)?.listDrawn?.();
  // the dashboard's tiles are in order and the page is about to be measured
  const tilesPlaced = () => themes.get(current)?.tilesPlaced?.();

  // the word for each status in Japanese, for the themes that set one beside it
  const japanese = {
    'Behind': '遅延', 'Start now': '開始', 'Do today': '本日', 'No time to spare': '至急', 'Starts soon': '間近',
    'Due': '期日', 'On track': '順調', 'Starts later': '後日', 'No dates': '未定', 'Done': '完了'
  };
  // extra groups for the Display menu, only while their theme is on
  const groups = () => themes.get(current)?.groups?.() || [];
  // a choice a theme keeps on this device only
  const choice = (key, values) => ({
    get: () => (values.includes(localStorage.getItem(key)) ? localStorage.getItem(key) : values[0]),
    set: (v) => localStorage.setItem(key, v)
  });

  return { make, still, rng, hash, watcher, lettering, anchors, weekRatings, weekBars, register, apply, listDrawn, tilesPlaced, japanese, groups, choice };
})();
