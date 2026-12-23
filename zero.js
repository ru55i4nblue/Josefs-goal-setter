'use strict';
/* ============================================================
   The Zero theme, after the ZERO group of 1957 to 1966: white, and light and
   shadow to draw with. Every part has a field of nails, some for each step,
   and a step that is done has its nails in. The more pressing a part is, the
   darker it is; a part that is behind is cut through; and only what comes
   first is red. The shadows fall away from where the light would be at this
   hour. At the top of the page is the countdown the group took its name from,
   from the number of parts still open to nought.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn and takes all of it away again when another theme is chosen.
   The reliefs themselves are in zero-art.js.
   ============================================================ */
const Zero = (() => {
  const { make, watcher } = ThemeKit;
  let on = false, measuring = 0;

  /* ---- choices kept on this device ---- */
  const light = ThemeKit.choice('zrLight', ['clock', 'left']), colour = ThemeKit.choice('zrColour', ['one', 'all']);
  const store = (kept) => ({ get: kept.get, set: (v) => { kept.set(v); dress(); watch.later(); } });
  const groups = () => [
    ['Light', 'zrLight', [['clock', 'By the clock'], ['left', 'From the left']], store(light)],
    ['Colour', 'zrColour', [['one', 'One red'], ['all', 'Every status']], store(colour)]
  ];
  // which way a shadow falls: long to the right in the morning, short at noon, to the left later, and under a lamp at night
  const LIGHTS = { morning: [1, .6], noon: [.3, .8], evening: [-1, .6], lamp: [.55, 1] };
  let hour = 'morning';
  function dress() {
    const now = new Date().getHours();
    hour = light.get() === 'left' ? 'morning' : now < 6 || now >= 20 ? 'lamp' : now < 11 ? 'morning' : now < 15 ? 'noon' : 'evening';
    const { classList } = document.body;
    Object.keys(LIGHTS).forEach((k) => classList.toggle('zr-' + k, k === hour));
    classList.toggle('zr-all', colour.get() === 'all');
  }

  /* ---- a part's relief: kept between redraws, and made again when its work or its size changes ---- */
  const PITCH = { card: 9, need: 9, hero: 14, row: 8, panel: 12 };
  // how far a shadow reaches: the more pressing, the further
  const REACH = { black: 1.15, red: .95, orange: .8, yellow: .65, blue: .55 };
  const DARK = { one: ['black', 'red'], all: ['black', 'red', 'blue', 'green'] };
  const hung = new Map(), waiting = new Map();
  function picture(host, place, kind, part) {
    const id = place + part.id;
    let has = hung.get(id);
    if (!has) {
      const node = make('span', 'zr-dz');
      node.setAttribute('aria-hidden', 'true');
      make('i', '', node);
      hung.set(id, has = { node, sign: '', work: '' });
    }
    if (has.node.parentNode !== host) {
      host.querySelector(':scope > .zr-dz')?.remove();
      host.prepend(has.node);
    }
    waiting.set(has, [kind, part]);
  }
  // made in the frame, when the size of each is known
  function paint() {
    const sizes = [...waiting].map(([has, [kind, part]]) => [has, kind, part, has.node.clientWidth, has.node.clientHeight]);
    waiting.clear();
    sizes.forEach(([has, kind, part, w, h]) => {
      if (!w || !h) return;
      const { key } = statusOf(part), steps = stepsOf(part), broken = key === 'black';
      const first = kind === 'hero' && colour.get() === 'one', dark = first ? 'red' : DARK[colour.get()].includes(key) && key;
      const count = steps.length || 1, done = part.done ? count : steps.filter((s) => s.done).length;
      const work = [count, done, broken].join(), sign = [work, w, h, hour, dark].join();
      if (has.sign === sign) return;
      const { node } = has, top = node.lastChild, was = has.work && has.work !== work && moving() && top.style.backgroundImage;
      while (node.firstChild !== top) node.firstChild.remove();
      has.sign = sign;
      has.work = work;
      top.style.backgroundImage = ZeroArt.field(part.id, count, done, broken, dark, w, h, PITCH[kind], LIGHTS[hour], PITCH[kind] * (REACH[key] || .5));
      if (!was) return;
      // the new nails go in, over the relief as it was
      const under = document.createElement('i');
      under.style.backgroundImage = was;
      node.prepend(under);
      const gone = () => { under.remove(); watch.settle(); };
      top.animate([{ opacity: 0, transform: 'translateY(-7px) scale(1.04)' }, { opacity: 1, transform: 'translateY(1px)', offset: .75 }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.5,0,.8,.6)' }).finished.then(gone, gone);
    });
  }

  function cards() {
    const flow = currentPage === 'workflow';
    document.querySelectorAll(flow ? '.wf-list .wf-card > .part' : '#dashGrid .pbox-parts > .part').forEach((card) => {
      const part = findTask(card.dataset.part || card.parentNode.dataset.part);
      if (part) picture(card, flow ? 'w' : 'c', 'card', part);
    });
  }
  function rows() {
    document.querySelectorAll('#page-project .prow').forEach((row) => {
      const part = findTask(row.dataset.part);
      if (part) picture(row, 'r', 'row', part);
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
      if (big.textContent !== pct) big.textContent = pct;
    });
  }

  function needs() {
    document.querySelectorAll('#dashGrid > [data-mod="needs"] .nw-card').forEach((card) => {
      const part = findTask(card.dataset.nw), first = card.classList.contains('nw-hero');
      if (!part) return;
      picture(card, first ? 'h' : 'n', first ? 'hero' : 'need', part);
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
    picture(top, 'p', 'panel', part);
  }

  /* ---- the countdown: from the parts still open to nought ---- */
  let count = null, shown = '';
  function uncount() { count?.remove(); count = null; shown = ''; }
  function countDown() {
    const page = ['dashboard', 'workflow', 'project'].includes(currentPage) && document.getElementById('page-' + currentPage);
    const after = page && [...page.querySelectorAll('.display-btn, .dash-top .due-toggle')].filter((n) => n.offsetWidth).pop();
    if (!after) { uncount(); return; }
    const at = (n) => { let x = 0, y = 0; for (let m = n; m && m !== page; m = m.offsetParent) { x += m.offsetLeft; y += m.offsetTop; } return [x, y]; };
    const stop = [...page.querySelectorAll('.day-action, .proj-edit')].find((n) => n.offsetWidth), [x0, y0] = at(after);
    const from = x0 + after.offsetWidth + 34, to = (stop && Math.abs(at(stop)[1] - y0) < 30 ? at(stop)[0] : page.clientWidth) - 34, project = currentPage === 'project' && currentProjectId;
    const left = state.tasks.filter((t) => t.parentId && !t.done && !t.archived && (!project || t.parentId === project)).length;
    const wide = left > 99 ? 66 : left > 9 ? 50 : 38, room = Math.floor((to - from - 30) / wide), sign = [currentPage, from, to, y0, left].join();
    if (sign === shown && count?.parentNode === page) return;
    const fewer = shown && moving() && left < +shown.split(',')[4];
    shown = sign;
    if (room < 2) { count?.remove(); count = null; return; }
    if (count?.parentNode !== page) {
      count?.remove();
      count = make('div', 'zr-count');
      count.setAttribute('aria-hidden', 'true');
      page.prepend(count);
    }
    // one after another when they fit, and otherwise in even strides; nought is always the last
    const stride = Math.max(1, Math.ceil(left / (Math.min(room, 13) - 1))), line = [];
    for (let n = left; n > 0; n -= stride) line.push(n);
    line.push(0);
    count.style.cssText = `left:${from}px;top:${y0 + after.offsetHeight / 2 - 24}px;width:${to - from}px`;
    count.replaceChildren(...line.map((n, i) => {
      const b = document.createElement('b'), way = i / Math.max(1, line.length - 1);
      b.textContent = n;
      b.style.cssText = `flex-basis:${wide}px;font-size:${Math.round(40 - way * 18)}px;opacity:${(1 - way * .72).toFixed(2)}`;
      return b;
    }));
    make('i', '', count);
    if (fewer) count.firstChild.animate([{ opacity: 0, transform: 'translateY(-16px)' }, {}], { duration: 260, easing: 'ease-out' }).finished.then(watch.settle, () => {});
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
    paint();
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
      document.querySelectorAll('.zr-dz, .zr-pct, .zr-top, .zr-week, .zr-anchors').forEach((n) => n.remove());
      ['zr-has', 'zr-barred', 'zr-list', 'zr-three', 'zr-all'].forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
      document.body.classList.remove('zr-all', ...Object.keys(LIGHTS).map((k) => 'zr-' + k));
      hung.clear();
      waiting.clear();
      return;
    }
    dress();
    watch.start();
    window.addEventListener('resize', resized);
    watch.later();
  }
  return { set, groups, listDrawn: () => { if (on) { rows(); panel(); paint(); } } };
})();
ThemeKit.register('zero', Zero);
