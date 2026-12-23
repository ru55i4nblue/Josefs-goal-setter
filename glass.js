'use strict';
/* ============================================================
   The Stained glass theme: the dashboard is a wall of leaded windows. Every
   part has a window of its own with a pane for each step, and a step that is
   done has light behind it. What comes first is a rose window, the glass of a
   part that is behind is cracked, and what is finished throws its colours on
   the wall at the top of the page.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn and takes all of it away again when another theme is chosen.
   The windows themselves are in glass-art.js.
   ============================================================ */
const Glass = (() => {
  const { make, watcher } = ThemeKit;
  let on = false, measuring = 0;

  /* ---- a choice kept on this device ---- */
  const hour = ThemeKit.choice('sgLight', ['day', 'night', 'clock']);
  const groups = () => [['Light', 'sgLight', [['day', 'Day'], ['night', 'Night'], ['clock', 'By the clock']],
    { get: hour.get, set: (v) => { hour.set(v); dress(); watch.later(); } }]];
  function dress() {
    const now = new Date().getHours(), want = hour.get();
    document.body.classList.toggle('sg-night', want === 'night' || (want === 'clock' && (now < 7 || now >= 19)));
  }

  /* ---- a part's window: kept between redraws, and made again when its work or its size changes ---- */
  const LINES = { card: 3.4, need: 4, hero: 6, row: 3.2, panel: 5 };
  const hung = new Map(), waiting = new Map();
  function picture(host, place, kind, part) {
    const id = place + part.id;
    let has = hung.get(id);
    if (!has) {
      const node = make('span', 'sg-dz');
      node.setAttribute('aria-hidden', 'true');
      make('i', '', node);
      hung.set(id, has = { node, sign: '', work: '' });
    }
    if (has.node.parentNode !== host) {
      host.querySelector(':scope > .sg-dz')?.remove();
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
      const count = steps.length || 1, done = part.done ? count : steps.filter((s) => s.done).length;
      const work = [count, done, broken].join(), sign = [work, w, h].join();
      if (has.sign === sign) return;
      const { node } = has, top = node.lastChild, was = has.work && has.work !== work && moving() && top.style.backgroundImage;
      while (node.firstChild !== top) node.firstChild.remove();
      has.sign = sign;
      has.work = work;
      top.style.backgroundImage = GlassArt[kind === 'hero' ? 'rose' : 'light'](part.id, count, done, broken, w, h, LINES[kind]);
      if (!was) return;
      // the light comes up behind the pane, over the window as it was
      const under = document.createElement('i');
      under.style.backgroundImage = was;
      node.prepend(under);
      const gone = () => { under.remove(); watch.settle(); };
      top.animate([{ opacity: 0, filter: 'brightness(1)' }, { opacity: 1, filter: 'brightness(1.7)', offset: .45 }, { opacity: 1, filter: 'brightness(1)' }], { duration: 700, easing: 'ease-out' }).finished.then(gone, gone);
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
      const big = head.querySelector(':scope > .sg-pct') || make('span', 'sg-pct', head);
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
      // a step's mark has the glass of its pane
      if (first && stepsOf(part).length <= 12) card.querySelectorAll('.nw-steps li').forEach((li, i) => li.style.setProperty('--pane', GlassArt.colour(part.id, i)));
    });
  }

  /* ---- the side panel: the part's window and the time it has ---- */
  function panel() {
    const host = document.getElementById('partPanel');
    if (!host || host.classList.contains('hidden')) return;
    const part = findTask(host.dataset.part);
    if (!part) return;
    const { key, label } = statusOf(part), words = timeLeft(part) || label;
    let top = host.querySelector(':scope > .sg-top');
    if (!top) {
      top = make('div', '', host);
      top.setAttribute('aria-hidden', 'true');   // the same words are in the panel
      make('b', '', top);
      host.classList.add('sg-has');
    }
    if (top.className !== 'sg-top stat-' + key) top.className = 'sg-top stat-' + key;
    if (top.lastChild.textContent !== words) top.lastChild.textContent = words;
    picture(top, 'p', 'panel', part);
  }

  /* ---- the light on the wall: one patch for each part that is done ---- */
  let wall = null, shown = '';
  function unlight() { wall?.remove(); wall = null; shown = ''; }
  function lightWall() {
    const page = ['dashboard', 'workflow', 'project'].includes(currentPage) && document.getElementById('page-' + currentPage);
    if (!page || !page.clientWidth) { unlight(); return; }
    const project = currentPage === 'project' && getProject(currentProjectId);
    const parts = state.tasks.filter((t) => t.parentId && t.done && !t.archived && (!project || t.parentId === project.id));
    const w = Math.round(Math.min(760, page.clientWidth * .5)), h = 92, sign = [currentPage, parts.length, w].join();
    if (sign === shown && wall?.parentNode === page) return;
    const more = shown && moving() && +sign.split(',')[1] > +shown.split(',')[1];
    shown = sign;
    if (wall?.parentNode !== page) {
      wall?.remove();
      wall = make('div', 'sg-wall');
      wall.setAttribute('aria-hidden', 'true');
      page.prepend(wall);
    }
    wall.style.width = w + 'px';
    wall.style.backgroundImage = parts.length ? GlassArt.cast(parts.length, w, h) : 'none';
    if (more) wall.animate([{ opacity: .2 }, { opacity: 1, offset: .6 }, {}], { duration: 900, easing: 'ease-out' }).finished.then(watch.settle, () => {});
  }

  /* ---- the first card's steps, as many as there is room for ---- */
  function steps() {
    const list = document.querySelector('#dashGrid .nw-hero > .nw-steps');
    if (!list) return;
    const of = list.parentNode.querySelector('.nw-of'), acts = list.parentNode.querySelector('.nw-acts');
    const room = acts.offsetTop - of.offsetTop - of.offsetHeight, all = list.children.length * 18 + 10;
    list.classList.toggle('sg-list', room >= 46);
    list.classList.toggle('sg-three', room >= 64);
    list.classList.toggle('sg-all', room >= all);
  }

  /* ---- the draw ---- */
  function decorate() {
    if (!on) return;
    dress();   // by the clock: day or night as of this draw
    if (currentPage === 'dashboard') { headings(); cards(); needs(); ThemeKit.anchors('sg'); }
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
    if (currentPage === 'dashboard') { steps(); ThemeKit.weekBars('sg'); }
    lightWall();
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
      unlight();
      document.querySelectorAll('.sg-dz, .sg-pct, .sg-top, .sg-week, .sg-anchors').forEach((n) => n.remove());
      document.querySelectorAll('.nw-steps li').forEach((n) => { n.style.removeProperty('--pane'); if (!n.getAttribute('style')) n.removeAttribute('style'); });
      ['sg-has', 'sg-barred', 'sg-list', 'sg-three', 'sg-all'].forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
      document.body.classList.remove('sg-night');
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
ThemeKit.register('glass', Glass);
