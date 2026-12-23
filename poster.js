'use strict';
/* ============================================================
   The Poster theme's drawing: worn posters whose status word acts out what it
   says.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn -- it never redraws a page -- and takes all of it away again
   when another theme is chosen.
   ============================================================ */
const Poster = (() => {
  const { make, watcher } = ThemeKit;
  let on = false;

  /* ---- the choices kept on this device ---- */
  const ground = ThemeKit.choice('poGround', ['day', 'night']);
  const japanese = ThemeKit.choice('poJp', ['on', 'off']);
  const store = (kept) => ({ get: kept.get, set: (v) => { kept.set(v); dress(); clear(); watch.later(); } });
  const groups = () => [
    ['Ground', 'poGround', [['day', 'Day'], ['night', 'Night']], store(ground)],
    ['Japanese labels', 'poJp', [['on', 'On'], ['off', 'Off']], store(japanese)]
  ];

  // chosen by the label, not the colour: red and yellow each have two
  const WORDS = {
    'Behind': ['behind', '遅延'], 'Start now': ['now', '開始'], 'Do today': ['today', '本日'],
    'No time to spare': ['tight', '至急'], 'Starts soon': ['soon', '間近'], 'Due': ['due', '期日'],
    'On track': ['ok', '順調'], 'Starts later': ['later', '後日'], 'No dates': ['none', '未定'],
    'Done': ['done', '完了']
  };

  /* ---- every word is on the page once, hidden, and reused ---- */
  const NS = 'http://www.w3.org/2000/svg';
  const paths = (list) => list.map((d) => `<path d="${d}"/>`).join('');
  const flat = (word) => word.map(paths).join('');
  const sleepers = () => {
    let d = '';
    [4, 14, 25, 37, 50, 64, 79, 95, 112].forEach((y) => {
      const w = 21 + 22 * y / 130, t = 1.6 + y / 45;
      d += `M${50 - w - 7} ${y}h11v${t}h-11zM${50 + w - 4} ${y}h11v${t}h-11z`;
    });
    return `<path fill="#0d1a5c" d="${d}M29 0L27.4 0L4.5 130L8.8 130ZM71 0L72.6 0L95.5 130L91.2 130Z"/>`;
  };
  function symbols() {
    if (document.getElementById('poWords')) return;
    const W = PosterArt.words;
    const drawn = {
      behind: flat(W.behind), now: flat(W.now), today: flat(W.today), tight: flat(W.tight), soon: flat(W.soon),
      // the E going over the edge is drawn apart, so it can tip by itself
      due: paths(W.due[0]) + paths(W.due[2]), 'due-e': paths(W.due[1]),
      ok: flat(W.ok), rail: sleepers(), later: flat(W.later), none: flat(W.none),
      done: '<g transform="rotate(-13 50 65)"><rect x="5.5" y="37" width="89" height="56" rx="4" fill="none" stroke="currentColor" stroke-width="4.5"/>' + paths(W.done[0]) + '</g>'
    };
    const holder = document.createElementNS(NS, 'svg');
    holder.id = 'poWords';
    holder.setAttribute('aria-hidden', 'true');
    holder.setAttribute('width', '0');
    holder.setAttribute('height', '0');
    holder.innerHTML = Object.entries(drawn).map(([k, inner]) =>
      `<symbol id="po-s-${k}" viewBox="0 0 100 130" preserveAspectRatio="${k === 'done' ? 'xMidYMid meet' : 'none'}">${inner}</symbol>`).join('');
    document.body.appendChild(holder);
  }
  function use(key, cls, parent) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', cls);
    const u = document.createElementNS(NS, 'use');
    u.setAttribute('href', '#po-s-' + key);
    u.setAttribute('width', '100%');
    u.setAttribute('height', '100%');
    svg.appendChild(u);
    parent.appendChild(svg);
    return svg;
  }
  const OBJECT = { behind: 'clock', now: 'whistle', tight: 'frame', soon: 'ball' };
  function emblem(key) {
    const emb = make('span', 'po-emb po-e-' + key);
    emb.setAttribute('aria-hidden', 'true');
    if (OBJECT[key]) make('i', 'po-ob po-' + OBJECT[key], emb);
    if (key === 'ok') use('rail', 'po-rail', emb);
    use(key, 'po-wd', emb);
    if (key === 'due') use('due-e', 'po-wd po-tip', emb);
    return emb;
  }
  function kanji(label, parent) {
    const j = make('span', 'po-jp', parent);
    j.textContent = WORDS[label][1];
    j.lang = 'ja';
    j.setAttribute('aria-hidden', 'true');
    return j;
  }

  /* ---- the time left, its number large. The words are timeLeft()'s own. ---- */
  function split(words) {
    let m = words.match(/^(\d+) days? (left|over)$/);
    if (m) return [m[1], (m[1] === '1' ? 'day ' : 'days ') + m[2]];
    m = words.match(/^Starts in (\d+) days?$/);
    if (m) return [m[1], (m[1] === '1' ? 'day' : 'days') + ' to start'];
    return ['', words];
  }
  function bigTime(source, host) {
    let box = host.querySelector(':scope > .po-time');
    const words = source.textContent;
    if (box && box.dataset.po === words) return;
    box?.remove();
    if (!words) return;
    const [n, rest] = split(words);
    box = make('span', 'po-time');
    box.dataset.po = words;
    box.setAttribute('aria-hidden', 'true');       // the app's own words stay in the page
    if (n) make('b', '', box).textContent = n;
    make('span', '', box).textContent = rest;
    source.after(box);
    source.classList.add('po-said');
  }

  /* ---- what each part said last time, for the word that acts when it changes ---- */
  const was = new Map();
  let openedPanel = null, shownPage = '';
  const perform = (emb) => {
    if (!emb || !moving()) return;
    const key = emb.className.match(/po-e-(\w+)/)[1];
    const word = emb.querySelector('.po-wd:not(.po-tip)'), tip = emb.querySelector('.po-tip'), ob = emb.querySelector('.po-ob');
    const act = (node, frames, duration, easing = 'cubic-bezier(.2,.8,.3,1)') => node?.animate(frames, { duration, easing });
    if (key === 'behind') {
      act(word, [{ transform: 'translateY(46%)' }, { transform: 'none' }], 420);
      act(ob, [0, -5, 5, -5, 5, -4, 4, -2, 0].map((r) => ({ transform: `rotate(${r}deg)` })), 600, 'linear');
    } else if (key === 'now' || key === 'today') {
      act(word, [{ transform: 'translateX(-70%) skewX(-24deg)' }, { transform: 'translateX(4%)', offset: .75 }, { transform: 'none' }], 340);
      act(ob, [{ transform: 'translate(30%,30%) rotate(24deg)' }, { transform: 'none' }], 380);
    } else if (key === 'tight') {
      act(word, [{ transform: 'scaleX(1.7)' }, { transform: 'scaleX(.86)', offset: .7 }, { transform: 'none' }], 420);
    } else if (key === 'soon') {
      act(word, [{ transform: 'translateY(30%)' }, { transform: 'none' }], 520);
      act(ob, [{ transform: 'translateY(70%)' }, { transform: 'none' }], 600);
    } else if (key === 'due') {
      act(tip, [{ transform: 'rotate(-17deg)' }, { transform: 'rotate(-17deg)', offset: .3 }, { transform: 'rotate(4deg)', offset: .8 }, { transform: 'none' }], 520);
    } else if (key === 'ok') {
      act(word, [{ transform: 'scale(.3)' }, { transform: 'none' }], 420);
    } else if (key === 'later') {
      act(word, [{ transform: 'scale(1.5)' }, { transform: 'none' }], 520);
    } else if (key === 'none') {
      act(word, [{ opacity: 0 }, { opacity: 1 }], 300);
    } else if (key === 'done') {
      act(word, [{ transform: 'scale(2.1) rotate(9deg)', opacity: 0 }, { transform: 'scale(.94)', opacity: 1, offset: .6 }, { transform: 'none', opacity: 1 }], 260, 'cubic-bezier(.5,0,.9,.6)');
    }
  };

  // puts the word for this part's status at the start of a card
  function word(card, part) {
    const label = statusOf(part).label;
    const has = card.querySelector(':scope > .po-emb');
    if (has && has.dataset.po === label) return has;
    has?.remove();
    if (!WORDS[label]) return null;                // an unknown label keeps the plain tag
    const emb = emblem(WORDS[label][0]);
    emb.dataset.po = label;
    card.appendChild(emb);
    card.classList.add('po-has');
    return emb;
  }

  /* ---- cards on the dashboard and Workflow ---- */
  function cards(changed) {
    document.querySelectorAll(currentPage === 'workflow' ? '.wf-card > .part' : '#dashGrid .pbox-parts > .part').forEach((card) => {
      const id = card.dataset.part || card.parentNode.dataset.part;
      const part = findTask(id);
      if (!part) return;
      const emb = word(card, part);
      if (emb && changed.has(id)) perform(emb);
      const weight = 'po-w' + (Math.max(1, Math.min(5, part.weight || 1)) - 1);
      if (!card.classList.contains(weight)) card.classList.add(weight);
      const meta = card.querySelector(':scope > .part-meta'), time = meta?.querySelector(':scope > .part-time');
      if (time) bigTime(time, meta);
      const steps = card.querySelector(':scope > .part-steps');
      if (steps) {
        const n = steps.children.length;
        steps.classList.toggle('po-bar', n > 8);
        steps.classList.toggle('po-many', n > 5);
      }
    });
    document.querySelectorAll('#dashGrid .part > .part-face').forEach((face) => face.parentNode.classList.add('po-faced'));
  }

  /* ---- project tiles: how far, in large figures ---- */
  function headings() {
    document.querySelectorAll('#dashGrid > .pbox').forEach((box) => {
      const project = getProject((box.dataset.mod || '').slice('project:'.length));
      const head = box.querySelector(':scope > .pbox-head');
      if (!project || !head || !head.querySelector('.pbox-done')) return;
      const pct = Math.round(projectProgress(project).pct) + '%';
      let big = head.querySelector(':scope > .po-pct');
      if (!big) {
        big = make('span', 'po-pct', head);
        big.setAttribute('aria-hidden', 'true');   // the ring's title already says it
        const name = head.querySelector('.pbox-name');
        name.classList.toggle('po-long', name.textContent.length > 22);
      }
      if (big.textContent !== pct) big.textContent = pct;
    });
  }

  /* ---- Needs you now ---- */
  function needs(changed, opened) {
    document.querySelectorAll('#dashGrid .nw-card').forEach((card) => {
      const part = findTask(card.dataset.nw);
      if (!part) return;
      const hero = card.classList.contains('nw-hero');
      const emb = word(card, part);
      if (emb && (changed.has(part.id) || (hero && opened))) perform(emb);
      const label = statusOf(part).label;
      if (hero && japanese.get() === 'on' && WORDS[label] && !card.querySelector(':scope > .po-jp')) kanji(label, card);
    });
  }

  /* ---- the side panel: the part's poster at its top ---- */
  function panel() {
    const host = document.getElementById('partPanel');
    if (!host || host.classList.contains('hidden')) { openedPanel = null; return; }
    const part = findTask(host.dataset.part);
    if (!part) return;
    const label = statusOf(part).label, words = timeLeft(part);
    if (!WORDS[label]) return;
    const sign = label + '|' + words + '|' + japanese.get();
    let top = host.querySelector(':scope > .po-ptop');
    if (top && top.dataset.po === sign) return;
    top?.remove();
    top = make('div', 'po-ptop stat-' + statusOf(part).key);
    top.dataset.po = sign;
    top.setAttribute('aria-hidden', 'true');       // the status and time are said below
    const emb = emblem(WORDS[label][0]);
    top.appendChild(emb);
    const side = make('div', 'po-pr', top);
    if (japanese.get() === 'on') kanji(label, side);
    const [n, rest] = split(words);
    if (n) make('b', '', side).textContent = n;
    if (rest || part.done) make('span', 'po-cap', side).textContent = rest || 'All finished';
    host.appendChild(top);
    host.classList.add('po-topped');
    const said = part.id + '|' + label;
    if (openedPanel !== said) { openedPanel = said; perform(emb); }
  }

  /* ---- a tag on project rows that have many steps ---- */
  function rows() {
    document.querySelectorAll('.prow-steps').forEach((s) => s.classList.toggle('po-bar', s.children.length > 8));
  }

  /* ---- ratings: a row a rating, seven letters as tall as the day's value ---- */
  function letters() {
    const host = document.getElementById('dashRatings');
    if (!host) return;
    const holder = host.closest('[data-mod]');
    const { rated, keys, series, lo, hi } = ThemeKit.weekRatings();
    const fits = rated.length > 0 && rated.length <= 3 && holder.clientHeight - 62 >= rated.length * 44;
    host.classList.toggle('po-lettered', fits);
    let box = host.querySelector(':scope > .po-letters');
    if (!fits) { box?.remove(); return; }
    const sign = JSON.stringify([keys, series.map((s) => [s.metric.name, s.metric.color, s.points.map((p) => p.value)])]);
    if (box && box.dataset.po === sign) return;
    box?.remove();
    box = make('div', 'po-letters', host);
    box.dataset.po = sign;
    series.forEach((s) => {
      make('span', 'po-row-name', box).textContent = s.metric.name;
      const row = make('div', 'po-row tint-' + s.metric.color, box);
      s.points.forEach((p, i) => {
        const slot = make('span', 'po-slot', row);
        slot.title = p.value === null ? `${s.metric.name}: not logged, ${prettyDate(keys[i])}`
          : `${s.metric.name}: ${niceNum(p.value)}, ${prettyDate(keys[i])}`;
        if (p.value === null) return;
        slot.setAttribute('role', 'img');
        slot.setAttribute('aria-label', slot.title);
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '0 0 100 100');
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.setAttribute('aria-hidden', 'true');
        svg.innerHTML = `<path d="${PosterArt.words.week[(weekdayOf(keys[i]) + 6) % 7]}"/>`;
        svg.style.height = 30 + 70 * ((p.value - lo) / Math.max(1e-6, hi - lo)) + '%';
        slot.appendChild(svg);
      });
    });
    make('span', '', box);
    const days = make('div', 'po-days', box);
    keys.forEach((key) => {
      const d = make('span', '', days);
      d.textContent = dayNum(key);
      d.title = prettyDate(key);
    });
  }

  /* ---- the draw ---- */
  // which parts say something different from last time
  function changes() {
    const changed = new Set();
    (state.tasks || []).forEach((t) => {
      if (!t.parentId) return;
      const label = statusOf(t).label;
      if (was.has(t.id) && was.get(t.id) !== label) changed.add(t.id);
      was.set(t.id, label);
    });
    return changed;
  }
  function decorate() {
    if (!on) return;
    const changed = changes();
    const opened = shownPage !== currentPage && currentPage === 'dashboard';
    shownPage = currentPage;
    if (currentPage === 'dashboard') { headings(); cards(changed); needs(changed, opened); ThemeKit.anchors('po'); }
    if (currentPage === 'workflow') cards(changed);
    if (currentPage === 'project') rows();
    panel();
    if (!measuring) measuring = requestAnimationFrame(measured);
  }
  const watch = watcher(decorate);
  // what has to measure the page waits for the frame, which lays it out anyway
  let measuring = 0, resizing = 0;
  function measured() {
    measuring = 0;
    if (!on) return;
    if (currentPage === 'dashboard') letters();
    watch.settle();
  }
  function resized() {
    cancelAnimationFrame(resizing);
    resizing = requestAnimationFrame(() => watch.later());
  }

  function dress() {
    document.body.classList.toggle('po-night', ground.get() === 'night');
    document.body.style.setProperty('--po-ink', `url("${PosterArt.ink}")`);
  }
  // takes away everything drawn here
  function clear() {
    document.querySelectorAll('.po-emb, .po-time, .po-pct, .po-jp, .po-ptop, .po-letters, .po-anchors').forEach((n) => n.remove());
    ['po-has', 'po-w0', 'po-w1', 'po-w2', 'po-w3', 'po-w4', 'po-said', 'po-bar', 'po-many', 'po-faced', 'po-long', 'po-topped', 'po-lettered']
      .forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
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
      document.getElementById('poWords')?.remove();
      document.body.classList.remove('po-night');
      document.body.style.removeProperty('--po-ink');
      was.clear();
      openedPanel = null;
      shownPage = '';
      return;
    }
    dress();
    symbols();
    watch.start();
    window.addEventListener('resize', resized);
    watch.later();
  }
  return { set, groups, listDrawn: () => { if (on) { rows(); panel(); } } };
})();
ThemeKit.register('poster', Poster);
