'use strict';
/* ============================================================
   The Tokyo Underground theme: every task is a woodblock scene. The sun rises
   as steps get done, the sea rises as time runs out, and the dashboard is a
   shrine with the thing that needs doing on the altar in the middle.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn and places the tiles on screen, never in the saved layout, and
   takes all of it away again when another theme is chosen.
   ============================================================ */

/* The mirrored dashboard. Takes the owner's saved tiles and says where each one
   goes; it changes nothing in them. Columns are the grid's own sixty, rows are
   its own rows, both counted from 1.
     placeShrine([{ id, rows }]) -> Map(id -> { col, span, row, rows })
   Row 1 is Master caution, row 2 Needs you now, projects go either side in the
   owner's order, everything else down the middle. */
function placeShrine(tiles, wide = true) {
  const at = new Map(), SIDE = wide ? 24 : 22, MID = 60 - 2 * SIDE;
  const put = (t, col, span, row, rows = t.rows) => { at.set(t.id, { col, span, row, rows }); return row + rows; };
  let top = 1;
  const caution = tiles.find((t) => t.id === 'caution'), needs = tiles.find((t) => t.id === 'needs');
  if (caution) top = put(caution, 1, 60, top, 1);
  if (needs) top = put(needs, 1, 60, top, 1);
  const projects = tiles.filter((t) => t.id.startsWith('project:'));
  // the calendar leads the middle; the rest keep the owner's order. Blanks hold no place here.
  const rest = tiles.filter((t) => t !== caution && t !== needs && !projects.includes(t) && !t.id.startsWith('slot:'))
    .sort((a, b) => (b.id === 'calendar') - (a.id === 'calendar'));
  let side = top, mid = top;
  if (projects.length > 1) {
    for (let i = 0; i + 1 < projects.length; i += 2) {
      const rows = Math.max(projects[i].rows, projects[i + 1].rows);
      put(projects[i], 1, SIDE, side, rows);
      side = put(projects[i + 1], 61 - SIDE, SIDE, side, rows);
    }
    while (rest.length && mid + rest[0].rows <= Math.max(side, top + 1)) { const t = rest.shift(); mid = put(t, SIDE + 1, MID, mid); }
    // nothing else fits: the last one in the middle reaches down to the end of the sides
    const last = [...at.entries()].filter(([, p]) => p.col === SIDE + 1).pop();
    if (last && mid < side) last[1].rows += side - mid;
  }
  let row = Math.max(side, mid);
  // one project, or the odd one out, sits alone in the centre
  if (projects.length % 2) row = put(projects[projects.length - 1], 13, 36, row);
  // what is left goes underneath, up to four across, each line centred
  while (rest.length) {
    const line = rest.splice(0, 4), span = line.length > 3 ? 15 : 20;
    let col = 1 + (60 - span * line.length) / 2, next = row;
    const rows = Math.max(...line.map((t) => t.rows));
    line.forEach((t) => { next = put(t, col, span, row, rows); col += span; });
    row = next;
  }
  return at;
}

const Tokyo = (() => {
  const { make, watcher } = ThemeKit;
  let on = false;

  /* ---- the choices kept on this device ---- */
  const ground = ThemeKit.choice('tkGround', ['day', 'night']);
  const layout = ThemeKit.choice('tkLayout', ['shrine', 'mine']);
  const japanese = ThemeKit.choice('tkJp', ['on', 'off']);
  const store = (kept) => ({ get: kept.get, set: (v) => { kept.set(v); dress(); clear(); renderDashboard(); watch.later(); } });
  const groups = () => [
    ['Layout', 'tkLayout', [['shrine', 'Shrine'], ['mine', 'Mine']], store(layout)],
    ['Ground', 'tkGround', [['day', 'Day'], ['night', 'Night']], store(ground)],
    ['Japanese labels', 'tkJp', [['on', 'On'], ['off', 'Off']], store(japanese)]
  ];

  const slug = (label) => label.toLowerCase().replace(/ /g, '-');

  /* ---- each picture is written once, as a rule, and shared by every card ---- */
  function artwork() {
    if (document.getElementById('tkArt')) return;
    const style = document.head.appendChild(document.createElement('style'));
    style.id = 'tkArt';
    const rules = Object.keys(TokyoArt.STATUS).map((label) =>
      `.tk-s-${slug(label)} > .tk-r { background: ${TokyoArt.rise(label)}; }\n.tk-s-${slug(label)} > .tk-w { background: ${TokyoArt.water(label)}; }`);
    Object.entries(TokyoArt.STATUS).forEach(([label, s]) => rules.push(`.tk-s-${slug(label)} { background-color: ${s[1]}; }`));
    [1, 2, 3].forEach((n) => rules.push(`.tk-f${n} { background: ${TokyoArt.flowers(n)} center bottom / contain no-repeat; }`));
    rules.push(`body[data-theme="tokyo"] .nw-calm { background: ${TokyoArt.water('On track')}, ${TokyoArt.rise('Starts soon').replace('center / auto 24%', 'center 20% / auto 66%')}; }`);
    style.textContent = rules.join('\n');
  }
  // how far the sun has risen: steps done over steps
  function risen(part) {
    if (part.done) return 1;
    const steps = stepsOf(part);
    return steps.length ? steps.filter((s) => s.done).length / steps.length : 0;
  }
  function scene(label, share) {
    const sc = make('span', 'tk-sc tk-s-' + slug(label));
    sc.setAttribute('aria-hidden', 'true');
    sc.style.setProperty('--f', share.toFixed(3));
    make('i', 'tk-r', sc);
    make('i', 'tk-w', sc);
    return sc;
  }
  function kanji(label, parent) {
    const j = make('span', 'tk-jp', parent);
    j.textContent = ThemeKit.japanese[label];
    j.lang = 'ja';
    j.setAttribute('aria-hidden', 'true');
  }
  // the scene for this part on this card, redrawn only when what it shows changes
  function picture(card, part) {
    const label = statusOf(part).label, share = risen(part);
    const stale = nwDustOn() ? staleLevel(part) : 0;
    const sign = [label, share.toFixed(3), stale, japanese.get()].join('|');
    const has = card.querySelector(':scope > .tk-sc');
    if (has && has.dataset.tk === sign) return has;
    has?.remove();
    if (!TokyoArt.STATUS[label]) return null;          // an unknown label gets no picture
    const sc = scene(label, share);
    sc.dataset.tk = sign;
    if (stale) make('i', 'tk-fl tk-f' + stale, sc);
    if (japanese.get() === 'on') kanji(label, sc);
    card.appendChild(sc);
    card.classList.add('tk-has');
    return sc;
  }

  /* ---- what each part showed last time, for what moves when it changes ---- */
  const was = new Map();
  let shownPage = '';
  function perform(sc, before, part) {
    if (!sc || !before || !moving()) return;
    const [label, share] = before, now = risen(part);
    const altar = sc.parentNode.classList.contains('nw-hero');
    const at = (f) => (altar ? `translateY(calc(-33% - ${6 * f}%))` : `translateY(calc(-18.33% - ${20 * f}%))`);
    const ease = 'cubic-bezier(.2,.8,.3,1)';
    if (share !== now) sc.querySelector('.tk-r').animate([{ transform: at(share) }, { transform: at(now) }], { duration: 600, easing: ease });
    const sea = (l) => TokyoArt.STATUS[l]?.[0] ?? 0, to = statusOf(part).label;
    if (label !== to) {
      const from = sea(to) > sea(label) ? '45%' : '-25%';
      sc.querySelector('.tk-w').animate([{ transform: `translateY(${from})`, opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: ease });
    }
  }
  // parts whose sun or sea is different from last time, with what they showed
  function changes() {
    const changed = new Map();
    (state.tasks || []).forEach((t) => {
      if (!t.parentId) return;
      const now = [statusOf(t).label, risen(t)], before = was.get(t.id);
      if (before && (before[0] !== now[0] || before[1] !== now[1])) changed.set(t.id, before);
      was.set(t.id, now);
    });
    return changed;
  }

  /* ---- cards on the dashboard and Workflow, and the project screen's rows ---- */
  function cards(selector, changed) {
    document.querySelectorAll(selector).forEach((card) => {
      const id = card.dataset.part || card.parentNode.dataset.part;
      const part = findTask(id);
      if (!part) return;
      const sc = picture(card, part);
      if (changed.has(id)) perform(sc, changed.get(id), part);
      const steps = card.querySelector(':scope > .part-steps, :scope > .prow-steps');
      steps?.classList.toggle('tk-bar', steps.children.length > 8);
      if (card.querySelector(':scope > .part-face')) card.classList.add('tk-faced');
    });
  }

  /* ---- project tiles: how far, in large figures ---- */
  function headings() {
    document.querySelectorAll('#dashGrid > .pbox').forEach((box) => {
      const project = getProject((box.dataset.mod || '').slice('project:'.length));
      const head = box.querySelector(':scope > .pbox-head');
      if (!project || !head || !head.querySelector('.pbox-done')) return;
      const pct = Math.round(projectProgress(project).pct) + '%';
      let big = head.querySelector(':scope > .tk-pct');
      if (!big) {
        big = make('span', 'tk-pct', head);
        big.setAttribute('aria-hidden', 'true');       // the ring's title already says it
      }
      if (big.textContent !== pct) big.textContent = pct;
    });
  }

  /* ---- Needs you now: the altar, and an offering either side ---- */
  function needs(changed) {
    document.querySelectorAll('#dashGrid .nw-card').forEach((card) => {
      const part = findTask(card.dataset.nw);
      if (!part) return;
      const sc = picture(card, part);
      if (changed.has(part.id)) perform(sc, changed.get(part.id), part);
      if (card.classList.contains('nw-hero') && !card.querySelector(':scope > .tk-tablet')) {
        const tablet = make('span', 'tk-tablet', card);
        tablet.setAttribute('aria-hidden', 'true');
      }
    });
  }

  /* ---- the shrine: positions on what is drawn, never in the saved layout ---- */
  const narrow = matchMedia('(max-width: 1040px)');
  function place() {
    const grid = document.getElementById('dashGrid');
    if (!on || !grid) return;
    const shrine = layout.get() === 'shrine' && !dashEditing && !narrow.matches;
    document.body.classList.toggle('tk-shrine', shrine);
    document.body.classList.toggle('tk-column', layout.get() === 'shrine' && !dashEditing && narrow.matches);
    note();
    const nodes = [...grid.querySelectorAll(':scope > [data-mod]')];
    if (!shrine) { nodes.forEach(unplace); grid.classList.remove('tk-top2', 'tk-top1', 'tk-beam'); return; }
    const byId = new Map(nodes.map((n) => [n.dataset.mod, n]));
    const tiles = tileLayout().filter((t) => byId.has(t.id) && !byId.get(t.id).classList.contains('hidden'))
      .map((t) => ({ id: t.id, rows: t.rows || defaultRows(t.id) }));
    const has = (id) => tiles.some((t) => t.id === id);
    grid.classList.toggle('tk-top2', has('caution') && has('needs'));
    grid.classList.toggle('tk-top1', has('caution') !== has('needs'));
    const wide = (grid.clientWidth || innerWidth) > 1180;
    grid.classList.toggle('tk-beam', (grid.clientWidth || innerWidth) > 1000);
    placeShrine(tiles, wide).forEach((p, id) => {
      const n = byId.get(id), column = `${p.col} / span ${p.span}`, row = `${p.row} / span ${p.rows}`;
      if (n.style.gridColumn !== column) n.style.gridColumn = column;
      if (n.style.gridRow !== row) n.style.gridRow = row;
    });
  }
  function unplace(node) {
    node.style.removeProperty('grid-column');
    node.style.removeProperty('grid-row');
  }
  // the edit bar says why the page has just rearranged itself
  function note() {
    const bar = document.getElementById('dashEditBar');
    const want = dashEditing && layout.get() === 'shrine' && !narrow.matches;
    const has = bar?.querySelector('.tk-note');
    if (want && !has && bar) make('span', 'tk-note', bar).textContent = 'Shrine places tiles by itself. This is your own layout.';
    if (!want) has?.remove();
  }

  /* ---- the side panel: the part's scene across the top ---- */
  function panel() {
    const host = document.getElementById('partPanel');
    if (!host || host.classList.contains('hidden')) return;
    const part = findTask(host.dataset.part);
    if (!part) return;
    const label = statusOf(part).label, words = timeLeft(part) || (part.done ? 'All finished' : '');
    if (!TokyoArt.STATUS[label]) return;
    const sign = [label, words, risen(part).toFixed(3), japanese.get()].join('|');
    let top = host.querySelector(':scope > .tk-ptop');
    if (top && top.dataset.tk === sign) return;
    top?.remove();
    top = make('div', 'tk-ptop stat-' + statusOf(part).key);
    top.dataset.tk = sign;
    top.setAttribute('aria-hidden', 'true');           // the status and time are said below
    const sc = scene(label, risen(part));
    top.appendChild(sc);
    if (words) make('b', '', top).textContent = words;
    if (japanese.get() === 'on') kanji(label, top);
    host.appendChild(top);
    host.classList.add('tk-topped');
  }

  /* ---- ratings: a row a rating, seven round-topped bars ---- */
  function bars() {
    const host = document.getElementById('dashRatings');
    if (!host) return;
    const holder = host.closest('[data-mod]');
    const { rated, keys, series, lo, hi } = ThemeKit.weekRatings();
    const fits = rated.length > 0 && rated.length <= 3 && holder.clientHeight - 62 >= rated.length * 44;
    host.classList.toggle('tk-barred', fits);
    let box = host.querySelector(':scope > .tk-bars');
    if (!fits) { box?.remove(); return; }
    const sign = JSON.stringify([keys, series.map((s) => [s.metric.name, s.points.map((p) => p.value)])]);
    if (box && box.dataset.tk === sign) return;
    box?.remove();
    box = make('div', 'tk-bars', host);
    box.dataset.tk = sign;
    series.forEach((s, r) => {
      make('span', 'tk-row-name', box).textContent = s.metric.name;
      const row = make('div', 'tk-row' + (r % 2 ? ' tk-odd' : ''), box);
      s.points.forEach((p, i) => {
        const slot = make('span', 'tk-slot', row);
        slot.title = p.value === null ? `${s.metric.name}: not logged, ${prettyDate(keys[i])}`
          : `${s.metric.name}: ${niceNum(p.value)}, ${prettyDate(keys[i])}`;
        slot.setAttribute('role', 'img');
        slot.setAttribute('aria-label', slot.title);
        if (p.value !== null) make('i', '', slot).style.height = 30 + 70 * ((p.value - lo) / Math.max(1e-6, hi - lo)) + '%';
      });
    });
    make('span', '', box);
    const days = make('div', 'tk-days', box);
    keys.forEach((key) => {
      const d = make('span', '', days);
      d.textContent = dayNum(key);
      d.title = prettyDate(key);
    });
  }

  /* ---- the rays: one still layer, centred on the altar ---- */
  function centre() {
    const rays = document.getElementById('tkRays');
    if (!rays) return;
    const altar = currentPage === 'dashboard' && document.querySelector('#dashGrid .nw-hero, #dashGrid .nw-calm');
    const r = altar ? altar.getBoundingClientRect() : null;
    rays.style.setProperty('--ox', r && r.width ? Math.round(r.left + r.width / 2) + 'px' : '50%');
    rays.style.setProperty('--oy', r && r.width ? Math.round(r.top + r.height / 2) + 'px' : '40%');
  }

  /* ---- the draw ---- */
  function decorate() {
    if (!on) return;
    const changed = changes();
    const opened = shownPage !== currentPage;
    shownPage = currentPage;
    if (currentPage === 'dashboard') {
      place();
      headings();
      cards('#dashGrid .pbox-parts > .part', changed);
      needs(changed);
      ThemeKit.anchors('tk');
      document.getElementById('tkRays')?.classList.toggle('tk-quiet', !!document.querySelector('#dashGrid .nw-calm'));
    }
    if (currentPage === 'workflow') cards('.wf-card > .part', changed);
    if (currentPage === 'project') cards('.plist .prow', changed);
    panel();
    if (!measuring) measuring = requestAnimationFrame(() => measured(opened));
  }
  const watch = watcher(decorate);
  // what has to measure the page waits for the frame, which lays it out anyway
  let measuring = 0, resizing = 0;
  function measured(opened) {
    measuring = 0;
    if (!on) return;
    if (currentPage === 'dashboard') bars();
    if (opened) {
      centre();
      if (currentPage === 'dashboard' && moving()) document.querySelector('#dashGrid .tk-tablet')?.parentNode
        .querySelector('.tk-r')?.animate([{ rotate: '-9deg', scale: '1.15' }, { rotate: '0deg', scale: '1.15' }], { duration: 600, easing: 'ease-out' });
    }
    watch.settle();
  }
  function resized() {
    cancelAnimationFrame(resizing);
    resizing = requestAnimationFrame(() => { place(); centre(); watch.later(); });
  }

  function dress() {
    document.body.classList.toggle('tk-night', ground.get() === 'night');
  }
  // takes away everything drawn here, and every position
  function clear() {
    document.querySelectorAll('.tk-sc, .tk-pct, .tk-tablet, .tk-ptop, .tk-bars, .tk-anchors, .tk-note').forEach((n) => n.remove());
    ['tk-has', 'tk-bar', 'tk-faced', 'tk-topped', 'tk-barred', 'tk-top1', 'tk-top2', 'tk-beam']
      .forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
    document.querySelectorAll('#dashGrid > [data-mod]').forEach(unplace);
    document.body.classList.remove('tk-shrine', 'tk-column');
  }

  function set(want) {
    if (want === on) { if (on) watch.later(); return; }
    on = want;
    if (!on) {
      watch.stop();
      cancelAnimationFrame(measuring);
      measuring = 0;
      window.removeEventListener('resize', resized);
      clear();
      document.getElementById('tkArt')?.remove();
      document.getElementById('tkRays')?.remove();
      document.body.classList.remove('tk-night');
      was.clear();
      shownPage = '';
      return;
    }
    dress();
    artwork();
    const rays = make('div', '');
    rays.id = 'tkRays';
    rays.setAttribute('aria-hidden', 'true');
    document.body.prepend(rays);
    watch.start();
    window.addEventListener('resize', resized);
    watch.later();
  }
  return { set, groups, tilesPlaced: place, listDrawn: () => { if (on) { cards('.plist .prow', new Map()); panel(); } } };
})();
ThemeKit.register('tokyo', Tokyo);
