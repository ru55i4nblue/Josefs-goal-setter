/* ============================================================
   JAID — renderer core
   (data model lives in model.js, secondary pages in pages.js)
   ============================================================ */
const $ = (sel) => document.querySelector(sel);
function el(tag, cls) { const e = document.createElement(tag); if (cls) e.className = cls; return e; }

/* ---------- state ---------- */
// Set when load() couldn't understand the saved data. While it's true we refuse
// to persist anything, because the in-memory state is a blank default and saving
// it would overwrite the real save — and then sync would push the blank upward.
// Declared before load() runs: it sets these, and `let` can't be set any earlier.
let loadFailed = false;
let loadFailure = null;

let state = load();
let lastLocalEditAt = 0;
// the projects and parts as the history log last saw them: starting logs nothing
let historySeen = historyPicture(state);
if (loadFailed) showLoadWarning();

// Without this a failed load looks like an empty app that quietly forgets.
function showLoadWarning() {
  const bar = el('p', 'load-warning');
  bar.setAttribute('role', 'alert');
  bar.textContent = 'Your saved data on this device couldn’t be read. It has been left as it is, and nothing you change now will be kept.';
  document.body.prepend(bar);
}

function load() {
  let raw = null;
  try {
    raw = GoalStore.read();
  } catch (e) {
    loadFailed = true; loadFailure = e;
    console.error('JAID: could not read saved data', e);
    return defaultState();
  }
  if (!raw) return defaultState();          // genuinely a first run
  try {
    return migrate(Object.assign(defaultState(), raw));
  } catch (e) {
    // A bug in migrate() used to end up here and silently hand back an empty
    // state, which the next save() then wrote over the top of real data. Keep
    // the raw payload and refuse to write until it's understood.
    loadFailed = true; loadFailure = e;
    window.__goalRawBackup = raw;
    console.error('JAID: saved data could not be migrated — refusing to overwrite it', e);
    return defaultState();
  }
}

function save() {
  if (loadFailed) {
    console.error('JAID: save blocked; saved data was not loaded cleanly', loadFailure);
    return;
  }
  if (!window.__goalApplyingRemote) lastLocalEditAt = Date.now();
  logHistory();
  if (!window.__goalApplyingRemote) nwBlow();   // another device's change cleans quietly
  GoalStore.write(state);
  scheduleProjectsWrite();
}

// Every edit goes through save(), so the log is made by comparing, not by each
// action reporting itself. It must never stop a save.
function logHistory() {
  try {
    const now = historyPicture(state);
    recordHistory(state, historyDiff(historySeen, now));
    historySeen = now;
  } catch (e) {
    console.error('JAID: history not recorded', e);
    try { historySeen = historyPicture(state); } catch (again) { console.error(again); }
  }
}

// A copy from another device is not this one's doing: keep both logs, log nothing.
function adoptRemote(remote) {
  const local = state;
  keepNewTiles(remote, local);
  state = migrate(Object.assign(defaultState(), remote));
  try { adoptHistory(state, local); historySeen = historyPicture(state); }
  catch (e) { console.error('JAID: history not merged', e); }
}

/* ============================================================
   Rollover
   ============================================================ */
function snapshot(list) {
  return list.map((t) => ({
    id: t.id, title: t.title, weight: t.weight, note: t.note || '',
    startBy: t.startBy || null, estDays: t.estDays || 7, startedOn: t.startedOn || null,
    done: t.done, completedAt: t.completedAt || null, categoryId: t.categoryId
  }));
}

// A completed recurring task clears when its reset point arrives — the earlier
// of the next week boundary and its own next recurrence. This replaces the old
// rules, which reset every routine and daily-recurring task at midnight and
// every weekly one at the week turn, regardless of the days it recurs on.
function clearDueRecurrences(tk = todayKey()) {
  let n = 0;
  state.tasks.forEach((t) => {
    const due = resetDueOn(t);
    if (due && tk >= due) {
      t.done = false; t.completedAt = null; t.completedOn = null;
      n++;
    }
  });
  return n;
}

function rolloverIfNeeded() {
  const tk = todayKey(), wk = weekKey();
  // Reset points are dates, so check them on every boot rather than only on a
  // day boundary — state arriving from another device can already be due.
  let changed = clearDueRecurrences(tk) > 0;

  if (state.lastDay !== tk) {
    changed = true;
    pruneCaution();
    const ended = dailyTasksToday(state.lastDay);
    if (ended.length) {
      state.dailyArchive.unshift({ date: state.lastDay, tasks: snapshot(ended) });
      state.dailyArchive = state.dailyArchive.slice(0, 7);
    }
    state.tasks = state.tasks.filter((t) => {
      const type = catType(t.categoryId);
      if (isSubtask(t)) return true;                  // belongs to its project, not to the day
      if (type !== 'daily' && type !== 'routine') return true;
      if (type === 'routine' || t.recurring) return true;
      if (!t.deliverBy) return true;                  // undated is a someday pile, never swept
      // Unfinished work carries forward and stays overdue rather than being
      // swept at midnight. Without this an overdue task simply vanished, which
      // made "is anything overdue?" a question the app could never answer.
      if (!t.done) return true;
      return t.deliverBy >= tk;                       // completed one-offs are archived, then cleared
    });
    rollDayOrders(state.lastDay, tk);
    state.lastDay = tk;
  }

  if (state.lastWeek !== wk) {
    changed = true;
    const ending = weeklyTasksNow(addDays(tk, -1));
    if (ending.length) {
      state.weeklyArchive.unshift({ week: state.lastWeek, tasks: snapshot(ending) });
      state.weeklyArchive = state.weeklyArchive.slice(0, 4);
    }
    state.tasks = state.tasks.filter((t) => {
      if (isSubtask(t)) return true;                  // belongs to its project, not to the week
      if (catType(t.categoryId) !== 'weekly' || t.recurring) return true;
      if (!t.deliverBy) return true;                  // undated is a someday pile, never swept
      if (!t.done) return true;                       // unfinished work carries forward as overdue
      return weekKeyFromKey(t.deliverBy) >= wk;       // completed one-offs are archived, then cleared
    });
    state.lastWeek = wk;
  }

  if (changed) save();
  return changed;
}

/* ============================================================
   Task actions
   ============================================================ */
function findTask(id) { return state.tasks.find((t) => t.id === id); }

function afterChange() {
  save();
  render();
  if (currentPage === 'settings') renderCatManager();
  if (currentPage === 'project') queueProject();
  if (currentPage === 'archives') renderArchive();
}

/* Clearing the whole backlog in one go. It deliberately stops short of today's
   occurrence: a backlog is what you missed, not the thing that's due now. */
function clearRecurringBacklog(id) {
  const t = findTask(id);
  if (!t || !t.recurring) return;
  const missed = missedOccurrences(t);
  if (!missed.length) return;
  const prev = t.clearedThrough || null;
  t.clearedThrough = missed[missed.length - 1];
  afterChange();
  toast(`Cleared ${missed.length} missed · “${t.title}”`, 'Undo', () => {
    t.clearedThrough = prev;
    afterChange();
  });
}

function toggleTask(id) {
  const t = findTask(id);
  if (!t) return;
  // A recurring task with a backlog clears one missed occurrence per tick, so the
  // count comes down as you work through it. Only once the backlog is empty does
  // ticking complete today's instance.
  if (t.recurring && !t.done) {
    const missed = missedOccurrences(t);
    if (missed.length) {
      t.clearedThrough = missed[0];
      afterChange();
      const left = missedCount(t);
      toast(left
        ? `Cleared ${shortDate(missed[0])} — ${left} still missed`
        : `“${t.title}” is caught up`);
      return;
    }
  }
  t.done = !t.done;
  t.completedAt = t.done ? nowTime() : null;
  // the DATE matters for recurrence: resetDueOn() measures from here
  t.completedOn = t.done ? todayKey() : null;
  // and this one outlives the reset, so a completed instance can't come back as
  // a missed one the moment clearDueRecurrences() clears completedOn
  if (t.recurring) t.clearedThrough = t.done ? todayKey() : addDays(todayKey(), -1);
  // Completing a task in a custom category files it away in that category's
  // archive — but never a sub-task. Archiving removes it from
  // state.tasks, and subtasksOf() reads state.tasks — so the finished work
  // vanished from its project instead of filling its bar, which is why project
  // progress could never move. Sub-tasks are cleared with their project.
  if (t.done && catType(t.categoryId) === 'custom' && !t.recurring && !isSubtask(t)) {
    state.archive.unshift({ ...t, archivedAt: todayKey() });
    state.tasks = state.tasks.filter((x) => x.id !== id);
    afterChange();
    toast(`“${t.title}” archived`, 'Undo', () => {
      state.archive = state.archive.filter((x) => x.id !== t.id);
      t.done = false; t.completedAt = null;
      state.tasks.push(t);
      afterChange();
    });
    return;
  }
  afterChange();
}

function deleteTask(id) {
  const t = findTask(id);
  if (!t) return;
  state.tasks = state.tasks.filter((x) => x.id !== id);
  // keep a copy so it can be recovered later from Archives → Recently deleted
  state.deleted.unshift({ ...t, deletedAt: todayKey(), deletedTime: nowTime() });
  state.deleted = state.deleted.slice(0, 200);
  afterChange();
  toast(`Deleted “${t.title}”`, 'Undo', () => { restoreDeleted(t.id); });
}

function restoreDeleted(id) {
  const rec = state.deleted.find((x) => x.id === id);
  if (!rec) return;
  state.deleted = state.deleted.filter((x) => x.id !== id);
  const { deletedAt, deletedTime, ...task } = rec;
  // its category may have been removed in the meantime
  if (!getCat(task.categoryId)) task.categoryId = defaultCatId();
  state.tasks.push(task);
  afterChange();
  toast(`Restored “${task.title}”`);
}

// Steps arrive from the modal as plain strings or as existing {id,title,done}.
function normaliseSteps(list) {
  return (Array.isArray(list) ? list : [])
    .map((x) => (typeof x === 'string' ? { title: x } : x))
    .filter((x) => x && String(x.title || '').trim())
    .map(cleanStep)
    .slice(0, STEP_MAX);
}

// Ticking a step is a direct edit — it has no weight, so nothing recalculates
// beyond the task's own N/M readout.
function toggleStep(taskId, stepId) {
  const t = findTask(taskId);
  if (!t) return;
  const s = stepsOf(t).find((x) => x.id === stepId);
  if (!s) return;
  s.done = !s.done;
  afterChange();
}

/* ---------- projects ---------- */
function addProject(opts) {
  const name = (opts.name || '').trim();
  if (!name) return null;
  const cat = getCat(opts.categoryId) || getCat(defaultCatId());
  if (!cat) return null;
  const p = {
    id: 'p_' + uid(),
    name: name.slice(0, 60),
    categoryId: cat.id,
    deliverBy: opts.deliverBy || null,
    startBy: cleanDay(opts.startBy),
    note: opts.note || '',
    order: Date.now()
  };
  state.projects.push(p);
  afterChange();
  return p;
}

function updateProject(id, patch) {
  const p = getProject(id);
  if (!p) return;
  const name = (patch.name || '').trim();
  if (name) p.name = name.slice(0, 60);
  if (patch.deliverBy !== undefined) p.deliverBy = patch.deliverBy || null;
  if (patch.startBy !== undefined) p.startBy = cleanDay(patch.startBy);
  if (typeof patch.note === 'string') p.note = patch.note;
  if (patch.categoryId && getCat(patch.categoryId)) {
    p.categoryId = patch.categoryId;
    // sub-tasks follow their project, so the two can never disagree
    subtasksOf(p.id).forEach((t) => { t.categoryId = p.categoryId; });
  }
  afterChange();
}

// Deleting a project takes its sub-tasks with it — they have no meaning on
// their own — but both come back together on Undo.
function deleteProject(id) {
  const p = getProject(id);
  if (!p) return;
  const at = state.projects.indexOf(p);
  const subs = subtasksOf(id);
  state.projects = state.projects.filter((x) => x.id !== id);
  state.tasks = state.tasks.filter((t) => t.parentId !== id);
  afterChange();
  toast(`Deleted “${p.name}”${subs.length ? ` · ${subs.length} sub-task${subs.length === 1 ? '' : 's'}` : ''}`,
    'Undo', () => {
      state.projects.splice(at, 0, p);
      subs.forEach((t) => state.tasks.push(t));
      afterChange();
    });
}

/* Clearing a finished project files it away whole — the project and every
   sub-task inside it — so it stops occupying the
   dashboard and workflow without being destroyed. Deleting is still the other option; this is the
   one you want when the work is genuinely done. */
function archiveProject(id) {
  const p = getProject(id);
  if (!p) return;
  const at = state.projects.indexOf(p);
  const subs = subtasksOf(id);
  const prog = projectProgress(p);
  state.projectArchive.unshift({
    ...p, archivedAt: todayKey(), archivedTime: nowTime(),
    pct: Math.round(prog.pct), tasks: subs
  });
  state.projects = state.projects.filter((x) => x.id !== id);
  state.tasks = state.tasks.filter((t) => t.parentId !== id);
  afterChange();
  toast(`Archived “${p.name}”${subs.length ? ` · ${subs.length} sub-task${subs.length === 1 ? '' : 's'}` : ''}`,
    'Undo', () => {
      state.projectArchive = state.projectArchive.filter((x) => x.id !== p.id);
      state.projects.splice(Math.min(at, state.projects.length), 0, p);
      subs.forEach((t) => state.tasks.push(t));
      afterChange();
    });
}

function restoreProject(id) {
  const entry = (state.projectArchive || []).find((x) => x.id === id);
  if (!entry) return;
  state.projectArchive = state.projectArchive.filter((x) => x.id !== id);
  const { archivedAt, archivedTime, pct, tasks, ...project } = entry;
  // its category may have been deleted while it was away
  if (!getCat(project.categoryId)) project.categoryId = defaultCatId();
  state.projects.push(project);
  (tasks || []).forEach((t) => {
    if (!getCat(t.categoryId)) t.categoryId = project.categoryId;
    state.tasks.push(t);
  });
  afterChange();
  toast(`Restored “${project.name}”`);
}

function addTask(opts) {
  const title = (opts.title || '').trim();
  if (!title) return null;
  const cat = getCat(opts.categoryId) || getCat(defaultCatId());
  const recurring = !!opts.recurring;
  const t = {
    id: uid(),
    title,
    weight: Math.max(1, Math.min(5, Number(opts.weight) || 1)),
    note: opts.note || '',
    categoryId: cat.id,
    recurring,
    cadence: recurring ? (opts.cadence || (cat.type === 'weekly' ? 'weekly' : 'daily')) : null,
    days: recurring ? (opts.days || []) : [],
    // a sub-task when it names a project it belongs to
    parentId: (opts.parentId && getProject(opts.parentId)) ? opts.parentId : null,
    steps: normaliseSteps(opts.steps),
    upkeep: UPKEEP_STATES.indexOf(opts.upkeep) >= 0 ? opts.upkeep : 'idle',
    // optional, and never set for routine — a chore recurs, it isn't due
    deliverBy: cat.type === 'routine' ? null : (opts.deliverBy || null),
    startBy: cleanDay(opts.startBy),
    estDays: EST_DAYS.includes(opts.estDays) ? opts.estDays : 7,
    startedOn: cleanDay(opts.startedOn),
    done: false,
    completedAt: null,
    order: Date.now(),
    createdAt: new Date().toISOString()
  };
  state.tasks.push(t);
  afterChange();
  return t;
}

function updateTask(id, patch) {
  const t = findTask(id);
  if (!t) return;
  const title = (patch.title || '').trim();
  if (!title) return;
  // Routine membership is no longer fixed — a chore can graduate into a real
  // category, and a task can be demoted to one. A sub-task is the exception: it
  // sits in its project's category and moves only when the project does.
  if (t.parentId && getProject(t.parentId)) {
    t.categoryId = getProject(t.parentId).categoryId;
  } else if (patch.categoryId && getCat(patch.categoryId)) {
    t.categoryId = patch.categoryId;
  }
  const nowRoutine = catType(t.categoryId) === 'routine';
  Object.assign(t, {
    title,
    weight: Math.max(1, Math.min(5, Number(patch.weight) || 1)),
    note: patch.note || '',
    // '' clears the date deliberately, so don't fall back to the old value.
    // Routine carries no date at all, so moving in drops it.
    deliverBy: nowRoutine ? null : (patch.deliverBy || null),
    recurring: !!patch.recurring
  });
  if (patch.steps !== undefined) t.steps = normaliseSteps(patch.steps);
  // only when sent: not every caller knows about these
  if (patch.startBy !== undefined) t.startBy = cleanDay(patch.startBy);
  if (patch.startedOn !== undefined) t.startedOn = cleanDay(patch.startedOn);
  if (EST_DAYS.includes(patch.estDays)) t.estDays = patch.estDays;
  const cat = getCat(t.categoryId);
  if (t.recurring) {
    t.cadence = patch.cadence || t.cadence || (cat.type === 'weekly' ? 'weekly' : 'daily');
    t.days = t.cadence === 'daily' ? (patch.days || []) : [];
  } else {
    t.cadence = null; t.days = [];
  }
  afterChange();
}

// The day a part was begun, or null for not yet.
function setStarted(id, day) {
  const t = findTask(id);
  if (!t) return;
  t.startedOn = cleanDay(day);
  afterChange();
}

// Upkeep is its own axis, so it is set on its own rather than through the edit
// dialog: a part can be nowhere near done and still want nothing this week.
function setUpkeep(id, v) {
  const t = findTask(id);
  if (!t || UPKEEP_STATES.indexOf(v) < 0) return;
  t.upkeep = v;
  afterChange();
}

/* ============================================================
   Daily page — one box per category
   ============================================================ */
const DAY_ABBR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function recurLabel(t) {
  if (t.cadence === 'weekly') return '↻ weekly';
  if (!t.days || !t.days.length) return '↻ daily';
  return '↻ ' + [1, 2, 3, 4, 5, 6, 0].filter((d) => t.days.includes(d)).map((d) => DAY_ABBR[d]).join(' ');
}

function render() {
  queuePanel();
  renderBars();
  renderDashboard();
  pushWidget();
}

// Tasks a category box should show: everything still relevant, plus today's
// completions so ticking one off doesn't make it vanish mid-glance.
function catBoxTasks(cat) {
  const tk = todayKey();
  // Sub-tasks belong to their project's card, not to the category list — the
  // project is pinned at the top of the box and stands in for them.
  return topLevelTasks(tasksOf(cat.id)).filter((t) => {
    if (cat.type === 'routine') return true;             // standing list, always shown
    if (t.recurring) return activeOn(t, tk) || dueDateOf(t) > tk;
    // A ticked task stays put until rollover clears it — including one that was
    // overdue when completed, which would otherwise vanish the instant you tick it.
    if (t.done) return !t.deliverBy || t.deliverBy <= tk;
    return true;
  });
}

// The single ordering used by BOTH the category box and the widget, so the two
// can never drift: due today first (in the category's own order), then upcoming
// by deliver-by date.
function catOrderedTasks(cat, dateKey = todayKey()) {
  const pool = catBoxTasks(cat);
  // Undated tasks are neither due nor upcoming — they trail the list in the
  // category's own manual order, so a someday pile can't jump the queue.
  const dated = pool.filter(hasDate);
  const undated = sortInCat(pool.filter((t) => !hasDate(t)), cat, dateKey);
  // Overdue is split out from due-today now that unfinished work carries forward
  // instead of being swept — otherwise a week of misses would quietly pile up
  // inside a box labelled "Due today".
  const overdue = sortInCat(dated.filter((t) => dueDateOf(t) < dateKey), cat, dateKey);
  const dueToday = sortInCat(dated.filter((t) => dueDateOf(t) === dateKey), cat, dateKey);
  const later = dated.filter((t) => dueDateOf(t) > dateKey)
    .sort((a, b) => compareDue(a, b) || orderOf(a, dateKey) - orderOf(b, dateKey));
  return { overdue, dueToday, later, undated, all: overdue.concat(dueToday, later, undated) };
}

function taskRow(t, container, dateKey, cat) {
  const row = el('div', 'task-row' + (t.done ? ' done' : '') + (cat.type === 'routine' ? ' routine' : ''));
  row.draggable = true;
  row.dataset.id = t.id;
  row.ondragstart = (e) => { e.dataTransfer.effectAllowed = 'move'; row.classList.add('dragging'); };
  row.ondragend = () => { row.classList.remove('dragging'); commitOrder(container, cat, dateKey); };

  const handle = el('span', 'drag-handle');
  handle.textContent = '⠿'; handle.title = 'Drag to reorder';
  row.appendChild(handle);

  const box = el('div', `checkbox ${cat.color}` + (t.done ? ' checked' : ''));
  box.onclick = () => toggleTask(t.id);
  row.appendChild(box);

  const main = el('div', 'task-main');
  const name = el('div', 'task-name');
  name.textContent = t.title;
  main.appendChild(name);
  row.appendChild(main);

  if (t.recurring) {
    const r = el('span', 'recur-badge');
    r.textContent = recurLabel(t); r.title = 'Recurring';
    row.appendChild(r);

    // Two ways through a backlog: tick the box to clear the oldest one at a
    // time, or press this to wipe the lot.
    const missed = missedCount(t);
    if (missed) {
      const b = el('button', 'missed-badge');
      b.textContent = `${missed} missed`;
      b.title = `${missed} occurrence${missed === 1 ? '' : 's'} went by uncleared.
`
        + 'Tick the box to clear the oldest one; click here to clear them all.';
      b.onclick = (e) => { e.stopPropagation(); clearRecurringBacklog(t.id); };
      row.appendChild(b);
    }
  }
  // deliver-by sits next to the weight; today/overdue are called out. Routine
  // never carries a date, so it gets no badge at all rather than an empty one.
  const due = dueDateOf(t);
  const tk = todayKey();
  if (cat.type !== 'routine') {
    const dueBadge = el('span', 'due-badge'
      + (!due ? ' undated' : due < tk ? ' overdue' : due === tk ? ' today' : ''));
    dueBadge.textContent = dueLabel(due);         // format + days remaining, per Settings
    dueBadge.title = due ? `Deliver by ${prettyDate(due)} · ${relativeDue(due)}`
      : 'No deliver-by date — not counted by any progress bar';
    row.appendChild(dueBadge);
  }

  // steps are a checklist, not weight — show how far through, nothing more
  const sp = stepProgress(t);
  if (sp.total) {
    const chip = el('span', 'step-count' + (sp.done === sp.total ? ' complete' : ''));
    chip.textContent = `☑ ${sp.done}/${sp.total}`;
    chip.title = `${sp.done} of ${sp.total} steps done`;
    row.appendChild(chip);
  }

  // Routine is weightless by design — no score, no badge.
  if (catHasWeight(cat.id)) {
    const badge = el('span', 'weight-badge w' + t.weight);
    badge.textContent = '×' + t.weight;
    if (t.note) badge.title = t.note;
    row.appendChild(badge);
  }

  const edit = el('button', 'row-edit');
  edit.textContent = '✎'; edit.title = 'Edit';
  edit.onclick = (e) => { e.stopPropagation(); openEditModal(t.id); };
  row.appendChild(edit);

  const del = el('button', 'row-del');
  del.textContent = '✕'; del.title = 'Delete';
  del.onclick = (e) => { e.stopPropagation(); deleteTask(t.id); };
  row.appendChild(del);
  return row;
}

// Day-scoped categories store order per date; persistent ones permute their own slots.
function commitOrder(container, cat, dateKey) {
  const ordered = [...container.querySelectorAll('.task-row')]
    .map((r) => findTask(r.dataset.id)).filter(Boolean);
  if (cat.type === 'custom') setGlobalOrder(ordered);
  else setDayOrder(ordered, dateKey);
  if (cat.sort === 'weight') cat.sort = 'manual';   // dragging implies manual order
  afterChange();
}

/* ============================================================
   Progress bars
   ============================================================ */
function renderBars() {
  const range = weekRangeOf();
  // The bar is the week, and it carries the overdue backlog with it — a week
  // that reads 100% while last week's misses are still open would be a lie.
  const w = progressForRange(range.from, range.to, true);
  $('#weeklyTopFill').style.width = w.pct + '%';
  $('#weeklyTopPct').textContent = Math.round(w.pct) + '%';
}

/* ============================================================
   Widget
   ============================================================ */
function widgetTask(t, cat, dateKey) {
  return {
    id: t.id, kind: cat.id, title: t.title, done: t.done,
    color: cat.color, cat: cat.name,              // so a merged list still shows origin
    weight: catHasWeight(cat.id) ? t.weight : null,
    due: relativeDueShort(dueDateOf(t)),          // widget is tiny — compact form ('' when undated)
    overdue: hasDate(t) && dueDateOf(t) < dateKey
  };
}

function widgetSection(cat, dateKey) {
  // same ordering the app shows, so the widget never disagrees with the list
  const tasks = catOrderedTasks(cat, dateKey).all.slice(0, Math.max(1, cat.limit || 2));
  const sec = {
    key: cat.id, label: cat.name, color: cat.color,
    tasks: tasks.map((t) => widgetTask(t, cat, dateKey))
  };
  if (cat.type === 'weekly') sec.pct = Math.round(weeklyProgress().pct);
  if (cat.type === 'daily') sec.pct = Math.round(dailyProgress().pct);
  return sec;
}

// One merged shortlist instead of a stack of boxes. Ranked the way the app
// thinks: unfinished first, then overdue, then due today, then heaviest — weight
// is the whole premise, so a 5 outranks three 1s. Routine carries no weight and
// sinks accordingly, which is the point of it being weightless.
function widgetTopSection(cats, dateKey) {
  const n = Math.max(WIDGET_TOP_MIN,
    Math.min(WIDGET_TOP_MAX, Math.round(Number(state.settings.widgetTop)) || 5));
  const pool = [];
  cats.forEach((c) => catOrderedTasks(c, dateKey).all.forEach((t) => pool.push({ t, c })));

  // undated work ranks last — it's a someday pile, not something due
  const bucket = ({ t }) => {
    const d = dueDateOf(t);
    if (!d) return 3;
    return d < dateKey ? 0 : d === dateKey ? 1 : 2;
  };
  const weightOf = ({ t, c }) => (catHasWeight(c.id) ? t.weight : 0);

  pool.sort((a, b) =>
    (a.t.done ? 1 : 0) - (b.t.done ? 1 : 0)
    || bucket(a) - bucket(b)
    || weightOf(b) - weightOf(a)
    || compareDue(a.t, b.t)
    || a.t.title.localeCompare(b.t.title));

  const shown = pool.slice(0, n);
  return {
    key: '__top', label: 'Top tasks', color: 'purple', dot: false,
    showTaskCats: true,     // no section header here, so each row names its own category
    // a percentage would be lying here — these span categories, so show the cut instead
    note: pool.length > shown.length ? `${shown.length} of ${pool.length}` : `${pool.length}`,
    tasks: shown.map(({ t, c }) => widgetTask(t, c, dateKey))
  };
}

function pushWidget() {
  if (!window.goalAPI || !window.goalAPI.pushWidget) return;
  const dateKey = todayKey();
  const mode = (state.settings && state.settings.widgetMode) || 'categories';
  const chosen = state.categories.filter((c) => c.widget);

  let sections;
  if (mode === 'single') {
    // the chosen category may since have been deleted — fall back rather than blank out
    const cat = getCat(state.settings.widgetCategory) || chosen[0] || state.categories[0];
    sections = cat ? [widgetSection(cat, dateKey)] : [];
  } else if (mode === 'top') {
    sections = [widgetTopSection(chosen, dateKey)];
  } else {
    sections = chosen.map((c) => widgetSection(c, dateKey));
  }
  window.goalAPI.pushWidget('all', { theme: state.theme, sections });
  pushObjective();
}

// The Current objective widget: one project, its next few outstanding sub-tasks,
// or what is urgent in all of them.
// Finished ones are dropped rather than shown struck through — the point is what
// to do next, not what's been done.
function followObjective(id) {
  state.settings.objectiveUrgent = id === OBJECTIVE_URGENT;
  if (id !== OBJECTIVE_URGENT) state.settings.objectiveProject = id;
}

// Every project at once: the urgent part of "Needs you now", in the same order.
function urgentPayload(projects) {
  const today = todayKey();
  const urgent = needsNow(today).filter((t) => isUrgent(t, today));
  const shown = urgent.slice(0, OBJECTIVE_URGENT_MAX);
  return {
    theme: state.theme, urgent: true, projects,
    project: OBJECTIVE_URGENT_NAME, projectId: OBJECTIVE_URGENT,
    count: urgent.length, remaining: urgent.length - shown.length,
    tasks: shown.map((t) => {
      const status = statusOf(t, today);
      return { id: t.id, kind: t.categoryId, title: t.title, done: t.done,
        project: getProject(t.parentId).name, status: status.label, late: status.key === 'black' };
    })
  };
}

function objectivePayload() {
  // the chosen project may since have been deleted, or never have been chosen at all
  // if Settings was never opened — fall back rather than blank out, as widget mode
  // 'single' does for its category
  const p = getProject(state.settings.objectiveProject) || (state.projects || [])[0];
  // the whole list travels with every push so the widget can offer a switcher
  // without a round trip; each carries its own colour for the picker's dots
  const catColor = (x) => ((getCat(x.categoryId) || {}).color || 'gray');
  const projects = sortedProjects().map((x) => ({ id: x.id, name: x.name, color: catColor(x) }));
  if (projects.length) projects.unshift({ id: OBJECTIVE_URGENT, name: OBJECTIVE_URGENT_NAME, color: 'red' });
  if (p && state.settings.objectiveUrgent) return urgentPayload(projects);
  if (!p) return { theme: state.theme, project: null, projects, tasks: [], remaining: 0 };
  const n = Math.max(OBJECTIVE_MIN,
    Math.min(OBJECTIVE_MAX, Math.round(Number(state.settings.objectiveCount)) || 4));
  const dateKey = todayKey();
  const open = subtasksOf(p.id).filter((t) => !t.done)
    .sort((a, b) => compareDue(a, b) || b.weight - a.weight);
  const shown = open.slice(0, n);
  return {
    theme: state.theme,
    project: p.name,
    projectId: p.id,
    color: catColor(p),          // the project's category colour, for the widget's tint
    projects,
    pct: Math.round(projectProgress(p).pct),
    remaining: Math.max(0, open.length - shown.length),
    tasks: shown.map((t) => ({
      id: t.id, kind: t.categoryId, title: t.title, done: t.done,
      due: relativeDueShort(dueDateOf(t)),
      overdue: hasDate(t) && dueDateOf(t) < dateKey,
      // every step, always — the widget is there to say what the next move is,
      // and a task's steps are that. They stay read-only: a step carries no
      // weight, so ticking one here would move no bar and mislead.
      steps: stepsOf(t).map((s) => ({ id: s.id, title: stepText(s), done: s.done }))
    }))
  };
}
function pushObjective() {
  if (!window.goalAPI || !window.goalAPI.pushWidget) return;
  window.goalAPI.pushWidget('objective', objectivePayload());
}

/* ============================================================
   Task modal
   ============================================================ */
let modalEditId = null, modalWeight = 1, modalDays = new Set(), modalCatId = 'daily';
let modalParentId = null;   // non-null while the modal is editing a sub-task
let modalSteps = [];        // working copy; only committed on save

function renderModalSteps() {
  const host = $('#stepList');
  host.innerHTML = '';
  if (!modalSteps.length) {
    const hint = el('div', 'step-empty');
    hint.textContent = 'No steps yet.';
    host.appendChild(hint);
  }
  modalSteps.forEach((s, i) => {
    const row = el('div', 'step-row');

    const box = el('button', 'step-box' + (s.done ? ' done' : ''));
    box.type = 'button';
    box.title = s.done ? 'Mark not done' : 'Mark done';
    box.onclick = () => { s.done = !s.done; renderModalSteps(); };
    row.appendChild(box);

    const name = el('input', 'step-title');
    name.type = 'text'; name.value = s.title; name.maxLength = 120;
    name.setAttribute('aria-label', 'Step ' + (i + 1));
    name.onchange = () => {
      const v = name.value.trim();
      if (v) s.title = v; else name.value = s.title;
    };
    row.appendChild(name);

    const up = el('button', 'step-move');
    up.type = 'button'; up.textContent = '↑'; up.title = 'Move up'; up.disabled = i === 0;
    up.onclick = () => {
      [modalSteps[i - 1], modalSteps[i]] = [modalSteps[i], modalSteps[i - 1]];
      renderModalSteps();
    };
    row.appendChild(up);

    const del = el('button', 'step-del');
    del.type = 'button'; del.textContent = '✕'; del.title = 'Remove step';
    del.onclick = () => { modalSteps.splice(i, 1); renderModalSteps(); };
    row.appendChild(del);

    host.appendChild(row);
  });
  $('#stepAddBtn').disabled = modalSteps.length >= STEP_MAX;
  $('#stepInput').disabled = modalSteps.length >= STEP_MAX;
}

function addModalStep() {
  const v = $('#stepInput').value.trim();
  if (!v || modalSteps.length >= STEP_MAX) return;
  modalSteps.push({ id: uid(), title: v.slice(0, 120), done: false });
  $('#stepInput').value = '';
  renderModalSteps();
  $('#stepInput').focus();
}

// Every category is a valid destination now, Routine included — moving into it
// drops the task's date and weight, moving out lets it earn them back.
function fillCategorySelect(sel, selectedId) {
  sel.innerHTML = '';
  state.categories.forEach((c) => {
    const o = document.createElement('option');
    o.value = c.id; o.textContent = c.name;
    sel.appendChild(o);
  });
  sel.value = selectedId;
  sel.disabled = false;
  sel.title = 'Move this task to another category';
}

function syncModalFields() {
  const recurring = $('#recurringChk').checked;
  const cat = getCat(modalCatId) || getCat(defaultCatId());
  const isWeeklyCat = cat.type === 'weekly';
  // routine chores carry no weight, so hide the picker and its note
  const weighted = catHasWeight(cat.id);
  $('#weightPick').classList.toggle('hidden', !weighted);
  $('#weightLabel').classList.toggle('hidden', !weighted);
  $('#noteLabel').classList.toggle('hidden', !weighted);
  $('#taskNote').classList.toggle('hidden', !weighted);
  // custom categories choose their cadence; weekly/daily categories are implied
  $('#cadenceWrap').classList.toggle('hidden', !(recurring && cat.type === 'custom'));
  const cadence = recurring
    ? (cat.type === 'custom' ? $('#taskCadence').value : (isWeeklyCat ? 'weekly' : 'daily'))
    : null;
  $('#dayPickWrap').classList.toggle('hidden', !(recurring && cadence === 'daily'));
  // Routine never carries a date, so the field is meaningless there.
  $('#dateRow').classList.toggle('hidden',
    cat.type === 'routine' || (cat.type === 'custom' && recurring));
  $('#dateLabel').textContent = isWeeklyCat ? 'Deliver by (any date in the target week)' : 'Deliver by';
  $('#clearDateBtn').classList.toggle('hidden', !$('#taskDate').value);
  // start and length belong to project parts only
  const part = !!getProject(modalParentId);
  $('#partRow').classList.toggle('hidden', !part);
  if (part) $('#dateLabel').textContent = 'End date';
  $('#taskClearStart').classList.toggle('hidden', !$('#taskStart').value);
  $('#taskDateError').textContent = '';
  renderModalSteps();
}

function openEditModal(id) {
  const t = findTask(id);
  if (!t) return;
  modalEditId = id;
  modalWeight = t.weight;
  modalDays = new Set(t.days || []);
  modalParentId = t.parentId || null;
  // a copy, so cancelling the dialog leaves the task's own steps untouched
  modalSteps = stepsOf(t).map((s) => ({ ...s }));
  modalCatId = t.categoryId;
  const done = $('#modalDone');
  done.textContent = t.done ? '↺ Reopen' : '✓ Mark done';
  done.title = (t.done ? 'Reopen this task' : 'Mark this task done') + ' — unsaved changes in this dialog are discarded';
  $('#taskTitle').value = t.title;
  $('#taskNote').value = t.note || '';
  $('#taskDate').value = t.deliverBy || '';
  $('#taskStart').value = t.startBy || '';
  $('#taskLength').value = String(t.estDays || 7);
  $('#recurringChk').checked = !!t.recurring;
  $('#taskCadence').value = t.cadence || 'daily';
  $('#modalDateNote').classList.add('hidden');
  fillCategorySelect($('#taskCategory'), modalCatId);
  document.querySelectorAll('#weightPick .w-btn')
    .forEach((b) => b.classList.toggle('active', Number(b.dataset.w) === t.weight));
  document.querySelectorAll('#dayPick button')
    .forEach((b) => b.classList.toggle('active', modalDays.has(Number(b.dataset.day))));
  syncModalFields();
  $('#modal').classList.remove('hidden');
  setTimeout(() => $('#taskTitle').focus(), 30);
}
function closeModal() { $('#modal').classList.add('hidden'); }

function saveModal() {
  const cat = getCat(modalCatId) || getCat(defaultCatId());
  const recurring = $('#recurringChk').checked;
  const cadence = recurring
    ? (cat.type === 'custom' ? $('#taskCadence').value : (cat.type === 'weekly' ? 'weekly' : 'daily'))
    : null;
  const payload = {
    title: $('#taskTitle').value,
    weight: modalWeight,
    note: $('#taskNote').value.trim(),
    categoryId: modalCatId,
    recurring,
    cadence,
    days: cadence === 'daily' ? [...modalDays].sort() : [],
    deliverBy: $('#taskDate').value || null,     // blank means genuinely undated
    parentId: modalParentId,
    steps: modalSteps
  };
  const project = getProject(modalParentId);
  if (project) {
    payload.startBy = $('#taskStart').value || null;
    payload.estDays = Number($('#taskLength').value);
    const problem = partDatesProblem(project, payload.startBy, payload.deliverBy);
    if (problem) { $('#taskDateError').textContent = problem; return; }
  }
  if (modalEditId) updateTask(modalEditId, payload);
  closeModal();
}

/* ---------- project modal ---------- */
let projectEditId = null;

function openProjectModal(id) {
  projectEditId = id || null;
  pendingSlot = null;      // a dialog that was escaped leaves no blank waiting
  const p = id ? getProject(id) : null;
  $('#projectModalTitle').textContent = p ? 'Edit project' : 'New project';
  $('#projectSave').textContent = p ? 'Save changes' : 'Add project';
  $('#projectDelete').classList.toggle('hidden', !p);
  $('#projectArchive').classList.toggle('hidden', !p);
  $('#projectName').value = p ? p.name : '';
  $('#projectNote').value = p ? (p.note || '') : '';
  $('#projectDate').value = p ? (p.deliverBy || '') : '';
  $('#projectStart').value = p ? (p.startBy || '') : '';
  fillCategorySelect($('#projectCategory'), p ? p.categoryId : defaultCatId());
  syncProjectModal();
  $('#projectModal').classList.remove('hidden');
  setTimeout(() => $('#projectName').focus(), 30);
}
function closeProjectModal() { $('#projectModal').classList.add('hidden'); pendingSlot = null; }
function syncProjectModal() {
  $('#projectClearDate').classList.toggle('hidden', !$('#projectDate').value);
  $('#projectClearStart').classList.toggle('hidden', !$('#projectStart').value);
  $('#projectDateError').textContent = '';
}
function saveProjectModal() {
  const payload = {
    name: $('#projectName').value,
    categoryId: $('#projectCategory').value,
    note: $('#projectNote').value.trim(),
    deliverBy: $('#projectDate').value || null,
    startBy: $('#projectStart').value || null
  };
  if (!payload.name.trim()) { toast('Give the project a name first'); return; }
  const problem = projectEditId ? projectDatesProblem(projectEditId, payload.startBy, payload.deliverBy)
    : partDatesProblem(null, payload.startBy, payload.deliverBy);
  if (problem) { $('#projectDateError').textContent = problem; return; }
  if (projectEditId) updateProject(projectEditId, payload);
  const slot = pendingSlot;
  const made = projectEditId ? null : addProject(payload);
  closeProjectModal();
  if (!made) return;
  if (slot) fillSlot(slot, 'project:' + made.id);
  goProject(made.id);                       // so parts can be added straight away
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ============================================================
   Toast
   ============================================================ */
let toastTimer;
function toast(msg, actionLabel, actionFn) {
  const t = $('#toast');
  t.textContent = msg;
  if (actionLabel && actionFn) {
    const b = el('button', 'toast-action');
    b.textContent = actionLabel;
    b.onclick = () => { t.classList.add('hidden'); actionFn(); };
    t.appendChild(b);
  }
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), actionLabel ? 6000 : 2600);
}

/* ============================================================
   Theme / platform / nav
   ============================================================ */
function applyTheme() {
  const t = themeId(state.theme);
  // Themes are mutually exclusive classes rather than one boolean, so a third
  // one could be added without touching every existing `body.dark` rule.
  document.body.classList.toggle('dark', DARK_FAMILY.includes(t));
  document.body.classList.toggle('pond', t === 'pond');
  document.body.classList.toggle('space', t === 'space');
  document.body.dataset.theme = t;
  // A hand-made theme's stylesheet is switched off while another theme is on. With
  // all of them on, every redraw is matched against every theme's rules: twice as slow.
  document.querySelectorAll('link[data-only]').forEach((l) => { if (l.sheet) l.sheet.disabled = l.dataset.only !== t; });
  if (typeof ThemeKit !== 'undefined') ThemeKit.apply(t);
  queueCounts();                             // each theme's plates are another size
  const btn = $('#themeToggle');
  if (btn) {
    btn.textContent = `${THEME_ICONS[t]} Theme: ${themeLabel(t)}`;
    btn.title = 'Choose a theme';
  }
  document.querySelectorAll('#themeGallery .theme-card').forEach((c) => {
    const on = c.dataset.theme === t;
    c.classList.toggle('active', on);
    c.setAttribute('aria-checked', on);
  });
  const sel = $('#setTheme');
  if (sel) sel.value = t;
}
/* The version is read from package.json — through Electron on the desktop, and
   from the stamp build-web.js writes into the PWA — so there is no third copy to
   forget to bump at release. */
function showAppVersion() {
  const el = $('#appVersion');
  if (!el) return;
  const paint = (v) => { if (!v) return; el.textContent = 'v' + v; el.title = 'JAID ' + v; };
  if (window.goalAPI && window.goalAPI.getVersion) {
    window.goalAPI.getVersion().then(paint).catch(() => paint(window.__APP_VERSION));
  } else {
    paint(window.__APP_VERSION);
  }
}

function applyPlatformUI() {
  if (!window.goalAPI) {
    // whole cards where every control is desktop-only, individual controls where
    // the card also holds things the phone can use
    ['#startupToggle', '#fullscreenToggle',
      '#widgetToggle', '#objectiveToggle',
      '#objectiveCard', '#widgetCard']
      .forEach((s) => { const e = $(s); if (e) e.classList.add('hidden'); });
  }
}
// Borderless fullscreen (desktop). Esc leaves it only when nothing else has a
// use for Esc, so this listens first, before anything has closed itself.
function wireFullscreen() {
  if (!window.goalAPI || !window.goalAPI.toggleFullscreen) return;
  let full = false;
  const b = $('#fullscreenToggle');
  const show = (on) => { full = !!on; b.textContent = full ? '⛶ Exit fullscreen' : '⛶ Fullscreen'; };
  b.onclick = () => window.goalAPI.toggleFullscreen();
  window.goalAPI.onFullscreenChanged(show);
  window.goalAPI.isFullscreen().then(show);
  const taken = () => dashEditing || currentPage === 'project'
    || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)
    || document.querySelector('.modal-overlay:not(.hidden), .tile-menu, .od-pop:not(.hidden), #themeGallery:not(.hidden)');
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F11') { e.preventDefault(); if (!e.repeat) window.goalAPI.toggleFullscreen(); }
    else if (e.key === 'Escape' && full && !e.defaultPrevented && !taken()) window.goalAPI.toggleFullscreen();
  }, true);
}
function updateWidgetToggle() {
  const b = $('#widgetToggle');
  if (b) b.textContent = '📌 All goals: ' + (state.widgetOpen ? 'on' : 'off');
  const o = $('#objectiveToggle');
  if (o) o.textContent = '◎ Current objective: ' + (state.objectiveOpen ? 'on' : 'off');
}
function setStartupLabel(on) {
  $('#startupToggle').textContent = '⏻ Launch at startup: ' + (on ? 'on' : 'off');
}

let currentPage = 'dashboard';
const PAGES = ['dashboard', 'log', 'archives', 'settings', 'project', 'workflow'];
function showPage(page) {
  currentPage = page;
  if (page !== 'dashboard') nwStopWatch();
  closeTileMenus();
  // the panel follows only to its own project's screen
  if (panelPart && !(page === 'project' && (findTask(panelPart) || {}).parentId === currentProjectId)) closePart({ refocus: false });
  PAGES.forEach((p) => $('#page-' + p).classList.toggle('hidden', p !== page));
  entering = true;
  if (page !== 'dashboard' && dashEditing) setDashEditing(false);
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.page === page));
  if (page === 'archives') renderArchive();
  if (page === 'dashboard') renderDashboard();
  if (page === 'settings') { renderSettings(); renderCatManager(); }
  if (page === 'log') renderLog();
  if (page === 'project') renderProject();
  if (page === 'workflow') renderWorkflow();
  entering = false;
  requestAnimationFrame(() => pageEnter(page));
}

/* ============================================================
   Boot
   ============================================================ */
// the choices a removed theme kept on this device
localStorage.removeItem('bmGround');
localStorage.removeItem('bmInks');
localStorage.removeItem('dkGround');
rolloverIfNeeded();
applyTheme();
wire();
wireLog();
wireMetricModal();
wireChartModal();
wireInbox();
wireSidebar();
wireProject();
wireWorkflow();
applyPlatformUI();
wireFullscreen();
showAppVersion();
render();
if (typeof Hardware !== 'undefined') Hardware.start();
setupSync();

// the card colours depend on today, so a new day redraws whatever is showing
setInterval(() => {
  if (!rolloverIfNeeded()) return;
  quiet();
  render();
  if (currentPage === 'project') queueProject();
}, 60 * 1000);

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
