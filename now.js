/* ---------- what needs doing now ----------
   The dashboard's "Needs you now" tile. The ranking and the reasons live in
   model.js; this draws them and hands each button to the app's own action, so
   Undo, the strike and the motion are the ones it has everywhere else.
   Every class here starts with nw-. */
const NW_SHOWN = 3;
const NW_STEPS = 6;
let nwHold = 0;          // a second quick click must not act on what moved into place
let nwFocus = null;      // which button had the focus, to give it back after a redraw

function nwEl(tag, cls, text) {
  const n = el(tag, cls);
  if (text !== undefined) n.textContent = text;
  return n;
}

const nwOn = () => state.settings.showNeeds !== false;

// runs an action once, and remembers where the focus was
function nwAct(act) {
  if (dashEditing || performance.now() < nwHold) return;
  nwHold = performance.now() + 400;
  act();
}

function nwButton(cls, label, name, act) {
  const b = nwEl('button', cls, label);
  b.type = 'button';
  if (name) b.setAttribute('aria-label', name);
  b.onclick = (e) => { e.stopPropagation(); nwAct(act); };
  return b;
}

function nwHide(part) {
  const hidden = { id: part.id, d: todayKey() };
  state.notToday = state.notToday.filter((x) => x.id !== part.id).concat(hidden);
  afterChange();
  toast(`Hidden until tomorrow: \u201c${part.title}\u201d`, 'Undo', () => {
    state.notToday = state.notToday.filter((x) => x.id !== part.id);
    afterChange();
  });
}

function nwShowAll() {
  const was = state.notToday.slice();
  state.notToday = [];
  afterChange();
  toast('Showing them again', 'Undo', () => { state.notToday = was; afterChange(); });
}

function nwSteps(part, current) {
  const steps = stepsOf(part);
  const at = current ? steps.indexOf(current) : steps.length - 1;
  const from = Math.max(0, Math.min(at - 2, steps.length - NW_STEPS));
  const list = nwEl('ol', 'nw-steps');
  steps.slice(from, from + NW_STEPS).forEach((s) => {
    const item = list.appendChild(nwEl('li', s.done ? 'nw-done' : s === current ? 'nw-cur' : '', s.title));
    if (s === current) item.setAttribute('aria-current', 'step');
    item.setAttribute('aria-label', s.title + (s.done ? ', done' : s === current ? ', next' : ''));
  });
  return list;
}

function nwCard(part, index, today) {
  const project = getProject(part.parentId), status = statusOf(part, today);
  const next = stepsOf(part).find((s) => !s.done);
  const hero = index === 0;
  const card = nwEl('div', `nw-card stat-${status.key}` + (hero ? ' nw-hero' : ''));
  card.dataset.nw = part.id;
  card.onclick = () => { if (!dashEditing) openPart(part.id); };

  const main = card.appendChild(nwEl('div', 'nw-main'));
  const why = main.appendChild(nwEl('div', 'nw-why'));
  why.appendChild(nwEl('span', 'nw-pill', status.label));
  why.appendChild(nwEl('b', 'nw-reason', needReason(part, today)));

  const headline = next ? next.title : part.title;
  const name = main.appendChild(nwEl('button', 'nw-name', headline));
  name.type = 'button';
  name.setAttribute('aria-label', `Open ${part.title}: ${headline}`);
  name.onclick = (e) => { e.stopPropagation(); if (!dashEditing) openPart(part.id); };
  // the step just ticked is struck through before the next one takes its place
  if (striking && striking.part === part.id) {
    name.classList.add('is-striking');
    name.dataset.then = headline;
    name.textContent = striking.text;
  }
  main.appendChild(nwEl('div', 'nw-of', `${part.title} \u00b7 ${project.name}`));

  const acts = main.appendChild(nwEl('div', 'nw-acts'));
  if (!part.startedOn) {
    acts.appendChild(nwButton('nw-go', 'Start', `Start ${part.title}`, () => startCard(part.id)));
  } else if (next) {
    acts.appendChild(nwButton('nw-go', 'Done', `Done: ${next.title}, ${part.title}`, () => tickStep(part.id, next.id)));
  } else {
    acts.appendChild(nwButton('nw-go', 'Mark complete', `Mark ${part.title} complete`, () => completePart(part.id)));
  }
  acts.appendChild(nwButton('nw-later', 'Not today', `Not today: ${part.title}`, () => nwHide(part)));

  if (hero && stepsOf(part).length > 1) card.appendChild(nwSteps(part, next));
  return card;
}

function nwCalm(today) {
  const box = nwEl('div', 'nw-calm');
  box.tabIndex = -1;
  if (!(state.projects || []).length) {
    box.appendChild(nwEl('b', null, 'Nothing needs you right now.'));
    box.appendChild(nwEl('span', null, 'Add a project with \u201cNew project\u201d and what needs doing shows here.'));
    return box;
  }
  box.appendChild(nwEl('b', null, 'Nothing needs you right now.'));
  const soon = nextUp(today);
  if (soon) {
    const away = daysBetween(today, startOf(soon));
    box.appendChild(nwEl('span', null, `Next up: ${soon.title}, starts ${away === 1 ? 'tomorrow' : `in ${away} days`}.`));
  }
  return box;
}

function renderNeeds() {
  const grid = $('#dashGrid');
  let tile = grid.querySelector(':scope > [data-mod="needs"]');
  const had = tile && tile.contains(document.activeElement) ? document.activeElement : null;
  nwFocus = had && {
    at: [...tile.querySelectorAll('.nw-card')].indexOf(had.closest('.nw-card')),
    cls: ['nw-go', 'nw-later', 'nw-name', 'nw-more', 'nw-show'].find((c) => had.classList.contains(c))
  };
  if (!nwOn()) { if (tile) tile.remove(); return; }
  if (!tile) {
    tile = nwEl('section', 'dash-panel nw-need');
    tile.dataset.mod = 'needs';
    grid.appendChild(tile);
    new ResizeObserver(() => requestAnimationFrame(nwFit)).observe(tile);
  }
  const today = todayKey();
  const list = needsNow(today), rest = list.slice(NW_SHOWN);
  const hidden = hiddenToday(today).length;
  const bar = tile.querySelector(':scope > .tile-bar');
  tile.textContent = '';

  const head = tile.appendChild(nwEl('div', 'nw-head'));
  head.appendChild(nwEl('h2', 'dash-h nw-title', 'Needs you now'));
  head.appendChild(nwEl('span', 'nw-gap'));
  if (hidden) {
    head.appendChild(nwEl('span', 'nw-hidden', `${hidden} hidden until tomorrow`));
    head.appendChild(nwButton('nw-show', 'Show them', 'Show the hidden ones again', nwShowAll));
  }
  if (rest.length) {
    const more = nwEl('button', 'nw-more', `Then ${rest[0].title}` + (rest.length > 1 ? ` and ${rest.length - 1} more` : ''));
    more.type = 'button';
    more.setAttribute('aria-haspopup', 'menu');
    more.onclick = (e) => {
      e.stopPropagation();
      if (dashEditing) return;
      openMenu(more, rest.map((p) => ({ label: `${p.title} \u00b7 ${needReason(p, today)}`, dot: statusOf(p, today).key, act: () => openPart(p.id) })));
    };
    head.appendChild(more);
  }

  if (!list.length) tile.appendChild(nwCalm(today));
  else {
    const body = tile.appendChild(nwEl('div', 'nw-grid nw-n' + Math.min(NW_SHOWN, list.length)));
    list.slice(0, NW_SHOWN).forEach((p, i) => body.appendChild(nwCard(p, i, today)));
  }
  if (bar) tile.appendChild(bar);
}

// the focus goes to whatever took the place of the thing just dealt with
function nwRefocus() {
  const tile = $('#dashGrid > [data-mod="needs"]');
  if (!tile || !nwFocus) return;
  const cards = [...tile.querySelectorAll('.nw-card')];
  const card = cards[Math.min(Math.max(nwFocus.at, 0), cards.length - 1)];
  const to = nwFocus.at >= 0
    ? card && (card.querySelector('.' + nwFocus.cls) || card.querySelector('.nw-go'))
    : tile.querySelector('.' + nwFocus.cls) || (card && card.querySelector('.nw-go'));
  (to || tile.querySelector('.nw-calm'))?.focus({ preventScroll: true });
  nwFocus = null;
}

// Rows are all one height. One holding these two tiles grows when their words
// need more, so nothing in them is ever cut off or scrolls.
function nwFit() {
  const grid = $('#dashGrid');
  if (!grid) return;
  grid.style.gridTemplateRows = '';
  if (matchMedia('(max-width: 1040px)').matches) return;
  const row = parseFloat(getComputedStyle(grid).getPropertyValue('--row-h')) || 200;
  const gap = parseFloat(getComputedStyle(grid).rowGap) || 0;
  const need = [];
  grid.querySelectorAll(':scope > [data-mod="needs"], :scope > [data-mod="caution"]').forEach((tile) => {
    const h = tile.scrollHeight + tile.offsetHeight - tile.clientHeight;
    if (!tile.offsetParent || h <= tile.offsetHeight + 1) return;
    const at = Math.max(0, Math.round((tile.offsetTop - grid.offsetTop) / (row + gap)));
    need[at] = Math.max(need[at] || 0, h);
  });
  grid.style.gridTemplateRows = Array.from(need, (h) => (h ? h + 'px' : 'var(--row-h, 200px)')).join(' ');
}

/* ---------- master caution ----------
   A panel that is dark when all is well, flashes when something new goes wrong
   and stays lit until it is fixed. */
const SYNC_GRACE = 2 * 60 * 1000;   // a short reconnect lights nothing
let mcOfflineSince = null;
let mcTimer = null;
let mcTest = null;
let mcDrawn = '';                   // what the panel last showed
let mcListening = false;

const mcOn = () => state.settings.showCaution !== false;

const mcStatus = () => (window.GoalCloud && window.GoalCloud.status ? window.GoalCloud.status() : null);
function mcSyncDown(now = Date.now()) {
  const s = mcStatus();
  if (!s || !s.signedIn || s.channel === 'live') mcOfflineSince = null;
  else if (!mcOfflineSince) mcOfflineSince = now;
  if (!s || !s.signedIn) return false;
  return !!s.lastError || (!!mcOfflineSince && now - mcOfflineSince >= SYNC_GRACE);
}

const mcShowing = () => !document.hidden && currentPage === 'dashboard' && mcOn();

let mcFlash = null;
function nwStopFlash() {
  clearInterval(mcFlash);
  mcFlash = null;
  document.querySelector('.nw-mc')?.classList.remove('nw-dark');
}
function nwStopWatch() { clearTimeout(mcTimer); mcTimer = null; nwStopFlash(); }

// A little under once a second, only while something is new and on screen. Never with
// motion reduced, and not in Bitmap, where a new lamp is inverted instead.
function mcFlashing() {
  const tile = document.querySelector('.nw-mc');
  if (!tile || !tile.querySelector('.nw-new') || state.theme === 'bitmap' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  mcFlash = setInterval(() => tile.classList.toggle('nw-dark'), 650);
}

// One timer, only while the panel is on screen, set for the next moment a lamp
// can change by itself: 8pm, midnight, or a connection gone for two minutes.
function mcWatch() {
  nwStopWatch();
  if (!mcShowing()) return;
  mcFlashing();
  const now = new Date();
  const at = (days, hour) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, 0, 1).getTime();
  const moments = [at(0, LOG_LAMP_HOUR), at(1, 0), mcOfflineSince ? mcOfflineSince + SYNC_GRACE + 100 : 0]
    .filter((t) => t > now.getTime());
  mcTimer = setTimeout(() => { if (mcShowing()) renderDashboard(); }, Math.min(...moments) - now.getTime());
}

// dims the project cards a lamp isn't about
function mcPoint(ids) {
  document.querySelectorAll('#dashGrid .part[data-part], #dashGrid .nw-card').forEach((card) => {
    card.classList.toggle('nw-dim', !!ids && ids.length > 0 && !ids.includes(card.dataset.part || card.dataset.nw));
  });
}

function mcMenu(anchor, lamp, name, about, today) {
  const nothing = () => {};
  let items;
  if (!about.length) items = [{ label: name + ': all fine', act: nothing }];
  else if (lamp === 'log') {
    items = [{ label: `Log ${prettyDate(about[0])}`, act: () => { logDay = about[0]; showPage('log'); } }];
  } else if (lamp === 'sync') {
    items = [{ label: syncStatusLine(mcStatus()), act: nothing }, { label: 'Sync now', act: () => $('#syncNowBtn').click() }];
  } else {
    items = about.map(findTask).filter(Boolean).map((p) => {
      const extra = lamp === 'stale' ? `${quietDays(p, today)} days untouched` : timeLeft(p, today);
      return { label: p.title + (extra ? ` \u00b7 ${extra}` : ''), dot: statusOf(p, today).key, act: () => openPart(p.id) };
    });
  }
  openMenu(anchor, items);
}

const mcMany = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

function renderCaution() {
  const grid = $('#dashGrid');
  let tile = grid.querySelector(':scope > [data-mod="caution"]');
  if (!mcListening && window.GoalCloud && window.GoalCloud.onStatus) {
    mcListening = true;
    // only a change to what the panel shows is worth a redraw
    window.GoalCloud.onStatus(() => {
      const down = mcSyncDown();
      if (!mcShowing()) return;
      if (mcSignature(down) !== mcDrawn) renderDashboard();
      else mcWatch();
    });
  }
  if (!mcOn()) { nwStopWatch(); if (tile) tile.remove(); return; }
  if (!tile) {
    tile = nwEl('section', 'dash-panel nw-mc');
    tile.dataset.mod = 'caution';
    grid.appendChild(tile);
    new ResizeObserver(() => requestAnimationFrame(nwFit)).observe(tile);
  }
  const had = tile.contains(document.activeElement) ? document.activeElement.dataset.nwk : null;
  const now = new Date(), today = todayKey(now);
  const down = mcSyncDown();
  const lit = cautionLit(now, down);
  const seen = new Set(state.cautionSeen);
  const keys = cautionKeys(lit);
  const fresh = keys.filter((k) => !seen.has(k));
  const lamps = LAMPS.filter(([lamp]) => lit[lamp].length).length;
  const bar = tile.querySelector(':scope > .tile-bar');
  tile.textContent = '';

  const title = fresh.length || keys.length ? 'Master caution' : 'All clear';
  const under = fresh.length ? `${mcMany(fresh.length, 'new problem')}. Press to silence`
    : keys.length ? `${mcMany(lamps, 'lamp')} lit, all seen` : 'Nothing wrong';
  const big = tile.appendChild(nwEl('button', 'nw-mb ' + (fresh.length ? 'nw-new' : keys.length ? 'nw-seen' : 'nw-off')));
  big.type = 'button';
  big.dataset.nwk = 'master';
  big.setAttribute('aria-label', (title === 'All clear' ? 'Master caution: all clear' : `Master caution: ${under}`));
  big.appendChild(nwEl('b', null, title));
  big.appendChild(nwEl('span', null, under));
  big.onclick = () => {
    if (dashEditing || !fresh.length) return;
    state.cautionSeen = [...new Set(state.cautionSeen.concat(keys))].slice(-CAUTION_SEEN_MAX);
    save();
    renderDashboard();
  };

  const board = tile.appendChild(nwEl('div', 'nw-lamps'));
  LAMPS.forEach(([lamp, name]) => {
    const about = lit[lamp];
    const isNew = about.some((x) => !seen.has(lamp + ':' + x));
    const b = board.appendChild(nwEl('button', `nw-lp nw-l-${lamp}` + (about.length ? ' nw-lit' : '') + (isNew ? ' nw-new' : '')));
    b.type = 'button';
    b.dataset.nwk = lamp;
    b.appendChild(nwEl('span', null, name));
    const counted = lamp !== 'log' && lamp !== 'sync';
    if (about.length && counted) b.appendChild(nwEl('em', null, String(about.length)));
    b.setAttribute('aria-label', name + ': ' + (!about.length ? 'off'
      : (counted ? mcMany(about.length, 'task') : 'lit') + (isNew ? ', new' : ', seen')));
    b.setAttribute('aria-haspopup', 'menu');
    b.onclick = (e) => { e.stopPropagation(); if (!dashEditing) mcMenu(b, lamp, name, about, today); };
    const on = () => mcPoint(counted ? about : null), off = () => mcPoint(null);
    b.onpointerenter = on; b.onfocus = on; b.onpointerleave = off; b.onblur = off;
  });

  const test = tile.appendChild(nwEl('button', 'nw-test', 'Lamp test'));
  test.type = 'button';
  test.dataset.nwk = 'test';
  test.onclick = () => {
    if (dashEditing) return;
    clearTimeout(mcTest);
    tile.classList.add('nw-testing');
    mcTest = setTimeout(() => tile.classList.remove('nw-testing'), 1100);
  };
  if (bar) tile.appendChild(bar);
  if (had) tile.querySelector(`[data-nwk="${had}"]`)?.focus({ preventScroll: true });
  mcDrawn = mcSignature(down);
  mcWatch();
}

const mcSignature = (down) => JSON.stringify([cautionKeys(cautionLit(new Date(), down)), state.cautionSeen]);

// nothing flashes or counts while the window is out of sight
document.addEventListener('visibilitychange', () => {
  if (document.hidden) nwStopWatch();
  else if (currentPage === 'dashboard') renderDashboard();
});
