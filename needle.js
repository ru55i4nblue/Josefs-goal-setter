'use strict';
/* ============================================================
   The Needle theme: brushed metal plates on red felt, cut apart by blades and
   held by chrome needles. Each part's metal is its status, and the slot in its
   plate has a quill for every step: tall once the step is done.

   Nothing here runs unless the theme is on. It adds to what the app has already
   drawn and takes all of it away again when another theme is chosen. The
   metalwork itself is in needle-art.js.
   ============================================================ */
const Needle = (() => {
  const { make, watcher, still } = ThemeKit;
  let on = false, ready = false, measuring = 0;

  /* ---- a plate for each part: kept between redraws, drawn again when its work or its size changes ---- */
  const kept = new Map(), waiting = new Map();
  function picture(host, place, kind, part) {
    const id = place + part.id;
    let has = kept.get(id);
    if (!has) {
      const node = make('span', 'nd-art');
      node.setAttribute('aria-hidden', 'true');
      make('canvas', '', node);
      kept.set(id, has = { node, sign: '', work: '' });
    }
    if (has.node.parentNode !== host) {
      host.querySelector(':scope > .nd-art')?.remove();
      host.prepend(has.node);
    }
    waiting.set(has, [kind, part]);
  }
  // drawn in the frame, when the size of each is known
  function paint() {
    if (!ready) return;
    const edge = NeedleArt.EDGE * 2;
    const sizes = [...waiting].map(([has, [kind, part]]) => [has, kind, part, has.node.clientWidth - edge, has.node.clientHeight - edge]);
    waiting.clear();
    sizes.forEach(([has, kind, part, w, h]) => {
      if (w < 20 || h < 20) { if (has.node.isConnected) waiting.set(has, [kind, part]); return; }   // not laid out yet: next time
      const steps = stepsOf(part), state = statusOf(part).key, count = steps.length || (part.done ? 1 : 0);
      const done = part.done ? count : steps.filter((s) => s.done).length;
      const work = [state, count, done].join(), sign = [work, w, h, window.devicePixelRatio].join();
      if (has.sign === sign) return;
      const fades = has.work && has.work !== work && !still(), was = has.node.lastChild;
      while (has.node.firstChild !== was) has.node.firstChild.remove();
      has.sign = sign;
      has.work = work;
      const canvas = fades ? make('canvas', '', has.node) : was;
      if (kind === 'hero') NeedleArt.first(canvas, w, h, state, count, done);
      else NeedleArt.card(canvas, w, h, state, count, done, kind !== 'need');
      if (!fades) return;
      // the new plate comes up over the old one
      const gone = () => { was.remove(); watch.settle(); };
      canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease-out' }).finished.then(gone, gone);
    });
  }

  // in Focus a long step takes the lines it needs, and its plate grows to keep them off the slot
  // (the slot's top is at .58 of the height + 17px: slotHeight in needle-art.js and the edge under it)
  function grow() {
    if (currentPage !== 'workflow') return;
    const tall = [...document.querySelectorAll('.wf-board.is-focus .wf-card > .part')].map((card) => {
      const last = card.matches('[class*="view-"]') ? null : card.querySelector(':scope > .part-meta');
      // the words are measured again when the lettering has loaded or a card changes width
      card.querySelectorAll(':scope > :is(.part-top, .part-line, .part-meta)').forEach((n) => moved.observe(n));
      const foot = last ? last.offsetTop + last.offsetHeight + 6 : 0;
      return [card, foot > 88 ? Math.ceil((foot - 17) / .58) + 'px' : ''];
    });
    tall.forEach(([card, h]) => { if (card.style.minHeight !== h) card.style.minHeight = h; });
  }

  function cards() {
    const flow = currentPage === 'workflow';
    document.querySelectorAll(flow ? '.wf-list .wf-card > .part' : '#dashGrid .pbox-parts > .part').forEach((card) => {
      const part = findTask(card.dataset.part || card.parentNode.dataset.part);
      if (part) picture(card, flow ? 'w' : 'c', 'card', part);
    });
  }
  function needs() {
    document.querySelectorAll('#dashGrid > [data-mod="needs"] .nw-card').forEach((card) => {
      const part = findTask(card.dataset.nw), first = card.classList.contains('nw-hero');
      if (part) picture(card, first ? 'h' : 'n', first ? 'hero' : 'need', part);
    });
  }

  /* ---- a project's heading: how far in figures, and the needles that hold its plates ---- */
  const held = new Map();                  // each project's needles, kept between redraws
  // the star stands between a heading's words, and those move when the letters load or the tile changes size
  const resized = () => { if (on) watch.later(); };
  const moved = new ResizeObserver(resized);
  function headings() {
    document.querySelectorAll('#dashGrid > .pbox').forEach((box) => {
      const project = getProject((box.dataset.mod || '').slice('project:'.length));
      const head = box.querySelector(':scope > .pbox-head');
      if (!project || !head) return;
      if (head.querySelector('.pbox-done')) {
        const big = head.querySelector(':scope > .nd-pct') || make('span', 'nd-pct', head);
        big.setAttribute('aria-hidden', 'true');   // the ring's title already says it
        const pct = Math.round(projectProgress(project).pct) + '%';
        if (big.textContent !== pct) big.textContent = pct;
      }
      if (head.querySelector(':scope > .nd-wires')) return;
      let canvas = held.get(project.id);
      if (!canvas) {
        held.set(project.id, canvas = make('canvas', 'nd-wires'));
        canvas.setAttribute('aria-hidden', 'true');
      }
      head.appendChild(canvas);
      [head, ...head.querySelectorAll(':scope > :is(.pbox-name, .pbox-done, .nd-pct)')].forEach((n) => moved.observe(n));
    });
  }
  // where the words of a heading are, from its left edge
  function words(head) {
    const box = head.getBoundingClientRect(), range = document.createRange();
    return ['.pbox-name', '.pbox-done', '.nd-pct'].map((sel) => head.querySelector(sel)).filter(Boolean).map((n) => {
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      return [r.left - box.left, r.right - box.left];
    });
  }
  function wires() {
    if (!ready) return;
    const jobs = [...document.querySelectorAll('#dashGrid .nd-wires')].map((canvas) => {
      const parts = canvas.closest('.pbox').querySelector(':scope > .pbox-parts');
      const cards = parts ? [...parts.querySelectorAll(':scope > .part')] : [], top = cards.length ? cards[0].offsetTop : 0;
      const row = cards.filter((c) => c.offsetTop === top).map((c) => [c.offsetLeft - parts.offsetLeft, c.offsetWidth]);
      return [canvas, parts ? parts.offsetWidth : 0, parts ? parts.offsetHeight : 0, row, words(canvas.parentNode).map((x) => x.map(Math.round))];
    });
    jobs.forEach(([canvas, w, h, row, text]) => {
      const sign = [w, h, row, text, window.devicePixelRatio].join();
      if (canvas.dataset.sign === sign || !w) return;
      canvas.dataset.sign = sign;
      const gaps = row.slice(1).map(([x], i) => (row[i][0] + row[i][1] + x) / 2);
      canvas.style.width = w + 'px';
      canvas.style.height = h - 6 + NeedleArt.EDGE * 2 + 'px';
      // the star stands between two cards, or between the words of a narrow heading; under a word it is kept low
      const free = text.length > 1 && text[1][0] > text[0][1] ? (text[0][1] + text[1][0]) / 2 : w * .72;
      const across = gaps.length ? gaps[Math.floor((gaps.length - 1) / 2)] : free;
      NeedleArt.wires(canvas, w, h - 6, across, gaps, text.some(([a, b]) => across > a - 3 && across < b + 3));
    });
  }

  /* ---- the side panel: the part's plate, and the time it has ---- */
  function panel() {
    const host = document.getElementById('partPanel');
    if (!host || host.classList.contains('hidden')) return;
    const part = findTask(host.dataset.part);
    if (!part) return;
    const { key, label } = statusOf(part), words = timeLeft(part) || label;
    let top = host.querySelector(':scope > .nd-top');
    if (!top) {
      top = make('div', '', host);
      top.setAttribute('aria-hidden', 'true');   // the same words are in the panel
      make('b', '', top);
      host.classList.add('nd-has');
    }
    if (top.className !== 'nd-top stat-' + key) top.className = 'nd-top stat-' + key;
    if (top.lastChild.textContent !== words) top.lastChild.textContent = words;
    picture(top, 'p', 'panel', part);
  }

  /* ---- the draw ---- */
  function decorate() {
    if (!on) return;
    if (currentPage === 'dashboard') { headings(); cards(); needs(); ThemeKit.anchors('nd'); }
    if (currentPage === 'workflow') cards();
    panel();
    if (!measuring) measuring = requestAnimationFrame(measured);
  }
  const watch = watcher(decorate);
  // what has to measure the page waits for the frame, which lays it out anyway
  function measured() {
    measuring = 0;
    if (!on) return;
    if (currentPage === 'dashboard') { ThemeKit.weekBars('nd'); wires(); }
    grow();
    paint();
    watch.settle();
  }

  function set(want) {
    if (want === on) { if (on) watch.later(); return; }
    on = want;
    if (!on) {
      watch.stop();
      cancelAnimationFrame(measuring);
      measuring = 0;
      window.removeEventListener('resize', resized);
      moved.disconnect();
      document.querySelectorAll('.nd-art, .nd-pct, .nd-wires, .nd-top, .nd-week, .nd-anchors').forEach((n) => n.remove());
      ['nd-has', 'nd-barred'].forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
      document.querySelectorAll('.wf-board.is-focus .wf-card > .part').forEach((n) => { n.style.minHeight = ''; });
      kept.clear();
      held.clear();
      waiting.clear();
      return;
    }
    watch.start();
    window.addEventListener('resize', resized);
    watch.later();
    NeedleArt.load().then(() => { ready = true; watch.later(); });
  }
  return { set, listDrawn: () => { if (on) { panel(); grow(); paint(); } } };
})();
ThemeKit.register('needle', Needle);
