/* ============================================================
   Goal Setter — secondary pages, modals, exports, sync, wiring
   ============================================================ */

/* ============================================================
   Taskmaster — everything ahead, by deliver-by date
   ============================================================ */
// Weekly archive entries used to be keyed by ISO week ("2026-W32") and are now
// keyed by the week's start date. Older entries stay readable as-is.
function weekArchiveLabel(week) {
  return /^\d{4}-\d{2}-\d{2}$/.test(week || '') ? weekRangeLabel(week) : String(week || '');
}

function renderGroupedView(body) {
  const tk = todayKey();

  // sub-tasks stay inside their project rather than flooding this view
  const rows = topLevelTasks()
    .filter((t) => !(t.done && !t.recurring))
    .map((t) => ({ t, due: dueDateOf(t) }))
    .filter(({ t, due }) => !(t.recurring && t.done && due === tk));

  if (!rows.length) {
    body.innerHTML = '<div class="empty-hint">Nothing scheduled. Add tasks from the Create page.</div>';
    return;
  }

  // Overdue is its own section now that unfinished work carries forward — it
  // used to be folded into "Due today", which understated how far behind you were.
  const overdue = rows.filter((r) => r.due && r.due < tk)
    .sort((a, b) => a.due.localeCompare(b.due) || b.t.weight - a.t.weight);
  const dueToday = rows.filter((r) => r.due && r.due === tk).sort((a, b) => b.t.weight - a.t.weight);
  const later = rows.filter((r) => r.due && r.due > tk)
    .sort((a, b) => a.due.localeCompare(b.due) || b.t.weight - a.t.weight);
  // This view groups by deliver-by date, so undated work gets its own section
  // at the bottom rather than being silently dropped.
  const undated = rows.filter((r) => !r.due).sort((a, b) => b.t.weight - a.t.weight);

  if (overdue.length) {
    body.appendChild(tmSection('Overdue', overdue, true));
  }
  if (dueToday.length) {
    body.appendChild(tmSection('Due today', dueToday, true));
  }
  // group the rest by their deliver-by date
  const groups = new Map();
  later.forEach((r) => {
    if (!groups.has(r.due)) groups.set(r.due, []);
    groups.get(r.due).push(r);
  });
  [...groups.keys()].sort().forEach((date) => {
    const days = Math.round((new Date(date) - new Date(tk)) / 864e5);
    const label = `${prettyDate(date)} · in ${days} day${days === 1 ? '' : 's'}`;
    body.appendChild(tmSection(label, groups.get(date), false));
  });
  if (undated.length) body.appendChild(tmSection(NO_DATE_LABEL, undated, false));
}

function tmSection(label, rows, urgent) {
  const wrap = el('div', 'tm-section' + (urgent ? ' urgent' : ''));
  const head = el('div', 'tm-head');
  head.innerHTML = `<span>${escapeHtml(label)}</span><span class="tm-count">${rows.length}</span>`;
  wrap.appendChild(head);
  rows.forEach(({ t, due }) => {
    const cat = getCat(t.categoryId) || { name: '?', color: 'gray' };
    const row = el('div', 'tm-row' + (t.done ? ' done' : ''));

    const box = el('div', `checkbox ${cat.color}` + (t.done ? ' checked' : ''));
    box.onclick = () => toggleTask(t.id);
    row.appendChild(box);

    const main = el('div', 'task-main');
    const name = el('div', 'task-name');
    name.textContent = t.title;
    main.appendChild(name);
    const meta = el('div', 'tm-meta');
    const missed = t.recurring ? missedCount(t) : 0;
    meta.innerHTML = `<span class="tm-cat ${cat.color}">${escapeHtml(cat.name)}</span>`
      + (t.recurring ? `<span class="recur-badge">${escapeHtml(recurLabel(t))}</span>` : '')
      + `<span class="tm-due${!due ? ' undated' : due < todayKey() ? ' overdue' : due === todayKey() ? ' today' : ''}">${escapeHtml(dueLabel(due))}</span>`;
    main.appendChild(meta);
    if (missed) {
      const mb = el('button', 'missed-badge');
      mb.textContent = `${missed} missed`;
      mb.title = 'Tick the box to clear the oldest; click here to clear them all.';
      mb.onclick = (e) => { e.stopPropagation(); clearRecurringBacklog(t.id); };
      meta.appendChild(mb);
    }
    row.appendChild(main);

    if (catHasWeight(t.categoryId)) {
      const badge = el('span', 'weight-badge w' + t.weight);
      badge.textContent = '×' + t.weight;
      row.appendChild(badge);
    }

    const edit = el('button', 'row-edit');
    edit.textContent = '✎'; edit.title = 'Edit';
    edit.onclick = () => openEditModal(t.id);
    row.appendChild(edit);
    wrap.appendChild(row);
  });
  return wrap;
}

/* ============================================================
   Dashboard — the home page
   ------------------------------------------------------------
   Read-only overview. Every panel is filled by an existing model helper (see
   dashboardNow / upcomingDays in model.js for the two new compositions); nothing
   here keeps state of its own. Ticking a row and the pencil reuse the same
   toggleTask / openEditModal as every other page.
   ============================================================ */
function dashRow(t, due, project) {
  const cat = getCat(t.categoryId) || { name: '?', color: 'gray' };
  const row = el('div', 'tm-row' + (t.done ? ' done' : ''));
  const box = el('div', `checkbox ${cat.color}` + (t.done ? ' checked' : ''));
  box.onclick = () => toggleTask(t.id);
  row.appendChild(box);

  const main = el('div', 'task-main');
  const name = el('div', 'task-name');
  name.textContent = t.title;
  main.appendChild(name);
  const meta = el('div', 'tm-meta');
  const tk = todayKey();
  // A sub-task is labelled with its project; everything else with its category.
  meta.innerHTML = (project
      ? `<span class="tm-cat ${cat.color} dash-proj">↳ ${escapeHtml(project.name)}</span>`
      : `<span class="tm-cat ${cat.color}">${escapeHtml(cat.name)}</span>`)
    + (t.recurring ? `<span class="recur-badge">${escapeHtml(recurLabel(t))}</span>` : '')
    + `<span class="tm-due${due < tk ? ' overdue' : ' today'}">${escapeHtml(dueLabel(due))}</span>`;
  main.appendChild(meta);
  row.appendChild(main);

  const badge = el('span', 'weight-badge w' + t.weight);
  badge.textContent = '×' + t.weight;
  row.appendChild(badge);
  const edit = el('button', 'row-edit');
  edit.textContent = '✎'; edit.title = 'Edit';
  edit.onclick = () => openEditModal(t.id);
  row.appendChild(edit);
  return row;
}

// Moving, resizing and chart options only exist while this is on. It is a mode
// of this window, so it is neither saved nor synced.
let dashEditing = false;

function setDashEditing(on) {
  dashEditing = !!on;
  document.body.classList.toggle('is-editing', dashEditing);
  const b = $('#editToggle');
  b.textContent = dashEditing ? '✓ Done' : '✎ Edit';
  b.classList.toggle('on', dashEditing);
  closeTileMenus();
  // Removed here as well as on render: leaving the page skips the render.
  if (!dashEditing) document.querySelectorAll('.tile-bar, .ch-add').forEach((n) => n.remove());
  renderDashboard();
}

function renderDashboard() {
  if (currentPage === 'workflow') { renderWorkflow(); return; }
  const host = $('#page-dashboard');
  if (!host || host.classList.contains('hidden')) return;
  animated($('#dashGrid'), '.part[data-part]', drawDashboard);
}
function drawDashboard() {

  renderDayAction();
  applyRail();
  applyPartText();
  renderOverdue();
  renderRatings();
  renderHabits();
  renderProjectBoxes();
  renderMonthTile();
  renderDashCharts();
  renderSlots();
  renderNeeds();
  renderCaution();
  $('#dashGrid').querySelectorAll('[data-mod]').forEach((n) => tileChrome(n, n.dataset.mod));
  applyDashLayout();
  nwRefocus();
  wirePointerDrag();
  wirePartKeys();
  wireTileMenus();
  wireContextMenus();
  wireRows();
  sizeRows();
  cycleCards();
  queueCounts();
}

/* ============================================================
   Create page — category manager
   ============================================================ */
function renderCatManager() {
  const host = $('#catManager');
  if (!host) return;
  host.innerHTML = '';
  state.categories.forEach((cat, idx) => {
    const row = el('div', 'cat-row tint-' + cat.color);

    // --- reorder (order here drives the order of the boxes on Taskmaster) ---
    const moves = el('div', 'cat-moves');
    const mv = (label, delta, disabled) => {
      const b = el('button', 'cat-move');
      b.textContent = label; b.disabled = disabled;
      b.title = delta < 0 ? 'Move up' : 'Move down';
      b.onclick = () => {
        const arr = state.categories;
        const to = idx + delta;
        if (to < 0 || to >= arr.length) return;
        [arr[idx], arr[to]] = [arr[to], arr[idx]];
        save(); render(); renderCatManager();
      };
      moves.appendChild(b);
    };
    mv('↑', -1, idx === 0);
    mv('↓', 1, idx === state.categories.length - 1);
    row.appendChild(moves);

    // --- colour swatches ---
    const swatches = el('div', 'cat-swatches');
    CAT_COLORS.forEach(([id, label]) => {
      const s = el('button', 'swatch ' + id + (cat.color === id ? ' active' : ''));
      s.title = label;
      s.onclick = () => {
        row.classList.remove('tint-' + cat.color);
        cat.color = id;
        row.classList.add('tint-' + id);
        [...swatches.children].forEach((x) => x.classList.toggle('active', x === s));
        save(); render(); pushWidget();
      };
      swatches.appendChild(s);
    });
    row.appendChild(swatches);

    const name = el('input', 'rec-title');
    name.setAttribute('aria-label', 'Category name');
    name.value = cat.name;
    name.title = 'Rename';                        // every category is renameable now
    name.onchange = () => {
      const v = name.value.trim();
      if (v) { cat.name = v; save(); render(); renderCatManager(); } else name.value = cat.name;
    };
    row.appendChild(name);

    const type = el('span', 'cat-type');
    type.textContent = cat.type === 'custom' ? 'persistent' : cat.type;
    row.appendChild(type);

    const widget = el('button', 'rec-routine' + (cat.widget ? ' active' : ''));
    widget.textContent = cat.widget ? '✓ Widget' : 'Widget';
    widget.title = 'Show this category on the floating widget';
    widget.onclick = () => {
      cat.widget = !cat.widget;
      widget.classList.toggle('active', cat.widget);
      widget.textContent = cat.widget ? '✓ Widget' : 'Widget';
      save(); pushWidget(); renderSettings();
    };
    row.appendChild(widget);

    const limitWrap = el('label', 'cat-limit');
    limitWrap.innerHTML = '<span>show</span>';
    const limit = el('input');
    limit.type = 'number'; limit.min = '1'; limit.max = '20'; limit.value = cat.limit || 3;
    limit.onchange = () => {
      cat.limit = Math.max(1, Math.min(20, Number(limit.value) || 3));
      limit.value = cat.limit; save(); render();
    };
    limitWrap.appendChild(limit);
    row.appendChild(limitWrap);

    // Every category is deletable now that progress is driven by dates rather
    // than category type — except the last one, which would leave tasks homeless.
    const isLast = state.categories.length <= 1;
    // Never rehome into Routine if we can avoid it: it's a dateless standing list,
    // so dated tasks moved there would quietly lose their deliver-by dates.
    const others = state.categories.filter((c) => c.id !== cat.id);
    const heir = others.find((c) => c.type !== 'routine') || others[0];
    const del = el('button', 'rec-del');
    del.textContent = '✕';
    del.disabled = isLast;
    del.title = isLast
      ? "Can't delete the only category"
      : `Delete category (its tasks move to ${heir.name})`;
    del.onclick = () => {
      if (isLast) return;
      const moving = tasksOf(cat.id);
      const backup = { cat: { ...cat }, ids: moving.map((t) => t.id), at: state.categories.indexOf(cat) };
      moving.forEach((t) => { t.categoryId = heir.id; });
      state.categories = state.categories.filter((c) => c.id !== cat.id);
      save(); render(); renderCatManager(); pushWidget();
      toast(
        `Deleted “${cat.name}”${moving.length ? ` · ${moving.length} task${moving.length === 1 ? '' : 's'} moved to ${heir.name}` : ''}`,
        'Undo',
        () => {
          state.categories.splice(backup.at, 0, backup.cat);
          backup.ids.forEach((id) => { const t = findTask(id); if (t) t.categoryId = backup.cat.id; });
          save(); render(); renderCatManager(); pushWidget();
        }
      );
    };
    row.appendChild(del);
    host.appendChild(row);
  });
}

function addCategory(name) {
  const n = (name || '').trim();
  if (!n) return;
  if (state.categories.some((c) => c.name.toLowerCase() === n.toLowerCase())) {
    toast('A category with that name already exists');
    return;
  }
  const palette = CAT_COLORS.map(([id]) => id).filter((c) => c !== 'gray');
  state.categories.push({
    id: 'c_' + uid(), name: n, builtin: false, type: 'custom',
    color: palette[state.categories.length % palette.length],
    widget: false, expanded: false, sort: 'manual', limit: 3
  });
  save(); render(); renderCatManager();
  toast(`Category “${n}” created`);
}

/* ============================================================
   Settings page
   ============================================================ */
function renderSettings() {
  const th = $('#setTheme');
  th.innerHTML = '';
  THEME_GROUPS.forEach(([group, name]) => {
    const themes = themesIn(group);
    if (!themes.length) return;
    const box = th.appendChild(document.createElement('optgroup'));
    box.label = name;
    themes.forEach(([id, label]) => {
      const o = box.appendChild(document.createElement('option'));
      o.value = id; o.textContent = `${THEME_ICONS[id]}  ${label}`;
    });
  });
  th.value = themeId(state.theme);

  const sel = $('#setDateFormat');
  sel.innerHTML = '';
  DATE_FORMATS.forEach((f) => {
    const o = document.createElement('option');
    o.value = f.id; o.textContent = formatSample(f.id);
    sel.appendChild(o);
  });
  sel.value = state.settings.dateFormat || DEFAULT_DATE_FORMAT;

  const due = $('#setDueDisplay');
  due.innerHTML = '';
  DUE_DISPLAYS.forEach(([id, label]) => {
    const o = document.createElement('option');
    o.value = id; o.textContent = label;
    due.appendChild(o);
  });
  due.value = state.settings.dueDisplay || 'both';

  const ws = $('#setWeekStart');
  ws.innerHTML = '';
  WEEK_STARTS.forEach(([day, label]) => {
    const o = document.createElement('option');
    o.value = String(day); o.textContent = label;
    ws.appendChild(o);
  });
  ws.value = String(weekStartDay());
  updateWeekStartHint();

  updateDatePreview();
  renderWidgetSettings();
}

// Spell the current week out, since "starts on Wednesday" is hard to picture.
function updateWeekStartHint() {
  const r = weekRangeOf();
  $('#weekStartHint').textContent =
    `This week runs ${prettyDate(r.from)} — ${prettyDate(r.to)}.`;
}

function renderWidgetSettings() {
  const mode = state.settings.widgetMode || 'categories';

  const ms = $('#setWidgetMode');
  ms.innerHTML = '';
  WIDGET_MODES.forEach(([id, label]) => {
    const o = document.createElement('option');
    o.value = id; o.textContent = label;
    ms.appendChild(o);
  });
  ms.value = mode;

  // "single" picks one category outright; the others draw from the ticked list
  $('#widgetSingleRow').classList.toggle('hidden', mode !== 'single');
  $('#widgetTopRow').classList.toggle('hidden', mode !== 'top');
  $('#widgetCatWrap').classList.toggle('hidden', mode === 'single');
  $('#widgetCatHint').textContent = mode === 'top'
    ? 'The shortlist is drawn from these categories (also set per category on the Create page).'
    : 'Each ticked category gets its own section on the widget (also set per category on the Create page).';

  const cs = $('#setWidgetCategory');
  cs.innerHTML = '';
  state.categories.forEach((c) => {
    const o = document.createElement('option');
    o.value = c.id; o.textContent = c.name;
    cs.appendChild(o);
  });
  // the saved category can have been deleted since; show what pushWidget will fall back to
  cs.value = getCat(state.settings.widgetCategory) ? state.settings.widgetCategory
    : (state.categories[0] ? state.categories[0].id : '');

  $('#setWidgetTop').value = state.settings.widgetTop || 5;

  // current objective widget
  const op = $('#setObjectiveProject');
  op.innerHTML = '';
  if (!(state.projects || []).length) {
    const o = document.createElement('option');
    o.value = ''; o.textContent = 'No projects yet';
    op.appendChild(o);
    op.disabled = true;
  } else {
    op.disabled = false;
    sortedProjects().forEach((p) => {
      const o = document.createElement('option');
      o.value = p.id; o.textContent = p.name;
      op.appendChild(o);
    });
    // The select must never *show* a project the state doesn't hold. Picking the
    // option that already looks chosen fires no change event, so a display-only
    // fallback would leave objectiveProject null and the widget empty for good.
    // migrate() normalises this at load; a project created since then can't rely on it.
    if (!getProject(state.settings.objectiveProject)) {
      state.settings.objectiveProject = state.projects[0].id;
      save();
      pushObjective();
    }
    op.value = state.settings.objectiveProject;
  }
  $('#setObjectiveCount').value = state.settings.objectiveCount || 4;

  const host = $('#widgetCatList');
  host.innerHTML = '';
  state.categories.forEach((c) => {
    const l = el('label', 'check-row');
    const cb = el('input');
    cb.type = 'checkbox'; cb.checked = !!c.widget;
    cb.onchange = () => { c.widget = cb.checked; save(); pushWidget(); renderCatManager(); };
    const s = el('span');
    s.textContent = c.name;
    l.appendChild(cb); l.appendChild(s);
    host.appendChild(l);
  });
}

// live sample of the chosen format, using today so it reads naturally
function updateDatePreview() {
  const sample = addDays(todayKey(), 3);
  const whole = (text) => text.replace(/ /g, '\u00a0');     // a sample never breaks over two lines
  $('#dateFormatPreview').textContent =
    `A task due in three days reads as “${whole(dueLabel(sample))}” · the sticky widget uses the compact “${whole(`${shortDate(sample)} · ${relativeDueShort(sample)}`)}”`;
}

/* ============================================================
   Archives — daily, weekly, and one tab per custom category
   ============================================================ */
let archiveTab = 'daily';
function archiveTabForCat(cat) {
  if (cat.type === 'weekly') return 'weekly';
  if (cat.type === 'custom') return 'cat:' + cat.id;
  return 'daily';
}
function setArchiveTab(tab) { archiveTab = tab; renderArchive(); }

function renderArchive() {
  const tabs = $('#archiveTabs');
  tabs.innerHTML = '';
  const defs = [
    { id: 'daily', label: 'Daily (7\u00a0days)' },
    { id: 'weekly', label: 'Weekly (4\u00a0weeks)' }
  ].concat(state.categories.filter((c) => c.type === 'custom').map((c) => ({ id: 'cat:' + c.id, label: c.name })))
    .concat([{ id: 'projects', label: `Projects${(state.projectArchive || []).length ? ` (${state.projectArchive.length})` : ''}` },
             { id: 'deleted', label: `Recently deleted${state.deleted.length ? ` (${state.deleted.length})` : ''}` }]);

  defs.forEach((d) => {
    const b = el('button', 'archive-tab' + (archiveTab === d.id ? ' active' : ''));
    b.textContent = d.label;
    b.onclick = () => setArchiveTab(d.id);
    tabs.appendChild(b);
  });

  const body = $('#archiveBody');
  body.innerHTML = '';

  if (archiveTab === 'deleted') return renderDeleted(body);
  if (archiveTab === 'projects') return renderProjectArchive(body);
  if (archiveTab.startsWith('cat:')) return renderCustomArchive(archiveTab.slice(4), body);

  const data = archiveTab === 'daily' ? state.dailyArchive : state.weeklyArchive;
  if (!data.length) {
    body.innerHTML = `<div class="empty-hint">No archived ${archiveTab} records yet — they appear automatically after a ${archiveTab === 'daily' ? 'day' : 'week'} rolls over.</div>`;
    return;
  }
  data.forEach((entry) => {
    const total = entry.tasks.reduce((a, t) => a + t.weight, 0);
    const done = entry.tasks.reduce((a, t) => a + (t.done ? t.weight : 0), 0);
    const pct = total ? Math.round((done / total) * 100) : 0;
    const color = archiveTab === 'daily' ? 'var(--purple)' : 'var(--neon)';
    const card = el('div', 'archive-card');
    card.innerHTML = `
      <h3>${escapeHtml(archiveTab === 'daily' ? prettyDate(entry.date) : weekArchiveLabel(entry.week))}</h3>
      <div class="arch-sub">${done}/${total} weight completed · ${pct}%</div>
      <div class="arch-bar"><div style="width:${pct}%;background:${color}"></div></div>`;
    entry.tasks.forEach((t) => {
      const row = el('div', 'arch-task');
      row.innerHTML = `
        <span class="${t.done ? 'ok' : 'no'}">${t.done ? '✓' : '○'}</span>
        <span>${escapeHtml(t.title)}</span>
        <span class="weight-badge w${t.weight}">×${t.weight}</span>
        <span class="arch-time">${escapeHtml(t.completedAt || '—')}</span>`;
      // Routine chores are a fixed everyday list — re-adding one would just
      // duplicate the recurring task that already exists, so offer no restore.
      if (t.categoryId !== 'routine') {
        const readd = el('button', 'arch-readd btn-restore');
        readd.textContent = '↩ Restore';
        readd.title = 'Re-add to today';
        readd.onclick = () => {
          // the original category may since have been deleted — fall back
          const want = archiveTab === 'daily' ? 'daily' : 'weekly';
          addTask({ title: t.title, weight: t.weight, note: t.note || '',
            categoryId: getCat(want) ? want : defaultCatId(), deliverBy: todayKey() });
          toast(`Re-added “${t.title}”`);
        };
        row.appendChild(readd);
      }
      card.appendChild(row);
    });
    body.appendChild(card);
  });
}

function renderProjectArchive(body) {
  const list = state.projectArchive || [];
  if (!list.length) {
    body.innerHTML = '<div class="empty-hint">No cleared projects yet. Clearing a project from its dialog files it here with all of its sub-tasks, and it can be put back at any time.</div>';
    return;
  }
  list.forEach((entry) => {
    const cat = getCat(entry.categoryId);
    const subs = entry.tasks || [];
    const done = subs.filter((t) => t.done).length;
    const card = el('div', 'archive-card' + (cat ? ' tint-' + cat.color : ''));
    card.innerHTML = `
      <h3>${escapeHtml(entry.name)}</h3>
      <div class="arch-sub">${done}/${subs.length} sub-task${subs.length === 1 ? '' : 's'} done
        · ${entry.pct != null ? entry.pct : 0}% of its weight
        · cleared ${escapeHtml(shortDate(entry.archivedAt))}${entry.archivedTime ? ' ' + escapeHtml(entry.archivedTime) : ''}</div>
      <div class="arch-bar"><div class="proj-fill" style="width:${entry.pct != null ? entry.pct : 0}%"></div></div>`;

    subs.forEach((t) => {
      const row = el('div', 'arch-task');
      row.innerHTML = `
        <span class="${t.done ? 'ok' : 'no'}">${t.done ? '✓' : '○'}</span>
        <span>${escapeHtml(t.title)}</span>
        ${catHasWeight(t.categoryId) ? `<span class="weight-badge w${t.weight}">×${t.weight}</span>` : ''}
        <span class="arch-time">${escapeHtml(t.completedAt || '—')}</span>`;
      card.appendChild(row);
    });

    const restore = el('button', 'arch-readd btn-restore');
    restore.textContent = '↩ Restore project';
    restore.title = 'Put this project and its sub-tasks back';
    restore.onclick = () => { restoreProject(entry.id); renderArchive(); };
    card.appendChild(restore);

    const purge = el('button', 'row-del purge-btn');
    purge.textContent = '✕';
    purge.title = 'Delete permanently';
    purge.onclick = () => {
      state.projectArchive = state.projectArchive.filter((x) => x.id !== entry.id);
      save(); renderArchive();
    };
    card.appendChild(purge);
    body.appendChild(card);
  });
}

function renderDeleted(body) {
  if (!state.deleted.length) {
    body.innerHTML = '<div class="empty-hint">Nothing deleted recently. Tasks you delete are kept here for 30 days so you can get them back.</div>';
    return;
  }
  const card = el('div', 'archive-card');
  card.innerHTML = `<h3>Recently deleted</h3>
    <div class="arch-sub">${state.deleted.length} task${state.deleted.length === 1 ? '' : 's'} · kept for 30 days</div>`;

  state.deleted.forEach((t) => {
    const cat = getCat(t.categoryId);
    const row = el('div', 'arch-task');
    row.innerHTML = `
      <span class="no">🗑</span>
      <span>${escapeHtml(t.title)}</span>
      <span class="tm-cat ${cat ? cat.color : 'gray'}">${escapeHtml(cat ? cat.name : 'deleted category')}</span>
      ${catHasWeight(t.categoryId) ? `<span class="weight-badge w${t.weight}">×${t.weight}</span>` : ''}
      <span class="arch-time">${escapeHtml(shortDate(t.deletedAt) + (t.deletedTime ? ' ' + t.deletedTime : ''))}</span>`;

    const restore = el('button', 'arch-readd btn-restore');
    restore.textContent = '↩ Restore';
    restore.title = 'Put this task back' + (cat ? ` in ${cat.name}` : '');
    restore.onclick = () => { restoreDeleted(t.id); renderArchive(); };
    row.appendChild(restore);

    const purge = el('button', 'row-del purge-btn');
    purge.textContent = '✕';
    purge.title = 'Delete permanently';
    purge.onclick = () => {
      state.deleted = state.deleted.filter((x) => x.id !== t.id);
      save(); renderArchive();
      toast(`“${t.title}” permanently deleted`);
    };
    row.appendChild(purge);
    card.appendChild(row);
  });

  const clear = el('button', 'btn-ghost clear-deleted');
  clear.textContent = 'Empty recently deleted';
  clear.onclick = () => {
    const n = state.deleted.length;
    const backup = state.deleted.slice();
    state.deleted = [];
    save(); renderArchive();
    toast(`Emptied ${n} task${n === 1 ? '' : 's'}`, 'Undo', () => {
      state.deleted = backup; save(); renderArchive();
    });
  };
  card.appendChild(clear);
  body.appendChild(card);
}

function renderCustomArchive(catId, body) {
  const cat = getCat(catId);
  const items = state.archive.filter((t) => t.categoryId === catId);
  if (!items.length) {
    body.innerHTML = `<div class="empty-hint">Nothing archived from ${escapeHtml(cat ? cat.name : 'this category')} yet. Completing a task here files it away.</div>`;
    return;
  }
  const card = el('div', 'archive-card');
  card.innerHTML = `<h3>${escapeHtml(cat ? cat.name : 'Archive')}</h3>
    <div class="arch-sub">${items.length} completed task${items.length === 1 ? '' : 's'}</div>`;
  items.forEach((t) => {
    const row = el('div', 'arch-task');
    row.innerHTML = `
      <span class="ok">✓</span>
      <span>${escapeHtml(t.title)}</span>
      <span class="weight-badge w${t.weight}">×${t.weight}</span>
      <span class="arch-time">${escapeHtml(t.archivedAt || '—')}</span>`;
    const restore = el('button', 'arch-readd btn-restore');
    restore.textContent = '↩ Restore';
    restore.title = 'Restore to ' + (cat ? cat.name : 'category');
    restore.onclick = () => {
      state.archive = state.archive.filter((x) => x.id !== t.id);
      const { archivedAt, ...task } = t;
      task.done = false; task.completedAt = null;
      state.tasks.push(task);
      afterChange();
      toast(`Restored “${t.title}”`);
    };
    row.appendChild(restore);
    card.appendChild(row);
  });
  body.appendChild(card);
}

/* ============================================================
   Calendar
   ============================================================ */
function occurrenceDone(t, key) {
  if (!t.recurring) return t.done;
  const current = t.cadence === 'weekly'
    ? weekKeyFromKey(key) === weekKey()
    : key === todayKey();
  return current ? t.done : false;
}
function tasksForDate(key) {
  const arch = state.dailyArchive.find((a) => a.date === key);
  if (arch) return arch.tasks;
  return dailyTasksToday(key);
}

// Month the calendar is showing.
let calMonthStart = monthStart(todayKey());

function renderCalendar() {
  const wrap = $('#calMonth');
  if (!wrap) return;
  wrap.innerHTML = '';
  const tk = todayKey();
  const days = monthGridDays(calMonthStart);

  const filter = (state.settings && state.settings.calendarFilter) || 'all';
  document.querySelectorAll('.calfilter-btn').forEach((b) =>
    b.classList.toggle('active', b.dataset.calfilter === filter));

  const thisMonth = sameMonth(calMonthStart, tk);
  $('#weekLabel').textContent = monthLabel(calMonthStart) + (thisMonth ? ' · this month' : '');
  $('#weekToday').classList.toggle('active', thisMonth);

  // weekday header, following the user's week-start setting
  const dows = $('#calDows');
  if (dows) {
    dows.innerHTML = '';
    days.slice(0, 7).forEach((k) => {
      const d = el('div', 'cal-dow');
      d.textContent = DAYS_SHORT[weekdayOf(k)];
      dows.appendChild(d);
    });
  }

  days.forEach((key) => {
    const cell = el('div', 'cal-cell');
    if (!sameMonth(key, calMonthStart)) cell.classList.add('outside');
    if (key === tk) cell.classList.add('today');
    else if (key < tk) cell.classList.add('past');

    const num = el('div', 'cal-daynum');
    num.textContent = Number(key.split('-')[2]);
    cell.appendChild(num);

    const list = el('div', 'cal-items');
    // Projects first: a deadline for a whole body of work outranks any one task.
    const projects = calendarProjectsFor(key);
    const tasks = calendarTasksFor(key);
    // A month cell is short. Show what fits and count the rest, like Apple's does.
    const MAX = 3;
    const shownProjects = projects.slice(0, MAX);
    const shownTasks = tasks.slice(0, Math.max(0, MAX - shownProjects.length));

    shownProjects.forEach((p) => {
      const cat = getCat(p.categoryId);
      const pill = el('div', 'cal-pill cal-project' + (cat ? ' tint-' + cat.color : ''));
      const prog = projectProgress(p);
      pill.textContent = p.name;
      pill.title = `${p.name} — project, ${Math.round(prog.pct)}% done`;
      pill.classList.add('editable');
      pill.onclick = (e) => { e.stopPropagation(); openProject(p.id); };
      list.appendChild(pill);
    });

    shownTasks.forEach((t) => {
      const cat = getCat(t.categoryId);
      const pill = el('div', 'cal-pill'
        + (cat ? ' tint-' + cat.color : '')
        + (t.weight >= 3 ? ' w-hi' : '')
        + (occurrenceDone(t, key) ? ' done' : ''));
      pill.textContent = t.title;
      pill.title = `${t.title}${cat ? ' · ' + cat.name : ''}`
        + `${catHasWeight(t.categoryId) ? ` (×${t.weight})` : ''}`
        + `${t.recurring ? ' · repeats' : ''}`;
      if (key >= tk && t.id) {
        pill.classList.add('editable');
        pill.onclick = (e) => { e.stopPropagation(); openEditModal(t.id); };
      }
      list.appendChild(pill);
    });

    const hidden = (projects.length - shownProjects.length) + (tasks.length - shownTasks.length);
    if (hidden > 0) {
      const more = el('div', 'cal-more');
      more.textContent = `+${hidden} more`;
      list.appendChild(more);
    }
    cell.appendChild(list);

    cell.onclick = () => openDayModal(key);
    wrap.appendChild(cell);
  });
}
function shiftMonth(n) { calMonthStart = addMonths(calMonthStart, n); renderCalendar(); }
function calendarToToday() { calMonthStart = monthStart(todayKey()); renderCalendar(); }

/* ---------- day view modal ---------- */
let dayModalKey = null;
function openDayModal(key) {
  dayModalKey = key;
  $('#dayModalTitle').textContent = prettyDate(key) + (key < todayKey() ? ' · archived' : '');
  $('#dayModalAdd').classList.toggle('hidden', key < todayKey());
  renderDayModal();
  $('#dayModal').classList.remove('hidden');
}

function renderDayModal() {
  const key = dayModalKey, tk = todayKey();
  const body = $('#dayModalBody');
  body.innerHTML = '';
  const editable = key >= tk;

  const weekly = weeklyTasksNow(key);
  if (weekly.length) {
    const wk = weekKeyFromKey(key);
    body.appendChild(daySection(wk === weekKey() ? 'Weekly · this week' : 'Weekly · ' + wk));
    body.appendChild(dayList(weekly, editable, key));
  }
  body.appendChild(daySection('Daily'));
  const daily = tasksForDate(key);
  if (!daily.length) {
    const e = el('div', 'empty-hint subgroup-empty');
    e.textContent = 'no tasks on this day';
    body.appendChild(e);
  } else {
    body.appendChild(dayList(daily, editable, key));
  }
}
function daySection(label) {
  const h = el('div', 'task-subgroup'); h.textContent = label; return h;
}
function dayList(tasks, editable, key) {
  const list = el('div', 'day-drag-list');
  const sorted = tasks.slice().sort((a, b) =>
    (occurrenceDone(a, key) ? 1 : 0) - (occurrenceDone(b, key) ? 1 : 0) || orderOf(a, key) - orderOf(b, key));
  sorted.forEach((t) => list.appendChild(dayTaskRow(t, editable, key, list)));
  list.ondragover = (e) => {
    e.preventDefault();
    const dragging = list.querySelector('.day-task.dragging');
    if (!dragging) return;
    const rows = [...list.querySelectorAll('.day-task:not(.dragging)')];
    let closest = { offset: -Infinity, el: null };
    for (const r of rows) {
      const b = r.getBoundingClientRect();
      const off = e.clientY - b.top - b.height / 2;
      if (off < 0 && off > closest.offset) closest = { offset: off, el: r };
    }
    if (closest.el == null) list.appendChild(dragging);
    else list.insertBefore(dragging, closest.el);
  };
  return list;
}
function dayTaskRow(t, editable, key, container) {
  const done = occurrenceDone(t, key);
  const row = el('div', 'day-task' + (done ? ' done' : ''));
  row.dataset.id = t.id;
  if (editable && t.id) {
    row.draggable = true;
    row.ondragstart = () => row.classList.add('dragging');
    row.ondragend = () => {
      row.classList.remove('dragging');
      const ordered = [...container.querySelectorAll('.day-task')]
        .map((r) => findTask(r.dataset.id)).filter(Boolean);
      setDayOrder(ordered, key);
      save(); render(); renderDayModal();
    };
    const handle = el('span', 'drag-handle');
    handle.textContent = '⠿'; handle.title = 'Drag to reorder';
    row.appendChild(handle);
  }
  const mark = el('span', done ? 'ok' : 'no');
  mark.textContent = done ? '✓' : '○';
  row.appendChild(mark);
  const name = el('span', 'day-task-name');
  name.textContent = t.title;
  row.appendChild(name);
  if (t.recurring) {
    const r = el('span', 'recur-badge'); r.textContent = recurLabel(t); row.appendChild(r);
  }
  const badge = el('span', 'weight-badge w' + t.weight);
  badge.textContent = '×' + t.weight;
  row.appendChild(badge);
  if (editable && t.id) {
    const edit = el('button', 'row-edit');
    edit.textContent = '✎'; edit.title = 'Edit';
    edit.onclick = () => { $('#dayModal').classList.add('hidden'); openEditModal(t.id); };
    const del = el('button', 'row-del');
    del.textContent = '✕'; del.title = 'Delete';
    del.onclick = () => { deleteTask(t.id); renderDayModal(); };
    row.appendChild(edit); row.appendChild(del);
  }
  return row;
}

/* ============================================================
   Google Calendar (.ics) export — weight >= 2
   ============================================================ */
const ICS_BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const icsEsc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
function buildIcs() {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Goal Setter//EN', 'CALSCALE:GREGORIAN'];
  let count = 0;
  // An undated task has no day to sit on in a calendar, so it can't be exported.
  topLevelTasks().filter((t) => t.weight >= 2 && hasDate(t)).forEach((t) => {
    count++;
    const start = dueDateOf(t).replace(/-/g, '');
    const end = addDays(dueDateOf(t), 1).replace(/-/g, '');
    lines.push('BEGIN:VEVENT', `UID:${t.id}@goalsetter`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start}`, `DTEND;VALUE=DATE:${end}`,
      `SUMMARY:${icsEsc(t.title + ' (×' + t.weight + ')')}`);
    if (t.note) lines.push(`DESCRIPTION:${icsEsc(t.note)}`);
    if (t.recurring) {
      if (t.cadence === 'weekly') lines.push('RRULE:FREQ=WEEKLY');
      else if (!t.days.length) lines.push('RRULE:FREQ=DAILY');
      else lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${t.days.map((d) => ICS_BYDAY[d]).join(',')}`);
    }
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return { ics: lines.join('\r\n'), count };
}
async function exportToGoogleCalendar() {
  const { ics, count } = buildIcs();
  if (!count) { toast('No weight ≥ 2 tasks to export'); return; }
  try {
    await window.goalAPI.writeIcs(`goal-setter-${todayKey()}.ics`, ics);
    toast(`Exported ${count} task${count > 1 ? 's' : ''} → .ics`);
  } catch (e) { toast('Export failed: ' + e.message); }
}

/* ============================================================
   Cloud sync
   ============================================================ */
let authMode = 'signin', hydrated = false, unsubRemote = null;
// The inbox waits for this: anything it changed before the first pull would be
// overwritten by the cloud copy, after the file had already been put away.
let cloudSettle;
const cloudSettled = new Promise((resolve) => { cloudSettle = resolve; });

function refreshFullUI() {
  rolloverIfNeeded();
  render();
  if (currentPage === 'calendar') renderCalendar();
  if (currentPage === 'archives') renderArchive();
  if (currentPage === 'settings') renderCatManager();
  if (currentPage === 'project') queueProject();
  scheduleProjectsWrite();
}
// A v1 client stores tasks in dailyTasks/scheduled/weeklyTasks and knows nothing
// about `tasks`. If such a client is still running on another device it will push
// its own shape and blank out everything here, so refuse those payloads and push
// our (newer) state back instead of adopting them.
// If local data failed to load, the in-memory state is a blank default. Pushing
// that would replace good cloud data with nothing, on every device.
function cloudPush(what) {
  if (loadFailed) {
    console.error('Goal Setter: cloud push blocked; local data was not loaded cleanly');
    return;
  }
  if (window.GoalCloud && window.GoalCloud.push) window.GoalCloud.push(what);
}

function isStaleSchema(remote) {
  if (!remote) return true;
  const localHasTasks = Array.isArray(state.tasks) && state.tasks.length;
  // A v3 client has no concept of a sub-task: it would present them as loose
  // tasks in their category, let them be reordered and deleted out of their
  // project, and drop nothing gracefully. Refuse it the same way v2 is refused.
  if (remote.version === 3) return !!localHasTasks;
  // Never let an empty cloud payload replace local work, whatever version it
  // claims. A device that failed to load its own save once pushed a blank state
  // up, and every other device then faithfully adopted the blank over good data.
  // Deleting your last task is legitimate but rare; this costs one Undo at worst
  // and prevents a total wipe at best.
  const remoteIsEmpty = !Array.isArray(remote.tasks) || !remote.tasks.length;
  if (remoteIsEmpty && localHasTasks) return true;
  // The same protection for projects, which it did not used to have. A payload
  // carrying tasks but no projects at all is not "empty" by the test above, so
  // it was adopted and took every local project with it — that is how a device
  // whose projects had never reached the cloud lost them on the next sync.
  // Deleting your last project is legitimate but rare; refusing costs one
  // republish and prevents a silent wipe.
  const localHasProjects = Array.isArray(state.projects) && state.projects.length;
  const remoteHasProjects = Array.isArray(remote.projects) && remote.projects.length;
  if (!remoteHasProjects && localHasProjects) return true;
  // And again for metrics and their readings, for exactly the same reason. Any
  // client older than 2.16 pushes a payload with no metrics key at all; adopting
  // it silently destroys every metric and every logged reading on this device,
  // which is not recoverable from the cloud because the cloud never had them.
  // Seen for real: the inbox built a dashboard, the boot pull then adopted a
  // remote copy written by an older build, and the whole thing vanished with no
  // error anywhere.
  const localHasMetrics = Array.isArray(state.metrics) && state.metrics.length;
  const remoteHasMetrics = Array.isArray(remote.metrics) && remote.metrics.length;
  if (!remoteHasMetrics && localHasMetrics) return true;
  const localHasLogs = Array.isArray(state.logs) && state.logs.length;
  const remoteHasLogs = Array.isArray(remote.logs) && remote.logs.length;
  if (!remoteHasLogs && localHasLogs) return true;
  if (remote.version >= 3) return false;
  // A v2 client has no concept of an undated task: its migrate() stamps today's
  // date onto anything without one, which would re-date the whole someday pile
  // and hand every routine chore a meaningless deadline. Refuse it — but only
  // when we hold local data worth protecting, so a fresh install still adopts
  // (and thereby upgrades) whatever is already in the cloud.
  if (remote.version === 2) return !!localHasTasks;
  const hasV2 = Array.isArray(remote.tasks) && remote.tasks.length;
  return !hasV2 && localHasTasks;
}

function applyRemote(remote) {
  window.__goalApplyingRemote = true;
  try {
    adoptRemote(remote);
    quiet();
    refreshFullUI();
    scheduleProjectsWrite();
  } finally { window.__goalApplyingRemote = false; }
}

// Pull the row and take it, republish over it, or leave things alone. The single
// place that decides, so the boot path, the realtime handler, the focus check
// and the Sync now button can't drift apart.
async function reconcile() {
  if (!(window.GoalCloud && window.GoalCloud.getSession && window.GoalCloud.getSession())) return false;
  const remote = await window.GoalCloud.pull();
  if (!remote || !Object.keys(remote).length) { cloudPush(state); return true; }
  if (isStaleSchema(remote)) { cloudPush(state); return true; }
  // A pull that lands right after a local write is almost certainly the copy
  // from before that write, and adopting it throws the write away. The
  // realtime path already treats a recent local edit as authoritative; the
  // pull path did not, which is how a metric added by the inbox at startup
  // appeared, saved, and vanished on the very first sync. Push instead; the
  // next reconcile picks up anything genuinely new from elsewhere.
  if (Date.now() - lastLocalEditAt < 5000) { cloudPush(state); return true; }
  applyRemote(remote);
  return true;
}

// Realtime is the fast path, not the only one. Anything that suggests we may
// have missed an update — regaining focus, coming back online, or just time
// passing — triggers a reconcile, throttled so they can't stack up.
let lastReconcileAt = 0;
let reconcileTimer = null;
function scheduleReconcile(delay = 0, minGap = 15000) {
  clearTimeout(reconcileTimer);
  reconcileTimer = setTimeout(() => {
    if (Date.now() - lastReconcileAt < minGap) return;
    lastReconcileAt = Date.now();
    reconcile();
  }, delay);
}

function onRemoteState(remote) {
  if (!remote || !Object.keys(remote).length) return;
  if (Date.now() - lastLocalEditAt < 2000) {
    // Don't discard it. A realtime event is the only notice that another device
    // changed something; dropping it lost that change until the next restart.
    // Come back for it once the local edit has settled.
    scheduleReconcile(2500, 0);
    return;
  }
  if (isStaleSchema(remote)) {
    cloudPush(state);
    toast(Array.isArray(remote.tasks) && remote.tasks.length
      ? 'Another device is running an old version — update it to sync'
      : 'Ignored an empty update from the cloud — the tasks on this device were kept');
    return;
  }
  applyRemote(remote);
}
async function hydrateFromCloud() {
  if (hydrated) return;
  hydrated = true;
  try { await firstPull(); } finally { cloudSettle(); }
}

async function firstPull() {
  const remote = await window.GoalCloud.pull();
  if (remote && Object.keys(remote).length && isStaleSchema(remote)) {
    // don't adopt an old-format payload over newer local data — republish ours
    cloudPush(state);
    refreshFullUI();
    if (!unsubRemote) unsubRemote = GoalStore.subscribe(onRemoteState);
    updateAccountUI();
    return;
  }
  if (remote && Object.keys(remote).length) {
    window.__goalApplyingRemote = true;
    try { adoptRemote(remote); refreshFullUI(); }
    finally { window.__goalApplyingRemote = false; }
  } else {
    refreshFullUI();
    cloudPush(state);
  }
  if (!unsubRemote) unsubRemote = GoalStore.subscribe(onRemoteState);
  updateAccountUI();
}
function syncStatusLine(st) {
  if (!st) return '';
  if (st.lastError) return '⚠ ' + st.lastError;
  if (st.channel === 'retrying' || st.channel === 'joining') return 'Reconnecting…';
  const when = st.lastSyncedAt ? new Date(st.lastSyncedAt) : null;
  if (!when) return st.channel === 'live' ? 'Connected' : 'Not synced yet';
  const mins = Math.floor((Date.now() - when.getTime()) / 60000);
  const ago = mins < 1 ? 'just now' : mins < 60 ? mins + ' min ago' : Math.floor(mins / 60) + ' h ago';
  return (st.channel === 'live' ? 'Synced ' : 'Offline · last synced ') + ago;
}

function updateAccountUI() {
  const email = window.GoalCloud && window.GoalCloud.userEmail && window.GoalCloud.userEmail();
  $('#accountRow').classList.toggle('hidden', !email);
  if (email) $('#accountEmail').textContent = email;
  const canSignIn = !!(window.GoalCloud && window.GoalCloud.available && window.GoalCloud.available() && !email);
  $('#signInBtn').classList.toggle('hidden', !canSignIn);

  const line = $('#syncStatus');
  if (line) {
    const st = window.GoalCloud && window.GoalCloud.status ? window.GoalCloud.status() : null;
    line.textContent = email ? syncStatusLine(st) : '';
    line.classList.toggle('sync-bad', !!(st && st.lastError));
  }
}
function showAuth() { $('#authModal').classList.remove('hidden'); }
function hideAuth() { $('#authModal').classList.add('hidden'); }

function wireAuth() {
  $('#authToggleMode').onclick = () => {
    authMode = authMode === 'signin' ? 'signup' : 'signin';
    $('#authTitle').textContent = authMode === 'signin' ? 'Sign in to sync' : 'Create your account';
    $('#authSubmit').textContent = authMode === 'signin' ? 'Sign in' : 'Create account';
    $('#authToggleMode').textContent = authMode === 'signin' ? 'Create account' : 'Have an account? Sign in';
    $('#authError').classList.add('hidden');
  };
  $('#authSubmit').onclick = async () => {
    const email = $('#authEmail').value.trim(), password = $('#authPassword').value;
    if (!email || !password) return;
    const fn = authMode === 'signin' ? window.GoalCloud.signIn : window.GoalCloud.signUp;
    const { error } = await fn(email, password);
    if (error) { const e = $('#authError'); e.textContent = error.message; e.classList.remove('hidden'); }
    else if (authMode === 'signup') toast('Account created — signing you in');
  };
  $('#signOutBtn').onclick = async () => { await window.GoalCloud.signOut(); toast('Signed out'); };
  $('#signInBtn').onclick = showAuth;
  $('#syncNowBtn').onclick = async () => {
    lastReconcileAt = Date.now();
    const ran = await reconcile();
    updateAccountUI();
    const st = window.GoalCloud.status ? window.GoalCloud.status() : null;
    if (!ran) toast('Not signed in');
    else if (st && st.lastError) toast('Sync problem: ' + st.lastError);
    else toast('Synced');
  };
}

async function setupSync() {
  if (!(window.GoalCloud && window.GoalCloud.available())) { cloudSettle(); return; }
  wireAuth();
  await window.GoalCloud.init();
  GoalStore.use(window.GoalCloud.backend());
  window.GoalCloud.onAuth(async (s) => {
    if (s) { hideAuth(); await hydrateFromCloud(); updateAccountUI(); }
    else {
      if (unsubRemote) { unsubRemote(); unsubRemote = null; }
      hydrated = false; updateAccountUI(); showAuth();
    }
  });
  // surface what sync is doing instead of failing mutely
  if (window.GoalCloud.onStatus) {
    let shownError = null;
    window.GoalCloud.onStatus((st) => {
      updateAccountUI();
      if (st.lastError && st.lastError !== shownError) {
        shownError = st.lastError;
        toast('Sync problem: ' + st.lastError);
      }
      if (!st.lastError) shownError = null;
    });
  }
  // keep the "synced N min ago" line honest without touching the network
  setInterval(updateAccountUI, 30000);
  // catch anything realtime missed
  window.addEventListener('focus', () => scheduleReconcile(200));
  window.addEventListener('online', () => scheduleReconcile(500, 0));
  setInterval(() => scheduleReconcile(0, 60000), 5 * 60 * 1000);

  if (window.GoalCloud.getSession()) { hideAuth(); await hydrateFromCloud(); }
  else { cloudSettle(); updateAccountUI(); showAuth(); }
}

/* ============================================================
   Wiring
   ============================================================ */
function wire() {
  document.querySelectorAll('.nav-item').forEach((b) => {
    b.onclick = () => { showPage(b.dataset.page); document.body.classList.remove('sidebar-open'); };
  });
  $('#menuToggle').onclick = () => document.body.classList.toggle('sidebar-open');
  $('#sidebarBackdrop').onclick = () => document.body.classList.remove('sidebar-open');

  /* theme gallery: a popover of previews instead of cycling one button */
  const gallery = $('#themeGallery');
  const themeBtn = $('#themeToggle');
  THEME_GROUPS.forEach(([group, name]) => {
    const themes = themesIn(group);
    if (!themes.length) return;
    const box = gallery.appendChild(el('div', 'theme-group theme-group-' + group));
    box.setAttribute('role', 'group');
    const head = box.appendChild(el('div', 'theme-group-h'));
    head.id = 'themeGroup-' + group;
    head.textContent = name;
    box.setAttribute('aria-labelledby', head.id);
    themes.forEach(([id, label]) => {
    // no swatch is a missing preview, never a thrown error inside wire()
    const [bg, sf, pr, ac] = themeSwatch(id) || [];
    const c = document.createElement('button');
    c.type = 'button'; c.className = 'theme-card'; c.dataset.theme = id;
    c.setAttribute('role', 'menuitemradio');
    // the theme was applied before these cards existed: mark it now
    c.classList.toggle('active', id === themeId(state.theme));
    c.setAttribute('aria-checked', id === themeId(state.theme));
    // a hand-made theme's preview is drawn to hint at it; styles.css has them
    c.innerHTML = group === 'special'
      ? `<span class="theme-prev theme-prev-${id}"><i></i><b></b><b></b></span><span class="theme-name"></span>`
      : bg
        ? `<span class="theme-prev" style="background:${bg};border-color:${sf}"><i style="background:${sf}"></i><b style="background:${pr}"></b><b style="background:${ac}"></b></span><span class="theme-name"></span>`
        : '<span class="theme-prev theme-prev-none"></span><span class="theme-name"></span>';
    c.querySelector('.theme-name').textContent = `${THEME_ICONS[id]} ${label}`;
    c.onclick = () => { state.theme = id; save(); applyTheme(); pushWidget(); };
    box.appendChild(c);
    });
  });
  const setGallery = (open) => {
    gallery.classList.toggle('hidden', !open);
    themeBtn.setAttribute('aria-expanded', open);
    if (open) { const a = gallery.querySelector('.active'); if (a) a.scrollIntoView({ block: 'nearest' }); }
  };
  themeBtn.onclick = (e) => { e.stopPropagation(); setGallery(gallery.classList.contains('hidden')); };
  document.addEventListener('click', (e) => { if (!gallery.contains(e.target)) setGallery(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !gallery.classList.contains('hidden')) { setGallery(false); themeBtn.focus(); } });
  $('#setTheme').onchange = (e) => {
    state.theme = themeId(e.target.value);
    save(); applyTheme(); pushWidget();
  };

  /* ---- task modal ---- */
  document.querySelectorAll('#weightPick .w-btn').forEach((b) => {
    b.onclick = () => {
      modalWeight = Number(b.dataset.w);
      document.querySelectorAll('#weightPick .w-btn').forEach((x) => x.classList.toggle('active', x === b));
    };
  });
  document.querySelectorAll('#dayPick button').forEach((b) => {
    b.onclick = () => {
      const d = Number(b.dataset.day);
      if (modalDays.has(d)) modalDays.delete(d); else modalDays.add(d);
      b.classList.toggle('active', modalDays.has(d));
    };
  });
  $('#taskCategory').onchange = (e) => { modalCatId = e.target.value; syncModalFields(); };
  $('#recurringChk').addEventListener('change', syncModalFields);
  $('#taskCadence').addEventListener('change', syncModalFields);
  $('#taskDate').addEventListener('input', syncModalFields);   // show/hide Clear
  $('#clearDateBtn').onclick = () => { $('#taskDate').value = ''; syncModalFields(); };
  $('#taskStart').addEventListener('input', syncModalFields);
  $('#taskClearStart').onclick = () => { $('#taskStart').value = ''; syncModalFields(); };
  $('#stepAddBtn').onclick = addModalStep;
  $('#stepInput').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();          // Enter here adds a step, it doesn't submit
    addModalStep();
  });

  /* ---- big picture ---- */
  $('#bpNewBtn').onclick = () => openProjectModal(null);
  $('#dashNewProject').onclick = () => openProjectModal(null);
  $('#projectCancel').onclick = closeProjectModal;
  $('#projectSave').onclick = saveProjectModal;
  $('#projectDate').addEventListener('input', syncProjectModal);
  $('#projectClearDate').onclick = () => { $('#projectDate').value = ''; syncProjectModal(); };
  $('#projectStart').addEventListener('input', syncProjectModal);
  $('#projectClearStart').onclick = () => { $('#projectStart').value = ''; syncProjectModal(); };
  $('#projectDelete').onclick = () => {
    if (projectEditId) deleteProject(projectEditId);
    closeProjectModal();
    renderBigPicture();
  };
  $('#projectArchive').onclick = () => {
    if (projectEditId) archiveProject(projectEditId);
    closeProjectModal();
    renderBigPicture();
  };
  $('#projectModal').addEventListener('mousedown', (e) => {
    if (e.target === $('#projectModal')) closeProjectModal();
  });
  $('#modalCancel').onclick = closeModal;
  $('#modalDone').onclick = () => {
    if (modalEditId) toggleTask(modalEditId);
    closeModal(); renderDashboard(); render();
  };
  $('#modalDelete').onclick = () => { if (modalEditId) deleteTask(modalEditId); closeModal(); };
  $('#modalSave').onclick = saveModal;
  $('#taskTitle').addEventListener('keydown', (e) => { if (e.key === 'Enter') saveModal(); });

  /* ---- categories (on Settings) ---- */
  $('#addCatBtn').onclick = () => { addCategory($('#newCatName').value); $('#newCatName').value = ''; };
  $('#newCatName').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#addCatBtn').click(); });

  /* ---- taskmaster ---- */
  $('#tmAddBtn').onclick = () => openModal({ categoryId: 'daily' });
  document.querySelectorAll('.view-btn').forEach((b) => {
    b.onclick = () => { state.taskmasterView = b.dataset.view; save(); renderTaskArea(); };
  });

  /* ---- big picture: how the project cards are ordered ---- */
  document.querySelectorAll('.sort-btn').forEach((b) => {
    b.onclick = () => {
      state.settings.projectSort = b.dataset.sort;
      save(); renderBigPicture(); pushObjective();
    };
  });

  /* ---- calendar week nav ---- */
  $('#weekPrev').onclick = () => shiftMonth(-1);
  $('#weekNext').onclick = () => shiftMonth(1);
  $('#weekToday').onclick = calendarToToday;
  document.querySelectorAll('.calfilter-btn').forEach((b) => {
    b.onclick = () => {
      state.settings.calendarFilter = b.dataset.calfilter;
      save(); renderCalendar();
    };
  });

  /* ---- day modal ---- */
  $('#dayModalClose').onclick = () => $('#dayModal').classList.add('hidden');
  $('#dayModalAdd').onclick = () => {
    $('#dayModal').classList.add('hidden');
    openModal({ categoryId: defaultCatId(), deliverBy: dayModalKey });
  };

  /* ---- settings ---- */
  const applyDateSetting = () => {
    save();
    updateDatePreview();
    render();
    if (currentPage === 'calendar') renderCalendar();
  };
  $('#setDateFormat').onchange = (e) => { state.settings.dateFormat = e.target.value; applyDateSetting(); };
  $('#setDueDisplay').onchange = (e) => { state.settings.dueDisplay = e.target.value; applyDateSetting(); };
  $('#setWeekStart').onchange = (e) => {
    state.settings.weekStart = Number(e.target.value);
    // Moving the boundary changes what weekKey() returns, which would otherwise
    // read as "a new week has begun" and fire an archive + recurring reset.
    state.lastWeek = weekKey();
    save(); updateWeekStartHint(); render();
    if (currentPage === 'calendar') renderCalendar();
  };

  /* ---- widget layout ---- */
  $('#setWidgetMode').onchange = (e) => {
    state.settings.widgetMode = e.target.value;
    save(); renderWidgetSettings(); pushWidget();
  };
  $('#setWidgetCategory').onchange = (e) => {
    state.settings.widgetCategory = e.target.value;
    save(); pushWidget();
  };
  $('#setWidgetTop').oninput = (e) => {
    const n = Math.round(Number(e.target.value));
    if (!n) return;                                   // mid-edit empty field — wait for a number
    state.settings.widgetTop = Math.max(WIDGET_TOP_MIN, Math.min(WIDGET_TOP_MAX, n));
    save(); pushWidget();
  };
  // snap a typed-out-of-range value back once the field is left
  $('#setWidgetTop').onblur = () => { $('#setWidgetTop').value = state.settings.widgetTop; };

  /* ---- current objective ---- */
  $('#setObjectiveProject').onchange = (e) => {
    state.settings.objectiveProject = e.target.value || null;
    save(); pushObjective();
  };
  $('#setObjectiveCount').oninput = (e) => {
    const n = Math.round(Number(e.target.value));
    if (!n) return;                                   // mid-edit empty field
    state.settings.objectiveCount = Math.max(OBJECTIVE_MIN, Math.min(OBJECTIVE_MAX, n));
    save(); pushObjective();
  };
  $('#setObjectiveCount').onblur = () => {
    $('#setObjectiveCount').value = state.settings.objectiveCount;
  };
  $('#exportGcalBtn').onclick = exportToGoogleCalendar;

  /* ---- widget ---- */
  updateWidgetToggle();
  $('#widgetToggle').onclick = async () => {
    state.widgetOpen = !state.widgetOpen;
    save(); updateWidgetToggle();
    if (window.goalAPI && window.goalAPI.setWidget) {
      await window.goalAPI.setWidget('all', state.widgetOpen);
      if (state.widgetOpen) pushWidget();
    }
  };
  $('#objectiveToggle').onclick = async () => {
    state.objectiveOpen = !state.objectiveOpen;
    save(); updateWidgetToggle();
    if (window.goalAPI && window.goalAPI.setWidget) {
      await window.goalAPI.setWidget('objective', state.objectiveOpen);
      if (state.objectiveOpen) pushObjective();
    }
  };
  // closing either widget from its own ✕ keeps only that toggle in sync
  if (window.goalAPI && window.goalAPI.onWidgetClosed) {
    window.goalAPI.onWidgetClosed(({ id }) => {
      if (id === 'objective') state.objectiveOpen = false;
      else state.widgetOpen = false;
      save(); updateWidgetToggle();
    });
  }
  if (window.goalAPI && window.goalAPI.onWidgetToggle) {
    window.goalAPI.onWidgetToggle(({ id }) => toggleTask(id));
  }
  // the objective widget's own project picker
  if (window.goalAPI && window.goalAPI.onObjectiveProject) {
    window.goalAPI.onObjectiveProject(({ id }) => {
      if (!getProject(id)) return;
      state.settings.objectiveProject = id;
      save(); pushObjective(); renderSettings();
    });
  }
  if (window.goalAPI && window.goalAPI.setWidget) {
    if (state.widgetOpen) window.goalAPI.setWidget('all', true).then(() => pushWidget());
    if (state.objectiveOpen) window.goalAPI.setWidget('objective', true).then(() => pushObjective());
  }

  /* ---- startup toggle ---- */
  if (window.goalAPI && window.goalAPI.getAutostart) {
    window.goalAPI.getAutostart().then(setStartupLabel).catch(() => setStartupLabel(false));
    $('#startupToggle').onclick = async () => {
      try {
        const next = await window.goalAPI.setAutostart(!(await window.goalAPI.getAutostart()));
        setStartupLabel(next);
        toast(next ? 'Goal Setter will launch at startup' : 'Startup launch disabled');
      } catch { toast('Startup setting unavailable'); }
    };
  }

  /* ---- modal dismissal ---- */
  document.querySelectorAll('.modal-overlay').forEach((m) => {
    m.addEventListener('click', (e) => { if (e.target === m) m.classList.add('hidden'); });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') document.querySelectorAll('.modal-overlay').forEach((m) => m.classList.add('hidden'));
  });
  wireDialogs();
}

/* While a dialog is open the rest of the page is inert and Tab stays inside it;
   closing hands focus back. Dialogs open and close by their .hidden class from
   many places, so that class is what is watched. */
function wireDialogs() {
  const all = [...document.querySelectorAll('.modal-overlay')];
  let top = null, back = null, held = [], outside = null;
  // some dialogs focus their first field at once, before the watcher below runs
  document.addEventListener('focusin', (e) => { if (!e.target.closest('.modal-overlay')) outside = e.target; });
  const reachable = (m) => [...m.querySelectorAll('input, select, textarea, button, [tabindex="0"]')]
    .filter((n) => !n.disabled && n.getClientRects().length);
  const sync = () => {
    const now = all.filter((m) => !m.classList.contains('hidden')).pop() || null;
    if (now === top) return;
    // one dialog handing over to another keeps the first one's way back
    const at = document.activeElement;
    if (!top) back = at === document.body ? null : returnPoint(at.closest('.modal-overlay') ? outside : at);
    // focus lingers in a dialog for a moment after it is hidden
    if (top && top.contains(at)) at.blur();
    top = now;
    held.forEach((n) => { n.inert = false; });
    held = [];
    if (!top) {
      // one dialog closes on the press itself, whose own focus change comes after
      setTimeout(() => {
        if (top) return;
        if (back) back();
        if (document.activeElement === document.body) {
          const head = document.querySelector('.page:not(.hidden) .archive-title');
          if (head) { head.tabIndex = -1; head.focus({ preventScroll: true }); }
        }
      }, 0);
      return;
    }
    // the toast keeps working: its Undo belongs to what was just done
    held = [...document.body.children].filter((n) => n !== top && n.id !== 'toast' && !n.inert);
    held.forEach((n) => { n.inert = true; });
    // after the dialog's own choice of field, where it has one
    const opened = top;
    setTimeout(() => {
      if (top !== opened || opened.contains(document.activeElement)) return;
      const first = reachable(opened)[0];
      if (first) first.focus();
    }, 40);
  };
  const watch = new MutationObserver(sync);
  all.forEach((m) => watch.observe(m, { attributes: true, attributeFilter: ['class'] }));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !top) return;
    const stops = reachable(top);
    if (!stops.length) return;
    const first = stops[0], last = stops[stops.length - 1], at = document.activeElement;
    if (e.shiftKey ? at === first || !top.contains(at) : at === last || !top.contains(at)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  });
  sync();
}

/* ===================== Log page ===================== */
// The day being edited. Not persisted: reopening the page should land on today,
// not wherever a week-old backfill left the stepper.
let logDay = todayKey();
let sparkMetric = null;

function renderLog() {
  if (logDay > todayKey()) logDay = todayKey();
  $('#logDate').textContent = prettyDate(logDay);
  $('#logNext').disabled = logDay >= todayKey();

  const metrics = activeMetrics();
  const box = $('#logRows');
  box.innerHTML = '';

  if (!metrics.length) {
    const empty = el('div', 'log-empty');
    empty.innerHTML = '<p>No metrics yet.</p>'
      + '<p class="log-note">A metric is something you record once a day &mdash; hours slept, '
      + 'a 1&ndash;10 rating, done / not done, a count. Charts read nothing else.</p>';
    box.appendChild(empty);
  }

  metrics.forEach((m) => box.appendChild(logRow(m)));
  renderLogStats();
  renderSpark();
}

// One block per metric. A done / not metric is itself the button; the others
// hold their control, with the name underneath.
function logRow(m) {
  const current = logValue(m.id, logDay);
  const bool = m.kind === 'bool';
  const block = el(bool ? 'button' : 'div', 'log-block tint-' + m.color);
  const swatch = el('span', 'log-dot');

  const name = el('span', 'log-name');
  name.textContent = m.name;
  name.title = 'Show in Recent';
  // Clicking the name switches which metric the sparkline shows, without
  // also toggling a done / not block around it.
  name.onclick = (e) => { e.stopPropagation(); sparkMetric = m.id; renderSpark(); };

  const stat = el('span', 'log-meta');
  const avg = bool ? null : metricAgg(m.id, 30, 'avg');
  stat.textContent = avg === null ? '\u2014' : `${metricShort(m, avg)} avg`;

  if (bool) {
    block.type = 'button';
    block.classList.add('log-bool');
    block.classList.toggle('on', current === 1);
    block.setAttribute('aria-pressed', current === 1 ? 'true' : 'false');
    block.onclick = () => { writeLog(m, current === 1 ? null : 1); };
    block.append(swatch, name);
    return block;
  }

  const pills = m.kind === 'scale' && m.max - m.min <= 11 ? m.max - m.min + 1 : 0;
  if (pills) block.classList.add(pills <= 10 ? 'log-wide' : 'log-full');
  else if (m.kind === 'count' || (m.unit || '').length > 3) block.classList.add('log-two');
  block.append(swatch, logControl(m), name, stat);
  return block;
}

const round1 = (n) => Math.round(n * 10) / 10;

function logControl(m) {
  const ctl = el('span', 'log-ctl');
  const current = logValue(m.id, logDay);

  if (m.kind === 'scale') {
    const span = (m.max - m.min);
    // A long scale as buttons would wrap badly; past 12 steps fall back to a field.
    if (span <= 11) {
      for (let v = m.min; v <= m.max; v++) {
        const pill = el('button', 'log-pill');
        pill.textContent = v;
        pill.classList.toggle('on', current === v);
        pill.onclick = () => writeLog(m, current === v ? null : v);
        ctl.appendChild(pill);
      }
      return ctl;
    }
  }

  if (m.kind === 'count') {
    const minus = el('button', 'log-stp'); minus.textContent = '\u2212';
    const plus = el('button', 'log-stp'); plus.textContent = '+';
    const inp = logField(m, current, 'log-inp log-inp-mid');
    inp.setAttribute('aria-label', m.name);
    minus.onclick = () => writeLog(m, Math.max(0, (current || 0) - 1));
    plus.onclick = () => writeLog(m, (current || 0) + 1);
    ctl.appendChild(minus); ctl.appendChild(inp); ctl.appendChild(plus);
    if (m.unit) { const u = el('span', 'log-unit'); u.textContent = m.unit; ctl.appendChild(u); }
    return ctl;
  }

  ctl.appendChild(logField(m, current, 'log-inp')).setAttribute('aria-label', m.name);
  const u = el('span', 'log-unit');
  u.textContent = metricUnit(m);
  ctl.appendChild(u);
  return ctl;
}

function logField(m, current, cls) {
  const inp = el('input', cls);
  inp.type = m.kind === 'time' ? 'time' : 'number';
  inp.inputMode = 'decimal';
  if (inHours(m)) inp.step = '0.25';
  inp.value = metricFieldValue(m, current);
  inp.placeholder = '\u2013';
  if (m.kind !== 'time') {
    if (typeof m.min === 'number') inp.min = metricFieldValue(m, m.min);
    if (typeof m.max === 'number') inp.max = metricFieldValue(m, m.max);
  }
  // Commit on blur and on Enter, not on every keystroke: typing "10" would
  // otherwise write 1 first, and a clamped metric would snap the field under
  // the cursor mid-entry.
  // Only if it was changed: showing minutes as rounded hours and writing that
  // straight back on blur would nudge the stored value.
  const shown = String(inp.value);
  const commit = () => { if (inp.value !== shown) writeLog(m, parseMetricInput(m, inp.value), true); };
  inp.onblur = commit;
  inp.onkeydown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); inp.blur(); }
    if (e.key === 'Escape') { inp.value = shown; inp.blur(); }
  };
  return inp;
}

// Single write path, so every control saves and repaints the same way.
function writeLog(m, raw, quiet) {
  setLog(m.id, logDay, raw);
  save();
  renderLog();
  if (!quiet) flashSaved();
}

let savedTimer = null;
function flashSaved() {
  const note = $('#logSaved');
  if (!note) return;
  note.textContent = loadFailed ? 'Not saved' : 'Saved';
  note.classList.add('on');
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => {
    note.classList.remove('on');
    note.textContent = 'saves locally \u00b7 syncs like tasks';
  }, 1400);
}

function renderLogStats() {
  const metrics = activeMetrics();
  const streakEl = $('#logStreak'), covEl = $('#logCoverage'), missEl = $('#logMissed');
  if (!metrics.length) {
    streakEl.textContent = ''; covEl.textContent = '';
    missEl.classList.add('hidden');
    return;
  }
  // The page's streak is "days where anything at all was logged" — a per-metric
  // streak belongs next to that metric, not in the page header.
  const anyOn = (d) => metrics.some((m) => logValue(m.id, d) !== null);
  let streak = 0, cur = todayKey();
  if (!anyOn(cur)) cur = addDays(cur, -1);
  while (anyOn(cur)) { streak++; cur = addDays(cur, -1); }
  streakEl.textContent = streak ? `${streak} day streak` : 'no streak yet';

  let covered = 0;
  const missed = [];
  for (let i = 27; i >= 0; i--) {
    const d = addDays(todayKey(), -i);
    if (anyOn(d)) covered++;
    else if (i > 0 && i < 7) missed.push(d);
  }
  covEl.textContent = `${covered} / 28 logged`;

  if (missed.length) {
    missEl.classList.remove('hidden');
    missEl.innerHTML = '';
    missEl.appendChild(document.createTextNode(
      `${missed.length} day${missed.length > 1 ? 's' : ''} unlogged this week \u2014 `));
    missed.forEach((d, i) => {
      if (i) missEl.appendChild(document.createTextNode(', '));
      const b = el('button', 'log-jump');
      b.textContent = shortDate(d);
      b.onclick = () => { logDay = d; renderLog(); };
      missEl.appendChild(b);
    });
  } else {
    missEl.classList.add('hidden');
  }
}

function renderSpark() {
  const metrics = activeMetrics();
  const pick = $('#logSparkPick'), note = $('#logSparkNote'), host = $('#logSpark');
  pick.innerHTML = ''; host.innerHTML = '';
  if (!metrics.length) { note.textContent = ''; return; }
  if (!metrics.some((m) => m.id === sparkMetric)) sparkMetric = metrics[0].id;

  metrics.forEach((m) => {
    const b = el('button', 'log-pickbtn');
    b.textContent = m.name;
    b.classList.add('tint-' + m.color);
    b.classList.toggle('on', m.id === sparkMetric);
    b.onclick = () => { sparkMetric = m.id; renderSpark(); };
    pick.appendChild(b);
  });

  const m = getMetric(sparkMetric);
  const series = metricSeries(sparkMetric, 14);
  const vals = series.map((p) => p.value).filter((v) => v !== null);
  const top = vals.length ? Math.max(...vals) : 1;
  // clock times sit close together, so their bars start just under the earliest
  const base = m.kind === 'bool' ? 0 : m.kind === 'time' && vals.length ? Math.min(...vals) - 0.5
    : Math.min(0, ...(vals.length ? vals : [0]));
  const span = (top - base) || 1;

  const W = 360, H = 96, pad = 6, bw = (W - pad * 2) / 14;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'spark-svg tint-' + m.color);
  series.forEach((p, i) => {
    const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    const logged = p.value !== null;
    const h = logged ? Math.max(3, ((p.value - base) / span) * (H - 26)) : 10;
    r.setAttribute('x', pad + i * bw + 2);
    r.setAttribute('y', H - 18 - h);
    r.setAttribute('width', Math.max(4, bw - 4));
    r.setAttribute('height', h);
    r.setAttribute('rx', 3);
    // A day with no reading is drawn as a grey stub, never as a zero bar —
    // "didn't log" and "logged zero" must not look the same.
    r.setAttribute('class', logged
      ? (p.date === logDay ? 'spark-bar on' : 'spark-bar')
      : 'spark-gap');
    const t = document.createElementNS('http://www.w3.org/2000/svg', 'title');
    t.textContent = `${shortDate(p.date)}: ${logged ? metricShort(m, p.value) : 'not logged'}`;
    r.appendChild(t);
    r.addEventListener('click', () => { logDay = p.date; renderLog(); });
    svg.appendChild(r);
  });
  host.appendChild(svg);
  const gaps = series.filter((p) => p.value === null).length;
  note.textContent = `Last 14 days \u00b7 ${14 - gaps} logged`
    + (gaps ? ` \u00b7 ${gaps} grey = not logged` : '') + ' \u00b7 click a bar to edit that day';
}

function wireLog() {
  $('#logPrev').onclick = () => { logDay = addDays(logDay, -1); renderLog(); };
  $('#logNext').onclick = () => {
    if (logDay < todayKey()) { logDay = addDays(logDay, 1); renderLog(); }
  };
  $('#logNewMetric').onclick = openMetricModal;
}

/* ---- metric modal ---- */
let editingMetric = null;

function openMetricModal(metric) {
  editingMetric = metric || null;
  $('#metricModalTitle').textContent = metric ? 'Edit metric' : 'New metric';
  $('#metricSave').textContent = metric ? 'Save' : 'Add metric';
  $('#metricName').value = metric ? metric.name : '';
  $('#metricKind').value = metric ? metric.kind : 'number';
  $('#metricUnit').value = metric ? (metric.unit || '') : '';
  $('#metricDurUnit').value = (metric && metric.durUnit) || 'min';
  $('#metricMin').value = metric && typeof metric.min === 'number' ? metric.min : 1;
  $('#metricMax').value = metric && typeof metric.max === 'number' ? metric.max : 10;
  // Editing the kind of a metric that already holds readings would silently
  // re-interpret them (a 1-10 mood becoming minutes), so the kind locks once
  // there is history. Delete it or make a second metric instead.
  const hasHistory = metric && (state.logs || []).some((l) => l.metricId === metric.id);
  const kept = metric ? (state.logs || []).filter((l) => l.metricId === metric.id).length : 0;
  // With no dialog to carry it, the warning has to live on the button.
  $('#metricDelete').textContent = kept ? `Delete \u00b7 keeps ${kept} reading${kept > 1 ? 's' : ''}` : 'Delete';
  $('#metricDelete').dataset.confirm = kept
    ? `Delete "${metric.name}"? Its ${kept} reading${kept > 1 ? 's' : ''} stay stored but stop being charted.`
    : (metric ? `Delete "${metric.name}"?` : 'Delete?');
  $('#metricKind').disabled = !!hasHistory;
  $('#metricDelete').classList.toggle('hidden', !metric);
  syncMetricFields();
  $('#metricModal').classList.remove('hidden');
  $('#metricName').focus();
}

function syncMetricFields() {
  const kind = $('#metricKind').value;
  $('#metricRangeWrap').classList.toggle('hidden', kind !== 'scale');
  $('#metricUnitWrap').classList.toggle('hidden',
    kind === 'bool' || kind === 'scale' || kind === 'duration' || kind === 'time');
  $('#metricDurWrap').classList.toggle('hidden', kind !== 'duration');
}

function saveMetricModal() {
  const name = $('#metricName').value.trim().slice(0, 48);
  if (!name) { $('#metricName').focus(); return; }
  const kind = $('#metricKind').value;
  const unit = (kind === 'duration') ? 'min'
    : (kind === 'bool' || kind === 'scale' || kind === 'time') ? ''
    : $('#metricUnit').value.trim().slice(0, 12);
  const durUnit = $('#metricDurUnit').value;
  let min = null, max = null;
  if (kind === 'scale') {
    min = Number($('#metricMin').value);
    max = Number($('#metricMax').value);
    if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) { min = 1; max = 10; }
  }
  if (editingMetric) {
    Object.assign(editingMetric, { name, unit, min, max });
    if (!$('#metricKind').disabled) editingMetric.kind = kind;
    if (editingMetric.kind === 'duration') editingMetric.durUnit = durUnit;
    else delete editingMetric.durUnit;
  } else {
    const used = (state.metrics || []).map((m) => m.color);
    const color = METRIC_COLORS.find((c) => !used.includes(c)) || METRIC_COLORS[used.length % METRIC_COLORS.length];
    state.metrics.push({
      id: uid(), name, kind, unit, min, max, target: null, color,
      order: (state.metrics || []).length, archived: false,
      ...(kind === 'duration' ? { durUnit } : {})
    });
  }
  save();
  $('#metricModal').classList.add('hidden');
  renderLog();
}

function deleteMetricModal() {
  if (!editingMetric) return;
  // The readings are deliberately left behind: migrate() keeps orphans, so
  // re-adding a metric with the same id would restore them.
  state.metrics = state.metrics.filter((m) => m.id !== editingMetric.id);
  save();
  $('#metricModal').classList.add('hidden');
  renderLog();
}

function wireMetricModal() {
  $('#metricKind').onchange = syncMetricFields;
  $('#metricSave').onclick = saveMetricModal;
  holdToConfirm($('#metricDelete'), deleteMetricModal);
  $('#metricCancel').onclick = () => $('#metricModal').classList.add('hidden');
  $('#metricName').onkeydown = (e) => { if (e.key === 'Enter') saveMetricModal(); };
}

/* ===================== charts ===================== */
const SVGNS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs) => {
  const n = document.createElementNS(SVGNS, tag);
  Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, v));
  return n;
};
// Round a ceiling up to something that will not move every time a reading
// changes: 1, 2 or 5 times a power of ten.
function niceCeil(v) {
  if (v <= 0) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
}

// Shared scale so every series in one chart is comparable. The axis comes from
// what the metric CAN be, not from what it happened to be this week: a mood
// that ranged 4 to 7 plotted on a 4-to-7 axis looks like a full-scale swing,
// and the axis then moves under you as soon as one reading changes. A bounded
// metric uses its own bounds; anything unbounded starts at zero and takes a
// rounded ceiling, so it also stays still.
function chartBounds(seriesList) {
  const vals = seriesList.flatMap((s) => s.points.map((p) => p.value)).filter((v) => v !== null);
  if (!vals.length) return null;
  const metrics = seriesList.map((s) => s.metric);
  // Clock times hug the data: from 0:00 a week of mornings would be a flat line.
  if (metrics.every((m) => m.kind === 'time')) {
    return { lo: Math.max(0, Math.floor(Math.min(...vals) - 0.5)), hi: Math.min(24, Math.ceil(Math.max(...vals) + 0.5)) };
  }
  const bounded = metrics.every((m) => typeof m.min === 'number' && typeof m.max === 'number');
  if (bounded) {
    return { lo: Math.min(...metrics.map((m) => m.min)), hi: Math.max(...metrics.map((m) => m.max)) };
  }
  if (metrics.every((m) => m.kind === 'bool')) return { lo: 0, hi: 1 };
  const hi = niceCeil(Math.max(...metrics.map((m) => typeof m.max === 'number' ? m.max : 0), ...vals));
  return { lo: Math.min(0, ...vals), hi };
}

function chartSeries(chart) {
  const days = chartRangeDays(chart.range);
  return chart.metricIds.map((id) => {
    const m = getMetric(id);
    return m ? { metric: m, points: metricSeries(id, days) } : null;
  }).filter(Boolean);
}

function drawLine(svg, series, bounds, W, H, pad) {
  const n = series[0].points.length;
  const x = (i) => pad.l + (n === 1 ? 0 : (i / (n - 1)) * (W - pad.l - pad.r));
  const y = (v) => H - pad.b - ((v - bounds.lo) / (bounds.hi - bounds.lo)) * (H - pad.t - pad.b);
  series.forEach((s) => {
    // Consecutive logged days join with a solid line. Across unlogged days a
    // faint dashed bridge links the readings either side, so the trend reads
    // without claiming anything was recorded in between.
    let solid = '', bridge = '', last = -1;
    const at = (i) => x(i).toFixed(1) + ' ' + y(s.points[i].value).toFixed(1);
    s.points.forEach((p, i) => {
      if (p.value === null) return;
      const joined = last >= 0 && i - last === 1;
      if (!joined && last >= 0) bridge += ` M ${at(last)} L ${at(i)}`;
      solid += (joined ? ' L ' : ' M ') + at(i);
      last = i;
    });
    const path = (d, cls) => {
      if (d) svg.appendChild(svgEl('path', { d: d.trim(), class: cls + ' tint-' + s.metric.color }));
    };
    path(solid, 'ch-line');
    path(bridge, 'ch-bridge');
    // A dot on every reading. A zero-length stroke stays round where a circle
    // would be stretched into an ellipse with the rest of the viewBox.
    s.points.forEach((p, i) => { if (p.value !== null) path(`M ${at(i)} l 0 0`, 'ch-dot'); });
  });
}

// Dates under a chart, in HTML because SVG text would stretch with the viewBox.
// `xOf` gives a point's x in viewBox units.
function chartXAxis(points, W, xOf) {
  const row = el('div', 'ch-xaxis');
  const n = points.length;
  const every = n <= 7;
  const picks = every ? points.map((p, i) => i)
    : [0, 1, 2, 3, 4].map((k) => Math.round((k * (n - 1)) / 4));
  picks.forEach((i) => {
    const s = el('span');
    s.textContent = every ? dayNum(points[i].date) : shortDate(points[i].date);
    // held half a label in from each edge so the end ones don't overflow
    const half = (s.textContent.length * 0.28).toFixed(2) + 'em';
    s.style.left = `clamp(${half}, ${((xOf(i) / W) * 100).toFixed(2)}%, calc(100% - ${half}))`;
    row.appendChild(s);
  });
  return row;
}

// The y labels and the x row sit around the SVG in HTML, so neither stretches
// with its viewBox. `ticks` are [fraction down the plot, text].
function chartFrame(svg, ticks, xAxis) {
  const plot = el('div', 'ch-plot');
  const axis = el('div', 'ch-yaxis');
  ticks.forEach(([at, text]) => {
    const s = el('span');
    s.textContent = text;
    s.style.top = (at * 100).toFixed(2) + '%';
    axis.appendChild(s);
  });
  // the labels are out of flow, so the column takes its width from a hidden copy
  axis.dataset.widest = ticks.map((t) => String(t[1])).sort((a, b) => b.length - a.length)[0] || '';
  plot.append(axis, svg, xAxis);
  return plot;
}

function drawBars(svg, series, bounds, W, H, pad) {
  const pts = series[0].points, n = pts.length, k = series.length;
  const slot = (W - pad.l - pad.r) / n;
  const bw = Math.max(1.5, (slot - 2) / k);
  const y = (v) => H - pad.b - ((v - bounds.lo) / (bounds.hi - bounds.lo)) * (H - pad.t - pad.b);
  series.forEach((s, si) => s.points.forEach((p, i) => {
    const xx = pad.l + i * slot + 1 + si * bw;
    if (p.value === null) {
      svg.appendChild(svgEl('rect', { x: xx.toFixed(1), y: (H - pad.b - 5).toFixed(1),
        width: bw.toFixed(1), height: 5, rx: 1, class: 'spark-gap' }));
      return;
    }
    const yy = y(p.value);
    svg.appendChild(svgEl('rect', { x: xx.toFixed(1), y: yy.toFixed(1), width: bw.toFixed(1),
      height: Math.max(1.5, H - pad.b - yy).toFixed(1), rx: 1, class: 'ch-bar tint-' + s.metric.color }));
  }));
}

function drawDonut(host, chart, series) {
  // A donut compares one aggregate per metric, so it needs totals, not a series.
  const days = chartRangeDays(chart.range);
  const parts = series.map((s) => ({ metric: s.metric,
    value: metricAgg(s.metric.id, days, aggFor(s.metric, chart.agg === 'avg' ? 'sum' : chart.agg)) || 0 }));
  const total = parts.reduce((a, b) => a + Math.abs(b.value), 0);
  const svg = svgEl('svg', { viewBox: '0 0 120 120', class: 'ch-donut' });
  if (!total) {
    svg.appendChild(svgEl('circle', { cx: 60, cy: 60, r: 44, class: 'ch-ring-empty' }));
  } else {
    const C = 2 * Math.PI * 44;
    let off = 0;
    parts.forEach((p) => {
      const frac = Math.abs(p.value) / total;
      const c = svgEl('circle', { cx: 60, cy: 60, r: 44, class: 'ch-ring tint-' + p.metric.color,
        'stroke-dasharray': `${(frac * C).toFixed(2)} ${(C - frac * C).toFixed(2)}`,
        'stroke-dashoffset': (-off).toFixed(2), transform: 'rotate(-90 60 60)' });
      c.appendChild(svgEl('title')).textContent = `${p.metric.name}: ${metricShort(p.metric, p.value, chart.agg)}`;
      svg.appendChild(c);
      off += frac * C;
    });
  }
  const wrap = el('div', 'ch-donut-wrap');
  wrap.appendChild(svg);
  const key = el('div', 'ch-key');
  parts.forEach((p) => {
    const row = el('div', 'ch-key-row');
    const sw = el('span', 'ch-sw tint-' + p.metric.color);
    row.appendChild(sw);
    row.appendChild(document.createTextNode(p.metric.name));
    const v = el('b'); v.textContent = metricShort(p.metric, p.value, chart.agg);
    row.appendChild(v);
    key.appendChild(row);
  });
  wrap.appendChild(key);
  host.appendChild(wrap);
}

function drawNumbers(host, chart, series) {
  const days = chartRangeDays(chart.range);
  const grid = el('div', 'ch-nums');
  series.forEach((s) => {
    const cell = el('div', 'ch-num');
    const k = el('div', 'ch-num-k');
    k.textContent = s.metric.name;
    const v = el('div', 'ch-num-v tint-' + s.metric.color);
    const agg = aggFor(s.metric, chart.agg);
    const val = metricAgg(s.metric.id, days, agg);
    v.textContent = metricNumber(s.metric, val, agg);
    if (val !== null && metricUnit(s.metric, agg)) {
      const u = el('span', 'ch-num-u'); u.textContent = metricUnit(s.metric, agg); v.appendChild(u);
    }
    const sub = el('div', 'ch-num-s');
    sub.textContent = `${agg} \u00b7 ${chart.range} \u00b7 ${loggedDayCount(s.metric.id, days)} logged`;
    cell.appendChild(k); cell.appendChild(v); cell.appendChild(sub);
    grid.appendChild(cell);
  });
  host.appendChild(grid);
}

function renderChartBody(host, chart) {
  host.innerHTML = '';
  const series = chartSeries(chart);
  if (!series.length) { host.appendChild(el('p', 'ch-empty')).textContent = 'No metric.'; return; }
  if (chart.type === 'donut') return drawDonut(host, chart, series);
  if (chart.type === 'number') return drawNumbers(host, chart, series);

  const bounds = chartBounds(series);
  if (!bounds) { host.appendChild(el('p', 'ch-empty')).textContent = 'Nothing logged in this range yet.'; return; }
  const W = 320, H = chart.size === 'lg' ? 150 : 110, pad = { l: 2, r: 6, t: 8, b: 16 };
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ch-svg', preserveAspectRatio: 'none' });
  // one format for the axis when every series shares it, plain numbers if not
  const first = series[0].metric;
  const alike = series.every((s) => s.metric.kind === first.kind && s.metric.durUnit === first.durUnit);
  const ticks = [0, 0.5, 1].map((f) => {
    const yy = pad.t + f * (H - pad.t - pad.b);
    svg.appendChild(svgEl('line', { x1: pad.l, y1: yy, x2: W - pad.r, y2: yy, class: 'ch-grid' }));
    const tick = bounds.hi - f * (bounds.hi - bounds.lo);
    return [yy / H, alike ? metricNumber(first, tick) : niceNum(tick)];
  });
  if (chart.type === 'bar') drawBars(svg, series, bounds, W, H, pad);
  else drawLine(svg, series, bounds, W, H, pad);
  const points = series[0].points, n = points.length, inner = W - pad.l - pad.r;
  host.appendChild(chartFrame(svg, ticks, chartXAxis(points, W, chart.type === 'bar'
    ? (i) => pad.l + ((i + 0.5) * inner) / n                  // the middle of its slot
    : (i) => pad.l + (n === 1 ? 0 : (i / (n - 1)) * inner))));

  const legend = el('div', 'ch-legend');
  series.forEach((s) => {
    const item = el('span', 'ch-leg');
    item.appendChild(el('i', 'tint-' + s.metric.color));
    item.appendChild(document.createTextNode(s.metric.name));
    legend.appendChild(item);
  });
  host.appendChild(legend);

  // Series share one axis so the values stay honest, but that flattens a small
  // metric plotted against a large one into a dead line along the bottom. Say
  // so rather than letting the chart look broken or, worse, look fine.
  const peaks = series.map((s) => Math.max(0, ...s.points.map((p) => Math.abs(p.value || 0))))
    .filter((v) => v > 0);
  if (peaks.length > 1) {
    const factor = Math.max(...peaks) / Math.min(...peaks);
    if (factor >= 20) {
      const warn = el('p', 'ch-warn');
      warn.textContent = `Scales differ by about ${Math.round(factor)}× — the smaller series reads flat. `
        + 'Separate charts show both.';
      host.appendChild(warn);
    }
  }
}

/* ---- chart builder ---- */
let editingChart = null;

function renderDashCharts() {
  const host = $('#dashGrid'), rail = $('#dashRail');
  if (!host) return;
  host.querySelectorAll('.ch-card, .ch-add').forEach((n) => n.remove());
  if (rail) rail.innerHTML = '';
  const charts = (state.settings.dashCharts || []).slice().sort((a, b) => a.order - b.order);
  // A single figure reads better in a column down the side than as another
  // box in the grid, where it is mostly empty space around one number.
  charts.forEach((c) => {
    // In the rail one figure is one card, so three figures divide the column
    // in three. A number chart over several metrics would otherwise be a
    // single card holding them all, and the column would not divide evenly.
    if (rail && c.type === 'number') {
      c.metricIds.forEach((id) => {
        const m = getMetric(id);
        if (m) rail.appendChild(statCard(c, m));
      });
    } else host.appendChild(chartCard(c));
  });

  if (!dashEditing) return;
  const add = el('button', 'ch-add');
  add.innerHTML = '<b>+</b><span>Add a chart</span><small>metric \u00b7 type \u00b7 range</small>';
  add.onclick = () => openChartModal();
  add.disabled = !activeMetrics().length;
  if (add.disabled) add.title = 'Create a metric on the Log page first';
  host.appendChild(add);
}

// One figure, its own box, filling it.
function statCard(chart, metric) {
  const card = el('section', 'dash-panel ch-card ch-rail');
  const h = el('h2', 'dash-h');
  h.textContent = metric.name;
  card.appendChild(h);
  const body = el('div', 'ch-body');
  const days = chartRangeDays(chart.range);
  const agg = aggFor(metric, chart.agg);
  const val = metricAgg(metric.id, days, agg);
  const v = el('div', 'ch-num-v tint-' + metric.color);
  v.textContent = metricNumber(metric, val, agg);
  if (val !== null && metricUnit(metric, agg)) {
    const u = el('span', 'ch-num-u');
    u.textContent = metricUnit(metric, agg);
    v.appendChild(u);
  }
  body.appendChild(v);
  const sub = el('div', 'ch-num-s');
  sub.textContent = `${chart.agg} \u00b7 ${chart.range} \u00b7 ${loggedDayCount(metric.id, days)} logged`;
  body.appendChild(sub);
  card.appendChild(body);
  // Rail cards are not tiles, so they get the menu but do not drag.
  if (dashEditing) {
    const bar = el('div', 'tile-bar');
    bar.appendChild(tileMoreButton({ chart }));
    card.appendChild(bar);
  }
  return card;
}

function chartCard(chart, inRail) {
  const card = el('section', 'dash-panel ch-card' + (inRail ? ' ch-rail' : ''));
  if (!inRail) { card.dataset.mod = 'chart:' + chart.id; }
  const head = el('div', 'ch-head');
  const h = el('h2', 'dash-h');
  h.textContent = chart.title || chart.metricIds.map((id) => (getMetric(id) || {}).name).filter(Boolean).join(' / ');
  head.appendChild(h);
  card.appendChild(head);
  const body = el('div', 'ch-body');
  card.appendChild(body);
  renderChartBody(body, chart);
  return card;
}

function openChartModal(chart) {
  editingChart = chart || null;
  const metrics = activeMetrics();
  if (!metrics.length) return;
  pendingSlot = null;
  $('#chartModalTitle').textContent = chart ? 'Edit chart' : 'New chart';
  $('#chartSave').textContent = chart ? 'Save' : 'Add chart';
  $('#chartTitle').value = chart ? chart.title : '';
  $('#chartType').value = chart ? chart.type : 'line';
  $('#chartRange').value = chart ? chart.range : '30d';
  $('#chartAgg').value = chart ? chart.agg : 'avg';
  $('#chartSize').value = chart ? chart.size : 'sm';
  const box = $('#chartMetrics');
  box.innerHTML = '';
  metrics.forEach((m) => {
    const lab = el('label', 'ch-pick');
    const cb = el('input');
    cb.type = 'checkbox';
    cb.value = m.id;
    cb.checked = !!chart && chart.metricIds.includes(m.id);
    cb.onchange = enforceSeriesCap;
    lab.appendChild(cb);
    lab.appendChild(el('span', 'ch-sw tint-' + m.color));
    lab.appendChild(document.createTextNode(m.name));
    box.appendChild(lab);
  });
  $('#chartDelete').classList.toggle('hidden', !chart);
  syncChartFields();
  enforceSeriesCap();
  $('#chartModal').classList.remove('hidden');
}

// More than four lines on one chart is unreadable, so the remaining boxes
// disable rather than silently dropping the extras on save.
function enforceSeriesCap() {
  const boxes = [...$('#chartMetrics').querySelectorAll('input')];
  const n = boxes.filter((b) => b.checked).length;
  boxes.forEach((b) => { b.disabled = !b.checked && n >= CHART_MAX_SERIES; });
  $('#chartCap').textContent = n >= CHART_MAX_SERIES ? `${CHART_MAX_SERIES} series max` : '';
  $('#chartSave').disabled = n === 0;
}

function syncChartFields() {
  const t = $('#chartType').value;
  // Only the aggregating types care which aggregation is used; a line or bar
  // plots the daily readings themselves.
  $('#chartAggWrap').classList.toggle('hidden', t === 'line' || t === 'bar');
  $('#chartSizeWrap').classList.toggle('hidden', t === 'number' || t === 'donut');
  // there is no total of clock times
  const picked = [...$('#chartMetrics').querySelectorAll('input')].filter((b) => b.checked)
    .map((b) => getMetric(b.value)).filter(Boolean);
  const times = picked.length > 0 && picked.every((m) => m.kind === 'time');
  const sum = $('#chartAgg').querySelector('option[value="sum"]');
  sum.hidden = sum.disabled = times;
  if (times && $('#chartAgg').value === 'sum') $('#chartAgg').value = 'avg';
}

function saveChartModal() {
  const ids = [...$('#chartMetrics').querySelectorAll('input')].filter((b) => b.checked).map((b) => b.value);
  if (!ids.length) return;
  const data = {
    title: $('#chartTitle').value.trim().slice(0, CHART_TITLE_MAX),
    type: $('#chartType').value, range: $('#chartRange').value,
    agg: $('#chartAgg').value, size: $('#chartSize').value, metricIds: ids
  };
  if (editingChart) Object.assign(editingChart, data);
  const made = editingChart ? null : { id: uid(), order: (state.settings.dashCharts || []).length, ...data };
  if (made) state.settings.dashCharts.push(made);
  save();
  $('#chartModal').classList.add('hidden');
  if (made && pendingSlot) fillSlot(pendingSlot, 'chart:' + made.id);
  else renderDashboard();
  pendingSlot = null;
}

function deleteChartModal() {
  if (!editingChart) return;
  state.settings.dashCharts = state.settings.dashCharts.filter((c) => c.id !== editingChart.id);
  save();
  $('#chartModal').classList.add('hidden');
  renderDashboard();
}

function wireChartModal() {
  $('#chartType').onchange = syncChartFields;
  $('#chartMetrics').addEventListener('change', syncChartFields);
  $('#chartSave').onclick = saveChartModal;
  holdToConfirm($('#chartDelete'), deleteChartModal);
  $('#chartCancel').onclick = () => $('#chartModal').classList.add('hidden');
}

/* ---- KPI strip ---- */
// Four come free from tasks; the rest are the user's own metrics, newest
// reading first, so the strip is useful before any metric exists and gets
// richer as they log.
// The one thing to do today, where the eye lands first, rather than behind a
// tab. It states whether today is already logged, so it doubles as the status.
function renderDayAction() {
  const host = $('#dashAction');
  if (!host) return;
  host.innerHTML = '';
  const metrics = activeMetrics();
  if (!metrics.length) {
    const b = el('button', 'day-action');
    b.innerHTML = '<b>+</b> Add your first metric';
    b.onclick = () => { showPage('log'); openMetricModal(); };
    host.appendChild(b);
    return;
  }
  const logged = metrics.filter((m) => logValue(m.id, todayKey()) !== null).length;
  const all = logged === metrics.length;
  const b = el('button', 'day-action' + (all ? ' is-done' : ''));
  b.appendChild(statusRing(all ? 'done' : 'pending'));
  const t = el('span');
  t.textContent = all ? 'Today logged' : 'Log today';
  b.appendChild(t);
  b.onclick = () => showPage('log');
  host.appendChild(b);
}

// Where the stats rail sits and how big it is, and the edit toolbar with it.
function applyRail() {
  $('#dashEditBar').classList.toggle('hidden', !dashEditing);
  const body = $('#page-dashboard .dash-body');
  body.dataset.railPos = state.settings.railPos;
  body.dataset.railSize = state.settings.railSize;
  $('#dashDisplay').onclick = (e) => {
    e.stopPropagation();
    openDisplayMenu(e.currentTarget, DISPLAY_DASH, renderDashboard);
  };
}

// The chosen text sizes, on every page that shows parts.
function applyPartText() {
  ['#dashGrid', '#page-project', '#page-workflow'].forEach((sel) => {
    const n = $(sel);
    if (!n) return;
    n.style.setProperty('--part-title', PART_TITLE_PX[state.settings.partTitleSize] + 'px');
    n.style.setProperty('--part-sub', PART_SUB_PX[state.settings.partSubSize] + 'px');
  });
}

/* ---- the Display menu ----
   How a page is shown, as opposed to what is on it. Each screen offers only the
   settings that change it; a choice applies at once and the menu stays open. */
const SIZE_CHOICES = () => PART_SIZES.map((v) => [v, v.toUpperCase()]);
const TEXT_GROUPS = () => [['Title size', 'partTitleSize', SIZE_CHOICES()], ['Subtitle size', 'partSubSize', SIZE_CHOICES()]];
const DUST_GROUP = () => ['Dust on untouched cards', 'showDust', [['on', 'On'], ['off', 'Off']],
  { get: () => (nwDustOn() ? 'on' : 'off'), set: (v) => { state.settings.showDust = v === 'on'; save(); } }];
const DISPLAY_DASH = () => [['Card order', 'partSort', PART_SORTS], ['Card view', 'cardView', CARD_VIEWS],
  ['When it cycles', 'cycleTitle', [['off', 'Days only'], ['on', 'Title and days']],
    { when: () => state.settings.cardView === 'cycle', get: () => (cycleTitle() ? 'on' : 'off'), set: (v) => { state.settings.cycleTitle = v === 'on'; save(); } }], ...TEXT_GROUPS(),
  ['Stats rail position', 'railPos', [['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']]],
  ['Rail size', 'railSize', [['sm', 'S'], ['md', 'M'], ['lg', 'L']]],
  ['Needs you now', 'showNeeds', [['on', 'On'], ['off', 'Off']],
    { get: () => (nwOn() ? 'on' : 'off'), set: (v) => { state.settings.showNeeds = v === 'on'; save(); } }],
  ['Master caution', 'showCaution', [['on', 'On'], ['off', 'Off']],
    { get: () => (mcOn() ? 'on' : 'off'), set: (v) => { state.settings.showCaution = v === 'on'; save(); } }], DUST_GROUP()];
const DISPLAY_PROJECT = () => [['Card order', 'partSort', PART_SORTS], ...TEXT_GROUPS(), DUST_GROUP()];
const DISPLAY_BOARD = () => [['Sort', 'workflowSort', BOARD_SORTS], ...TEXT_GROUPS(), DUST_GROUP()];

function openDisplayMenu(anchor, groups, redraw) {
  if (tileMenu && tileMenuAnchor === anchor) { closeTileMenus(true); return; }
  closeTileMenus();
  wireTileMenus();
  const menu = el('div', 'tile-menu display-menu');
  menu.setAttribute('role', 'menu');
  // a theme may add groups of its own, which say where their value lives
  const extra = typeof ThemeKit !== 'undefined' ? ThemeKit.groups() : [];
  const asked = [];                            // groups that only count while another choice is on
  const settle = () => { asked.forEach((ask) => ask()); place(); };
  [...groups(), ...extra].forEach(([name, key, choices, store]) => {
    const read = () => (store ? store.get() : state.settings[key]);
    const heading = menu.appendChild(el('div', 'tile-menu-h'));
    heading.textContent = name;
    const row = menu.appendChild(el('div', 'wm'));
    if (store && store.when) asked.push(() => { heading.hidden = row.hidden = !store.when(); });
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', name);
    choices.forEach(([value, label]) => {
      const b = row.appendChild(el('button', 'wm-btn'));
      b.type = 'button';
      b.textContent = label;
      b.dataset.set = key + ':' + value;
      b.setAttribute('role', 'menuitemradio');
      const mark = () => [...row.children].forEach((n) => {
        const on = n.dataset.set === key + ':' + read();
        n.classList.toggle('on', on);
        n.setAttribute('aria-checked', String(on));
      });
      b.onclick = () => {
        if (store) store.set(value);
        else { state.settings[key] = value; save(); }
        redraw(); mark(); settle();
      };
      if (choices[choices.length - 1][0] === value) mark();
    });
  });
  document.body.appendChild(menu);
  tileMenu = menu;
  tileMenuAnchor = anchor;
  menuReturn = returnPoint(anchor);
  const a = anchor.getBoundingClientRect(), pad = 8;
  function place() {
    menu.style.top = Math.max(pad, Math.min(a.bottom + 4, window.innerHeight - menu.offsetHeight - pad)) + 'px';
    menu.style.left = Math.max(pad, Math.min(a.left, window.innerWidth - menu.offsetWidth - pad)) + 'px';
  }
  settle();
  growFrom(menu, (a.left + a.right) / 2, a.top);
  menu.querySelector('button.on, button').focus({ preventScroll: true });
}

function displayButton(groups, redraw) {
  const b = el('button', 'due-toggle display-btn');
  b.type = 'button';
  b.dataset.key = 'display';
  b.textContent = 'Display';
  b.setAttribute('aria-haspopup', 'menu');
  b.onclick = (e) => { e.stopPropagation(); openDisplayMenu(b, groups, redraw); };
  return b;
}

/* ---- the counts in a page's header ----
   How many open parts stand where: a small plate for each status, in the widest
   gap between the header's own things. They lie over the header, so they never
   move it, and the pressing ones come first when there is no room for all. Each
   theme draws the plates in its own stylesheet. */
const COUNTS = ['black', 'red', 'orange', 'yellow', 'blue', 'green', 'none'];
const COUNTS_SPACE = 24;                       // clear on both sides of the row
let countsRow = null, countsSign = '', countsHead = null, countsQueued = 0;
function queueCounts() { if (!countsQueued) countsQueued = requestAnimationFrame(drawCounts); }
// letters that load late, a button that comes or goes, a theme that moves the title
const countsMoved = new ResizeObserver(queueCounts);
document.fonts.addEventListener('loadingdone', () => { countsSign = ''; queueCounts(); });

// from where to where, and how far down the middle is, inside the header
function countsGap(page, head) {
  const last = [...head.querySelectorAll('.due-toggle')].filter((n) => n.offsetWidth).pop();
  if (!last) return null;
  const middle = (n) => n.offsetTop + n.offsetHeight / 2, y = middle(last);
  const things = [...head.children].filter((n) => n !== countsRow && n.offsetWidth && !n.classList.contains('od-pop'));
  const inRow = things.filter((n) => Math.abs(middle(n) - y) < 16);
  const ends = inRow.map((n) => {
    const x = n.offsetLeft + Math.round(new DOMMatrixReadOnly(getComputedStyle(n).transform).m41);   // a centred title is shifted
    return [x, x + n.offsetWidth];
  }).sort((a, b) => a[0] - b[0]);
  const inset = Math.round(head.getBoundingClientRect().left - page.getBoundingClientRect().left);
  ends.push([page.clientWidth - inset]);
  const gaps = ends.slice(1).map(([x], i) => [ends[i][1] + COUNTS_SPACE, x - COUNTS_SPACE]);
  const [from, to] = gaps.reduce((best, gap) => (gap[1] - gap[0] > best[1] - best[0] ? gap : best));
  return { from, to, y, others: things.filter((n) => !inRow.includes(n)) };
}

function drawCounts() {
  countsQueued = 0;
  const page = ['dashboard', 'workflow', 'project'].includes(currentPage) && $('#page-' + currentPage);
  const head = page && page.querySelector('.dash-top, .wf-bar, .proj-top');
  const gap = head && countsGap(page, head);
  if (!gap) return;
  if (head !== countsHead) {
    countsHead = head;
    countsMoved.disconnect();
    [head, ...head.children].forEach((n) => { if (n !== countsRow) countsMoved.observe(n); });
  }
  const { from, to, y, others } = gap, n = {};
  openParts().forEach((t) => {
    if (currentPage === 'project' && t.parentId !== currentProjectId) return;
    const { key } = statusOf(t);
    n[key] = (n[key] || 0) + 1;
  });
  // nothing new: leave the page alone
  const sign = [document.body.dataset.theme, currentPage, from, to, y, ...COUNTS.map((key) => n[key] || 0)].join();
  if (sign === countsSign && (!countsRow.firstChild || countsRow.parentNode === head)) return;
  countsSign = sign;
  if (!countsRow) {
    countsRow = el('ul', 'counts');
    countsRow.setAttribute('aria-label', 'Parts by status');
  }
  const plates = to > from ? COUNTS.filter((key) => n[key]).map((key) => {
    const li = el('li', 'k-' + key);
    li.appendChild(el('b')).textContent = n[key];
    li.appendChild(el('span')).textContent = STATUS_LABEL[key] || 'No dates';
    return li;
  }) : [];
  countsRow.replaceChildren(...plates);
  if (!plates.length) { countsRow.remove(); return; }
  countsRow.style.cssText = `left:${from}px;right:${head.clientWidth - to}px;top:${y}px`;
  if (countsRow.parentNode !== head) head.appendChild(countsRow);
  // as many as there is room for, the pressing ones first
  const style = getComputedStyle(countsRow), between = parseFloat(style.columnGap) || 0, wide = plates.map((li) => li.offsetWidth + between);
  let room = to - from - (countsRow.offsetWidth - wide.reduce((sum, w) => sum + w, -between));   // less the row's own frame
  plates.forEach((li, i) => { if ((room -= wide[i]) <= 0) li.remove(); });
  // a header on two lines may have something in the way, or too little under it: then none
  const box = countsRow.getBoundingClientRect(), under = head.nextElementSibling;
  const covers = others.map((o) => o.getBoundingClientRect())
    .some((o) => o.left < box.right && o.right > box.left && o.top < box.bottom - 1 && o.bottom > box.top + 1);
  if (covers || (under && under.getBoundingClientRect().top - box.bottom < parseFloat(style.getPropertyValue('--counts-clear')))) countsRow.replaceChildren();
  if (!countsRow.firstChild) countsRow.remove();
}

/* ---- the Days left and Blank views ----
   The details stay in place underneath, invisible, so a box is the same size in
   every view and showing them moves nothing. */
let revealedPart = null;                       // tapped open on a touch screen
const BLANK_MARK = { yellow: '?', red: '!', orange: '!', black: '!!!' };

function daysToEnd(part) {
  const end = endOf(part);
  if (part.done) return { big: '\u2713', small: 'done' };
  if (!end) return { big: '\u2013', small: 'no end date' };
  const n = daysBetween(todayKey(), end);
  if (n === 0) return { big: '0', small: 'due today' };
  const days = Math.abs(n) === 1 ? 'day' : 'days';
  return { big: String(Math.abs(n)), small: n > 0 ? days + ' left' : days + ' late' };
}

function faceFor(part, view) {
  const face = el('div', 'part-face');
  face.setAttribute('aria-hidden', 'true');
  if (view === 'days') {
    const d = daysToEnd(part);
    face.appendChild(el('b', 'face-big')).textContent = d.big;
    face.appendChild(el('span', 'face-small')).textContent = d.small;
    face.appendChild(el('span', 'face-name')).textContent = part.title;
    return face;
  }
  const state_ = cardState(part);
  // without dates the manual colour stands in: due asks, today insists
  const mark = state_ === null ? { due: '?', today: '!' }[upkeepOf(part)] : BLANK_MARK[state_];
  if (mark) face.appendChild(el('b', 'face-mark')).textContent = mark;
  return face;
}

function faceLabel(part) {
  const state_ = cardState(part), d = daysToEnd(part);
  const what = state_ || UPKEEP_LABEL[upkeepOf(part)];
  const when = part.done || !endOf(part) ? d.small : d.small === 'due today' ? d.small : d.big + ' ' + d.small;
  return [part.title, what, when].filter((x, i, a) => a.indexOf(x) === i).join(', ');
}

// Puts the view on a finished box. `act` is what a click would otherwise do.
function showAs(box, part, view) {
  box.classList.add('view-' + view);
  box.appendChild(faceFor(part, view));
  box.tabIndex = 0;
  box.setAttribute('role', 'button');
  box.setAttribute('aria-label', faceLabel(part));
  if (revealedPart === part.id) box.classList.add('revealed');
  const act = box.onclick;
  box.onclick = (e) => {
    // no hover on a touch screen: the first tap shows, the second acts
    if (e.pointerType === 'touch' && revealedPart !== part.id) {
      document.querySelectorAll('.part.revealed').forEach((n) => n.classList.remove('revealed'));
      revealedPart = part.id;
      box.classList.add('revealed');
      return;
    }
    if (act) act(e);
  };
  box.onkeydown = (e) => {
    if (e.target !== box || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    openPart(part.id);
  };
}

/* ---- the Cycle view ----
   A card fades from its checklist into the days it has left, and back again; its
   title goes too, or stays above them if the owner says so. One slow timer turns every card together, and the
   words are measured as they are about to show, so they fit whatever a theme drew.
   The state is a data attribute: themes redraw on a class, and nothing here needs it. */
const CYCLE_FIRST = 2500, CYCLE_STEPS = 7000, CYCLE_DAYS = 4500;
let cycleTimer = 0;

// the words before the count, the count, the words after; null when no date says
function countdown(part) {
  const start = startOf(part), end = endOf(part), today = todayKey();
  const days = (n) => n + (n === 1 ? ' day' : ' days');
  if (part.done) return null;
  if (start && !part.startedOn) {
    const away = daysBetween(today, start);
    return away > 1 ? ['Starts in', days(away), ''] : away === 1 ? ['Starts', 'tomorrow', '']
      : away === 0 ? ['Starts', 'today', ''] : ['Start', days(-away), 'late'];
  }
  if (!end) return null;
  const left = daysBetween(today, end);
  return left > 0 ? ['', days(left), 'left'] : left === 0 ? ['Ends', 'today', ''] : ['', days(-left), 'over'];
}

function addCountdown(box, part) {
  const words = countdown(part);
  if (!words) return;
  const host = el('div', 'part-when');
  host.setAttribute('aria-hidden', 'true');      // the card's own words say it already
  const line = host.appendChild(el('div', 'when-words'));
  words.forEach((text, i) => { if (text) line.appendChild(el(i === 1 ? 'b' : 'span')).textContent = text; });
  box.classList.add('has-when');
  box.appendChild(host);
}

// The title goes with the rest unless the owner keeps it.
const cycleTitle = () => state.settings.cycleTitle === true;

// In the name's own lettering, over the whole card, or between the name and the row
// of steps when the title stays. One size across a project, on one line or stacked.
function placeCountdowns() {
  const alone = !cycleTitle();
  const jobs = [...document.querySelectorAll('#dashGrid .part.has-when')].map((box) => {
    const host = box.querySelector(':scope > .part-when'), name = box.querySelector('.part-name');
    return { box, host, line: host.firstChild, name, css: getComputedStyle(name) };
  });
  jobs.forEach(({ host, line, css }) => {
    host.style.color = css.color;
    host.dataset.lines = 1;
    Object.assign(line.style, { fontSize: '20px', fontFamily: css.fontFamily, fontWeight: css.fontWeight, letterSpacing: css.letterSpacing,
      textTransform: css.textTransform, textShadow: css.textShadow });
  });
  jobs.forEach((job) => {
    const { box, line, name, css } = job, card = box.getBoundingClientRect(), k = card.width / box.offsetWidth || 1;
    const px = (v) => parseFloat(v) || 0, at = (sel) => { const n = box.querySelector(':scope > ' + sel); return n && n.offsetHeight ? n : null; };
    // where a piece starts inside the card, whatever a theme has positioned in between
    const from = (n, side) => { let sum = 0; for (; n && n !== box; n = n.offsetParent) sum += n[side]; return sum; };
    const top = at('.part-top') || name, steps = at('.part-steps'), meta = at('.part-meta');   // some themes unwrap the top row
    const own = getComputedStyle(box), edge = (v) => own.getPropertyValue(v).trim();   // a theme may give the words more of the card
    job.x = from(name, 'offsetLeft') + px(css.paddingLeft);
    const above = from(name, 'offsetTop');
    job.y = alone ? 5 : above + name.offsetHeight;
    job.w = top.offsetLeft + top.offsetWidth - (top === name ? 0 : px(getComputedStyle(top).paddingRight)) - job.x;
    if (edge('--when-right')) job.w = box.clientWidth - px(edge('--when-right')) - job.x;
    const floor = steps && steps.offsetTop > job.y ? steps.offsetTop : 0;
    const kept = px(getComputedStyle(job.host).paddingBottom);        // room a theme keeps for what it draws along the foot
    if (kept || alone) job.h = box.clientHeight - (kept || 5) - job.y;
    else if (edge('--when-bottom')) job.h = box.clientHeight - px(edge('--when-bottom')) - job.y;
    else job.h = (floor || Math.max(meta ? meta.offsetTop + meta.offsetHeight : 0, box.clientHeight - Math.max(3, above))) - job.y;
    // widths for each pixel of lettering; the side words never drop under 11px, as in the style sheet
    const words = [...line.children].map((n) => ({ wide: n.getBoundingClientRect().width / k / px(getComputedStyle(n).fontSize), side: n.tagName !== 'B' }));
    const width = ({ wide, side }, size) => wide * (side ? Math.min(size, Math.max(size * .62, 11)) : size);
    const most = alone ? 56 : Math.max(20, px(css.fontSize) * 1.7);
    const largest = (fits) => { for (let size = most; size >= 11; size -= .5) if (fits(size)) return size; return 0; };
    const row = (set) => largest((size) => size <= job.h + 1 && set.reduce((sum, word) => sum + width(word, size), .28 * size * (set.length - 1)) <= job.w - 1);
    job.one = row(words);
    job.two = largest((size) => size * 1.08 + Math.max(size * .62, 11) * (words.length - 1) <= job.h && words.every((word) => width(word, size) <= job.w - 1));
    job.last = row(words.filter((word, i) => i || !word.side)) || 11;    // no room at all: the first word goes, and the count still says it
  });
  new Set(jobs.map((job) => job.box.parentNode)).forEach((tile) => {
    const mine = jobs.filter((job) => job.box.parentNode === tile);
    // a card with unusually long words keeps its own smaller size
    const even = (key) => { const all = mine.map((job) => job[key]).sort((a, b) => a - b), usual = all[all.length >> 1] * .7; return all.find((size) => size >= usual); };
    const one = even('one'), two = even('two'), stack = alone && two > one * 1.15;
    mine.forEach((job) => {
      let lines = stack || (job.one < 14 && job.two > job.one + 1.5) ? 2 : 1;
      if (!(lines === 2 ? job.two : job.one)) lines = job.two ? 2 : job.one ? 1 : 'cut';
      const size = lines === 'cut' ? job.last : lines === 2 ? Math.min(job.two, stack ? two : job.two) : Math.min(job.one, one || job.one);
      Object.assign(job.host.style, { left: job.x + 'px', top: job.y + 'px', width: job.w + 'px', height: job.h + 'px' });
      job.line.style.fontSize = size + 'px';
      job.host.dataset.lines = lines;
    });
  });
}

function turnCards() {
  const grid = $('#dashGrid');
  if (!document.hidden && grid.offsetParent) {
    if (grid.dataset.when) delete grid.dataset.when;
    else { placeCountdowns(); grid.dataset.when = 'days'; }
  }
  cycleTimer = setTimeout(turnCards, grid.dataset.when ? CYCLE_DAYS : CYCLE_STEPS);
}

// after every draw of the dashboard
function cycleCards() {
  const grid = $('#dashGrid');
  if (state.settings.cardView !== 'cycle' || dashEditing || !grid.querySelector('.has-when')) {
    clearTimeout(cycleTimer);
    cycleTimer = 0;
    ['when', 'cycle', 'alone'].forEach((key) => delete grid.dataset[key]);
    return;
  }
  grid.dataset.cycle = '';
  grid.toggleAttribute('data-alone', !cycleTitle());
  if (grid.dataset.when) requestAnimationFrame(placeCountdowns);   // redrawn while the days are up
  if (!cycleTimer) cycleTimer = setTimeout(turnCards, CYCLE_FIRST);
}
window.addEventListener('resize', () => { if ($('#dashGrid').dataset.when) requestAnimationFrame(placeCountdowns); });
document.addEventListener('pointerdown', (e) => {
  if (!revealedPart || (e.target.closest && e.target.closest(`.part[data-part="${CSS.escape(revealedPart)}"]`))) return;
  revealedPart = null;
  document.querySelectorAll('.part.revealed').forEach((n) => n.classList.remove('revealed'));
}, true);

/* ===================== metric inbox ===================== */
// Readings handed over by another tool (in practice Claude) as JSON dropped in
// .inbox/. Shape, all fields but `entries` optional:
//   { "date": "2026-12-20", "entries": { "Sleep": 420, "Mood": 6, "Gym": true } }
// `entries` may also be an array of { metric, value, date, note }.
// Matching is by name, case- and space-insensitive. A name we cannot resolve is
// reported rather than guessed at or turned into a new metric: silently
// inventing a metric from a typo would quietly fork someone's history.

const normName = (s) => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ');

const YES = ['yes', 'y', 'true', 'done', 'ok'];
const NO = ['no', 'n', 'false', 'skip', 'skipped', 'missed'];
const isYesNo = (raw) => typeof raw === 'boolean'
  || YES.includes(String(raw).trim().toLowerCase())
  || NO.includes(String(raw).trim().toLowerCase());

function coerceInboxValue(metric, raw) {
  // "done" only means something for a done/not metric. Letting it through for a
  // duration stored 1, so a day of deep work that was merely marked complete
  // became "1 min" on the dashboard -- a figure that looks like data and is not.
  if (isYesNo(raw)) return metric.kind === 'bool' ? (raw === true || YES.includes(String(raw).trim().toLowerCase()) ? 1 : 0) : null;
  if (metric.kind === 'time') {
    const v = typeof raw === 'number' ? raw
      : /^\s*\d{1,2}:\d{2}\s*$/.test(String(raw)) ? parseMetricInput(metric, String(raw).trim())
      : /^\s*\d+(\.\d+)?\s*$/.test(String(raw)) ? Number(raw) : null;
    return v !== null && v >= 0 && v < 24 ? v : null;
  }
  if (typeof raw === 'number') return raw;
  const t = String(raw == null ? '' : raw).trim().toLowerCase();
  if (!t) return null;
  // "7h30", "7h", "90m", "1:30" for durations; plain numbers otherwise
  if (metric.kind === 'duration') {
    let m = t.match(/^(\d+(?:\.\d+)?)\s*h(?:ours?)?\s*(\d+)?\s*m?(?:ins?|inutes?)?$/);
    if (m) return Math.round(parseFloat(m[1]) * 60 + (m[2] ? parseInt(m[2], 10) : 0));
    m = t.match(/^(\d+):(\d{1,2})$/);
    if (m) return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
    m = t.match(/^(\d+(?:\.\d+)?)\s*m(?:ins?|inutes?)?$/);
    if (m) return Math.round(parseFloat(m[1]));
  }
  const n = parseFloat(t.replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

// An explicit `metrics` block declares metrics to create if missing. This is
// not the same as inventing one from an unmatched name in `entries`: that is
// still refused, because a typo there would fork a series in two. A declaration
// is deliberate, names the kind, and is how a dashboard gets set up in one go.
// Existing metrics are left alone -- a declaration never rewrites one, so
// re-applying the same file cannot silently change a kind under live readings.
function declareMetrics(list) {
  const made = [], kept = [];
  if (!Array.isArray(list)) return { made, kept };
  const byName = new Map(activeMetrics().map((m) => [normName(m.name), m]));
  list.filter((d) => d && typeof d === 'object').forEach((d) => {
    const name = String(d.name == null ? '' : d.name).trim().slice(0, METRIC_NAME_MAX);
    if (!name) return;
    if (byName.has(normName(name))) {
      // like a part's upkeep, the display unit is adopted on re-sending
      const have = byName.get(normName(name));
      if (have.kind === 'duration' && DUR_UNITS.includes(d.durUnit)) have.durUnit = d.durUnit;
      kept.push(name);
      return;
    }
    const kind = METRIC_KINDS.includes(d.kind) ? d.kind : 'number';
    const used = (state.metrics || []).map((m) => m.color);
    const color = METRIC_COLORS.find((c) => !used.includes(c))
      || METRIC_COLORS[used.length % METRIC_COLORS.length];
    const m = {
      id: uid(), name, kind,
      unit: kind === 'duration' ? 'min'
        : (kind === 'bool' || kind === 'scale' || kind === 'time') ? ''
        : String(d.unit == null ? '' : d.unit).trim().slice(0, METRIC_UNIT_MAX),
      ...(kind === 'duration' ? { durUnit: DUR_UNITS.includes(d.durUnit) ? d.durUnit : 'min' } : {}),
      min: kind === 'scale' ? (Number.isFinite(Number(d.min)) ? Number(d.min) : SCALE_FLOOR) : null,
      max: kind === 'scale' ? (Number.isFinite(Number(d.max)) ? Number(d.max) : SCALE_CEIL) : null,
      target: Number.isFinite(Number(d.target)) ? Number(d.target) : null,
      color, order: (state.metrics || []).length, archived: false
    };
    state.metrics.push(m);
    byName.set(normName(name), m);
    made.push(name);
  });
  return { made, kept };
}

// A `charts` block builds dashboard charts by metric name. Anything it cannot
// resolve is dropped by migrate() anyway, so this only has to be honest about
// what it managed to build.
function declareCharts(list) {
  const made = [];
  if (!Array.isArray(list)) return made;
  const byName = new Map(activeMetrics().map((m) => [normName(m.name), m]));
  const existing = new Set((state.settings.dashCharts || []).map((c) => c.title));
  list.filter((c) => c && typeof c === 'object').forEach((c) => {
    const ids = (Array.isArray(c.metrics) ? c.metrics : [])
      .map((n) => byName.get(normName(n))).filter(Boolean)
      .map((m) => m.id).slice(0, CHART_MAX_SERIES);
    if (!ids.length) return;
    const title = String(c.title == null ? '' : c.title).slice(0, CHART_TITLE_MAX);
    if (title && existing.has(title)) return;      // re-applying must not duplicate
    state.settings.dashCharts.push({
      id: uid(), title,
      type: CHART_TYPES.includes(c.type) ? c.type : 'line',
      range: CHART_RANGES.some(([r]) => r === c.range) ? c.range : '7d',
      agg: CHART_AGGS.includes(c.agg) ? c.agg : 'avg',
      size: CHART_SIZES.includes(c.size) ? c.size : 'sm',
      metricIds: ids, order: (state.settings.dashCharts || []).length
    });
    if (title) existing.add(title);
    made.push(title || ids.length + ' series');
  });
  return made;
}

// Projects arrive as a name plus the parts they break into, and each part may
// list its steps. That maps onto the three levels already in the model --
// project, sub-task, step -- so nothing new had to be stored.
function declareProjects(list) {
  const made = [];
  if (!Array.isArray(list)) return made;
  const catByName = new Map((state.categories || []).map((c) => [normName(c.name), c]));
  list.filter((d) => d && typeof d === 'object').forEach((d) => {
    const name = String(d.name == null ? '' : d.name).trim().slice(0, 60);
    if (!name) return;
    // Never a second project of the same name: re-applying must not duplicate.
    let proj = (state.projects || []).find((x) => normName(x.name) === normName(name));
    if (!proj) {
      const cat = catByName.get(normName(d.category)) || getCat(defaultCatId());
      const end = d.end || d.due || null;
      proj = addProject({ name, categoryId: cat && cat.id, deliverBy: end,
        startBy: partDatesProblem(null, d.start, end) ? null : d.start, note: d.note || '' });
      if (!proj) return;
      made.push(name);
    }
    (Array.isArray(d.parts) ? d.parts : []).forEach((part) => {
      const title = String((part && part.title) || part || '').trim();
      if (!title) return;
      const have = subtasksOf(proj.id).find((x) => normName(x.title) === normName(title));
      // A part that already exists is not re-made, but its upkeep is still
      // adopted: re-sending the file is how upkeep gets changed in bulk.
      if (have) {
        if (part && UPKEEP_STATES.indexOf(part.upkeep) >= 0) setUpkeep(have.id, part.upkeep);
        return;
      }
      addTask({
        title, categoryId: proj.categoryId, parentId: proj.id,
        weight: Number(part && part.weight) || 2,
        deliverBy: (part && (part.end || part.due)) || null,
        // a start after the end is left off rather than saved
        startBy: part && !partDatesProblem(proj, part.start, part.end || part.due) ? part.start : null,
        estDays: part && LENGTHS[part.length], startedOn: part && part.started,
        upkeep: part && part.upkeep,
        steps: (part && Array.isArray(part.steps)) ? part.steps.map((x) => ({ title: String(x) })) : []
      });
    });
  });
  return made;
}

function declareTasks(list) {
  const made = [];
  if (!Array.isArray(list)) return made;
  const catByName = new Map((state.categories || []).map((c) => [normName(c.name), c]));
  list.filter((d) => d && typeof d === 'object').forEach((d) => {
    const title = String(d.title == null ? '' : d.title).trim();
    if (!title) return;
    if ((state.tasks || []).some((t) => !t.done && normName(t.title) === normName(title))) return;
    const cat = catByName.get(normName(d.category));
    addTask({
      title, categoryId: cat && cat.id, weight: Number(d.weight) || 2,
      deliverBy: d.due || null, note: d.note || '',
      steps: Array.isArray(d.steps) ? d.steps.map((x) => ({ title: String(x) })) : []
    });
    made.push(title);
  });
  return made;
}

/* ---- projects.json and the `edits` list ----
   The app publishes its projects to a file, and accepts changes to them through
   the inbox. Every edit states the value wanted, never a toggle, so sending the
   same file twice changes nothing. Nothing can be deleted this way. */
function projectsSnapshot() {
  const placed = (state.settings.dashLayout || []).map((t) => t.id);
  const at = (p) => { const i = placed.indexOf('project:' + p.id); return i < 0 ? placed.length : i; };
  const list = (state.projects || []).slice().sort((a, b) => at(a) - at(b) || (a.order || 0) - (b.order || 0));
  return {
    writtenAt: new Date().toISOString(),
    projects: list.map((p) => ({
      id: p.id, name: p.name, category: (getCat(p.categoryId) || {}).name || null,
      due: p.deliverBy || null, start: p.startBy || null, end: p.deliverBy || null, note: p.note || '',
      parts: subtasksOf(p.id).map((t) => ({
        id: t.id, title: t.title, upkeep: upkeepOf(t), due: t.deliverBy || null, weight: t.weight,
        start: t.startBy || null, end: t.deliverBy || null, length: lengthName(t.estDays), started: t.startedOn || null,
        note: t.note || '', done: !!t.done,
        steps: stepsOf(t).map((s) => ({ id: s.id, title: s.title, done: !!s.done }))
      }))
    }))
  };
}

let projectsTimer = null;
function scheduleProjectsWrite() {
  if (projectsTimer || !window.goalAPI || !goalAPI.writeProjects) return;
  projectsTimer = setTimeout(() => {
    projectsTimer = null;
    if (loadFailed) return;                    // a blank default is not the owner's data
    try { goalAPI.writeProjects(JSON.stringify(projectsSnapshot(), null, 2)).catch(() => {}); }
    catch (e) { console.error('Goal Setter: projects.json not written', e); }
  }, 1000);
}

const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && !Number.isNaN(Date.parse(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
const isText = (v) => typeof v === 'string' && !!v.trim();
const LENGTHS = { '1d': 1, '1w': 7, '2w': 14 };
const lengthName = (days) => Object.keys(LENGTHS).find((k) => LENGTHS[k] === days) || '1w';
const partById = (id) => (state.tasks || []).find((t) => t.id === id && t.parentId && getProject(t.parentId));

// `set` for a part or a project: each field is checked on its own, so one bad
// value doesn't cost the others.
const PART_FIELDS = {
  title: isText, upkeep: (v) => UPKEEP_STATES.includes(v), due: (v) => v === null || isDay(v),
  weight: (v) => Number.isInteger(v) && v >= 1 && v <= 5, note: (v) => v === null || typeof v === 'string',
  done: (v) => typeof v === 'boolean',
  start: (v) => v === null || isDay(v), end: (v) => v === null || isDay(v),
  length: (v) => Object.prototype.hasOwnProperty.call(LENGTHS, v), started: (v) => v === null || isDay(v)
};
const PROJECT_FIELDS = { name: isText, due: PART_FIELDS.due, start: PART_FIELDS.start, end: PART_FIELDS.end, note: PART_FIELDS.note };
// `end` and `due` are the same date under two names
const endIn = (f) => (f.end !== undefined ? f.end : f.due);
function goodFields(set, rules, fail) {
  const out = {};
  if (!set || typeof set !== 'object' || Array.isArray(set)) { fail('"set" must be an object'); return out; }
  Object.entries(set).forEach(([k, v]) => {
    if (!Object.prototype.hasOwnProperty.call(rules, k)) fail(`unknown field "${k}"`);
    else if (!rules[k](v)) fail(`bad value for "${k}"`);
    else out[k] = typeof v === 'string' ? v.trim() : v;
  });
  return out;
}

const texts = (list, fail, what) => {
  if (!Array.isArray(list)) { fail(`"${what}" must be a list`); return []; }
  return list.filter((x) => { if (isText(x)) return true; fail(`bad value in "${what}"`); return false; }).map((x) => x.trim());
};

// listed ids first, in that order; anything unlisted keeps its place after them
function reorderBy(list, ids, fail) {
  if (!Array.isArray(ids)) { fail('the order must be a list of ids'); return list; }
  const byId = new Map(list.map((x) => [x.id, x]));
  const first = [];
  ids.forEach((id) => {
    if (!byId.has(id)) fail(`no item with id "${id}"`);
    else if (!first.includes(byId.get(id))) first.push(byId.get(id));
  });
  return first.concat(list.filter((x) => !first.includes(x)));
}

function editPart(e, fail) {
  const t = partById(e.part);
  if (!t) { fail('no part with that id'); return false; }
  const id = t.id;
  const now = () => findTask(id);
  const before = JSON.stringify(now());
  Object.keys(e).forEach((k) => {
    if (!['part', 'set', 'step', 'addSteps', 'removeSteps', 'stepOrder'].includes(k)) fail(`unknown field "${k}"`);
  });
  if (e.step !== undefined) {
    const s = stepsOf(now()).find((x) => x.id === e.step);
    if (!s) fail('no step with that id');
    else {
      const f = goodFields(e.set, { title: isText, done: PART_FIELDS.done }, fail);
      if (f.title !== undefined && f.title.slice(0, 120) !== s.title) {
        patchPart(id, { steps: stepsOf(now()).map((x) => (x.id === s.id ? { ...x, title: f.title } : x)) });
      }
      if (f.done !== undefined && f.done !== !!stepsOf(now()).find((x) => x.id === s.id).done) toggleStep(id, s.id);
    }
  } else if (e.set !== undefined) {
    const f = goodFields(e.set, PART_FIELDS, fail);
    const change = {};
    if (f.title !== undefined && f.title !== now().title) change.title = f.title;
    if (endIn(f) !== undefined && endIn(f) !== (now().deliverBy || null)) change.deliverBy = endIn(f);
    if (f.start !== undefined && f.start !== (now().startBy || null)) change.startBy = f.start;
    if (change.startBy !== undefined || change.deliverBy !== undefined) {
      const next = { startBy: now().startBy, deliverBy: now().deliverBy, ...change };
      const problem = partDatesProblem(getProject(now().parentId), next.startBy, next.deliverBy);
      if (problem) { fail(problem); delete change.startBy; delete change.deliverBy; }
    }
    if (f.length !== undefined && LENGTHS[f.length] !== now().estDays) change.estDays = LENGTHS[f.length];
    if (f.started !== undefined && f.started !== (now().startedOn || null)) setStarted(id, f.started);
    if (f.weight !== undefined && f.weight !== now().weight) change.weight = f.weight;
    if (f.note !== undefined && (f.note || '') !== (now().note || '')) change.note = f.note || '';
    if (Object.keys(change).length) patchPart(id, change);
    if (f.upkeep !== undefined && f.upkeep !== upkeepOf(now())) setUpkeep(id, f.upkeep);
    if (f.done !== undefined && f.done !== !!now().done) {
      // ticking a repeating part with a backlog only clears one missed day
      if (now().recurring) fail('a repeating part can only be ticked in the app');
      else toggleTask(id);
    }
  }
  if (e.addSteps !== undefined) {
    const next = stepsOf(now()).slice();
    texts(e.addSteps, fail, 'addSteps').forEach((title) => {
      const name = normName(title.slice(0, 120));
      if (next.some((s) => normName(s.title) === name)) return;
      if (next.length >= STEP_MAX) fail(`no room for "${title}": a part holds ${STEP_MAX} steps`);
      else next.push({ title, done: false });
    });
    if (next.length !== stepsOf(now()).length) patchPart(id, { steps: next });
  }
  if (e.removeSteps !== undefined) {
    const gone = texts(e.removeSteps, fail, 'removeSteps');
    gone.forEach((sid) => { if (!stepsOf(now()).some((s) => s.id === sid)) fail(`no step with id "${sid}"`); });
    const next = stepsOf(now()).filter((s) => !gone.includes(s.id));
    if (next.length !== stepsOf(now()).length) patchPart(id, { steps: next });
  }
  if (e.stepOrder !== undefined) {
    const next = reorderBy(stepsOf(now()), e.stepOrder, fail);
    if (next.map((s) => s.id).join() !== stepsOf(now()).map((s) => s.id).join()) patchPart(id, { steps: next });
  }
  return JSON.stringify(now()) !== before;
}

function editProject(e, fail, added) {
  const p = getProject(e.project);
  if (!p) { fail('no project with that id'); return false; }
  const look = () => JSON.stringify([getProject(p.id), subtasksOf(p.id)]);
  const before = look();
  Object.keys(e).forEach((k) => {
    if (!['project', 'set', 'addPart', 'partOrder'].includes(k)) fail(`unknown field "${k}"`);
  });
  if (e.set !== undefined) {
    const f = goodFields(e.set, PROJECT_FIELDS, fail);
    const change = {};
    if (f.name !== undefined && f.name.slice(0, 60) !== p.name) change.name = f.name;
    if (endIn(f) !== undefined && endIn(f) !== (p.deliverBy || null)) change.deliverBy = endIn(f);
    if (f.start !== undefined && f.start !== (p.startBy || null)) change.startBy = f.start;
    if (change.startBy !== undefined || change.deliverBy !== undefined) {
      const next = { startBy: p.startBy, deliverBy: p.deliverBy, ...change };
      const problem = projectDatesProblem(p.id, next.startBy, next.deliverBy);
      if (problem) { fail(problem); delete change.startBy; delete change.deliverBy; }
    }
    if (f.note !== undefined && (f.note || '') !== (p.note || '')) change.note = f.note || '';
    if (Object.keys(change).length) updateProject(p.id, change);
  }
  if (e.addPart !== undefined) {
    const d = e.addPart && typeof e.addPart === 'object' ? e.addPart : {};
    const { title, steps, ...rest } = d;
    if (!isText(title)) fail('"addPart" needs a title');
    else if (!subtasksOf(p.id).some((t) => normName(t.title) === normName(title))) {
      const rules = { ...PART_FIELDS };
      delete rules.title; delete rules.done;
      const f = goodFields(rest, rules, fail);
      const problem = partDatesProblem(p, f.start, endIn(f));
      if (problem) fail(problem);
      const made = problem ? null : addTask({
        title: title.trim(), categoryId: p.categoryId, parentId: p.id, weight: f.weight || 2,
        deliverBy: endIn(f) || null, startBy: f.start, estDays: LENGTHS[f.length], startedOn: f.started, note: f.note || '', upkeep: f.upkeep,
        steps: steps === undefined ? [] : texts(steps, fail, 'steps')
      });
      if (made) added.push(made.id);
    }
  }
  if (e.partOrder !== undefined) {
    const was = subtasksOf(p.id);
    const next = reorderBy(was, e.partOrder, fail);
    if (next.map((t) => t.id).join() !== was.map((t) => t.id).join()) {
      next.forEach((t, i) => { t.order = i; });
      afterChange();
    }
  }
  return look() !== before;
}

// `undo` collects a copy of each project before its first change, plus the ids
// of any parts made, across every file taken in one go.
function applyEdits(list, undo) {
  const out = { applied: 0, skipped: [] };
  if (!Array.isArray(list)) { out.skipped.push({ edit: null, why: '"edits" must be a list' }); return out; }
  list.forEach((e) => {
    const fail = (why) => out.skipped.push({ edit: e, why });
    if (!e || typeof e !== 'object' || (e.part === undefined) === (e.project === undefined)) {
      fail('name exactly one of "part" or "project"');
      return;
    }
    const pid = e.part !== undefined ? (partById(e.part) || {}).parentId : (getProject(e.project) || {}).id;
    let copy = null;
    if (pid && !undo.projects.has(pid)) copy = JSON.stringify({ project: getProject(pid), parts: subtasksOf(pid) });
    let changed = false;
    try { changed = e.part !== undefined ? editPart(e, fail) : editProject(e, fail, undo.added); }
    catch (err) { fail(String(err.message || err)); }
    if (!changed) return;
    out.applied++;
    undo.count++;
    if (copy) undo.projects.set(pid, copy);
  });
  return out;
}

function undoEdits(undo) {
  state.tasks = state.tasks.filter((t) => !undo.added.includes(t.id));
  undo.projects.forEach((json, pid) => {
    const { project, parts } = JSON.parse(json);
    state.projects = state.projects.map((p) => (p.id === pid ? project : p));
    const was = new Map(parts.map((t) => [t.id, t]));
    state.tasks = state.tasks.map((t) => was.get(t.id) || t);
  });
  afterChange();
  renderDashboard();
}

function parseInboxPayload(text, undo) {
  let data;
  try { data = JSON.parse(text); } catch (e) { return { error: 'not valid JSON: ' + e.message }; }
  if (!data || typeof data !== 'object') return { error: 'top level must be an object' };
  const declared = declareMetrics(data.metrics);
  const builtCharts = declareCharts(data.charts);
  const builtProjects = declareProjects(data.projects);
  const builtTasks = declareTasks(data.tasks);
  const edits = data.edits === undefined ? null : applyEdits(data.edits, undo);
  // A file that only declares things is complete in itself. Judge it on having
  // declared something, not on having made something new: applying the same
  // setup twice is a no-op, not a failure.
  if (!data.entries && (data.metrics || data.charts || data.projects || data.tasks || edits)) {
    return { applied: [], skipped: [], declared, builtCharts, builtProjects, builtTasks, edits, setupOnly: true };
  }
  const fallbackDate = typeof data.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.date)
    ? data.date : todayKey();
  let rows = [];
  if (Array.isArray(data.entries)) {
    rows = data.entries.filter((e) => e && typeof e === 'object')
      .map((e) => ({ name: e.metric != null ? e.metric : e.name, value: e.value,
        date: e.date, note: e.note }));
  } else if (data.entries && typeof data.entries === 'object') {
    rows = Object.entries(data.entries).map(([name, value]) => ({ name, value }));
  } else {
    return { error: 'no "entries" object or array', edits };
  }

  if (!rows.length) return { error: '"entries" is empty', edits };

  const byName = new Map(activeMetrics().map((m) => [normName(m.name), m]));
  const applied = [], skipped = [];
  rows.forEach((r) => {
    const metric = byName.get(normName(r.name));
    if (!metric) { skipped.push({ name: String(r.name), why: 'no metric with that name' }); return; }
    const date = typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : fallbackDate;
    // Refuse the future outright: a wrong date silently overwrites the wrong day.
    if (date > todayKey()) { skipped.push({ name: metric.name, why: 'date is in the future' }); return; }
    const v = coerceInboxValue(metric, r.value);
    if (v === null) {
      skipped.push({ name: metric.name, why: isYesNo(r.value)
        ? `"${r.value}" needs a done/not metric; this one is a ${metric.kind}`
        : 'could not read the value' });
      return;
    }
    applied.push({ metric, date, value: v, note: typeof r.note === 'string' ? r.note : '' });
  });
  return { applied, skipped, declared, builtCharts, builtProjects, builtTasks, edits };
}

// focus and the timer can both ask at once; a second pass would re-read files
let ingesting = false;
async function ingestInbox(announce) {
  if (ingesting) return null;
  ingesting = true;
  try {
    // offline, the pull may never answer; don't hold the inbox for ever
    await Promise.race([cloudSettled, new Promise((r) => setTimeout(r, 20000))]);
    return await takeInbox(announce);
  } finally { ingesting = false; }
}

async function takeInbox(announce) {
  if (!window.goalAPI || !goalAPI.inboxRead) return null;
  let files = [];
  try { files = await goalAPI.inboxRead(); } catch (e) { return null; }
  if (!files.length) return null;

  let wrote = 0, failedFiles = 0, madeMetrics = 0, madeCharts = 0, madeOther = 0;
  const allSkipped = [];
  const undo = { projects: new Map(), added: [], count: 0 };
  for (const f of files) {
    const nothing = (why) => ({ applied: 0, skipped: [{ edit: null, why }] });
    if (f.error) { failedFiles++; await goalAPI.inboxArchive(f.file, false, nothing(f.error)); continue; }
    const res = parseInboxPayload(f.json, undo);
    const edits = res.edits || { applied: 0, skipped: [] };
    edits.skipped.forEach((s) => allSkipped.push({ name: 'edit', why: s.why }));
    if (res.error) {
      failedFiles++;
      allSkipped.push({ name: f.file, why: res.error });
      await goalAPI.inboxArchive(f.file, false, { applied: edits.applied, skipped: [...edits.skipped, { edit: null, why: res.error }] });
      continue;
    }
    res.applied.forEach((a) => { setLog(a.metric.id, a.date, a.value, a.note); wrote++; });
    res.skipped.forEach((s) => allSkipped.push(s));
    const setup = res.setupOnly ? 1
      : ((res.declared && res.declared.made.length) || 0) + ((res.builtCharts || []).length);
    madeMetrics += (res.declared && res.declared.made.length) || 0;
    madeCharts += (res.builtCharts || []).length;
    madeOther += ((res.builtProjects || []).length) + ((res.builtTasks || []).length);
    // A file that resolved nothing is marked failed so it stands out in applied/.
    // Edits that change nothing are a re-send, which is fine.
    const ok = res.edits ? res.applied.length + edits.applied > 0 || !edits.skipped.length
      : res.applied.length > 0 || setup > 0;
    await goalAPI.inboxArchive(f.file, ok, {
      applied: res.applied.length + edits.applied,
      skipped: [...edits.skipped, ...res.skipped.map((s) => ({ edit: s.name, why: s.why }))]
    });
  }
  if (wrote || madeMetrics || madeCharts || madeOther || undo.count) { quiet(); save(); renderLog(); renderDashboard(); }
  // one toast for all the edits, shown even at launch so they can be undone
  if (undo.count) {
    const ids = [...undo.projects.keys()];
    const where = ids.length === 1 ? (getProject(ids[0]) || {}).name : `${ids.length} projects`;
    const extra = allSkipped.length ? ` \u00b7 ${allSkipped.length} skipped` : '';
    toast(`Claude changed ${undo.count} thing${undo.count > 1 ? 's' : ''} in ${where}${extra}`, 'Undo', () => undoEdits(undo));
    return { wrote, skipped: allSkipped.length, failedFiles, madeMetrics, madeCharts, madeOther, edited: undo.count };
  }

  if (announce !== false && (wrote || allSkipped.length || madeMetrics || madeCharts || madeOther)) {
    const bits = [];
    if (madeMetrics) bits.push(`${madeMetrics} metric${madeMetrics > 1 ? 's' : ''} created`);
    if (madeCharts) bits.push(`${madeCharts} chart${madeCharts > 1 ? 's' : ''} added`);
    if (madeOther) bits.push(`${madeOther} project/task${madeOther > 1 ? 's' : ''} added`);
    if (wrote) bits.push(`${wrote} reading${wrote > 1 ? 's' : ''} added`);
    if (allSkipped.length) bits.push(`${allSkipped.length} skipped`);
    toast(bits.join(' \u00b7 '), allSkipped.length ? 'Why?' : null,
      allSkipped.length ? () => alert(allSkipped.map((s) => `${s.name}: ${s.why}`).join('\n')) : null);
  }
  return { wrote, skipped: allSkipped.length, failedFiles, madeMetrics, madeCharts, madeOther };
}

function wireInbox() {
  if (!window.goalAPI || !goalAPI.inboxRead) return;   // PWA: no file access, sync brings the data
  ingestInbox(false);
  scheduleProjectsWrite();
  window.addEventListener('focus', () => ingestInbox());
  setInterval(() => ingestInbox(), 60000);
}

/* ===================== visual dashboard panels ===================== */
// These replace rows of sentences with marks you can read at a glance. The one
// word kept everywhere is the thing's own name: a status can be a colour, but
// "which task" cannot.

// A ring: empty = pending, filled with a tick = done, red = overdue.
function statusRing(stateName, tick) {
  // with something to click it is a button, so the keyboard can reach it
  const sp = el(tick ? 'button' : 'span', 'ring ring-' + stateName);
  if (tick) {
    sp.type = 'button';
    sp.setAttribute('aria-label', 'Done: ' + tick.title);
    sp.setAttribute('aria-pressed', String(stateName === 'done'));
    sp.onclick = tick.onclick;
  } else sp.setAttribute('aria-hidden', 'true');
  if (stateName === 'done') sp.textContent = '\u2713';
  else if (stateName === 'overdue') sp.textContent = '!';
  return sp;
}

function chipFor(t, stateName, label) {
  const chip = el('div', 'chip chip-' + stateName);
  const ring = statusRing(stateName, { title: t.title,
    onclick: (e) => { e.stopPropagation(); toggleTask(t.id); renderDashboard(); } });
  ring.title = stateName === 'done' ? 'Done \u2014 click to undo'
    : 'Pending \u2014 click to tick off';
  chip.appendChild(ring);
  const name = el('button', 'chip-name');
  name.type = 'button';
  name.textContent = label || t.title;
  name.title = t.title + (t.weight ? ` \u00b7 weight ${t.weight}` : '');
  name.onclick = () => openEditModal(t.id);
  chip.appendChild(name);
  if (t.weight > 3) chip.appendChild(el('span', 'chip-heavy')).title = 'heavy';
  return chip;
}

function renderTodayGrid() {
  const host = $('#dashNow');
  host.innerHTML = '';
  const now = dashboardNow();
  const doneToday = (state.tasks || []).filter((t) =>
    t.done && t.completedOn === todayKey() && catHasWeight(t.categoryId));

  const total = now.overdue.length + now.dueToday.length + doneToday.length;
  if (!total) {
    const ok = el('div', 'all-clear');
    ok.appendChild(statusRing('done'));
    ok.appendChild(el('span')).textContent = 'Nothing due';
    host.appendChild(ok);
    return;
  }
  // One count line, then marks. No per-row dates or categories: the colour of
  // the ring already says overdue, pending or done.
  const tally = el('div', 'tally');
  const add = (n, cls, word) => {
    if (!n) return;
    const b = el('span', 'tally-bit ' + cls);
    b.appendChild(el('i'));
    b.appendChild(document.createTextNode(`${n} ${word}`));
    tally.appendChild(b);
  };
  add(now.overdue.length, 'is-overdue', 'overdue');
  add(now.dueToday.length, 'is-pending', 'due');
  add(doneToday.length, 'is-done', 'done');
  host.appendChild(tally);

  const grid = el('div', 'chips');
  now.overdue.forEach((r) => grid.appendChild(chipFor(r.t, 'overdue')));
  now.dueToday.forEach((r) => grid.appendChild(chipFor(r.t, 'pending')));
  doneToday.forEach((t) => grid.appendChild(chipFor(t, 'done')));
  host.appendChild(grid);
}

// Seven bars instead of seven sentences. Height is the weight landing that day,
// so a heavy day is visible without reading anything.
function renderWeekStrip() {
  const host = $('#dashNext');
  host.innerHTML = '';
  const days = upcomingDays();
  const load = days.map(({ key, tasks, projects }) => ({
    key,
    weight: tasks.reduce((a, t) => a + (t.weight || 0), 0),
    count: tasks.length + projects.length,
    projects: projects.length
  }));
  const peak = Math.max(1, ...load.map((d) => d.weight));

  const strip = el('div', 'week-strip');
  load.forEach((d) => {
    const col = el('button', 'wk-col');
    col.type = 'button';
    col.title = `${prettyDate(d.key)} \u2014 ${d.count ? `${d.count} item${d.count > 1 ? 's' : ''}, weight ${d.weight}` : 'clear'}`;
    col.onclick = () => openDayModal(d.key);
    const barWrap = el('span', 'wk-bar');
    const fill = el('i');
    // Leave headroom at the top. Scaling the busiest day to the full box makes
    // a flat week of equal days read as seven maxed-out blocks.
    fill.style.height = d.weight ? Math.max(10, (d.weight / peak) * 82) + '%' : '4px';
    if (!d.weight) fill.classList.add('empty');
    if (d.projects) fill.classList.add('has-project');
    barWrap.appendChild(fill);
    col.appendChild(barWrap);
    const n = el('span', 'wk-n');
    n.textContent = d.count || '';
    col.appendChild(n);
    const lab = el('span', 'wk-d');
    lab.textContent = ['S', 'M', 'T', 'W', 'T', 'F', 'S'][weekdayOf(d.key)];
    col.appendChild(lab);
    strip.appendChild(col);
  });
  host.appendChild(strip);
}

// The objective, as a ring of progress plus the next thing to do.
function renderObjectivePanel() {
  const host = $('#dashObjective');
  if (!host) return;
  host.innerHTML = '';
  const p = getProject(state.settings.objectiveProject) || (state.projects || [])[0];
  if (!p) {
    host.appendChild(el('p', 'empty-hint')).textContent = 'No project chosen.';
    return;
  }
  const subs = subtasksOf(p.id);
  const open = subs.filter((t) => !t.done).sort((a, b) => compareDue(a, b) || b.weight - a.weight);
  const done = subs.length - open.length;
  const pct = subs.length ? Math.round((done / subs.length) * 100) : 0;

  const wrap = el('div', 'obj');
  const C = 2 * Math.PI * 26;
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('class', 'obj-ring tint-' + ((getCat(p.categoryId) || {}).color || 'gray'));
  svg.appendChild(svgEl('circle', { cx: 32, cy: 32, r: 26, class: 'obj-track' }));
  svg.appendChild(svgEl('circle', { cx: 32, cy: 32, r: 26, class: 'obj-fill',
    'stroke-dasharray': `${(pct / 100 * C).toFixed(1)} ${C.toFixed(1)}`,
    transform: 'rotate(-90 32 32)' }));
  const txt = svgEl('text', { x: 32, y: 37, 'text-anchor': 'middle', class: 'obj-pct' });
  txt.textContent = pct + '%';
  svg.appendChild(txt);
  wrap.appendChild(svg);

  const side = el('div', 'obj-side');
  const nm = el('div', 'obj-name');
  nm.textContent = p.name;
  side.appendChild(nm);
  if (open.length) {
    const next = el('div', 'obj-next');
    next.appendChild(statusRing(dueDateOf(open[0]) && dueDateOf(open[0]) < todayKey() ? 'overdue' : 'pending'));
    const b = el('button', 'chip-name');
    b.type = 'button';
    b.textContent = open[0].title;
    b.onclick = () => openEditModal(open[0].id);
    next.appendChild(b);
    side.appendChild(next);
    if (open.length > 1) {
      const more = el('div', 'obj-more');
      open.slice(1, 6).forEach((t) => {
        const d = el('span', 'obj-dot');
        d.title = t.title;
        if (dueDateOf(t) && dueDateOf(t) < todayKey()) d.classList.add('is-overdue');
        more.appendChild(d);
      });
      if (open.length > 6) more.appendChild(el('span', 'obj-rest')).textContent = `+${open.length - 6}`;
      side.appendChild(more);
    }
  } else if (subs.length) {
    const ok = el('div', 'obj-next');
    ok.appendChild(statusRing('done'));
    ok.appendChild(el('span')).textContent = 'Complete';
    side.appendChild(ok);
  } else {
    // No sub-tasks is not the same as all of them finished. Saying "Complete"
    // at 0% is a contradiction the eye catches immediately and trusts less.
    const none = el('div', 'obj-next');
    none.appendChild(statusRing('pending'));
    none.appendChild(el('span')).textContent = 'Nothing planned';
    side.appendChild(none);
  }
  wrap.appendChild(side);
  host.appendChild(wrap);
}

/* ===================== hold to confirm ===================== */
// Replaces confirm() on the destructive buttons. Press and hold: the button
// fills; let go early and it drains back and nothing happens. A mis-click
// cannot delete anything, and there is no dialog to dismiss by reflex -- which
// is how confirm() usually gets answered.
const HOLD_MS = 900;

function holdToConfirm(btn, onConfirm) {
  if (!btn || btn.dataset.hold === '1') return;
  btn.dataset.hold = '1';
  const idle = () => btn.dataset.idleLabel || 'Delete';
  let timer = null;

  const stop = () => {
    clearTimeout(timer); timer = null;
    btn.classList.remove('holding');
    btn.textContent = idle();
  };
  const begin = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    if (timer) return;
    // Reduced motion has no fill to watch, so there is nothing telling you how
    // long to keep pressing: fall back to a plain confirm.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (confirm(btn.dataset.confirm || 'Are you sure?')) onConfirm();
      return;
    }
    btn.dataset.idleLabel = btn.textContent;
    btn.classList.add('holding');
    btn.textContent = 'Hold\u2026';
    // The fill is a CSS transition and the commit is a timer, deliberately
    // independent. Driving the countdown from requestAnimationFrame looked
    // fine and then did nothing at all whenever the window was not actively
    // painting, because rAF is throttled then -- the button filled nowhere and
    // the delete never fired.
    timer = setTimeout(() => { timer = null; stop(); onConfirm(); }, HOLD_MS);
  };
  btn.addEventListener('pointerdown', begin);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) =>
    btn.addEventListener(ev, () => { if (timer) stop(); }));
  // Keyboard users get the dialog: holding a key is not discoverable.
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (confirm(btn.dataset.confirm || 'Are you sure?')) onConfirm();
    }
  });
}

/* ---- sidebar collapse ---- */
function applySidebar() {
  const off = !!state.settings.sidebarCollapsed;
  document.body.classList.toggle('side-collapsed', off);
  const b = $('#sidebarCollapse');
  if (b) {
    b.setAttribute('aria-expanded', off ? 'false' : 'true');
    b.title = off ? 'Expand sidebar' : 'Collapse sidebar';
  }
}
function wireSidebar() {
  wireDueToggle();
  wireAddSlot();
  $('#editToggle').onclick = () => {
    if (currentPage !== 'dashboard') showPage('dashboard');
    setDashEditing(!dashEditing);
  };
  const b = $('#sidebarCollapse');
  if (!b) return;
  b.onclick = () => {
    state.settings.sidebarCollapsed = !state.settings.sidebarCollapsed;
    save();
    applySidebar();
  };
  applySidebar();
}

/* ===================== ratings, anchors, task + project boxes ===================== */

// Everything rated out of ten on one chart: they share a scale, so they are
// genuinely comparable and belong together.
function renderRatings() {
  const host = $('#dashRatings');
  if (!host) return;
  host.innerHTML = '';
  const rated = activeMetrics().filter((m) => m.kind === 'scale');
  if (!rated.length) {
    host.appendChild(el('p', 'empty-hint')).textContent = 'No rated metrics yet.';
    return;
  }
  const end = tileWeekEnd('ratings');
  const series = rated.map((m) => ({ metric: m, points: metricSeries(m.id, 7, end) }));
  const { lo, hi } = chartBounds(series) || { lo: 1, hi: 10 };
  const W = 320, H = 132, pad = { l: 2, r: 6, t: 8, b: 16 };
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ch-svg', preserveAspectRatio: 'none' });
  const ticks = [hi, (hi + lo) / 2, lo].map((v, i) => {
    const y = pad.t + (i / 2) * (H - pad.t - pad.b);
    svg.appendChild(svgEl('line', { x1: pad.l, y1: y, x2: W - pad.r, y2: y, class: 'ch-grid' }));
    return [y / H, niceNum(v)];
  });
  drawLine(svg, series, { lo, hi }, W, H, pad);

  const days = el('div', 'rt-days');
  tileWeekDays('ratings').forEach((key) => {
    const d = el('span');
    d.textContent = dayNum(key);
    d.title = prettyDate(key);
    days.appendChild(d);
  });
  host.appendChild(chartFrame(svg, ticks, days));

  const legend = el('div', 'ch-legend');
  series.forEach((sr) => {
    const item = el('span', 'ch-leg');
    item.appendChild(el('i', 'tint-' + sr.metric.color));
    const last = sr.points[sr.points.length - 1].value;
    item.appendChild(document.createTextNode(
      sr.metric.name + (last === null ? '' : ` ${niceNum(last)}`)));
    legend.appendChild(item);
  });
  host.appendChild(legend);
}

// One bar per day, built from the anchors done that day stacked on top of each
// other. Height is how many you hit, each segment is that anchor's own colour,
// so a good day is a tall bar and you can see what it was made of.
function renderHabits() {
  const host = $('#dashHabits');
  if (!host) return;
  host.innerHTML = '';
  const bools = activeMetrics().filter((m) => m.kind === 'bool');
  if (!bools.length) {
    host.appendChild(el('p', 'empty-hint')).textContent = 'No done/not-done metrics yet.';
    return;
  }
  const days = tileWeekDays('habits');
  const H = 96;
  const strip = el('div', 'stack');
  // Seven over two rows: four, then three centred beneath the gaps between
  // them. An eight-cell grid with the last row offset by half a cell does it.
  strip.dataset.rows = '4-3';
  const wrap = el('div', 'stack-wrap');
  days.forEach((date) => {
    const col = el('button', 'st-col');
    col.type = 'button';
    const done = bools.filter((m) => logValue(m.id, date) === 1);
    const logged = bools.filter((m) => logValue(m.id, date) !== null).length;
    col.title = `${prettyDate(date)} \u2014 ${done.length} of ${bools.length}`
      + (logged ? '' : ' (nothing logged)');
    col.onclick = () => { logDay = date; showPage('log'); };
    const bar = el('span', 'st-bar');
    // Stack from the bottom up, one segment per anchor done.
    done.forEach((m) => {
      const seg = el('i', 'tint-' + m.color);
      seg.style.height = (H / bools.length) + 'px';
      seg.title = m.name;
      bar.appendChild(seg);
    });
    if (!done.length) {
      const empty = el('i', 'st-empty' + (logged ? '' : ' st-none'));
      bar.appendChild(empty);
    }
    col.appendChild(bar);
    const n = el('span', 'st-n');
    n.textContent = done.length || '';
    col.appendChild(n);
    const lab = el('span', 'st-d');
    lab.textContent = dayNum(date);
    col.appendChild(lab);
    strip.appendChild(col);
  });
  wrap.appendChild(strip);

  const key = el('div', 'st-key');
  bools.forEach((m) => {
    const item = el('span', 'st-keyitem');
    item.appendChild(el('i', 'tint-' + m.color));
    item.appendChild(document.createTextNode(m.name));
    key.appendChild(item);
  });
  wrap.appendChild(key);
  host.appendChild(wrap);
}

// A project is a bounding box; each of its parts is a box inside it showing
// the next step waiting in that part.
// how far a project has got: the ring by importance, the words by count
function projectRing(project, parts) {
  const pct = Math.round(projectProgress(project).pct);
  const wrap = el('span', 'pbox-done');
  wrap.title = pct + '% done, by importance';
  wrap.innerHTML = '<svg class="proj-ring" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8"/>'
    + `<circle class="v" cx="10" cy="10" r="8" pathLength="100" stroke-dasharray="${pct} 100"/></svg>`;
  wrap.appendChild(el('span')).textContent = `${parts.filter((t) => t.done).length} of ${parts.length} done`;
  return wrap;
}
function renderProjectBoxes() {
  const grid = $('#dashGrid');
  if (!grid) return;
  grid.querySelectorAll('[data-mod^="project:"]').forEach((n) => n.remove());
  sortedProjects().forEach((p) => {
    const colour = (getCat(p.categoryId) || {}).color || 'gray';
    const tile = el('section', 'dash-panel pbox tint-' + colour);
    tile.dataset.mod = 'project:' + p.id;
    const head = el('div', 'pbox-head');
    const nm = el('button', 'pbox-name');
    nm.type = 'button';
    nm.textContent = p.name;
    nm.onclick = () => goProject(p.id);
    head.appendChild(nm);
    const parts = shownParts(p.id);
    tile.appendChild(head);
    const inner = el('div', 'pbox-parts');
    if (!parts.length) inner.appendChild(el('p', 'empty-hint')).textContent = 'No parts yet.';
    else parts.forEach((part) => inner.appendChild(partBox(part)));
    if (parts.length) head.appendChild(projectRing(p, parts));
    tile.appendChild(inner);
    grid.appendChild(tile);
  });
}

// `screen` is the same box on the project screen: no due overlay, no edit-mode
// grip or drag data (its card carries those), and the name renames.
function partBox(part, { board = false } = {}) {
  const steps = stepsOf(part);
  const nextStep = steps.find((st) => !st.done);
  const colour = cardState(part);
  const box = el('div', 'part stat-' + statusOf(part).key + (part.done ? ' is-done' : ''));
  if (colour && colour !== 'done') box.dataset.state = colour;

  const top = box.appendChild(el('div', 'part-top'));
  top.appendChild(el('span', 'part-name')).textContent = part.title;
  top.appendChild(importanceBars(part.weight));

  // what is actually next; its box ticks that step, never the part
  const line = box.appendChild(el('div', 'part-line'));
  if (nextStep && !part.done) {
    const tick = line.appendChild(el('input', 'part-tick'));
    tick.type = 'checkbox';
    tick.disabled = dashEditing;
    tick.setAttribute('aria-label', 'Done: ' + nextStep.title);
    tick.onclick = (e) => e.stopPropagation();
    tick.onchange = () => thenResort(part.id, () => tickStep(part.id, nextStep.id));
  }
  const next = line.appendChild(el('span', 'part-next'));
  next.textContent = part.done ? 'Done' : nextStep ? nextStep.title : steps.length ? 'All steps done' : 'No steps yet';

  const meta = box.appendChild(el('div', 'part-meta'));
  meta.appendChild(statusPill(part));
  meta.appendChild(el('span', 'part-time')).textContent = timeLeft(part);
  if (steps.length) {
    const prog = box.appendChild(el('div', 'part-steps'));
    steps.forEach((st) => { prog.appendChild(el('i', st.done ? 'on' : '')).title = st.title; });
  }

  // a click opens the part; in edit mode a card only drags
  if (!dashEditing) {
    box.onclick = (e) => {
      if (e.target.closest('input') || Date.now() - draggedAt < 300) return;
      openPart(part.id);
    };
    if (!board) {
      box.tabIndex = 0;
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', part.title + ', ' + statusOf(part).label);
      box.onkeydown = (e) => {
        if (e.target !== box || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        openPart(part.id);
      };
    }
  }
  if (board) { nwDust(box, part, meta); return box; }
  const view = dashEditing ? 'details' : state.settings.cardView;
  const covered = view === 'days' || view === 'blank';
  if (covered) showAs(box, part, view);
  nwDust(box, part, covered ? null : meta);
  if (view === 'cycle') addCountdown(box, part);
  box.appendChild(partDue(part));
  box.dataset.part = part.id;
  box.dataset.project = part.parentId;
  if (dashEditing) {
    box.tabIndex = 0;
    const grip = el('span', 'part-grip');
    grip.title = 'Drag to reorder, or Alt + arrow keys';
    grip.textContent = '\u2237';
    grip.setAttribute('aria-hidden', 'true');
    box.appendChild(grip);
  }
  return box;
}

function startCard(partId) {
  const t = findTask(partId);
  if (!t || t.startedOn) return;
  setStarted(partId, todayKey());
  fadeNext(partId);
  toast(`Started \u201c${t.title}\u201d`, 'Undo', () => { setStarted(partId, null); fadeNext(partId); });
}

function tickStep(partId, stepId) {
  const step = stepsOf(findTask(partId)).find((s) => s.id === stepId);
  if (!step || step.done) return;
  strikeStep(partId, stepId, step.title);
  toggleStep(partId, stepId);
  showStrike();
  toast(`Ticked \u201c${step.title}\u201d`, 'Undo', () => {
    const now = stepsOf(findTask(partId) || {}).find((s) => s.id === stepId);
    if (now && now.done) { toggleStep(partId, stepId); fadeNext(partId); }
  });
}

// the redrawn box fades its new subtitle in
function fadeNext(partId) {
  if (!moving()) return;
  // the project screen redraws a moment later, and fades it then
  if (currentPage === 'project') { projectFade = partId; return; }
  if (currentPage === 'workflow') { fadeIn($('#page-workflow').querySelector(`.wf-card[data-part="${CSS.escape(partId)}"] .part-next`)); return; }
  fadeIn($('#dashGrid').querySelector(`.part[data-part="${CSS.escape(partId)}"] .part-next`));
}
function fadeIn(node) {
  if (node) node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease' });
}

let drawingProject = false;            // a redraw blurring a field is not "finished typing"
let projectFade = null;
// Laid over the box while "Due dates" is held: the part's own date, else its
// project's.
function partDue(part) {
  const own = dueDateOf(part);
  const project = getProject(part.parentId);
  const date = own || (project && project.deliverBy) || null;
  const start = startOf(part);
  const label = el('div', 'part-due');
  label.textContent = part.done ? 'Done'
    : start ? (date ? `${shortDate(start)} \u2192 ${shortDate(date)}` : 'Starts ' + shortDate(start))
    : own ? dueLabel(own)
    : date ? 'Project: ' + dueLabel(date)
    : 'No date';
  if (!part.done && date && date < todayKey()) label.classList.add('overdue');
  return label;
}

// Held, not switched: the dates show while the button is hovered or focused from
// the keyboard. A touch screen has no hover, so there a tap toggles them.
function wireAddSlot() {
  // stopped here, or the click would reach the document and close the new menu
  $('#addSlot').onclick = (e) => { e.stopPropagation(); addSlot(); };
}

function wireDueToggle() {
  const btn = $('#dueToggle');
  const show = (on) => document.body.classList.toggle('show-due', on);
  btn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(true); });
  btn.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') show(false); });
  btn.addEventListener('focus', () => { if (btn.matches(':focus-visible')) show(true); });
  btn.addEventListener('blur', () => show(false));
  btn.addEventListener('click', (e) => {
    if (e.pointerType === 'touch') show(!document.body.classList.contains('show-due'));
  });
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && !btn.contains(e.target)) show(false);
  });
}

/* ===================== dashboard tiles: order and size ===================== */
// Panels and charts share one grid. The saved layout decides the order and how
// many columns each spans; nothing is positioned by hand, so a tile can be
// dragged anywhere and resized without the rest needing to know.

// A tile may pin its own week; otherwise it follows the dashboard setting.
function tileWeekMode(id) {
  const t = (state.settings.dashLayout || []).find((x) => x.id === id);
  return (t && t.weekMode) || state.settings.weekMode || 'rolling';
}
function tileWeekEnd(id) {
  if (tileWeekMode(id) !== 'calendar') return todayKey();
  return addDays(todayKey(), 6 - weekdayOf(todayKey()));
}
function tileWeekDays(id) {
  const end = tileWeekEnd(id);
  return Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));
}

function tileLayout() {
  const layout = state.settings.dashLayout || [];
  const chartIds = (state.settings.dashCharts || []).map((c) => 'chart:' + c.id);
  const projIds = (state.projects || []).map((p) => 'project:' + p.id);
  const known = new Set(layout.map((t) => t.id));
  // Anything created after the layout was saved still has to appear. Projects
  // default to medium: a part box per row needs more than a quarter.
  const railIds = (state.settings.dashCharts || [])
    .filter((c) => c.type === 'number').map((c) => 'chart:' + c.id);
  chartIds.forEach((id) => {
    if (known.has(id) || railIds.includes(id)) return;
    const c = (state.settings.dashCharts || []).find((x) => 'chart:' + x.id === id);
    layout.push({ id, size: c && GRAPH_CHART_TYPES.includes(c.type) ? 'sm' : PLAIN_TILE_SIZE, rows: defaultRows(id) });
  });
  projIds.forEach((id) => { if (!known.has(id)) layout.push({ id, size: PROJECT_TILE_SIZE, rows: defaultRows(id) }); });
  // And anything deleted has to stop taking up a slot.
  state.settings.dashLayout = layout.filter((t) =>
    (BUILTIN_TILES.includes(t.id) || chartIds.includes(t.id) || projIds.includes(t.id) || isSlot(t.id))
    && !railIds.includes(t.id));
  return state.settings.dashLayout;
}

function applyDashLayout() {
  const grid = $('#dashGrid');
  if (!grid) return;
  tileLayout().forEach((t) => {
    const node = grid.querySelector(`[data-mod="${CSS.escape(t.id)}"]`);
    if (!node) return;
    TILE_SIZES.forEach((sz) => node.classList.toggle('tile-' + sz, sz === t.size));
    TILE_ROWS.forEach((n) => node.classList.toggle('tile-r' + n, n === (t.rows || defaultRows(t.id))));
    if (isSlot(t.id)) {
      node.querySelector('.slot-label').textContent =
        'Blank \u00b7 ' + TILE_LABEL[t.size] + ' \u00d7 ' + (t.rows === 1 ? '1 row' : t.rows + ' rows');
    }
    if (t.id.startsWith('project:')) {
      const fixed = typeof t.cols === 'number';
      node.classList.toggle('has-cols', fixed);
      if (fixed) node.style.setProperty('--part-cols', t.cols);
    }
    grid.appendChild(node);          // appending in order is the reorder
  });
  // The add-a-chart tile carries no id, so ordering the real tiles around it
  // leaves it wherever it was -- which is first. It belongs at the end.
  const add = grid.querySelector('.ch-add');
  if (add) grid.appendChild(add);
  if (typeof ThemeKit !== 'undefined') ThemeKit.tilesPlaced();
  requestAnimationFrame(nwFit);
}

/* ---- the month tile ----
   A small month with one thin line per dated part, from the day it starts to the
   day it ends. The lines carry no words: hovering a card or a day picks them
   out, and a day lists its parts. Days are built from date keys only. */
let calMonth = null;                   // 'YYYY-MM-01' while looking elsewhere
let calWeeks = [];                     // what drawMonthLines() works from
// the lines depend on how tall a week is, whatever changed it
let calDrawn = 0;                      // the week height the lines were drawn for
const calSize = new ResizeObserver(() => { if (calWeeks.length && calWeeks[0].week.clientHeight !== calDrawn) drawMonthLines(); });

function monthShift(first, by) {
  const [y, m] = first.split('-').map(Number);
  return todayKey(new Date(y, m - 1 + by, 1));
}
function datedParts() {
  return (state.projects || []).flatMap((p) => subtasksOf(p.id))
    .filter((t) => startOf(t) && endOf(t) && startOf(t) <= endOf(t))
    .sort((a, b) => startOf(a).localeCompare(startOf(b)) || endOf(a).localeCompare(endOf(b)) || a.id.localeCompare(b.id));
}

function renderMonthTile() {
  const host = $('#dashGrid [data-mod="calendar"]');
  if (!host) return;
  const today = todayKey(), current = today.slice(0, 8) + '01', first = calMonth || current;
  const held = host.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  [...host.children].forEach((n) => { if (!n.classList.contains('tile-bar')) n.remove(); });
  const [y, m] = first.split('-').map(Number);
  const month = new Date(y, m - 1, 1).toLocaleDateString('en', { month: 'long' });

  const head = host.appendChild(el('div', 'cal-top'));
  const nav = (text, label, key, to) => {
    const b = head.appendChild(uiButton('cal-nav', text, key, () => {
      calMonth = to === current ? null : to;
      renderMonthTile();
      if (to !== first && moving()) monthEnter(to > first ? 1 : -1);
    }));
    b.setAttribute('aria-label', label);
    b.disabled = dashEditing;
  };
  nav('\u2039', 'Previous month', 'cal:prev', monthShift(first, -1));
  nav(month + ' ' + y, month + ' ' + y + ', back to this month', 'cal:month', current);
  nav('\u203a', 'Next month', 'cal:next', monthShift(first, 1));

  const from = addDays(first, -((weekdayOf(first) - weekStartDay() + 7) % 7));
  const last = addDays(monthShift(first, 1), -1);
  const names = host.appendChild(el('div', 'cal-names'));
  for (let i = 0; i < 7; i++) names.appendChild(el('span')).textContent = 'SMTWTFS'[(weekStartDay() + i) % 7];

  const parts = datedParts();
  const body = host.appendChild(el('div', 'cal-weeks'));
  calWeeks = [];
  const free = [];                     // the last day each lane is taken, so a part keeps its lane
  const lanes = new Map();
  let to = from;
  while (to <= last) to = addDays(to, 7);
  parts.filter((t) => startOf(t) < to && endOf(t) >= from).forEach((t) => {
    let lane = free.findIndex((end) => end < startOf(t));
    if (lane < 0) lane = free.length;
    free[lane] = endOf(t);
    lanes.set(t.id, lane);
  });
  for (let start = from; start < to; start = addDays(start, 7)) {
    const week = body.appendChild(el('div', 'cal-week'));
    const days = weekDays(start);
    days.forEach((key) => {
      const on = parts.filter((t) => startOf(t) <= key && endOf(t) >= key);
      const [dy, dm, dd] = key.split('-').map(Number);
      const b = week.appendChild(uiButton('cal-day' + (key === today ? ' is-today' : '') + (key < first || key > last ? ' is-outside' : ''), '', 'cal:day:' + key, (e) => {
        e.stopPropagation();
        if (!on.length) return;
        openMenu(b, on.map((t) => ({ label: t.title, dot: statusOf(t).key, act: () => openPart(t.id) })));
      }));
      b.appendChild(el('span', 'cal-num')).textContent = dd;
      b.dataset.day = key;
      b.dataset.parts = on.map((t) => t.id).join(' ');
      b.setAttribute('aria-label', new Date(dy, dm - 1, dd).toLocaleDateString('en', { month: 'long', day: 'numeric' })
        + `, ${on.length} task${on.length === 1 ? '' : 's'}`);
      b.disabled = dashEditing;
    });
    const end = days[6];
    calWeeks.push({ week, days, segments: parts.filter((t) => startOf(t) <= end && endOf(t) >= start).map((t) => {
      const a = startOf(t) > start ? startOf(t) : start, z = endOf(t) < end ? endOf(t) : end;
      return { id: t.id, lane: lanes.get(t.id), key: statusOf(t).key, col: days.indexOf(a), span: days.indexOf(z) - days.indexOf(a) + 1,
        starts: a === startOf(t), ends: z === endOf(t) };
    }) });
  }
  if (held) {
    const again = host.querySelector(`[data-key="${CSS.escape(held)}"]`);
    if (again) again.focus({ preventScroll: true });
  }
  calSize.disconnect();
  calSize.observe(body);
  drawMonthLines();
  wireMonthPicking();
}

// As many lanes as the weeks are tall enough for; the rest count as "+n".
function drawMonthLines() {
  if (!calWeeks.length || !calWeeks[0].week.isConnected) return;
  // a short tile drops the weekday letters and draws thinner lines
  const tile = calWeeks[0].week.closest('.dash-cal');
  const compact = tile.clientHeight < 170;
  tile.classList.toggle('is-compact', compact);
  const height = calWeeks[0].week.clientHeight;
  calDrawn = height;
  if (!height) return;
  const top = compact ? 10 : 15, step = compact ? 4 : 5;
  const most = Math.max(...calWeeks.flatMap((w) => w.segments.map((s) => s.lane + 1)), 0);
  let fit = Math.max(0, Math.floor((height - top + 1) / step));
  if (most > fit && !compact) fit = Math.max(0, Math.floor((height - top - 9) / step));   // room for the "+n"
  calWeeks.forEach(({ week, days, segments }) => {
    week.querySelectorAll('.cal-line, .cal-more').forEach((n) => n.remove());
    segments.forEach((s) => {
      if (s.lane >= fit) return;
      const line = week.appendChild(el('i', `cal-line k-${s.key}${s.starts ? ' starts' : ''}${s.ends ? ' ends' : ''}`));
      line.dataset.part = s.id;
      line.style.left = `calc(${s.col} * 100% / 7 + ${s.starts ? 2 : 0}px)`;
      line.style.width = `calc(${s.span} * 100% / 7 - ${(s.starts ? 2 : 0) + (s.ends ? 2 : 0)}px)`;
      line.style.top = top + s.lane * step + 'px';
    });
    days.forEach((key, col) => {
      const hidden = segments.filter((s) => s.lane >= fit && col >= s.col && col < s.col + s.span).length;
      if (!hidden) return;
      const more = week.appendChild(el('span', 'cal-more'));
      more.textContent = '+' + hidden;
      more.style.left = `calc(${col} * 100% / 7)`;
    });
  });
}

// the month slides in the way you are travelling, and its lines grow
function monthEnter(way) {
  const body = $('#dashGrid .cal-weeks');
  body.animate([{ opacity: 0, transform: `translateX(${way * 24}px)` }, { opacity: 1, transform: 'none' }], { duration: 220, easing: EASE });
  body.querySelectorAll('.cal-line').forEach((n) => n.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 320, delay: 100, easing: EASE, fill: 'backwards' }));
}

let pickingWired = false;
function wireMonthPicking() {
  if (pickingWired) return;
  pickingWired = true;
  const host = $('#page-dashboard');
  const pick = (target) => {
    const tile = host.querySelector('[data-mod="calendar"]');
    const card = target && target.closest && target.closest('#dashGrid .part[data-part], #dashGrid .nw-card');
    const day = target && target.closest && target.closest('.cal-day');
    const ids = new Set(card ? [card.dataset.part || card.dataset.nw] : day ? day.dataset.parts.split(' ').filter(Boolean) : []);
    const lines = [...tile.querySelectorAll('.cal-line')];
    const any = lines.some((n) => ids.has(n.dataset.part));
    lines.forEach((n) => n.classList.toggle('is-faded', any && !ids.has(n.dataset.part)));
  };
  host.addEventListener('pointerover', (e) => pick(e.target));
  host.addEventListener('pointerleave', () => pick(null));
  host.addEventListener('focusin', (e) => pick(e.target));
  host.addEventListener('focusout', () => pick(null));
}

/* ---- blank slots ----
   A slot is a layout entry with no module. It holds its space on the grid, is
   drawn only while editing, and can be filled with any module. */
const isSlot = (id) => id.startsWith('slot:');
const newSlot = (size, rows) => ({ id: 'slot:' + uid(), size, rows, weekMode: null });
// the slot a chart or project being created is meant for
let pendingSlot = null;

function renderSlots() {
  const grid = $('#dashGrid');
  if (!grid) return;
  grid.querySelectorAll('.tile-slot').forEach((n) => n.remove());
  tileLayout().filter((t) => isSlot(t.id)).forEach((t) => {
    const node = el('section', 'dash-panel tile-slot');
    node.dataset.mod = t.id;
    node.appendChild(el('span', 'slot-label'));
    grid.appendChild(node);
  });
}

function addSlot() {
  const slot = newSlot('sm', 1);
  tileLayout().push(slot);
  save();
  renderDashboard();
  const node = $('#dashGrid').querySelector(`[data-mod="${CSS.escape(slot.id)}"]`);
  node.scrollIntoView({ block: 'nearest' });
  // after the scroll has been reported, which would otherwise close the menu
  setTimeout(() => node.querySelector('.tile-more').click(), 60);
}

function removeSlot(id) {
  state.settings.dashLayout = tileLayout().filter((t) => t.id !== id);
  save();
  renderDashboard();
}

// The blank takes this module's place and size; the module moves to the end.
function leaveBlank(id) {
  const layout = tileLayout();
  const i = layout.findIndex((t) => t.id === id);
  if (i < 0) return;
  const [moved] = layout.splice(i, 1, newSlot(layout[i].size, layout[i].rows));
  layout.push(moved);
  save();
  renderDashboard();
}

// The module takes the blank's place, width and height. A module that sat
// earlier on the grid leaves a blank behind, or everything after it would shift
// and the place just filled would move.
function fillSlot(slotId, modId) {
  // a number chart lives in the rail, so it has to become a graph to sit here
  const chart = (state.settings.dashCharts || []).find((c) => 'chart:' + c.id === modId);
  if (chart && chart.type === 'number') chart.type = 'line';
  const layout = tileLayout();
  const slot = layout.find((t) => t.id === slotId);
  if (!slot) return;
  const from = layout.findIndex((t) => t.id === modId);
  const entry = from < 0 ? { id: modId, weekMode: null } : layout[from];
  if (from >= 0 && from < layout.indexOf(slot)) layout.splice(from, 1, newSlot(entry.size, entry.rows));
  else if (from >= 0) layout.splice(from, 1);
  layout.splice(layout.indexOf(slot), 1, { ...entry, size: slot.size, rows: slot.rows });
  save();
  renderDashboard();
}

// Every module by the name it shows on the dashboard.
function moduleChoices() {
  const out = [{ id: 'ratings', label: 'Ratings' }, { id: 'habits', label: 'Habits' }, { id: 'calendar', label: 'Calendar' }];
  (state.settings.dashCharts || []).forEach((c) => {
    const names = c.metricIds.map((m) => (getMetric(m) || {}).name).filter(Boolean).join(', ');
    const kind = c.type === 'number' ? '(as line)' : '\u00b7 ' + CHART_TYPE_LABEL[c.type].toLowerCase();
    out.push({ id: 'chart:' + c.id, label: (c.title || names || 'Chart') + ' ' + kind });
  });
  (state.projects || []).forEach((p) => out.push({ id: 'project:' + p.id, label: p.name }));
  return out;
}

function setTileSize(id, size) {
  const t = tileLayout().find((x) => x.id === id);
  if (!t || !TILE_SIZES.includes(size)) return;
  t.size = size;
  save();
  applyDashLayout();
}

function setTileCols(id, cols) {
  const t = tileLayout().find((x) => x.id === id);
  if (!t || !PART_COLS.includes(cols)) return;
  t.cols = cols;
  save();
  applyDashLayout();
}

function setTileRows(id, rows) {
  const t = tileLayout().find((x) => x.id === id);
  if (!t || !TILE_ROWS.includes(rows)) return;
  t.rows = rows;
  save();
  applyDashLayout();
}

// Three rows fill what is visible of the dashboard under its heading, less a
// rail docked below. Narrow windows ignore this and size tiles to content.
function sizeRows() {
  const page = $('#page-dashboard'), grid = $('#dashGrid');
  if (!page || !grid || !page.clientHeight) return;
  const gap = parseFloat(getComputedStyle(grid).rowGap) || 0;
  const above = grid.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop;
  const rail = $('#dashRail');
  const below = state.settings.railPos === 'bottom' && rail && rail.offsetHeight ? rail.offsetHeight + gap : 0;
  const free = page.clientHeight - above - below - (parseFloat(getComputedStyle(page).paddingBottom) || 0);
  grid.style.setProperty('--row-h', Math.max(120, (free - 2 * gap) / 3) + 'px');
  nwFit();
}

let rowsWired = false;
function wireRows() {
  if (rowsWired) return;
  rowsWired = true;
  new ResizeObserver(() => sizeRows()).observe($('#page-dashboard'));
}

function moveTile(dragId, overId, after) {
  const layout = tileLayout();
  const from = layout.findIndex((t) => t.id === dragId);
  if (from < 0) return;
  const [moved] = layout.splice(from, 1);
  let to = layout.findIndex((t) => t.id === overId);
  if (to < 0) to = layout.length - 1;
  layout.splice(after ? to + 1 : to, 0, moved);
  save();
  applyDashLayout();
}

// One control in the corner, a menu for the size and everything else. The tile
// itself is the drag handle (wirePointerDrag), and only while editing.
const WEEK_LABEL = { rolling: 'Last 7 days', calendar: 'Sun\u2013Sat week' };

function tileChrome(node, id) {
  const old = node.querySelector('.tile-bar');
  if (!dashEditing) { if (old) old.remove(); return; }
  if (old) return;
  const bar = el('div', 'tile-bar');
  bar.appendChild(tileMoreButton({
    id,
    chart: id.startsWith('chart:')
      ? (state.settings.dashCharts || []).find((c) => 'chart:' + c.id === id) : null,
    projectId: id.startsWith('project:') ? id.slice('project:'.length) : null
  }));
  node.appendChild(bar);
}

function tileMoreButton(target) {
  const more = el('button', 'tile-more');
  more.type = 'button';
  more.title = 'Size and options';
  more.setAttribute('aria-label', 'Size and options');
  more.setAttribute('aria-haspopup', 'menu');
  more.textContent = '\u22ef';
  more.onclick = (e) => {
    e.stopPropagation();
    const wasOpen = tileMenu && tileMenuAnchor === more;
    closeTileMenus();
    if (!wasOpen) openTileMenu(more, target);
  };
  return more;
}

// One menu at a time, hung off <body> with fixed position: inside a tile it was
// clipped by the tile's own scrolling.
let tileMenu = null;
let tileMenuAnchor = null;
const CHART_TYPE_LABEL = { line: 'Line', bar: 'Bar', donut: 'Donut', number: 'Number' };
const CHART_RANGE_LABEL = { '7d': '7d', '30d': '30d', '90d': '90d', '365d': '1y' };

function openTileMenu(anchor, { id, chart, projectId }) {
  const menu = el('div', 'tile-menu');
  menu.setAttribute('role', 'menu');
  const section = (label) => {
    const h = el('div', 'tile-menu-h');
    h.textContent = label;
    menu.appendChild(h);
  };
  const item = (label, on, action) => {
    const b = el('button', 'tile-menu-item' + (on ? ' on' : ''));
    b.type = 'button';
    b.textContent = label;
    b.onclick = () => chooseItem(action);
    menu.appendChild(b);
  };
  if (id) {
    const t = tileLayout().find((x) => x.id === id) || {};
    section('Size');
    TILE_SIZES.filter((sz) => sz !== 'tq' || id === 'needs')
      .forEach((sz) => item(TILE_LABEL[sz], sz === t.size, () => setTileSize(id, sz)));
    section('Height');
    TILE_ROWS.forEach((n) => item(n === 1 ? '1 row' : n + ' rows', n === t.rows, () => setTileRows(id, n)));
  }
  if (id && isSlot(id)) {
    section('Fill with\u2026');
    moduleChoices().forEach((m) => item(m.label, false, () => fillSlot(id, m.id)));
    section('');
    if (activeMetrics().length) {
      item('New chart here\u2026', false, () => { openChartModal(); pendingSlot = id; });
    }
    item('New project\u2026', false, () => { openProjectModal(null); pendingSlot = id; });
    item('Remove blank', false, () => removeSlot(id));
  }
  // Only the week graphs have a week to choose.
  if (id === 'ratings' || id === 'habits' || id === 'next') {
    section('Week');
    WEEK_MODES.forEach((mode) =>
      item(WEEK_LABEL[mode], mode === tileWeekMode(id), () => setTileWeek(id, mode)));
  }
  if (chart) {
    const set = (key, value) => { chart[key] = value; save(); renderDashboard(); };
    section('Type');
    CHART_TYPES.forEach((v) => item(CHART_TYPE_LABEL[v], v === chart.type, () => set('type', v)));
    section('Range');
    CHART_RANGES.forEach(([v]) => item(CHART_RANGE_LABEL[v], v === chart.range, () => set('range', v)));
    section('');
    item('Edit chart\u2026', false, () => openChartModal(chart));
  }
  if (projectId) {
    const t = tileLayout().find((x) => x.id === id) || {};
    section('Columns');
    PART_COLS.forEach((n) => item(n === 'auto' ? 'Auto' : String(n), n === (t.cols || 'auto'), () => setTileCols(id, n)));
    section('');
    item('Edit project\u2026', false, () => goProject(projectId));
  }
  if (id && !isSlot(id)) {
    section('');
    item('Leave a blank here', false, () => leaveBlank(id));
  }
  document.body.appendChild(menu);
  tileMenu = menu;
  tileMenuAnchor = anchor;

  // Below the button and right-aligned to it, flipped or clamped to stay in view.
  const a = anchor.getBoundingClientRect();
  const w = menu.offsetWidth, h = menu.offsetHeight, pad = 8;
  let top = a.bottom + 4;
  if (top + h > window.innerHeight - pad) top = a.top - h - 4;
  menu.style.top = Math.max(pad, Math.min(top, window.innerHeight - h - pad)) + 'px';
  menu.style.left = Math.max(pad, Math.min(a.right - w, window.innerWidth - w - pad)) + 'px';
  menuReturn = returnPoint(anchor);
  growFrom(menu, (a.left + a.right) / 2, a.top);
  const first = menu.querySelector('button');
  if (first) first.focus({ preventScroll: true });
}

// `refocus` is true when focus should return to what opened the menu
function closeTileMenus(refocus) {
  const back = tileMenu && menuReturn;
  if (tileMenu) tileMenu.remove();
  tileMenu = null;
  tileMenuAnchor = null;
  if (refocus === true && back) back();
}

function setTileWeek(id, mode) {
  const t = tileLayout().find((x) => x.id === id);
  if (!t || !WEEK_MODES.includes(mode)) return;
  t.weekMode = mode;
  save();
  renderDashboard();
}

let menusWired = false;
function wireTileMenus() {
  if (menusWired) return;
  menusWired = true;
  document.addEventListener('click', (e) => {
    if (tileMenu && !tileMenu.contains(e.target)) closeTileMenus();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTileMenus(); });
  // Fixed position does not follow the page, so anything that moves it closes it.
  document.addEventListener('scroll', (e) => {
    if (tileMenu && e.target !== tileMenu) closeTileMenus();
  }, true);
  window.addEventListener('resize', closeTileMenus);
}

/* ---- rearranging a project's parts (edit mode) ----
   Only a project's own sub-tasks are renumbered. Nothing but subtasksOf() reads
   their order: every other list leaves sub-tasks out (topLevelTasks). */
function movePart(partId, toIndex) {
  const part = state.tasks.find((t) => t.id === partId);
  if (!part) return;
  const list = subtasksOf(part.parentId);
  const from = list.indexOf(part);
  const to = Math.max(0, Math.min(list.length - 1, toIndex));
  if (from === to) return;
  list.splice(from, 1);
  list.splice(to, 0, part);
  list.forEach((t, i) => { t.order = i; });
  save();
  renderDashboard();
  renderProject();
}

/* ---- dragging tiles and parts (edit mode) ----
   Pointer events rather than HTML5 drag and drop, so the layout can be shown
   changing while the pointer moves: the dragged box is lifted out of flow, a
   placeholder holds its place, and everything it displaces slides (FLIP). */
let drag = null;
let dragWired = false;
const SLIDE = '180ms cubic-bezier(.2,.8,.2,1)';
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---- motion ----
   Only what the owner does is animated: a redraw counts as theirs for a moment
   after a click or a key. A sync, an inbox file and the midnight turn call
   quiet() first, so they just change the screen. The data is always saved at
   once; only the picture of it moves. */
let ownerAt = -1e9;
['pointerdown', 'pointerup', 'keydown', 'change'].forEach((type) =>
  window.addEventListener(type, (e) => { if (e.isTrusted) ownerAt = performance.now(); }, true));
const quiet = () => { ownerAt = -1e9; };
const moving = () => !calm() && !drag && !(dashEditing && currentPage === 'dashboard') && performance.now() - ownerAt < 900;
const EASE = 'cubic-bezier(.2,.8,.2,1)';
let entering = false;                  // a page just opened has its own entrance

function measureCards(root, sel) {
  return new Map([...root.querySelectorAll(sel)].map((node) => [node.dataset.part, {
    node, r: node.getBoundingClientRect(),
    done: node.matches('.is-done, .stat-done') || !!node.querySelector('.is-done'),
    tick: (node.querySelector('.part-tick, .prow-tick') || node).getBoundingClientRect(),
    column: (node.closest('.wf-column') || { dataset: {} }).dataset.col,
    steps: [...node.querySelectorAll('.part-steps i, .prow-steps i')].map((i) => i.classList.contains('on'))
  }]));
}
const measureBars = (root) => new Map([
  ...[...root.querySelectorAll('.proj-ring .v')].map((n) => ['ring:' + n.closest('[data-mod]').dataset.mod, n.getAttribute('stroke-dasharray')]),
  ...[...root.querySelectorAll('.proj-bar-fill')].map((n) => ['bar', n.style.width])
]);

// a copy that can leave, or fly, while the real thing has already changed
function ghost(node, r, frames, ms, easing = EASE) {
  if (!r.width) return null;
  const g = node.cloneNode(true);
  [g, ...g.querySelectorAll('*')].forEach((n) => ['id', 'data-part', 'data-key', 'data-mod'].forEach((a) => n.removeAttribute(a)));
  g.classList.add('ghost');
  Object.assign(g.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  document.body.appendChild(g);
  const anim = g.animate(frames, { duration: ms, easing });
  anim.finished.then(() => g.remove(), () => g.remove());
  return anim;
}

// finishing a part throws a few sparks from where its box was
function burst(r) {
  if (!r.width) return;
  for (let i = 0; i < 10; i++) {
    const bit = document.body.appendChild(el('i', 'spark-bit spark-' + (i % 3)));
    bit.style.left = r.left + Math.min(r.width, 16) / 2 + 'px';
    bit.style.top = r.top + r.height / 2 + 'px';
    const a = i * Math.PI / 5, far = i % 2 ? 22 : 34;
    bit.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(a) * far}px, ${Math.sin(a) * far}px) scale(.2)`, opacity: 0 }],
      { duration: 480, easing: EASE }).finished.then(() => bit.remove(), () => bit.remove());
  }
}

// draw, then move everything from where it was to where it now is. The moving
// is worked out in the next frame, so it adds nothing to the click's own task,
// and several redraws before then count as one change.
const redrawn = new Map();
function animated(root, sel, draw) {
  if (root && !entering && moving() && !redrawn.has(root) && !root.closest('.page').classList.contains('hidden')) {
    redrawn.set(root, { before: measureCards(root, sel), bars: measureBars(root) });
    requestAnimationFrame(() => playMoves(root, sel));
  }
  draw();
  showStrike();
}
function playMoves(root, sel) {
  const { before, bars } = redrawn.get(root);
  redrawn.delete(root);
  const after = measureCards(root, sel);
  after.forEach((now, id) => {
    const was = before.get(id);
    if (!was) {
      if (before.size) now.node.animate([{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: EASE });
      return;
    }
    if (!was.r.width || !now.r.width) return;
    if (now.done && !was.done) burst(was.tick);
    const dx = was.r.left - now.r.left, dy = was.r.top - now.r.top;
    const slideFrom = [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }];
    if (was.column !== now.column) {
      // a column clips what leaves it, so a copy makes the trip
      const flight = ghost(now.node, now.r, slideFrom, 280);
      if (flight) now.node.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 280 });
    } else if (Math.abs(dx) > 1 || Math.abs(dy) > 1) now.node.animate(slideFrom, { duration: 260, easing: EASE });
    now.node.querySelectorAll('.part-steps i, .prow-steps i').forEach((i, n) => {
      if (i.classList.contains('on') && !was.steps[n]) i.animate([{ backgroundColor: 'transparent' }, { backgroundColor: getComputedStyle(i).backgroundColor }], { duration: 400, easing: EASE });
    });
  });
  [...before].filter(([id]) => !after.has(id)).slice(0, 12).forEach(([id, was]) => {
    const part = findTask(id);
    if (part && part.done && !was.done) burst(was.tick);
    ghost(was.node, was.r, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.92)' }], 200);
  });
  root.querySelectorAll('.proj-ring .v').forEach((n) => {
    const from = bars.get('ring:' + n.closest('[data-mod]').dataset.mod), to = n.getAttribute('stroke-dasharray');
    if (from && from !== to) n.animate([{ strokeDasharray: from }, { strokeDasharray: to }], { duration: 500, easing: EASE });
  });
  root.querySelectorAll('.proj-bar-fill').forEach((n) => {
    const from = bars.get('bar');
    if (from && from !== n.style.width) n.animate([{ width: from }, { width: n.style.width }], { duration: 500, easing: EASE });
  });
}

/* Ticking a step: the box pops and a line runs through the words, then the next
   step fades in. A second click in that third of a second ticks nothing. */
let striking = null;
function strikeStep(partId, stepId, text) {
  if (!moving()) return;
  const mine = striking = { part: partId, step: stepId, text };   // the redraw shows it
  setTimeout(() => {
    if (striking !== mine) return;
    striking = null;
    document.querySelectorAll('.is-striking').forEach((n) => {
      n.classList.remove('is-striking');
      n.textContent = n.dataset.then;
      fadeIn(n);
      const tick = n.parentNode.querySelector('.part-tick');
      if (tick) { tick.checked = false; tick.classList.remove('popping'); tick.onclick = (e) => e.stopPropagation(); }
    });
    document.querySelectorAll('.pstep.just-done').forEach((n) => n.classList.remove('just-done'));
  }, 330);
}
function showStrike() {
  if (!striking) return;
  const id = CSS.escape(striking.part);
  document.querySelectorAll(`.page:not(.hidden) [data-part="${id}"] :is(.part-next, .prow-next):not(.is-striking)`).forEach((n) => {
    n.dataset.then = n.textContent;
    n.textContent = '';
    n.appendChild(el('span', 'strike')).textContent = striking.text;
    n.classList.add('is-striking');
    const tick = n.parentNode.querySelector('.part-tick');
    if (tick) { tick.checked = true; tick.classList.add('popping'); tick.onclick = (e) => { e.preventDefault(); e.stopPropagation(); }; }
  });
  const row = $('#partPanel').querySelector(`[data-key="${id}:tick:${CSS.escape(striking.step)}"]`);
  if (row && row.checked) row.closest('.pstep').classList.add('just-done');
}

// a page eases in and its cards follow, inside 300ms
function pageEnter(page) {
  const host = $('#page-' + page);
  if (!host || !moving() || morphing) return;
  const rise = [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }];
  host.animate(rise, { duration: 240, easing: EASE });
  [...host.querySelectorAll('.dash-grid > [data-mod], .wf-card, .prow')].slice(0, 24)
    .forEach((n, i) => n.animate(rise, { duration: 220, delay: Math.min(i, 8) * 10, easing: EASE, fill: 'backwards' }));
}


function wirePointerDrag() {
  const grid = $('#dashGrid');
  if (!grid || dragWired) return;
  dragWired = true;

  grid.addEventListener('pointerdown', (e) => {
    if (!dashEditing || drag || e.button !== 0) return;
    // anywhere on a tile moves the tile; a part inside it has its own handle
    const grip = e.target.closest('.part-grip');
    const item = e.target.closest(grip ? '.part' : '#dashGrid > [data-mod]');
    if (!item || e.target.closest('.tile-bar, select, input, textarea') || onScrollbar(e)) return;
    if (e.pointerType === 'touch' && !grip) holdDrag(e, item);
    else armDrag(e, item, grip ? '.part' : '[data-mod]');
  });
  // once a finger has picked a tile up, the page must not scroll with it
  grid.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
}

function onScrollbar(e) {
  const t = e.target, r = t.getBoundingClientRect();
  if (!/auto|scroll/.test(getComputedStyle(t).overflow)) return false;
  return e.clientX >= r.left + t.clientLeft + t.clientWidth || e.clientY >= r.top + t.clientTop + t.clientHeight;
}

// A swipe scrolls the page, so a finger has to rest on a tile to pick it up.
function holdDrag(e, item) {
  const from = { x: e.clientX, y: e.clientY };
  const stop = () => {
    clearTimeout(timer);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', stop);
    window.removeEventListener('pointercancel', stop);
  };
  const move = (m) => { if (Math.hypot(m.clientX - from.x, m.clientY - from.y) > 8) stop(); };
  const timer = setTimeout(() => {
    stop();
    if (dashEditing && !drag && item.isConnected) startDrag(item, '[data-mod]', e.pointerId, from, e);
  }, 250);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', stop);
  window.addEventListener('pointercancel', stop);
}

// Becomes a drag only once the pointer has travelled, so a click stays a click.
function armDrag(e, item, sel) {
  e.preventDefault();                       // no text selection; clicks still land
  const from = { x: e.clientX, y: e.clientY };
  const move = (m) => {
    if (Math.hypot(m.clientX - from.x, m.clientY - from.y) < 4) return;
    stop();
    startDrag(item, sel, e.pointerId, from, m);
  };
  const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', stop);
}

function startDrag(item, sel, pointerId, from, first) {
  closeTileMenus();
  const box = item.getBoundingClientRect(), cs = getComputedStyle(item);
  const holder = el('div', 'drag-placeholder');
  holder.style.gridColumn = cs.gridColumn;
  holder.style.gridRow = cs.gridRow;
  holder.style.minHeight = box.height + 'px';
  item.before(holder);
  drag = { item, sel, holder, pointerId, from, box, home: item.nextSibling, homeParent: holder.parentNode, x: first.clientX, y: first.clientY, over: null };
  Object.assign(item.style, {
    position: 'fixed', left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px',
    margin: '0', zIndex: '80', pointerEvents: 'none'
  });
  item.classList.add('is-lifted');
  try { item.setPointerCapture(pointerId); } catch (e) { /* the pointer is already gone */ }
  window.addEventListener('pointermove', dragMove);
  window.addEventListener('pointerup', dragDrop);
  window.addEventListener('pointercancel', dragCancel);
  window.addEventListener('keydown', dragKey, true);
  follow();
  drag.frame = requestAnimationFrame(dragTick);
}

function follow() {
  drag.item.style.transform = `translate(${drag.x - drag.from.x}px, ${drag.y - drag.from.y}px) scale(1.02)`;
}

function dragMove(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  drag.x = e.clientX;
  drag.y = e.clientY;
  follow();
  place();
}

// scroll the dashboard while the pointer rests near its top or bottom edge
function dragTick() {
  if (!drag) return;
  if (!drag.holder.isConnected) { endDrag(); return; }        // re-rendered under us
  // each board column scrolls by itself
  const page = drag.holder.closest('.wf-list, .page, .part-panel'), r = page.getBoundingClientRect();
  const board = drag.sel === '.wf-card' && $('#page-workflow').querySelector('.wf-board');
  if (board) {                                    // narrow windows scroll sideways
    const b = board.getBoundingClientRect();
    const side = drag.x < b.left + 40 ? -12 : drag.x > b.right - 40 ? 12 : 0;
    if (side) { const was = board.scrollLeft; board.scrollLeft += side; if (board.scrollLeft !== was) place(); }
  }
  const step = drag.y < r.top + 40 ? -10 : drag.y > r.bottom - 40 ? 10 : 0;
  if (step) {
    const was = page.scrollTop;
    page.scrollTop += step;
    if (page.scrollTop !== was) place();
  }
  drag.frame = requestAnimationFrame(dragTick);
}

// where a box sits in the layout, leaving out any slide still under way
function restingRect(n) {
  const r = n.getBoundingClientRect();
  const t = getComputedStyle(n).transform;
  const m = t === 'none' ? null : new DOMMatrix(t);
  return { left: r.left - (m ? m.e : 0), top: r.top - (m ? m.f : 0), width: r.width, height: r.height };
}

const dragSiblings = () => [...drag.holder.parentNode.children]
  .filter((n) => n !== drag.item && n !== drag.holder && n.matches(drag.sel) && n.offsetHeight);

// Move the placeholder to the side of the hovered sibling the pointer is on.
function place() {
  if (drag.sel === '.wf-card') { placeInColumns(); return; }
  const { holder, x, y } = drag;
  const siblings = dragSiblings();
  if (!siblings.length) return;
  const rects = siblings.map(restingRect);
  const i = rects.findIndex((r) => x >= r.left && x <= r.left + r.width && y >= r.top && y <= r.top + r.height);
  let ref;
  if (i < 0) {
    // past everything: to the end. Elsewhere in open space: leave it be.
    const last = rects[rects.length - 1];
    drag.over = null;
    if (!(y > last.top + last.height || (y >= last.top && x > last.left + last.width))) return;
    if (holder.parentNode !== siblings[0].parentNode) return;
    if (drag.sel === '.part' && !overOwnProject(x, y)) return;
    ref = siblings[siblings.length - 1].nextSibling;
  } else {
    const over = siblings[i], r = rects[i];
    // a box as wide as the space it is in has nothing beside it: split it top/bottom
    const stacked = r.width > holder.parentNode.clientWidth * 0.75;
    const after = stacked ? y > r.top + r.height / 2 : x > r.left + r.width / 2;
    const key = i + (after ? 'a' : 'b');
    // one move per crossing, or a reflow under a still pointer would flicker
    if (drag.over && drag.over.node === over && drag.over.key === key) return;
    drag.over = { node: over, key };
    ref = after ? over.nextSibling : over;
  }
  if (ref === drag.item) ref = ref.nextSibling;
  if (ref === holder || (ref === holder.nextSibling)) return;
  slide(siblings, () => holder.parentNode.insertBefore(holder, ref));
}

function overOwnProject(x, y) {
  const r = drag.holder.parentNode.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

// FLIP: note where everything is, move, start each back where it was, let it go.
function slide(nodes, mutate) {
  const before = nodes.map((n) => n.getBoundingClientRect());
  mutate();
  if (calm()) return;
  nodes.forEach((n) => { n.style.transition = 'none'; n.style.transform = ''; });
  const moved = nodes.map((n, i) => {
    const r = n.getBoundingClientRect();
    return [n, before[i].left - r.left, before[i].top - r.top];
  }).filter(([, dx, dy]) => dx || dy);
  moved.forEach(([n, dx, dy]) => { n.style.transform = `translate(${dx}px, ${dy}px)`; });
  if (moved.length) void document.body.offsetWidth;
  moved.forEach(([n]) => { n.style.transition = 'transform ' + SLIDE; n.style.transform = ''; });
}

function dragKey(e) {
  if (e.key !== 'Escape') return;
  e.preventDefault();
  e.stopPropagation();
  dragCancel();
}

function dragCancel() {
  if (!drag) return;
  if (drag.holder.isConnected) slide(dragSiblings(), () => drag.homeParent.insertBefore(drag.holder, drag.home));
  settle(false);
}

function dragDrop(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  // the click that follows a drag is not a click
  const swallow = (c) => { c.stopPropagation(); c.preventDefault(); };
  window.addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', swallow, true), 0);
  settle(true);
}

// Fly the lifted box into the placeholder, then put it there for real.
function settle(commit) {
  const d = drag;
  stopListening();
  const done = () => {
    if (!d.holder.isConnected) { endDrag(); return; }
    d.holder.parentNode.insertBefore(d.item, d.holder);
    endDrag();
    if (commit) commitDrag(d);
  };
  if (calm() || !d.holder.isConnected) { done(); return; }
  const to = d.holder.getBoundingClientRect();
  d.item.style.transition = 'transform ' + SLIDE;
  d.item.style.transform = `translate(${to.left - d.box.left}px, ${to.top - d.box.top}px)`;
  setTimeout(done, 190);
}

function stopListening() {
  cancelAnimationFrame(drag.frame);
  window.removeEventListener('pointermove', dragMove);
  window.removeEventListener('pointerup', dragDrop);
  window.removeEventListener('pointercancel', dragCancel);
  window.removeEventListener('keydown', dragKey, true);
}

function endDrag() {
  if (!drag) return;
  stopListening();
  const { item, holder } = drag;
  ['position', 'left', 'top', 'width', 'height', 'margin', 'zIndex', 'pointerEvents', 'transform', 'transition']
    .forEach((p) => { item.style[p] = ''; });
  item.classList.remove('is-lifted');
  holder.parentNode && holder.parentNode.querySelectorAll(':scope > *').forEach((n) => { n.style.transition = ''; n.style.transform = ''; });
  holder.remove();
  drag = null;
}

// Read the new order off the screen and save it.
let draggedAt = 0;                     // the click that ends a drag opens nothing
function commitDrag(d) {
  draggedAt = Date.now();
  if (d.sel === '.wf-card') {
    moveToColumn(d.item.dataset.part, d.item.closest('.wf-column').dataset.col);
    return;
  }
  if (d.sel === '.prow') {
    moveInGroup(currentProjectId, [...d.item.parentNode.querySelectorAll(':scope > .prow')].map((n) => n.dataset.part));
    return;
  }
  if (d.sel === '.pstep') {
    const id = panelPart;
    const byId = new Map(stepsOf(findTask(id)).map((s) => [s.id, s]));
    const next = [...d.item.parentNode.querySelectorAll(':scope > .pstep')].map((n) => byId.get(n.dataset.step)).filter(Boolean);
    if (next.length === byId.size) patchPart(id, { steps: next });
    return;
  }
  if (d.sel === '.part') {
    const ids = [...d.item.parentNode.querySelectorAll(':scope > .part')].map((n) => n.dataset.part);
    movePart(d.item.dataset.part, ids.indexOf(d.item.dataset.part));
    return;
  }
  const ids = [...$('#dashGrid').querySelectorAll(':scope > [data-mod]')].map((n) => n.dataset.mod);
  const i = ids.indexOf(d.item.dataset.mod);
  const layout = tileLayout().map((t) => t.id).filter((id) => ids.includes(id));
  if (ids.join() === layout.join()) return;
  if (ids[i + 1]) moveTile(ids[i], ids[i + 1], false);
  else if (ids[i - 1]) moveTile(ids[i], ids[i - 1], true);
}

function wirePartKeys() {
  const grid = $('#dashGrid');
  if (!grid || grid.dataset.partKeys === '1') return;
  grid.dataset.partKeys = '1';
  grid.addEventListener('keydown', (e) => {
    if (!dashEditing || !e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    const part = e.target.closest('.part');
    if (!part) return;
    e.preventDefault();                  // Alt+Left is otherwise "back"
    const id = part.dataset.part;
    const ids = subtasksOf(part.dataset.project).map((t) => t.id);
    movePart(id, ids.indexOf(id) + (e.key === 'ArrowLeft' ? -1 : 1));
    const again = grid.querySelector(`.part[data-part="${CSS.escape(id)}"]`);
    if (again) again.focus();
  });
}


/* ---- the project screen ----
   A full page for one project, opened from its name on the dashboard. Every
   change goes through the same functions the edit dialogs use. */
let currentProjectId = null;

// Grow the tile into the screen and back, where the browser can.
let morphing = false;
function morph(from, update) {
  if (!document.startViewTransition || calm()) { update(); return; }
  morphing = true;
  const name = 'proj-' + currentProjectId;
  if (from) from.style.viewTransitionName = name;
  let to = null;
  const vt = document.startViewTransition(() => {
    if (from) from.style.viewTransitionName = '';
    to = update();
    if (to) to.style.viewTransitionName = name;
  });
  vt.finished.finally(() => { morphing = false; if (to) to.style.viewTransitionName = ''; });
}
const projectTile = () => $('#dashGrid').querySelector(`[data-mod="project:${CSS.escape(currentProjectId)}"]`);

let projectFrom = 'dashboard';
function goProject(id) {
  currentProjectId = id;
  if (currentPage !== 'project') projectFrom = currentPage === 'workflow' ? 'workflow' : 'dashboard';
  morph(projectFrom === 'dashboard' ? projectTile() : null, () => { showPage('project'); $('#page-project').scrollTop = 0; return $('#projHead'); });
}
function leaveProject() {
  morph($('#projHead'), () => { showPage(projectFrom); return projectFrom === 'dashboard' ? projectTile() : null; });
}

// updateTask takes a whole task's worth of fields, so send the current ones
// with the change on top.
function patchPart(id, change) {
  const t = findTask(id);
  if (!t) return;
  updateTask(id, {
    title: t.title, weight: t.weight, note: t.note, categoryId: t.categoryId, deliverBy: t.deliverBy,
    recurring: t.recurring, cadence: t.cadence, days: t.days, ...change
  });
}

// Redrawing waits for the event that caused it to finish: an edit commits on
// blur, and redrawing right then would remove the button being clicked, or the
// field being tabbed to, before it got there.
let projectQueued = false;
let pointerHeld = false;
function queueProject() {
  if (projectQueued) return;
  projectQueued = true;
  const run = () => {
    if (pointerHeld || drag) { setTimeout(run, 60); return; }
    projectQueued = false;
    renderProject();
  };
  setTimeout(run, 0);
}

// A text field that saves when left, or on Enter; Escape puts it back.
function liveField(node, key, value, commit) {
  node.value = value;
  node.defaultValue = value;
  node.dataset.key = key;
  node.addEventListener('blur', () => {
    // a redraw blurs the field it is about to replace; that is not "finished typing"
    if (!drawingProject && node.isConnected && node.value !== node.defaultValue) commit(node.value);
  });
  node.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && node.tagName !== 'TEXTAREA') { e.preventDefault(); node.blur(); }
    if (e.key === 'Escape') { e.stopPropagation(); node.value = node.defaultValue; node.blur(); }
  });
  return node;
}

function renderProject() {
  const host = $('#page-project');
  if (!host || currentPage !== 'project') return;
  animated(host, '.prow', drawProject);
}
function drawProject() {
  const host = $('#page-project');
  const p = getProject(currentProjectId);
  if (!p) { showPage(projectFrom); return; }             // deleted or archived

  // keep the reader's place, and anything typed but not yet saved
  const had = host.contains(document.activeElement) ? document.activeElement : null;
  const keep = had && had.dataset.key ? { key: had.dataset.key, value: had.value, dirty: had.value !== had.defaultValue } : null;
  const scrolled = host.scrollTop;
  drawingProject = true;
  host.innerHTML = '';
  drawingProject = false;

  const cat = getCat(p.categoryId);
  const btn = uiButton;

  const head = el('div', 'proj-head tint-' + (cat ? cat.color : 'gray'));
  head.id = 'projHead';
  const top = el('div', 'proj-top');
  top.appendChild(btn('btn-ghost', projectFrom === 'workflow' ? '\u2039 Workflow' : '\u2039 Dashboard', 'back', leaveProject));
  const title = el('h1', 'proj-title');
  title.textContent = p.name;
  top.appendChild(title);
  if (p.startBy || p.deliverBy) {
    const due = el('span', 'proj-due');
    due.textContent = [p.startBy && 'Start ' + shortDate(p.startBy), p.deliverBy && 'End ' + shortDate(p.deliverBy)]
      .filter(Boolean).join(' \u00b7 ');
    top.appendChild(due);
  }
  top.appendChild(displayButton(DISPLAY_PROJECT, () => { applyPartText(); renderProject(); }));
  top.appendChild(btn('btn-ghost proj-edit', 'Edit project', 'edit', () => openProjectModal(p.id)));
  top.appendChild(btn('btn-primary', '\uff0b Add part', 'add', () => {
    const made = addTask({ title: 'New part', parentId: p.id, categoryId: p.categoryId, weight: 1 });
    if (!made) return;
    setTimeout(() => openPart(made.id, { selectName: true }), 0);   // to be named straight away
  }));
  head.appendChild(top);
  const progress = projectProgress(p);
  const bar = el('div', 'proj-bar');
  const fill = el('div', 'proj-bar-fill');
  fill.style.width = progress.pct + '%';
  bar.appendChild(fill);
  bar.title = Math.round(progress.pct) + '% by weight';
  head.appendChild(bar);
  if (p.note) {
    const note = el('p', 'proj-note');
    note.textContent = p.note;
    head.appendChild(note);
  }
  host.appendChild(head);

  const parts = shownParts(p.id);
  const count = el('p', 'proj-count');
  count.textContent = `${parts.filter((t) => t.done).length} of ${parts.length} ${parts.length === 1 ? 'part' : 'parts'} done`;
  head.appendChild(count);
  host.appendChild(partList(parts));
  // what the theme hangs under the list goes back first, or the page is too
  // short for a moment and the reader loses their place
  if (typeof ThemeKit !== 'undefined') ThemeKit.listDrawn();
  queueCounts();

  host.scrollTop = scrolled;
  if (keep) {
    const again = host.querySelector(`[data-key="${CSS.escape(keep.key)}"]`);
    if (again) { again.focus(); if (keep.dirty) again.value = keep.value; }
  }
  if (projectFade) fadeIn(host.querySelector(`.prow[data-part="${CSS.escape(projectFade)}"] .prow-next`));
  projectFade = null;
}


function wireProject() {
  [$('#page-project'), $('#partPanel')].forEach((host) => host.addEventListener('pointerdown', (e) => {
    pointerHeld = true;
    const grip = e.target.closest('.pgrip');
    if (!grip || drag || e.button !== 0) return;
    const step = grip.closest('.pstep');
    armDrag(e, step || grip.closest('.prow'), step ? '.pstep' : '.prow');
  }));
  window.addEventListener('pointerup', () => { pointerHeld = false; }, true);
  window.addEventListener('pointercancel', () => { pointerHeld = false; }, true);
  // before the dialogs' own Escape, so an open one is closed and nothing else
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || drag || tileMenu) return;
    if (document.querySelector('.modal-overlay:not(.hidden)')) return;
    const at = document.activeElement;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName) && at.type !== 'checkbox') return;
    // the panel first, and only then the screen
    if (!panelPart && currentPage !== 'project') return;
    e.preventDefault();
    if (panelPart) closePart(); else leaveProject();
  }, true);
}

/* ---- parts as rows, and the panel a part opens in ---------------- */
let panelPart = null;                   // the part the side panel is showing
let panelQueued = false;

const uiButton = (cls, text, key, onClick) => {
  const b = el('button', cls);
  b.type = 'button';
  b.textContent = text;
  if (key) b.dataset.key = key;
  if (onClick) b.onclick = onClick;
  return b;
};

function statusPill(part) {
  const st = statusOf(part);
  const pill = el('span', 'stat-pill k-' + st.key);
  pill.textContent = st.label;
  return pill;
}
function importanceBars(weight) {
  const n = Math.max(1, Math.min(5, weight || 1));
  const bars = el('span', 'imp');
  bars.setAttribute('role', 'img');
  bars.setAttribute('aria-label', 'Importance: ' + IMPORTANCE[n - 1]);
  bars.title = bars.getAttribute('aria-label');
  for (let i = 1; i <= 5; i++) {
    const bar = bars.appendChild(el('i', i <= n ? 'on' : ''));
    bar.style.height = (3 + i * 2) + 'px';
  }
  return bars;
}
const nextLine = (part) => {
  const steps = stepsOf(part), next = steps.find((s) => !s.done);
  if (part.done) return 'Done';
  return next ? 'Next: ' + next.title : steps.length ? 'All steps done' : 'No steps yet';
};

// A change to a whole part, with an Undo that puts it back exactly.
function changePart(id, change, message) {
  const t = findTask(id);
  if (!t) return;
  const before = JSON.stringify(t);
  thenResort(id, () => change(id));
  toast(message, 'Undo', () => {
    state.tasks = state.tasks.map((x) => (x.id === id ? JSON.parse(before) : x));
    afterChange();
  });
}
function completePart(id) {
  const t = findTask(id);
  if (t) changePart(id, toggleTask, `${t.done ? 'Reopened' : 'Completed'} \u201c${t.title}\u201d`);
}

// What \u22ef offers for a part.
function partMenuItems(part, { open = true } = {}) {
  const id = part.id, items = [];
  if (open) items.push({ label: 'Open', act: () => openPart(id) });
  if (part.startedOn && !part.done) items.push({ label: 'Mark as not started', act: () => changePart(id, (x) => setStarted(x, null), `\u201c${part.title}\u201d is not started`) });
  else if (!part.done) items.push({ label: 'Start', act: () => thenResort(id, () => startCard(id)) });
  items.push({ label: part.done ? 'Reopen' : 'Mark complete', act: () => completePart(id) });
  const there = currentPage === 'project' && currentProjectId === part.parentId;
  if (!there && getProject(part.parentId)) items.push({ label: 'Go to project', act: () => goProject(part.parentId) });
  items.push({ label: 'Delete', hold: `Delete "${part.title}"?`, act: () => deleteTask(id) });
  return items;
}
function projectMenuItems(project) {
  const id = project.id;
  return [
    { label: 'Open', act: () => goProject(id) },
    { label: 'Edit details', act: () => openProjectModal(id) },
    { label: 'Add part', act: () => {
      const made = addTask({ title: 'New part', parentId: id, categoryId: project.categoryId, weight: 1 });
      if (!made) return;
      setTimeout(() => openPart(made.id, { selectName: true }), 0);
      toast(`Added a part to \u201c${project.name}\u201d`, 'Undo', () => {
        state.tasks = state.tasks.filter((t) => t.id !== made.id);
        afterChange();
      });
    } },
    { label: 'Archive', act: () => archiveProject(id) },
    { label: 'Delete', hold: `Delete "${project.name}" and its parts?`, act: () => deleteProject(id) }
  ];
}

/* Right-click, the Menu key and Shift+F10 on a part or a project's name. A text
   field is left alone, and in edit mode a tile offers its own menu. */
function menuFor(target) {
  if (!target.closest || target.closest('textarea, input:not([type="checkbox"])')) return null;
  const name = target.closest('.pbox-name');
  const card = target.closest('#dashGrid .part[data-part], .wf-card, .prow, #dashGrid .nw-card');
  if (dashEditing) {
    const tile = target.closest('#dashGrid > [data-mod]');
    const more = tile && tile.querySelector('.tile-more');
    return more ? { tile: more } : null;
  }
  if (name) {
    const p = getProject(name.closest('[data-mod]').dataset.mod.slice('project:'.length));
    return p ? { node: name, items: projectMenuItems(p) } : null;
  }
  const part = card && findTask(card.dataset.part || card.dataset.nw);
  return part ? { node: card, items: partMenuItems(part) } : null;
}
let contextWired = false;
function wireContextMenus() {
  if (contextWired) return;
  contextWired = true;
  const show = (found, at) => {
    if (found.tile) { if (tileMenuAnchor !== found.tile) found.tile.click(); return; }
    closeTileMenus();
    openMenu(at, found.items);
  };
  document.addEventListener('contextmenu', (e) => {
    if (tileMenu && tileMenu.contains(e.target)) { e.preventDefault(); return; }
    const found = !drag && menuFor(e.target);
    if (drag) e.preventDefault();        // a held finger is dragging, not asking
    if (!found) { closeTileMenus(); return; }
    e.preventDefault();
    show(found, { x: e.clientX, y: e.clientY, back: found.node });
  });
  document.addEventListener('keydown', (e) => {
    if (tileMenu) {
      const items = [...tileMenu.querySelectorAll('button')];
      const i = items.indexOf(document.activeElement);
      const step = { ArrowDown: i + 1, ArrowUp: i < 0 ? -1 : i - 1, Home: 0, End: -1 }[e.key];
      if (step !== undefined) {
        e.preventDefault();
        items[(step + items.length) % items.length].focus();
      } else if (e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();           // Escape closes one thing at a time
        closeTileMenus(true);
      }
      return;
    }
    if (e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10')) return;
    const found = menuFor(document.activeElement);
    if (!found) return;
    e.preventDefault();
    const r = document.activeElement.getBoundingClientRect();
    show(found, { x: r.left + 12, y: r.top + Math.min(r.height, 28), back: document.activeElement });
  }, true);
}

/* Where focus goes back to when a menu closes by Escape or by choosing an item.
   The page may have been drawn again meanwhile, so the node is also found by
   what it stands for. */
let menuReturn = null;
function returnPoint(node) {
  if (!node || !node.closest) return null;
  const mod = node.closest('[data-mod]'), page = node.closest('#partPanel, .page');
  const q = (k, v) => `[${k}="${CSS.escape(v)}"]`;
  const find = node.id ? '#' + CSS.escape(node.id)
    : node.dataset.key ? q('data-key', node.dataset.key)
    : node.dataset.part ? q('data-part', node.dataset.part)
    : mod && node.classList[0] ? q('data-mod', mod.dataset.mod) + ' .' + node.classList[0] : null;
  return () => {
    const again = node.isConnected ? node
      : find && document.querySelector((page && !node.id ? '#' + page.id + ' ' : '') + find);
    if (again) again.focus({ preventScroll: true });
  };
}
// choosing an item: hand focus back, unless the item moved it somewhere itself
function chooseItem(act) {
  const back = menuReturn;
  closeTileMenus(true);
  act();
  if (back && document.activeElement === document.body) back();
}
// `anchor` is the button that opens it, or a point {x, y} for a right-click.
function openMenu(anchor, items) {
  if (tileMenu && tileMenuAnchor === anchor) { closeTileMenus(); return; }
  closeTileMenus();
  wireTileMenus();
  const point = !anchor.getBoundingClientRect;
  menuReturn = returnPoint(point ? anchor.back : anchor);
  const menu = el('div', 'tile-menu');
  menu.setAttribute('role', 'menu');
  items.forEach((i) => {
    const b = menu.appendChild(uiButton('tile-menu-item' + (i.hold ? ' is-danger' : ''), i.label, null));
    b.setAttribute('role', 'menuitem');
    if (i.dot) b.prepend(el('span', 'menu-dot k-' + i.dot));
    const run = () => chooseItem(i.act);
    if (i.hold) { holdToConfirm(b, run); b.dataset.confirm = i.hold; b.onclick = (e) => e.stopPropagation(); }
    else b.onclick = (e) => { e.stopPropagation(); run(); };
  });
  document.body.appendChild(menu);
  tileMenu = menu;
  tileMenuAnchor = anchor;
  const a = point ? { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y - 4 } : anchor.getBoundingClientRect();
  const w = menu.offsetWidth, h = menu.offsetHeight, pad = 8;
  let top = a.bottom + 4;
  if (top + h > window.innerHeight - pad) top = a.top - h - 4;
  menu.style.top = Math.max(pad, Math.min(top, window.innerHeight - h - pad)) + 'px';
  menu.style.left = Math.max(pad, Math.min(point ? a.left : a.right - w, window.innerWidth - w - pad)) + 'px';
  growFrom(menu, point ? anchor.x : (a.left + a.right) / 2, point ? anchor.y : a.top);
  menu.querySelector('button').focus({ preventScroll: true });
}
// where a menu or dialog scales in from: the point that opened it
function growFrom(node, x, y) {
  const r = node.getBoundingClientRect();
  node.style.transformOrigin = `${x - r.left}px ${y - r.top}px`;
}
window.addEventListener('click', (e) => {
  if (!e.clientX && !e.clientY) return;
  setTimeout(() => document.querySelectorAll('.modal-overlay:not(.hidden) .modal').forEach((m) => {
    if (!m.style.transformOrigin) growFrom(m, e.clientX, e.clientY);
  }), 0);
}, true);

/* ---- the list on a project's screen ---- */
const GROUPS = [['doing', 'In progress'], ['todo', 'To do'], ['done', 'Done']];

function partRow(part) {
  const id = part.id;
  const row = el('div', 'prow stat-' + statusOf(part).key);
  row.dataset.part = id;
  row.dataset.key = id + ':row';
  row.tabIndex = 0;
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', part.title + ', ' + statusOf(part).label);
  if (panelPart === id) row.classList.add('is-open');
  if (state.settings.partSort !== 'colour') {
    const grip = row.appendChild(uiButton('pgrip', '\u2237', id + ':grip'));
    grip.title = 'Drag to reorder';
    grip.setAttribute('aria-label', 'Drag to reorder');
  } else row.appendChild(el('span'));
  const tick = row.appendChild(el('input', 'prow-tick'));
  tick.type = 'checkbox';
  tick.checked = !!part.done;
  tick.dataset.key = id + ':done';
  tick.setAttribute('aria-label', 'Complete ' + part.title);
  tick.onchange = () => completePart(id);
  const main = row.appendChild(el('div', 'prow-main'));
  main.appendChild(el('span', 'prow-name')).textContent = part.title;
  main.appendChild(el('span', 'prow-next')).textContent = nextLine(part);
  row.appendChild(statusPill(part));
  row.appendChild(el('span', 'prow-time')).textContent = timeLeft(part);
  const segs = row.appendChild(el('span', 'prow-steps'));
  stepsOf(part).forEach((s) => { segs.appendChild(el('i', s.done ? 'on' : '')).title = s.title; });
  const more = row.appendChild(uiButton('prow-more', '\u22ef', id + ':more'));
  more.setAttribute('aria-label', 'More for ' + part.title);
  more.onclick = (e) => { e.stopPropagation(); openMenu(more, partMenuItems(part)); };
  row.onclick = (e) => { if (!e.target.closest('button, input')) openPart(id); };
  nwDust(row, part, main);
  row.onkeydown = (e) => {
    if (e.target !== row || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    openPart(id);
  };
  return row;
}

function partList(parts) {
  const list = el('div', 'plist');
  if (!parts.length) list.appendChild(el('p', 'empty-hint')).textContent = 'No parts yet.';
  GROUPS.forEach(([group, name]) => {
    const own = parts.filter((t) => columnOf(t) === group);
    if (!own.length) return;
    const head = list.appendChild(el('h2', 'plist-head'));
    head.textContent = `${name} (${own.length})`;
    const box = list.appendChild(el('div', 'plist-group'));
    box.dataset.group = group;
    own.forEach((part) => box.appendChild(partRow(part)));
  });
  return list;
}

// Reorder one group: its parts swap the places they already hold, so the
// others stay exactly where they were.
function moveInGroup(projectId, ids) {
  const list = subtasksOf(projectId);
  const slots = list.map((t, i) => (ids.includes(t.id) ? i : -1)).filter((i) => i >= 0);
  const next = list.slice();
  slots.forEach((slot, i) => { next[slot] = list.find((t) => t.id === ids[i]); });
  if (next.every((t, i) => t === list[i])) return;
  next.forEach((t, i) => { t.order = i; });
  afterChange();
}

/* ---- the side panel ---- */
const GLIDE = 'cubic-bezier(.32,.72,0,1)';
// Beside a page the panel takes a column. The page gives way, or comes back, in
// step with the panel's edge and not in one jump. (Over a page nothing moves.)
function giveWay(from, ms) {
  const page = document.querySelector('.app-body > .page:not(.hidden)');
  return page && page.animate([{ marginRight: from + 'px' }, { marginRight: getComputedStyle(page).marginRight }], { duration: ms, easing: GLIDE });
}
// Drawing a panel for the first time takes longer than a frame: they set off together once it is on the screen.
function setOff(...slides) {
  const own = slides.filter(Boolean);
  own.forEach((a) => a.pause());
  requestAnimationFrame(() => requestAnimationFrame(() => own.forEach((a) => { if (a.playState === 'paused') a.play(); })));
}
const liesOver = (panel) => getComputedStyle(panel).gridColumnStart === '2';
function openPart(id, { selectName = false } = {}) {
  if (!findTask(id)) return;
  const was = panelPart;
  panelPart = id;
  renderPanel();
  if (moving()) {
    const panel = $('#partPanel');
    if (!was) {
      setOff(panel.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], { duration: 320, easing: GLIDE }),
        !liesOver(panel) && giveWay(-panel.offsetWidth, 320));
    } else if (was !== id) [...panel.children].forEach((n) => n.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 200, easing: 'ease' }));
  }
  document.querySelectorAll('.prow').forEach((n) => n.classList.toggle('is-open', n.dataset.part === id));
  const name = $('#partPanel').querySelector('.panel-name');
  // it is still outside the window here, and the page must not scroll to it
  if (selectName) { name.focus({ preventScroll: true }); name.select(); }
  else $('#partPanel').querySelector('[data-key="panel:close"]').focus({ preventScroll: true });
}
function closePart({ refocus = true } = {}) {
  if (!panelPart) return;
  const id = panelPart;
  panelPart = null;
  const panel = $('#partPanel');
  const leaves = moving() && panel.getBoundingClientRect(), beside = leaves && refocus && !liesOver(panel);
  if (leaves) ghost(panel, leaves, [{ transform: 'none' }, { transform: 'translateX(100%)' }], 260, GLIDE);
  drawingProject = true;
  panel.innerHTML = '';
  drawingProject = false;
  panel.classList.add('hidden');
  if (beside) giveWay(leaves.width, 260);
  closeTileMenus();
  document.querySelectorAll('.prow.is-open').forEach((n) => n.classList.remove('is-open'));
  const back = refocus && document.querySelector(`.page:not(.hidden) [data-part="${CSS.escape(id)}"]`);
  if (back) back.focus();
}
function queuePanel() {
  if (!panelPart || panelQueued) return;
  panelQueued = true;
  const run = () => {
    if (pointerHeld || drag) { setTimeout(run, 60); return; }
    panelQueued = false;
    renderPanel();
  };
  setTimeout(run, 0);
}

function renderPanel() {
  const host = $('#partPanel');
  if (!panelPart) return;
  const part = findTask(panelPart);
  const project = part && getProject(part.parentId);
  if (!project) { closePart({ refocus: false }); return; }   // deleted or archived elsewhere
  const id = part.id;

  // keep the reader's place, and anything typed but not yet saved
  const had = host.contains(document.activeElement) ? document.activeElement : null;
  const keep = had && had.dataset.key ? { key: had.dataset.key, value: had.value, dirty: had.value !== had.defaultValue } : null;
  const same = host.dataset.part === id;
  const scrolled = same ? host.scrollTop : 0;
  host.dataset.part = id;
  drawingProject = true;
  host.innerHTML = '';
  drawingProject = false;
  host.classList.remove('hidden');
  const cat = getCat(project.categoryId);
  host.className = 'part-panel tint-' + (cat ? cat.color : 'gray') + (currentPage === 'dashboard' ? ' is-over' : '');

  const top = host.appendChild(el('div', 'panel-top'));
  const name = liveField(el('input', 'text-input panel-name'), id + ':title', part.title, (v) => { patchPart(id, { title: v }); queuePanel(); });
  name.setAttribute('aria-label', 'Part name');
  top.appendChild(name);
  const more = top.appendChild(uiButton('prow-more', '\u22ef', 'panel:more'));
  more.setAttribute('aria-label', 'More');
  more.onclick = (e) => { e.stopPropagation(); openMenu(more, partMenuItems(part, { open: false })); };
  const shut = top.appendChild(uiButton('prow-more', '\u2715', 'panel:close', () => closePart()));
  shut.setAttribute('aria-label', 'Close');

  const meta = host.appendChild(el('div', 'panel-meta'));
  meta.appendChild(statusPill(part));
  meta.appendChild(el('span', 'panel-time')).textContent = timeLeft(part);
  meta.appendChild(importanceBars(part.weight));
  meta.appendChild(uiButton('panel-project', project.name, 'panel:project', () => goProject(project.id)));

  const main = part.done ? ['Reopen', () => completePart(id)]
    : part.startedOn ? ['Mark complete', () => completePart(id)]
    : ['Start this part', () => thenResort(id, () => startCard(id))];
  host.appendChild(uiButton('btn-primary panel-main', main[0], 'panel:main', main[1]));

  const field = (label) => {
    const row = host.appendChild(el('div', 'panel-field'));
    row.appendChild(el('span', 'panel-label')).textContent = label;
    return row.appendChild(el('div', 'panel-value'));
  };
  const choices = (box, list, current, key, pick) => {
    const group = box.appendChild(el('div', 'wm'));
    list.forEach(([value, text]) => group.appendChild(uiButton('wm-btn' + (current === value ? ' on' : ''), text, id + ':' + key + value, () => pick(value))));
  };

  const problem = el('div', 'date-error');
  problem.setAttribute('role', 'alert');
  const saveDate = (key, value) => {
    const next = { startBy: part.startBy, deliverBy: part.deliverBy, [key]: value };
    problem.textContent = partDatesProblem(project, next.startBy, next.deliverBy) || '';
    if (!problem.textContent) thenResort(id, () => patchPart(id, { [key]: value }));
  };
  [['startBy', 'Start date', ':start', ':clearstart'], ['deliverBy', 'End date', ':date', ':clear']].forEach(([key, label, dataKey, clearKey]) => {
    const box = field(label);
    const date = el('input', 'text-input panel-date');
    date.type = 'date';
    date.value = part[key] || '';
    date.dataset.key = id + dataKey;
    date.setAttribute('aria-label', label);
    // a year being typed passes through 0002 and 0020 on the way
    date.onchange = () => { if (!date.value || date.value >= '2000') saveDate(key, date.value || null); };
    box.appendChild(date);
    if (part[key]) box.appendChild(uiButton('btn-ghost', 'Clear', id + clearKey, () => saveDate(key, null)));
    if (!part[key] && project[key]) box.appendChild(el('span', 'panel-hint')).textContent = 'from project: ' + shortDate(project[key]);
  });
  host.appendChild(problem);

  choices(field('Time needed'), [[1, '1 day'], [7, '1 week'], [14, '2 weeks']], part.estDays || 7, 'len', (v) => thenResort(id, () => patchPart(id, { estDays: v })));

  const weight = el('select', 'text-input panel-select');
  weight.dataset.key = id + ':weight';
  weight.setAttribute('aria-label', 'Importance');
  IMPORTANCE.forEach((text, i) => {
    const o = weight.appendChild(el('option'));
    o.value = i + 1;
    o.textContent = text;
  });
  weight.value = part.weight || 1;
  weight.onchange = () => patchPart(id, { weight: Number(weight.value) });
  field('Importance').appendChild(weight);

  if (!startOf(part) || !endOf(part)) {
    choices(field('Urgency'), [['idle', 'No rush'], ['due', 'Due'], ['today', 'Today']], upkeepOf(part), 'up', (v) => thenResort(id, () => setUpkeep(id, v)));
  }

  const steps = stepsOf(part);
  const setSteps = (next) => patchPart(id, { steps: next });
  host.appendChild(el('h2', 'panel-head')).textContent = steps.length
    ? `Steps (${steps.filter((s) => s.done).length} of ${steps.length})` : 'Steps';
  const list = host.appendChild(el('div', 'psteps'));
  steps.forEach((s) => {
    const line = el('div', 'pstep' + (s.done ? ' is-done' : ''));
    line.dataset.step = s.id;
    const grip = line.appendChild(uiButton('pgrip', '\u2237', id + ':sg:' + s.id));
    grip.title = 'Drag to reorder';
    grip.setAttribute('aria-label', 'Drag to reorder step');
    const tick = line.appendChild(el('input'));
    tick.type = 'checkbox';
    tick.checked = s.done;
    tick.dataset.key = id + ':tick:' + s.id;
    tick.setAttribute('aria-label', 'Done: ' + s.title);
    tick.onchange = () => {
      if (tick.checked) strikeStep(id, s.id, s.title);
      thenResort(id, () => toggleStep(id, s.id));
    };
    line.appendChild(liveField(el('input', 'text-input pstep-title'), id + ':step:' + s.id, s.title, (v) => {
      // an emptied name removes the step, as it would fail to save anyway
      setSteps(stepsOf(findTask(id)).map((x) => (x.id === s.id ? { ...x, title: v } : x)));
      queuePanel();
    })).setAttribute('aria-label', 'Step name');
    const del = line.appendChild(uiButton('pstep-del', '\u2715', id + ':sd:' + s.id, () => setSteps(stepsOf(findTask(id)).filter((x) => x.id !== s.id))));
    del.setAttribute('aria-label', 'Delete step');
    list.appendChild(line);
  });
  if (steps.length < STEP_MAX) {
    const add = host.appendChild(el('input', 'text-input pstep-new'));
    add.placeholder = 'Add a step\u2026';
    add.setAttribute('aria-label', 'New step');
    add.dataset.key = id + ':new';
    add.onkeydown = (e) => {
      if (e.key !== 'Enter' || !add.value.trim()) return;
      const title = add.value;
      add.value = '';
      setSteps([...stepsOf(findTask(id)), { title, done: false }]);
    };
  }

  host.appendChild(el('h2', 'panel-head')).textContent = 'Notes';
  const note = el('textarea', 'text-area panel-note');
  note.placeholder = 'Note';
  note.setAttribute('aria-label', 'Note');
  note.rows = 3;
  host.appendChild(liveField(note, id + ':note', part.note || '', (v) => { patchPart(id, { note: v.trim() }); queuePanel(); }));

  host.scrollTop = scrolled;
  if (keep && same) {
    const again = host.querySelector(`[data-key="${CSS.escape(keep.key)}"]`);
    if (again) { again.focus(); if (keep.dirty) again.value = keep.value; }
  }
}

/* ---- the Workflow board ----
   Every current project's parts in three columns. A card's column is worked out
   from the part itself (done, started, or neither), so nothing new is saved. */
const COLUMNS = [['todo', 'To do', 'Nothing waiting to be started'], ['doing', 'In progress', 'Nothing on the go'], ['done', 'Done', 'Nothing finished yet']];
const columnOf = (t) => (t.done ? 'done' : t.startedOn ? 'doing' : 'todo');
let showOlderDone = false;

// projects in the order their tiles sit on the dashboard
function orderedProjects() {
  const placed = (state.settings.dashLayout || []).map((t) => t.id);
  const at = (p) => { const i = placed.indexOf('project:' + p.id); return i < 0 ? placed.length : i; };
  return (state.projects || []).slice().sort((a, b) => at(a) - at(b) || (a.order || 0) - (b.order || 0));
}

// `list` arrives in project then part order, which a stable sort keeps for ties
function sortColumn(col, list) {
  if (col === 'done') {
    const when = (t) => (t.completedOn || '') + ' ' + (t.completedAt || '');
    return list.sort((a, b) => when(b).localeCompare(when(a)));
  }
  if (state.settings.workflowSort === 'project') return list;
  if (state.settings.workflowSort === 'colour') return byColour(list);
  const date = (t) => (col === 'todo' ? startOf(t) : endOf(t)) || '9999';
  return list.sort((a, b) => date(a).localeCompare(date(b)));
}

// A project's parts in the order its two screens show them. The saved order is
// never touched, so Manual is always there to go back to.
let heldParts = null;                  // the old order, kept a moment after a click
function shownParts(projectId) {
  const parts = subtasksOf(projectId);
  if (dashEditing || state.settings.partSort !== 'colour') return parts;
  if (heldParts && heldParts.projectId === projectId) {
    const at = (t) => heldParts.ids.indexOf(t.id);
    return parts.sort((a, b) => at(a) - at(b));
  }
  return byColour(parts);
}

// Run a click's change. If it recolours the card, leave the card where it was
// long enough to be seen, then slide it to its new place.
function thenResort(partId, change) {
  const part = findTask(partId);
  if (!part || heldParts || state.settings.partSort !== 'colour' || currentPage === 'workflow') { change(); return; }
  const was = colourRank(part);
  heldParts = { projectId: part.parentId, ids: shownParts(part.parentId).map((t) => t.id) };
  change();
  if (colourRank(findTask(partId)) === was) { heldParts = null; return; }
  setTimeout(resort, 400);
}
function resort() {
  if (drag || (currentPage === 'project' && pointerHeld)) { setTimeout(resort, 100); return; }
  heldParts = null;
  const screen = currentPage === 'project';
  if (!screen && currentPage !== 'dashboard') return;
  const focused = document.activeElement && document.activeElement.closest('#dashGrid .part');
  if (screen) renderProject(); else renderDashboard();
  if (focused) { const again = document.querySelector(`#dashGrid .part[data-part="${CSS.escape(focused.dataset.part)}"]`); if (again) again.focus(); }
}

function renderWorkflow() {
  const host = $('#page-workflow');
  if (!host || currentPage !== 'workflow') return;
  if (drag) { setTimeout(renderWorkflow, 100); return; }          // not under a drag
  animated(host, '.wf-card', drawWorkflow);
}
function drawWorkflow() {
  const host = $('#page-workflow');
  applyPartText();
  const focused = host.contains(document.activeElement) ? document.activeElement.closest('[data-key]') : null;
  const key = focused && focused.dataset.key;
  const scrolls = new Map([...host.querySelectorAll('.wf-column')].map((n) => [n.dataset.col, n.querySelector('.wf-list').scrollTop]));
  host.innerHTML = '';

  const projects = orderedProjects();
  let chosen = state.settings.workflowProject;
  if (!projects.some((p) => p.id === chosen)) chosen = 'all';

  const bar = el('div', 'wf-bar');
  bar.appendChild(el('h1', 'archive-title')).textContent = 'Workflow';
  const filter = el('select', 'text-input wf-filter');
  filter.setAttribute('aria-label', 'Project');
  filter.dataset.key = 'filter';
  [['all', 'All projects'], ...projects.map((p) => [p.id, p.name])].forEach(([value, text]) => {
    const o = el('option');
    o.value = value;
    o.textContent = text;
    filter.appendChild(o);
  });
  filter.value = chosen;
  filter.onchange = () => { state.settings.workflowProject = filter.value; save(); renderWorkflow(); };
  bar.appendChild(filter);
  const add = bar.appendChild(el('button', 'due-toggle'));
  add.type = 'button';
  add.dataset.key = 'newproject';
  add.textContent = '\uff0b New project';
  add.onclick = () => openProjectModal(null);
  bar.appendChild(displayButton(DISPLAY_BOARD, renderWorkflow));
  host.appendChild(bar);

  const parts = projects.filter((p) => chosen === 'all' || p.id === chosen).flatMap((p) => subtasksOf(p.id));
  const board = el('div', 'wf-board');
  const recent = addDays(todayKey(), -13);
  COLUMNS.forEach(([col, name, empty]) => {
    let list = sortColumn(col, parts.filter((t) => columnOf(t) === col));
    const column = el('section', 'wf-column');
    column.dataset.col = col;
    const head = column.appendChild(el('h2', 'wf-head'));
    head.textContent = name;
    head.appendChild(el('span', 'wf-count')).textContent = list.length;
    const body = column.appendChild(el('div', 'wf-list'));
    let older = 0;
    if (col === 'done' && !showOlderDone) {
      const all = list.length;
      list = list.filter((t) => (t.completedOn || '') >= recent);
      older = all - list.length;
    }
    let group = null;
    list.forEach((t) => {
      if (col !== 'done' && state.settings.workflowSort === 'project' && t.parentId !== group) {
        group = t.parentId;
        body.appendChild(el('h3', 'wf-group')).textContent = getProject(group).name;
      }
      body.appendChild(boardCard(t));
    });
    if (!list.length) body.appendChild(el('p', 'empty-hint wf-empty')).textContent = empty;
    if (older) {
      const more = body.appendChild(el('button', 'btn-ghost wf-older'));
      more.type = 'button';
      more.dataset.key = 'older';
      more.textContent = `Show older (${older})`;
      more.onclick = () => { showOlderDone = true; renderWorkflow(); };
    }
    board.appendChild(column);
  });
  host.appendChild(board);
  board.querySelectorAll('.wf-column').forEach((n) => { n.querySelector('.wf-list').scrollTop = scrolls.get(n.dataset.col) || 0; });
  if (key) { const again = host.querySelector(`[data-key="${CSS.escape(key)}"]`); if (again) again.focus(); }
  queueCounts();
}

function boardCard(part) {
  const p = getProject(part.parentId);
  const card = el('div', 'wf-card tint-' + ((getCat(p.categoryId) || {}).color || 'gray'));
  card.dataset.part = part.id;
  card.dataset.key = part.id;
  card.tabIndex = 0;
  card.setAttribute('aria-label', `${part.title}, ${p.name}. Alt and arrow keys move it between columns.`);
  const top = card.appendChild(el('div', 'wf-top'));
  const label = top.appendChild(el('button', 'wf-project'));
  label.type = 'button';
  label.textContent = p.name;
  label.title = 'Open ' + p.name;
  label.onclick = () => goProject(p.id);
  card.appendChild(partBox(part, { board: true }));
  nwDustLabel(card, part);
  return card;
}

// Move a part to another column, with an Undo that puts it back exactly.
function moveToColumn(id, col) {
  const t = findTask(id);
  if (!t || columnOf(t) === col) { renderWorkflow(); return; }
  const before = JSON.stringify(t);
  if (col === 'done') toggleTask(id);
  else {
    if (t.done) toggleTask(id);
    if (col === 'todo') setStarted(id, null);
    else if (!findTask(id).startedOn) setStarted(id, todayKey());
  }
  renderWorkflow();
  toast(`Moved \u201c${t.title}\u201d to ${COLUMNS.find((c) => c[0] === col)[1]}`, 'Undo', () => {
    state.tasks = state.tasks.map((x) => (x.id === id ? JSON.parse(before) : x));
    afterChange();
  });
}

function wireWorkflow() {
  const host = $('#page-workflow');
  host.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.wf-card');
    if (!card || drag || e.button !== 0) return;
    // on a touch screen a swipe over a card scrolls; the top strip drags it
    if (e.pointerType === 'touch' && !e.target.closest('.wf-top')) return;
    armDrag(e, card, '.wf-card');
  });
  host.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('wf-card')) {
      e.preventDefault();
      openPart(e.target.dataset.part);
      return;
    }
    if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();                       // Alt+Left is otherwise "back"
    const card = e.target.closest('.wf-card');
    if (!card) return;
    const id = card.dataset.part;
    const at = COLUMNS.findIndex((c) => c[0] === columnOf(findTask(id)));
    const next = COLUMNS[at + (e.key === 'ArrowLeft' ? -1 : 1)];
    if (!next) return;
    moveToColumn(id, next[0]);
    const again = host.querySelector(`.wf-card[data-part="${CSS.escape(id)}"]`);
    if (again) again.focus();
  });
}

// the column under the pointer takes the placeholder, above or below its cards
function placeInColumns() {
  const { holder, x, y } = drag;
  const column = [...$('#page-workflow').querySelectorAll('.wf-column')].find((n) => {
    const r = n.getBoundingClientRect();
    return x >= r.left && x <= r.right;
  });
  if (!column) return;
  const list = column.querySelector('.wf-list');
  const cards = [...list.querySelectorAll(':scope > .wf-card')].filter((n) => n !== drag.item);
  const ref = cards.find((n) => { const r = restingRect(n); return y < r.top + r.height / 2; })
    || (cards.length ? cards[cards.length - 1].nextSibling : list.firstChild);
  if (holder.parentNode === list && (ref === holder || ref === holder.nextSibling)) return;
  const moving = [...new Set([...cards, ...holder.parentNode.querySelectorAll(':scope > .wf-card')])].filter((n) => n !== drag.item);
  slide(moving, () => list.insertBefore(holder, ref));
}

/* ---- overdue, behind a toggle ---- */
// Overdue used to be marked on every affected row, which put red on the
// dashboard permanently. It is one button now: a count you can ignore, and a
// list when you want to know where.
function renderOverdue() {
  const btn = $('#overdueToggle'), pop = $('#overduePop');
  if (!btn || !pop) return;
  const rows = dashboardNow();
  const items = rows.overdue.concat(rows.dueToday.filter((r) => false));
  btn.classList.toggle('hidden', !items.length);
  if (!items.length) { pop.classList.add('hidden'); btn.setAttribute('aria-expanded', 'false'); return; }
  btn.textContent = `${items.length} overdue`;
  pop.innerHTML = '';
  items.forEach((r) => {
    const row = el('div', 'od-row');
    const ring = statusRing('pending', { title: r.t.title,
      onclick: () => { toggleTask(r.t.id); renderDashboard(); } });
    ring.title = 'Tick off';
    row.appendChild(ring);
    const nm = el('button', 'od-name');
    nm.type = 'button';
    nm.textContent = r.t.title;
    nm.onclick = () => openEditModal(r.t.id);
    row.appendChild(nm);
    const when = el('span', 'od-when');
    when.textContent = relativeDue(r.due);
    row.appendChild(when);
    pop.appendChild(row);
  });
  if (!btn.dataset.wired) {
    btn.dataset.wired = '1';
    btn.onclick = (e) => {
      e.stopPropagation();
      const open = pop.classList.toggle('hidden');
      btn.setAttribute('aria-expanded', open ? 'false' : 'true');
    };
    document.addEventListener('click', (e) => {
      // a dialog opened from the list sits over it, so its clicks are not "outside"
      if (!pop.classList.contains('hidden') && !pop.contains(e.target) && e.target !== btn
          && !e.target.closest('.modal-overlay')) {
        pop.classList.add('hidden');
        btn.setAttribute('aria-expanded', 'false');
      }
    });
    // ahead of the dialogs' own Escape: with one open over the list, only it closes
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || document.querySelector('.modal-overlay:not(.hidden)')) return;
      pop.classList.add('hidden'); btn.setAttribute('aria-expanded', 'false');
    }, true);
  }
}
