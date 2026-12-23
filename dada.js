'use strict';
/* ============================================================
   The Dada theme: cut it up and paste it back. Every part has a collage with a
   cutting for each step, and a step that is done is pasted on. A part that is
   behind is torn across. Titles come from different boxes of type, and at the
   top of the page is a poem made as Tristan Tzara said to in 1920: words cut
   out of what is finished, and pasted down in the order they come.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn and takes all of it away again when another theme is chosen.
   The collages themselves are in dada-art.js.
   ============================================================ */
const Dada = (() => {
  const { make, watcher } = ThemeKit;
  let on = false, measuring = 0;

  /* ---- choices kept on this device ---- */
  const ground = ThemeKit.choice('ddGround', ['kraft', 'black']), cutUp = ThemeKit.choice('ddCut', ['on', 'off']);
  const store = (kept) => ({ get: kept.get, set: (v) => { kept.set(v); dress(); if (cutUp.get() === 'off') mend(); watch.later(); } });
  const groups = () => [
    ['Ground', 'ddGround', [['kraft', 'Brown paper'], ['black', 'Black']], store(ground)],
    ['Cut-ups', 'ddCut', [['on', 'On'], ['off', 'Off']], store(cutUp)]
  ];
  const dress = () => document.body.classList.toggle('dd-black', ground.get() === 'black');

  /* ---- a part's collage: kept between redraws, and made again when its work or its size changes ---- */
  const hung = new Map(), waiting = new Map();
  function picture(host, place, part) {
    const id = place + part.id;
    let has = hung.get(id);
    if (!has) {
      const node = make('span', 'dd-dz');
      node.setAttribute('aria-hidden', 'true');
      // the sheet the words are on, then the collage at its side
      make('b', '', node);
      node.style.setProperty('--cut', DadaArt.edges(id, place === 'h' ? 9 : 6));
      make('i', '', make('span', 'dd-col', node));
      node.style.setProperty('--turn', ((ThemeKit.hash(part.id + 'turn') % 100) / 50 - 1).toFixed(2));
      hung.set(id, has = { node, sign: '', work: '' });
    }
    if (has.node.parentNode !== host) {
      host.querySelector(':scope > .dd-dz')?.remove();
      host.prepend(has.node);
    }
    waiting.set(has, part);
  }
  // made in the frame, when the size of each is known
  function paint() {
    const sizes = [...waiting].map(([has, part]) => [has, part, has.node.lastChild.clientWidth, has.node.lastChild.clientHeight]);
    waiting.clear();
    sizes.forEach(([has, part, w, h]) => {
      if (!w || !h) return;
      const { key } = statusOf(part), steps = stepsOf(part), torn = key === 'black';
      const count = steps.length || 1, done = part.done ? count : steps.filter((s) => s.done).length;
      const work = [count, done, torn].join(), sign = [work, w, h].join();
      if (has.sign === sign) return;
      const node = has.node.lastChild, top = node.lastChild, was = has.work && has.work !== work && moving() && top.style.backgroundImage;
      while (node.firstChild !== top) node.firstChild.remove();
      has.sign = sign;
      has.work = work;
      top.style.backgroundImage = DadaArt.collage(part.id, count, done, torn, w, h);
      if (!was) return;
      // the new cutting comes down on the page as it was
      const under = document.createElement('i');
      under.style.backgroundImage = was;
      node.prepend(under);
      const gone = () => { under.remove(); watch.settle(); };
      top.animate([{ opacity: 0, transform: 'scale(1.3) rotate(5deg)' }, { opacity: 1, transform: 'scale(.97)', offset: .7 }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.4,0,.6,1)' }).finished.then(gone, gone);
    });
  }

  function cards() {
    const flow = currentPage === 'workflow';
    document.querySelectorAll(flow ? '.wf-list .wf-card > .part' : '#dashGrid .pbox-parts > .part').forEach((card) => {
      const part = findTask(card.dataset.part || card.parentNode.dataset.part);
      if (!part) return;
      picture(card, flow ? 'w' : 'c', part);
      face(card.querySelector('.part-name'), part.id);
    });
  }
  function rows() {
    document.querySelectorAll('#page-project .prow').forEach((row) => {
      const part = findTask(row.dataset.part);
      if (!part) return;
      picture(row, 'r', part);
      face(row.querySelector('.prow-name'), part.id);
    });
  }

  /* ---- type from different boxes ---- */
  // a name keeps to one face, so that it stays easy to read
  function face(node, seed) {
    if (!node || node.dataset.dd) return;
    node.dataset.dd = ThemeKit.hash(seed + 'face') % 5;
  }
  function pasted(text, seed) {
    const { paper, ink, face: f, turn } = DadaArt.scrap(seed), bit = document.createElement('span');
    bit.className = 'dd-bit dd-f' + f;
    bit.style.cssText = `background:${paper};color:${ink};--t:${turn}deg`;
    bit.textContent = text;
    return bit;
  }
  /* The plain words stay in the page, out of sight, for screen readers; the
     pasted copy is only a picture of them. */
  function paste(node, bits) {
    const words = make('span', 'dd-words'), drawn = make('span', 'dd-cr');
    words.textContent = node.textContent;
    drawn.setAttribute('aria-hidden', 'true');
    drawn.append(...bits);
    node.replaceChildren(words, drawn);
    node.dataset.cut = '1';
  }
  const uncut = (node) => cutUp.get() === 'on' && node && !node.querySelector(':scope > .dd-words') && node.textContent.trim();
  function strips(node) {
    const text = uncut(node);
    if (!text) return;
    const all = text.split(/\s+/);
    node.style.setProperty('--long', Math.max(6, ...all.map((w) => w.length)));
    paste(node, all.map((w, i) => pasted(w, w + i)));
  }
  function titles() {
    document.querySelectorAll(`#page-${currentPage} .archive-title`).forEach((node) => {
      const text = uncut(node);
      if (text) paste(node, [...text].map((c, i) => (c.trim() ? pasted(i % 3 === 1 ? c.toUpperCase() : c, c + i + text.length) : ' ')));
    });
  }
  function mend() {
    document.querySelectorAll('[data-cut]').forEach((n) => {
      n.textContent = n.querySelector(':scope > .dd-words')?.textContent ?? n.textContent;
      delete n.dataset.cut;
      n.style.removeProperty('--long');
      if (!n.getAttribute('style')) n.removeAttribute('style');
    });
  }

  /* ---- every tile lies on a sheet of its own ---- */
  function sheets() {
    document.querySelectorAll('#dashGrid > [data-mod]:not(.tile-slot), .dash-rail > *').forEach((tile, i) => {
      if (tile.querySelector(':scope > .dd-sheet')) return;
      const id = tile.dataset.mod || 'rail' + i, sheet = make('span', 'dd-sheet', tile);
      sheet.setAttribute('aria-hidden', 'true');
      sheet.style.setProperty('--cut', DadaArt.edges(id, 9, 4));
      make('b', '', sheet);
    });
  }

  /* ---- headings: how far, in large figures ---- */
  function headings() {
    document.querySelectorAll('#dashGrid > .pbox').forEach((box) => {
      const project = getProject((box.dataset.mod || '').slice('project:'.length));
      const head = box.querySelector(':scope > .pbox-head');
      if (!project || !head || !head.querySelector('.pbox-done')) return;
      const big = head.querySelector(':scope > .dd-pct') || make('span', 'dd-pct', head);
      big.setAttribute('aria-hidden', 'true');   // the ring's title already says it
      const pct = Math.round(projectProgress(project).pct) + '%';
      if (big.textContent !== pct) big.textContent = pct;
    });
  }

  function needs() {
    document.querySelectorAll('#dashGrid > [data-mod="needs"] .nw-card').forEach((card) => {
      const part = findTask(card.dataset.nw), first = card.classList.contains('nw-hero');
      if (!part) return;
      picture(card, first ? 'h' : 'n', part);
      const name = card.querySelector('.nw-name');
      if (first) strips(name); else face(name, part.id);
      // a step's mark has the paper of its cutting
      if (first && stepsOf(part).length <= 12) card.querySelectorAll('.nw-steps li').forEach((li, i) => li.style.setProperty('--paper', DadaArt.colour(part.id, i)));
    });
  }

  /* ---- the side panel: the part's collage and the time it has ---- */
  function panel() {
    const host = document.getElementById('partPanel');
    if (!host || host.classList.contains('hidden')) return;
    const part = findTask(host.dataset.part);
    if (!part) return;
    const { key, label } = statusOf(part), words = timeLeft(part) || label;
    let top = host.querySelector(':scope > .dd-top');
    if (!top) {
      top = make('div', '', host);
      top.setAttribute('aria-hidden', 'true');   // the same words are in the panel
      make('b', '', top);
      host.classList.add('dd-has');
    }
    if (top.className !== 'dd-top stat-' + key) top.className = 'dd-top stat-' + key;
    if (top.lastChild.textContent !== words) top.lastChild.textContent = words;
    picture(top, 'p', part);
  }

  /* ---- a poem for the top of the page, out of the words of what is finished ---- */
  let poem = null, said = '';
  function unsay() { poem?.remove(); poem = null; said = ''; }
  function recite() {
    const page = ['dashboard', 'workflow', 'project'].includes(currentPage) && document.getElementById('page-' + currentPage), after = page && [...page.querySelectorAll('.display-btn, .dash-top .due-toggle')].filter((n) => n.offsetWidth).pop();
    if (!after || !after.offsetWidth || cutUp.get() === 'off') { unsay(); return; }
    const at = (n) => { let x = 0, y = 0; for (let m = n; m && m !== page; m = m.offsetParent) { x += m.offsetLeft; y += m.offsetTop; } return [x, y]; };
    const stop = [...page.querySelectorAll('.day-action, .proj-edit')].find((n) => n.offsetWidth), [x0, y0] = at(after);
    const from = x0 + after.offsetWidth + 30, to = (stop && Math.abs(at(stop)[1] - y0) < 30 ? at(stop)[0] : page.clientWidth) - 34, project = currentPage === 'project' && currentProjectId;
    let words = [];
    state.tasks.forEach((t) => {
      if (!t.parentId || t.archived || (project && t.parentId !== project)) return;
      if (t.done) words.push(t.title);
      stepsOf(t).forEach((s) => { if (s.done) words.push(s.title); });
    });
    words = [...new Set(words.join(' ').toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 1 && w.length < 12))];
    const next = ThemeKit.rng(ThemeKit.hash('poem' + words.length));
    next();
    for (let i = words.length - 1; i > 0; i--) { const k = Math.floor(next() * (i + 1)); [words[i], words[k]] = [words[k], words[i]]; }
    let room = to - from;
    const line = words.concat('da', 'da').filter((w) => (room -= w.length * 12 + 30) > 0), sign = [currentPage, from, y0, line].join();
    if (sign === said && poem?.parentNode === page) return;
    const grew = said && moving() && said !== sign;
    said = sign;
    if (poem?.parentNode !== page) {
      poem?.remove();
      poem = make('div', 'dd-poem');
      poem.setAttribute('aria-hidden', 'true');
      page.prepend(poem);
    }
    poem.style.cssText = `left:${from}px;top:${y0 + after.offsetHeight / 2 - 21}px;width:${Math.max(0, to - from)}px`;
    poem.replaceChildren(...line.map((w, i) => pasted(w, w + i)));
    if (grew) [...poem.children].forEach((n, i) => n.animate([{ opacity: 0, transform: 'translateY(-14px) rotate(14deg)' }, {}], { duration: 220, delay: i * 45, easing: 'ease-out', fill: 'backwards' }));
  }

  /* ---- the first card's steps, as many as there is room for ---- */
  function steps() {
    const list = document.querySelector('#dashGrid .nw-hero > .nw-steps');
    if (!list) return;
    const of = list.parentNode.querySelector('.nw-of'), acts = list.parentNode.querySelector('.nw-acts');
    const room = acts.offsetTop - of.offsetTop - of.offsetHeight, all = list.children.length * 18 + 10;
    list.classList.toggle('dd-list', room >= 46);
    list.classList.toggle('dd-three', room >= 64);
    list.classList.toggle('dd-all', room >= all);
  }

  /* ---- the draw ---- */
  function decorate() {
    if (!on) return;
    titles();
    if (currentPage === 'dashboard') { sheets(); headings(); cards(); needs(); ThemeKit.anchors('dd'); }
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
    if (currentPage === 'dashboard') { steps(); ThemeKit.weekBars('dd'); }
    recite();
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
      unsay();
      mend();
      document.querySelectorAll('.dd-dz, .dd-sheet, .dd-pct, .dd-top, .dd-week, .dd-anchors').forEach((n) => n.remove());
      document.querySelectorAll('.nw-steps li').forEach((n) => { n.style.removeProperty('--paper'); if (!n.getAttribute('style')) n.removeAttribute('style'); });
      ['dd-has', 'dd-barred', 'dd-list', 'dd-three', 'dd-all'].forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
      document.querySelectorAll('[data-dd]').forEach((n) => delete n.dataset.dd);
      document.body.classList.remove('dd-black');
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
ThemeKit.register('dada', Dada);
