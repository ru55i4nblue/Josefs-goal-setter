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

// Rows are all one height. This one grows when the tile's words need more, so
// nothing in it is ever cut off or scrolls.
function nwFit() {
  const grid = $('#dashGrid'), tile = grid && grid.querySelector(':scope > [data-mod="needs"]');
  if (!grid) return;
  grid.style.gridTemplateRows = '';
  if (!tile || !tile.offsetParent || matchMedia('(max-width: 1040px)').matches) return;
  const need = tile.scrollHeight + tile.offsetHeight - tile.clientHeight;
  if (need <= tile.offsetHeight + 1) return;
  const row = parseFloat(getComputedStyle(grid).getPropertyValue('--row-h')) || 200;
  const gap = parseFloat(getComputedStyle(grid).rowGap) || 0;
  const above = Math.round((tile.offsetTop - grid.offsetTop) / (row + gap));
  grid.style.gridTemplateRows = (above > 0 ? 'repeat(' + above + ', var(--row-h, 200px)) ' : '') + need + 'px';
}
