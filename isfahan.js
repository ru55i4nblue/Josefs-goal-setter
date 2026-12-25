'use strict';
/* ============================================================
   The Isfahan theme: plain blue tile, and one arch of pattern on each part that
   turns gold as its steps are done. What comes first has a dome. A part that is
   behind has lost its tiles. The rug round it all is in isfahan-rug.js, and the
   wear of a card whose date is near in isfahan-wear.js.

   Nothing here runs unless the theme is on. It adds to what the app has already
   drawn and takes all of it away again when another theme is chosen. The
   tilework itself is in isfahan-art.js.
   ============================================================ */
const Isfahan = (() => {
  const { make, watcher } = ThemeKit;
  let on = false, measuring = 0;

  /* ---- a part's tilework: kept between redraws, and made again when its work or its size changes ---- */
  const LINES = { card: 3.4, need: 4, hero: 5, row: 2.8, panel: 3.4 };
  const kept = new Map(), waiting = new Map();
  function picture(host, place, kind, part) {
    const id = place + part.id;
    let has = kept.get(id);
    if (!has) {
      const node = make('span', 'if-art');
      node.setAttribute('aria-hidden', 'true');
      make('i', '', node);
      kept.set(id, has = { node, sign: '', work: '' });
    }
    if (has.node.parentNode !== host) {
      host.querySelector(':scope > .if-art')?.remove();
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
      const steps = stepsOf(part), late = statusOf(part).key === 'black', count = steps.length || 1;
      const done = part.done ? count : steps.filter((s) => s.done).length;
      const work = [count, done, late].join(), sign = [work, w, h].join();
      if (has.sign === sign) return;
      const { node } = has, top = node.lastChild, was = has.work && has.work !== work && moving() && top.style.backgroundImage;
      while (node.firstChild !== top) node.firstChild.remove();
      has.sign = sign;
      has.work = work;
      top.style.backgroundImage = kind === 'hero' ? IsfahanArt.dome(part.id, count, done, late, w, h, LINES[kind])
        : IsfahanArt[kind === 'panel' ? 'arcade' : 'niche'](count, done, late, w, h, LINES[kind]);
      if (!was) return;
      // the new gold comes up over the arch as it was
      const under = document.createElement('i');
      under.style.backgroundImage = was;
      node.prepend(under);
      const gone = () => { under.remove(); watch.settle(); };
      top.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: 'ease-out' }).finished.then(gone, gone);
    });
  }

  function cards() {
    const flow = currentPage === 'workflow';
    document.querySelectorAll('.part-when > .when-words').forEach((n) => words.observe(n));
    document.querySelectorAll(flow ? '.wf-list .wf-card > .part' : '#dashGrid .pbox-parts > .part').forEach((card) => {
      const part = findTask(card.dataset.part || card.parentNode.dataset.part);
      if (part) { picture(card, flow ? 'w' : 'c', 'card', part); IsfahanWear.ask(card, flow ? 'w' : 'c', part); }
    });
  }
  function rows() {
    document.querySelectorAll('#page-project .prow').forEach((row) => {
      const part = findTask(row.dataset.part);
      if (part) picture(row, 'r', 'row', part);
    });
  }

  /* ---- headings: how far, in figures ---- */
  function headings() {
    document.querySelectorAll('#dashGrid > .pbox').forEach((box) => {
      const project = getProject((box.dataset.mod || '').slice('project:'.length));
      const head = box.querySelector(':scope > .pbox-head');
      if (!project || !head || !head.querySelector('.pbox-done')) return;
      const big = head.querySelector(':scope > .if-pct') || make('span', 'if-pct', head);
      big.setAttribute('aria-hidden', 'true');   // the ring's title already says it
      const pct = Math.round(projectProgress(project).pct) + '%';
      if (big.textContent !== pct) big.textContent = pct;
    });
  }

  function needs() {
    document.querySelectorAll('#dashGrid > [data-mod="needs"] .nw-card').forEach((card) => {
      const part = findTask(card.dataset.nw), first = card.classList.contains('nw-hero');
      if (part) { picture(card, first ? 'h' : 'n', first ? 'hero' : 'need', part); IsfahanWear.ask(card, first ? 'h' : 'n', part); }
    });
  }

  /* ---- the side panel: an arch for each step, and the time it has ---- */
  function panel() {
    const host = document.getElementById('partPanel');
    if (!host || host.classList.contains('hidden')) return;
    const part = findTask(host.dataset.part);
    if (!part) return;
    const { key, label } = statusOf(part), words = timeLeft(part) || label;
    let top = host.querySelector(':scope > .if-top');
    if (!top) {
      top = make('div', '', host);
      top.setAttribute('aria-hidden', 'true');   // the same words are in the panel
      make('b', '', top);
      host.classList.add('if-has');
    }
    if (top.className !== 'if-top stat-' + key) top.className = 'if-top stat-' + key;
    if (top.lastChild.textContent !== words) top.lastChild.textContent = words;
    picture(top, 'p', 'panel', part);
  }

  /* ---- the first card's steps, as many as there is room for ---- */
  function steps() {
    const list = document.querySelector('#dashGrid .nw-hero > .nw-steps');
    if (!list) return;
    const of = list.parentNode.querySelector('.nw-of'), acts = list.parentNode.querySelector('.nw-acts');
    const room = acts.offsetTop - of.offsetTop - of.offsetHeight, all = list.children.length * 18 + 10;
    list.classList.toggle('if-list', room >= 46);
    list.classList.toggle('if-three', room >= 64);
    list.classList.toggle('if-all', room >= all);
  }

  /* ---- the draw ---- */
  function decorate() {
    if (!on) return;
    if (currentPage === 'dashboard') { headings(); cards(); needs(); ThemeKit.anchors('if'); }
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
    if (currentPage === 'dashboard') { steps(); ThemeKit.weekBars('if'); }
    IsfahanRug.draw();
    IsfahanWear.draw(watch.settle);
    watch.settle();
  }
  // Cycle's large words find their size later on: the wear is then drawn clear of them
  const words = new ResizeObserver(() => { if (on) watch.later(); });
  const resized = () => { if (on) watch.later(); };

  function set(want) {
    if (want === on) { if (on) watch.later(); return; }
    on = want;
    if (!on) {
      watch.stop();
      cancelAnimationFrame(measuring);
      measuring = 0;
      words.disconnect();
      window.removeEventListener('resize', resized);
      document.querySelectorAll('.if-art, .if-pct, .if-top, .if-week, .if-anchors').forEach((n) => n.remove());
      ['if-has', 'if-barred', 'if-list', 'if-three', 'if-all'].forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
      IsfahanRug.clear();
      IsfahanWear.clear();
      kept.clear();
      waiting.clear();
      return;
    }
    watch.start();
    window.addEventListener('resize', resized);
    watch.later();
  }
  return { set, listDrawn: () => { if (on) { rows(); panel(); paint(); } } };
})();
ThemeKit.register('isfahan', Isfahan);
