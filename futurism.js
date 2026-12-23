'use strict';
/* ============================================================
   The Futurism theme: finished steps are speed, and late work shouts.
   A wheel rolls along each card as its steps are done and leaves its lines
   behind it; words swell along their length, more so the later the work is.
   ZANG TUMB TUUUM is Marinetti's sound poem of 1914.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn and takes all of it away again when another theme is chosen.
   The pictures themselves are in futurism-art.js.
   ============================================================ */
const Futurism = (() => {
  const { make, watcher } = ThemeKit;
  let on = false, measuring = 0, resizing = 0;

  /* ---- choices kept on this device ---- */
  const ground = ThemeKit.choice('fuGround', ['night', 'paper']), lines = ThemeKit.choice('fuLines', ['on', 'off']);
  const store = (kept) => ({ get: kept.get, set: (v) => { kept.set(v); dress(); watch.later(); } });
  const groups = () => [
    ['Ground', 'fuGround', [['night', 'Midnight'], ['paper', 'Paper']], store(ground)],
    ['Speed lines', 'fuLines', [['on', 'On'], ['off', 'Off']], store(lines)]
  ];
  function dress() {
    document.body.classList.toggle('fu-paper', ground.get() === 'paper');
    document.body.classList.toggle('fu-plain', lines.get() === 'off');
  }

  /* ---- what each part showed last time, so that only a change moves ---- */
  const was = new Map();
  const share = (part) => {
    const steps = stepsOf(part);
    return part.done ? 1 : steps.length ? steps.filter((s) => s.done).length / steps.length : 0;
  };
  function changes() {
    const changed = new Map();
    (state.tasks || []).forEach((t) => {
      if (!t.parentId) return;
      const now = { key: statusOf(t).key, far: share(t) }, old = was.get(t.id);
      if (old && (old.key !== now.key || old.far !== now.far)) changed.set(t.id, { burst: old.key !== now.key, from: old.far });
      was.set(t.id, now);
    });
    return changed;
  }

  /* ---- how loud a part's name is: more for every day it is late ---- */
  function loud(part) {
    const base = { black: .95, orange: .62, red: .5, yellow: .2 }[statusOf(part).key];
    if (!base) return 0;
    const due = part.startedOn ? endOf(part) : startOf(part), late = due ? Math.max(0, daysBetween(due, todayKey())) : 0;
    return Math.min(1.9, base + late * .13);
  }
  const fitted = new WeakMap(), fits = new Map();   // the room each name was last measured for, and the size it got
  /* The letters swell along the word. The plain words stay in the page, out of
     sight, for screen readers; the swelling copy is only a picture of them. */
  function shout(node, swell, step = .045) {
    const plain = node.querySelector(':scope > .fu-words'), text = (plain || node).textContent, size = swell.toFixed(2);
    if (plain && node.dataset.fu === size) return;
    if (!text.trim()) return;
    const drawn = document.createElement('span'), all = [...text], last = Math.max(1, all.length - 1);
    drawn.className = 'fu-cr';
    drawn.setAttribute('aria-hidden', 'true');
    let i = 0;
    text.split(' ').forEach((word, n) => {
      if (n) { drawn.append(' '); i++; }
      const box = make('span', '', drawn);
      let run = null, size = 0;                 // letters too alike to tell apart share one box
      [...word].forEach((letter) => {
        const want = 1 + swell * i++ / last;
        if (!run || want - size > step) {
          run = make('i', '', box);
          run.style.setProperty('--by', (size = want).toFixed(2));
        }
        run.textContent += letter;
      });
    });
    const words = make('span', 'fu-words');
    words.textContent = text;
    node.replaceChildren(words, drawn);
    node.dataset.fu = size;
    // a redraw makes the same name again: it takes the size that fitted last time
    const known = fits.get(node.className + size + text);
    if (!known) return;
    if (known[1] !== 1) node.style.setProperty('--sh', known[1].toFixed(3));
    fitted.set(node, known[0]);
  }
  function hush(node) {
    node.textContent = node.querySelector(':scope > .fu-words')?.textContent ?? node.textContent;
    delete node.dataset.fu;
    node.style.removeProperty('--sh');
    if (!node.getAttribute('style')) node.removeAttribute('style');
  }
  // a shout may be big, but never wider than its card or taller than its lines
  function fit() {
    const sizes = [];
    document.querySelectorAll('.page:not(.hidden) [data-fu]').forEach((node) => {
      const room = node.clientWidth, mark = room + '|' + node.dataset.fu;
      if (!room || fitted.get(node) === mark) return;
      const words = [...node.lastChild.children].map((w) => w.offsetWidth), wide = Math.max(1, ...words);
      // a card's name is cut off after a line or two; anything else may grow downwards
      const now = +node.style.getPropertyValue('--sh') || 1, cut = node.classList.contains('part-name');
      const tall = !cut ? 1 : node.scrollHeight > node.clientHeight + 10 ? .78 : Math.max(.78, Math.min(1, room / node.scrollWidth));
      fitted.set(node, mark);
      let size = Math.min(1, now * tall, now * room / wide * .98);
      // the first card's words on one line, if that costs them little
      const line = now * room / (words.reduce((sum, w) => sum + w + 7, 0)) * .98;
      if (node.closest('.nw-hero') && line > .7) size = Math.min(1, line);
      fits.set(node.className + node.dataset.fu + node.firstChild.textContent, [mark, size]);
      sizes.push([node, now, size]);
    });
    if (fits.size > 600) fits.clear();
    sizes.forEach(([node, now, size]) => { if (Math.abs(now - size) > .004) node.style.setProperty('--sh', size.toFixed(3)); });
  }

  /* ---- the picture at a card's edge: kept between redraws ---- */
  const drawings = new Map();
  function picture(host, place, part, changed, w, h) {
    const key = statusOf(part).key, id = place + part.id;
    let has = drawings.get(id);
    if (!has || has.key !== key) {
      has?.node.remove();
      const node = make('span', 'fu-dz');
      node.setAttribute('aria-hidden', 'true');
      make('i', '', node).style.backgroundImage = FuturismArt.burst(part.id, key, w, h);
      drawings.set(id, has = { key, node });
    }
    if (has.node.parentNode !== host) {
      host.querySelector(':scope > .fu-dz')?.remove();
      host.prepend(has.node);
    }
    if (changed.get(part.id)?.burst && moving()) has.node.firstChild.animate(
      [{ transform: 'scale(.15)' }, { transform: 'scale(1.12)', offset: .7 }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.1,.8,.3,1)' });
  }

  /* ---- the track: the wheel stands where the work has got to ---- */
  const rolling = [];
  function track(bar, part, changed) {
    if (!bar) return;
    bar.parentNode.classList.add('fu-tracked');
    const far = share(part), old = changed.get(part.id);
    if (bar.style.getPropertyValue('--fu-f') !== String(far)) bar.style.setProperty('--fu-f', far);
    bar.classList.toggle('fu-many', bar.children.length > 9);
    bar.classList.toggle('fu-off', far > 0);
    if (old && old.from !== far && moving()) rolling.push([bar, old.from, far]);
  }
  function roll() {
    if (!moving()) { rolling.length = 0; return; }
    const wide = rolling.map(([bar]) => bar.clientWidth - bar.clientHeight);
    rolling.splice(0).forEach(([bar, from, to], i) => {
      const go = (from - to) * wide[i], how = { duration: 560, easing: 'cubic-bezier(.6,0,.2,1)' };
      if (wide[i] <= 0) return;
      bar.animate([{ transform: `translateX(${go}px) rotate(${go * 3.4}deg)` }, { transform: 'none' }], { ...how, pseudoElement: '::after' });
      bar.animate([{ transform: `scaleX(${to ? from / to : 1})` }, { transform: 'none' }], { ...how, pseudoElement: '::before' });
    });
  }

  function cards(changed) {
    const flow = currentPage === 'workflow';
    document.querySelectorAll(flow ? '.wf-list .wf-card > .part' : '#dashGrid .pbox-parts > .part').forEach((card) => {
      const part = findTask(card.dataset.part || card.parentNode.dataset.part);
      if (!part) return;
      picture(card, flow ? 'w' : 'c', part, changed);
      track(card.querySelector(':scope > .part-steps'), part, changed);
      const name = card.querySelector('.part-name'), swell = loud(part) * .55;
      if (name && swell) shout(name, swell, .09);
    });
  }
  function rows(changed) {
    document.querySelectorAll('#page-project .prow').forEach((row) => {
      const part = findTask(row.dataset.part);
      if (!part) return;
      picture(row, 'r', part, changed, 100, 62);
      track(row.querySelector('.prow-steps'), part, changed);
    });
  }

  /* ---- headings: how far, in large figures ---- */
  function headings() {
    document.querySelectorAll('#dashGrid > .pbox').forEach((box) => {
      const project = getProject((box.dataset.mod || '').slice('project:'.length));
      const head = box.querySelector(':scope > .pbox-head');
      if (!project || !head || !head.querySelector('.pbox-done')) return;
      const big = head.querySelector(':scope > .fu-pct') || make('span', 'fu-pct', head);
      big.setAttribute('aria-hidden', 'true');   // the ring's title already says it
      const pct = Math.round(projectProgress(project).pct) + '%';
      if (big.textContent !== pct) big.textContent = pct;
    });
  }

  /* ---- Needs you now ---- */
  function needs(changed) {
    const tile = document.querySelector('#dashGrid > [data-mod="needs"]');
    if (!tile) return;
    tile.querySelectorAll('.nw-card').forEach((card) => {
      const part = findTask(card.dataset.nw);
      if (!part) return;
      const first = card.classList.contains('nw-hero');
      picture(card, first ? 'h' : 'n', part, changed, first ? 330 : 170, first ? 250 : 120);
      shout(card.querySelector('.nw-name'), loud(part) * (first ? .8 : .6));
      if (!first || !stepsOf(part).length) return;
      let bar = card.querySelector(':scope > .fu-trk');
      if (!bar) {
        bar = make('div', 'fu-trk', card);
        bar.setAttribute('aria-hidden', 'true');   // the list of steps says the same
        stepsOf(part).forEach(() => make('i', '', bar));
      }
      track(bar, part, changed);
    });
  }
  /* ---- the alarm ---- */
  function caution() {
    const sign = document.querySelector('#dashGrid .nw-mb');
    if (!sign) return;
    const how = sign.classList.contains('nw-new') ? 'new' : sign.classList.contains('nw-off') ? 'off' : 'seen';
    const had = sign.querySelector(':scope > .fu-zang');
    if (had && had.dataset.how === how) return;
    sign.querySelectorAll(':scope > :is(.fu-zang, .fu-boom)').forEach((n) => n.remove());
    const noise = make('span', 'fu-zang');
    noise.setAttribute('aria-hidden', 'true');   // the plain words stay right below it
    noise.dataset.how = how;
    ({ new: ['zang tumb', 'tuuumb'], seen: ['tumb'], off: ['sssh'] })[how].forEach((word, i) => {
      const line = make('span', 'fu-z' + i, noise);
      line.textContent = word;
      shout(line, how === 'off' ? 0 : .55 + i * .3);
      line.querySelector('.fu-words').remove();
      delete line.dataset.fu;
    });
    sign.prepend(noise);
    if (how !== 'new') return;
    const boom = make('span', 'fu-boom');
    boom.setAttribute('aria-hidden', 'true');
    boom.style.backgroundImage = FuturismArt.boom();
    sign.prepend(boom);
  }

  /* ---- the side panel: the part's picture and the time it has ---- */
  function panel(changed) {
    const host = document.getElementById('partPanel');
    if (!host || host.classList.contains('hidden')) return;
    const part = findTask(host.dataset.part);
    if (!part) return;
    const { key, label } = statusOf(part), words = timeLeft(part) || label;
    let top = host.querySelector(':scope > .fu-top');
    if (!top) {
      top = make('div', '', host);
      top.setAttribute('aria-hidden', 'true');   // the same words are in the panel
      make('b', '', top);
      host.classList.add('fu-has');
    }
    if (top.className !== 'fu-top stat-' + key) top.className = 'fu-top stat-' + key;
    if (top.lastChild.textContent !== words) top.lastChild.textContent = words;
    picture(top, 'p', part, changed, 300, 110);
  }

  /* ---- the whole page leans harder the more pressing the first thing is, and lies flat when nothing is ---- */
  let leaning = null;
  function lean() {
    const page = ['dashboard', 'workflow', 'project'].includes(currentPage) && document.getElementById('page-' + currentPage);
    if (leaning && leaning !== page) leaning.style.removeProperty('--fu-an');
    leaning = page || null;
    if (!page) return;
    const first = needsNow(todayKey())[0];
    page.style.setProperty('--fu-an', (180 - (first ? FuturismArt.heat(statusOf(first).key) : 0) * 15).toFixed(1) + 'deg');
  }

  // the page's own name swells too. Other headings stand still, so that swelling means late
  function titles() {
    document.querySelectorAll(`#page-${currentPage} .archive-title`).forEach((n) => shout(n, .8));
  }

  /* ---- the first card's steps, as many as there is room for ---- */
  function steps() {
    const list = document.querySelector('#dashGrid .nw-hero > .nw-steps');
    if (!list) return;
    const of = list.parentNode.querySelector('.nw-of'), acts = list.parentNode.querySelector('.nw-acts');
    const room = acts.offsetTop - of.offsetTop - of.offsetHeight, all = list.children.length * 17 + 10;
    list.classList.toggle('fu-lines', room >= 44);
    list.classList.toggle('fu-three', room >= 61);
    list.classList.toggle('fu-all', room >= all);
  }

  /* ---- the draw ---- */
  function decorate() {
    if (!on) return;
    const changed = changes();
    titles();
    if (currentPage === 'dashboard') { headings(); cards(changed); needs(changed); caution(); ThemeKit.anchors('fu'); }
    if (currentPage === 'workflow') cards(changed);
    if (currentPage === 'project') rows(changed);
    panel(changed);
    lean();
    if (!measuring) measuring = requestAnimationFrame(measured);
  }
  const watch = watcher(decorate);
  // what has to measure the page waits for the frame, which lays it out anyway
  function measured() {
    measuring = 0;
    if (!on) return;
    fit();
    if (rolling.length) roll();
    if (currentPage === 'dashboard') { steps(); ThemeKit.weekBars('fu'); }
    watch.settle();
  }
  // measured afresh: another window size, or the letters have only now arrived
  function refit() {
    if (!on) return;
    fits.clear();
    document.querySelectorAll('[data-fu]').forEach((n) => { n.style.removeProperty('--sh'); fitted.delete(n); });
    watch.later();
  }
  function resized() {
    cancelAnimationFrame(resizing);
    resizing = requestAnimationFrame(refit);
  }

  function set(want) {
    if (want === on) { if (on) watch.later(); return; }
    on = want;
    if (!on) {
      watch.stop();
      cancelAnimationFrame(measuring);
      measuring = 0;
      window.removeEventListener('resize', resized);
      document.querySelectorAll('.fu-dz, .fu-trk, .fu-zang, .fu-boom, .fu-pct, .fu-top, .fu-week, .fu-anchors').forEach((n) => n.remove());
      document.querySelectorAll('[data-fu]').forEach(hush);
      document.querySelectorAll('.part-steps, .prow-steps').forEach((n) => { n.style.removeProperty('--fu-f'); if (!n.getAttribute('style')) n.removeAttribute('style'); });
      ['fu-many', 'fu-off', 'fu-tracked', 'fu-has', 'fu-barred', 'fu-lines', 'fu-three', 'fu-all'].forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
      leaning?.style.removeProperty('--fu-an');
      leaning = null;
      document.body.classList.remove('fu-paper', 'fu-plain');
      drawings.clear();
      fits.clear();
      was.clear();
      rolling.length = 0;
      return;
    }
    dress();
    watch.start();
    window.addEventListener('resize', resized);
    document.fonts.load('italic 16px PosterAnton').then(refit, () => {});
    watch.later();
  }
  return { set, groups, listDrawn: () => { if (on) { const c = changes(); rows(c); panel(c); } } };
})();
ThemeKit.register('futurism', Futurism);
