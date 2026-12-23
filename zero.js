'use strict';
/* ============================================================
   The Zero theme, after the ZERO group of 1957 to 1966: white, and light and
   shadow to draw with. Colour is only ever a status. The large number on a
   card is days: to its end, to its start, or past it, and nought is now. Each
   step is a peg, and a step that is done has its peg in. The shadows fall away
   from where the light would be at this hour. At the top of the page is the
   key: how many parts stand where, and in which colour.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn and takes all of it away again when another theme is chosen.
   ============================================================ */
const Zero = (() => {
  const { make, watcher } = ThemeKit;
  let on = false, measuring = 0;

  /* ---- choices kept on this device ---- */
  const light = ThemeKit.choice('zrLight', ['clock', 'left']);
  const store = (kept) => ({ get: kept.get, set: (v) => { kept.set(v); dress(); watch.later(); } });
  const groups = () => [
    ['Light', 'zrLight', [['clock', 'By the clock'], ['left', 'From the left']], store(light)]
  ];
  // which way a shadow falls: long to the right in the morning, short at noon, to the left later, and under a lamp at night
  const LIGHTS = { morning: [1, .6], noon: [.3, .8], evening: [-1, .6], lamp: [.55, 1] };
  let hour = 'morning';
  function dress() {
    const now = new Date().getHours();
    hour = light.get() === 'left' ? 'morning' : now < 6 || now >= 20 ? 'lamp' : now < 11 ? 'morning' : now < 15 ? 'noon' : 'evening';
    const { classList } = document.body;
    Object.keys(LIGHTS).forEach((k) => classList.toggle('zr-' + k, k === hour));
  }

  /* ---- the number on every card: days to its end, or to its start, or past it. Nought is now ---- */
  function daysOf(part) {
    if (part.done) return ['\u2713', 'done'];
    const start = startOf(part), end = endOf(part), days = (n, rest) => [n, (n === 1 ? 'day ' : 'days ') + rest];
    if (!start || !end) return ['\u2013', 'no dates'];
    if (!part.startedOn) {
      const away = daysBetween(todayKey(), start);
      return away > 0 ? days(away, 'to start') : away === 0 ? [0, 'starts today'] : days(-away, 'late to start');
    }
    const left = daysBetween(todayKey(), end);
    return left > 0 ? days(left, 'left') : left === 0 ? [0, 'ends today'] : days(-left, 'over');
  }
  function number(host, part, pegs) {
    let node = host.querySelector(':scope > .zr-day');
    if (!node) {
      node = make('span', 'zr-day', host);
      node.setAttribute('aria-hidden', 'true');   // the card says the same in words
      make('b', '', node);
      make('small', '', node);
      if (pegs) make('span', 'zr-pegs', node);
    }
    const [n, unit] = daysOf(part), steps = pegs ? stepsOf(part).map((s) => +!!s.done).join('') : '', sign = [n, unit, steps].join();
    if (node.dataset.sign === sign) return;
    const was = node.dataset.sign;
    node.dataset.sign = sign;
    const [big, small, row] = node.children;
    big.textContent = n;
    big.className = String(n).length > 2 ? 'zr-long' : '';
    small.textContent = unit;
    row?.replaceChildren(...[...steps].map((d) => { const i = document.createElement('i'); i.className = +d ? 'on' : ''; return i; }));
    if (was && moving()) big.animate([{ opacity: 0, transform: 'translateY(-12px)' }, {}], { duration: 240, easing: 'ease-out' }).finished.then(watch.settle, () => {});
  }

  function cards() {
    const flow = currentPage === 'workflow';
    document.querySelectorAll(flow ? '.wf-list .wf-card > .part' : '#dashGrid .pbox-parts > .part').forEach((card) => {
      const part = findTask(card.dataset.part || card.parentNode.dataset.part);
      if (part) number(card, part);
    });
  }
  function rows() {
    document.querySelectorAll('#page-project .prow').forEach((row) => {
      const part = findTask(row.dataset.part);
      if (part) number(row, part);
    });
  }

  /* ---- headings: how far, in large figures ---- */
  function headings() {
    document.querySelectorAll('#dashGrid > .pbox').forEach((box) => {
      const project = getProject((box.dataset.mod || '').slice('project:'.length));
      const head = box.querySelector(':scope > .pbox-head');
      if (!project || !head || !head.querySelector('.pbox-done')) return;
      const big = head.querySelector(':scope > .zr-pct') || make('span', 'zr-pct', head);
      big.setAttribute('aria-hidden', 'true');   // the ring's title already says it
      const pct = Math.round(projectProgress(project).pct) + '%';
      const bar = head.querySelector(':scope > .zr-bar') || make('span', 'zr-bar', head);
      if (!bar.firstChild) { bar.setAttribute('aria-hidden', 'true'); make('i', '', bar); }
      bar.firstChild.style.width = pct;
      if (big.textContent !== pct) big.textContent = pct;
    });
  }

  function needs() {
    document.querySelectorAll('#dashGrid > [data-mod="needs"] .nw-card').forEach((card) => {
      const part = findTask(card.dataset.nw), first = card.classList.contains('nw-hero');
      if (!part) return;
      number(card, part, first);
    });
  }

  /* ---- the side panel: the part's relief and the time it has ---- */
  function panel() {
    const host = document.getElementById('partPanel');
    if (!host || host.classList.contains('hidden')) return;
    const part = findTask(host.dataset.part);
    if (!part) return;
    const { key, label } = statusOf(part), words = timeLeft(part) || label;
    let top = host.querySelector(':scope > .zr-top');
    if (!top) {
      top = make('div', '', host);
      top.setAttribute('aria-hidden', 'true');   // the same words are in the panel
      make('b', '', top);
      host.classList.add('zr-has');
    }
    if (top.className !== 'zr-top stat-' + key) top.className = 'zr-top stat-' + key;
    if (top.lastChild.textContent !== words) top.lastChild.textContent = words;
  }

  /* ---- the key: how many parts are where, and which colour that is ---- */
  const ORDER = [['black', 'Behind', 58], ['red', 'Start now', 68], ['orange', 'No time to spare', 98], ['yellow', 'Starts soon', 74], ['blue', 'On track', 64], ['green', 'Starts later', 76], ['none', 'No dates', 64]];
  let count = null, shown = '';
  function uncount() { count?.remove(); count = null; shown = ''; }
  function countDown() {
    const page = ['dashboard', 'workflow', 'project'].includes(currentPage) && document.getElementById('page-' + currentPage);
    const after = page && [...page.querySelectorAll('.display-btn, .dash-top .due-toggle')].filter((n) => n.offsetWidth).pop();
    if (!after) { uncount(); return; }
    const at = (n) => { let x = 0, y = 0; for (let m = n; m && m !== page; m = m.offsetParent) { x += m.offsetLeft; y += m.offsetTop; } return [x, y]; };
    const stop = [...page.querySelectorAll('.day-action, .proj-edit')].find((n) => n.offsetWidth), [x0, y0] = at(after);
    const from = x0 + after.offsetWidth + 24, to = (stop && Math.abs(at(stop)[1] - y0) < 30 ? at(stop)[0] : page.clientWidth) - 24, project = currentPage === 'project' && currentProjectId;
    const n = {};
    state.tasks.forEach((t) => { if (t.parentId && !t.done && !t.archived && (!project || t.parentId === project)) { const { key } = statusOf(t); n[key] = (n[key] || 0) + 1; } });
    // the pressing ones first; the calm end goes when there is no room
    let room = to - from;
    const show = ORDER.filter(([key, , wide]) => n[key] && (room -= wide + 4) > 0), sign = [currentPage, from, to, y0, ...show.map(([key]) => key + n[key])].join();
    if (sign === shown && count?.parentNode === page) return;
    shown = sign;
    if (!show.length) { count?.remove(); count = null; return; }
    if (count?.parentNode !== page) {
      count?.remove();
      count = make('ul', 'zr-count');
      count.setAttribute('aria-label', 'Parts by status');
      page.prepend(count);
    }
    count.style.cssText = `left:${from}px;top:${y0 + after.offsetHeight / 2 - 25}px;width:${to - from}px`;
    count.replaceChildren(...show.map(([key, label, wide]) => {
      const li = make('li', 'k-' + key);
      li.style.width = wide + 'px';
      make('b', '', li).textContent = n[key];
      make('span', '', li).textContent = label;
      return li;
    }));
  }

  /* ---- the first card's steps, as many as there is room for ---- */
  function steps() {
    const list = document.querySelector('#dashGrid .nw-hero > .nw-steps');
    if (!list) return;
    const of = list.parentNode.querySelector('.nw-of'), acts = list.parentNode.querySelector('.nw-acts');
    const room = acts.offsetTop - of.offsetTop - of.offsetHeight, all = list.children.length * 18 + 10;
    list.classList.toggle('zr-list', room >= 46);
    list.classList.toggle('zr-three', room >= 64);
    list.classList.toggle('zr-all', room >= all);
  }

  /* ---- the draw ---- */
  function decorate() {
    if (!on) return;
    dress();   // the hour may have moved the light
    if (currentPage === 'dashboard') { headings(); cards(); needs(); ThemeKit.anchors('zr'); }
    if (currentPage === 'workflow') cards();
    if (currentPage === 'project') rows();
    panel();
    if (!measuring) measuring = requestAnimationFrame(measured);
  }
  const watch = watcher(decorate);
  // what has to measure the page waits for the frame, which lays it out anyway
  function measured() {
    measuring = 0;
    if (!on) return;
    if (currentPage === 'dashboard') { steps(); ThemeKit.weekBars('zr'); }
    countDown();
    watch.settle();
  }
  const resized = () => { if (on) watch.later(); };

  function set(want) {
    if (want === on) { if (on) watch.later(); return; }
    on = want;
    if (!on) {
      watch.stop();
      cancelAnimationFrame(measuring);
      measuring = 0;
      window.removeEventListener('resize', resized);
      uncount();
      document.querySelectorAll('.zr-day, .zr-bar, .zr-pct, .zr-top, .zr-week, .zr-anchors').forEach((n) => n.remove());
      ['zr-has', 'zr-barred', 'zr-list', 'zr-three', 'zr-all'].forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
      document.body.classList.remove(...Object.keys(LIGHTS).map((k) => 'zr-' + k));
      return;
    }
    dress();
    watch.start();
    window.addEventListener('resize', resized);
    watch.later();
  }
  return { set, groups, listDrawn: () => { if (on) { rows(); panel(); } } };
})();
ThemeKit.register('zero', Zero);
