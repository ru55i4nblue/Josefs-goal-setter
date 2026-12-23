/* ============================================================
   Goal Setter — data model
   ------------------------------------------------------------
   One flat `tasks` array + a `categories` list. Every task carries a
   categoryId, a weight (1-5), an optional note and an OPTIONAL deliverBy date.
   Undated tasks are a someday pile: visible in their category, never overdue,
   and excluded from every date-scoped progress bar.

   Categories are grouping only — progress is driven by dates, not by category
   type — so every category can be renamed and deleted, including the starters.
   Category types:
     weekly  — lives in the week of its deliverBy date
     daily   — appears on its deliverBy date (or per weekday if recurring)
     routine — a standing list; carries NO date and can't move in/out
     custom  — persists until completed or deleted, then goes to its archive
   ============================================================ */

/* ---------- date helpers ---------- */
const pad = (n) => String(n).padStart(2, '0');
const todayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// A week is identified by the date it starts on, which follows the user's chosen
// start day. Keying it this way makes the progress bar, the weekly archive and
// the recurring-task reset agree on where the week breaks — an ISO week number
// would have pinned them to Monday no matter what the user picked. It also
// compares correctly across a year boundary, which "2026-W01" does not.
function weekKey(d = new Date()) { return weekRangeOf(todayKey(d)).from; }
const nowTime = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/* ---------- date formatting (user-selectable) ---------- */
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
function dateParts(key) {
  const [y, m, d] = key.split('-').map(Number);
  const wd = new Date(y, m - 1, d).getDay();
  return {
    y, m, d, key,
    dd: pad(d), mm: pad(m),
    MS: MONTHS_SHORT[m - 1], ML: MONTHS_LONG[m - 1],
    DS: DAYS_SHORT[wd], DL: DAYS_LONG[wd],
    ord: ordinal(d)
  };
}

// `full` is used for headings and day titles; `short` for tight spots like the
// deliver-by badge on a task row.
const DATE_FORMATS = [
  { id: 'wd-mon-d',    full: (p) => `${p.DS}, ${p.MS} ${p.d}`,        short: (p) => `${p.MS} ${p.d}` },
  { id: 'wdl-mon-d',   full: (p) => `${p.DL}, ${p.MS} ${p.d}`,        short: (p) => `${p.MS} ${p.d}` },
  { id: 'wdl-ord-mon', full: (p) => `${p.DL}, ${p.ord} ${p.ML}`,      short: (p) => `${p.ord} ${p.MS}` },
  { id: 'wd-d-mon',    full: (p) => `${p.DS} ${p.d} ${p.MS}`,         short: (p) => `${p.d} ${p.MS}` },
  { id: 'ord-mon',     full: (p) => `${p.ord} ${p.ML}`,               short: (p) => `${p.ord} ${p.MS}` },
  { id: 'd-mon-y',     full: (p) => `${p.d} ${p.ML} ${p.y}`,          short: (p) => `${p.d} ${p.MS}` },
  { id: 'mon-d-y',     full: (p) => `${p.ML} ${p.d}, ${p.y}`,         short: (p) => `${p.MS} ${p.d}` },
  { id: 'mon-d',       full: (p) => `${p.MS} ${p.d}`,                 short: (p) => `${p.MS} ${p.d}` },
  { id: 'dmy-slash',   full: (p) => `${p.dd}/${p.mm}/${p.y}`,         short: (p) => `${p.dd}/${p.mm}` },
  { id: 'mdy-slash',   full: (p) => `${p.mm}/${p.dd}/${p.y}`,         short: (p) => `${p.mm}/${p.dd}` },
  { id: 'iso',         full: (p) => p.key,                            short: (p) => `${p.mm}-${p.dd}` }
];
const DEFAULT_DATE_FORMAT = 'wd-mon-d';   // Sat, Jul 25

function dateFormat() {
  const id = (typeof state !== 'undefined' && state.settings && state.settings.dateFormat) || DEFAULT_DATE_FORMAT;
  return DATE_FORMATS.find((f) => f.id === id) || DATE_FORMATS[0];
}
// A task can carry no deliver-by date at all; every formatter has to survive it.
const NO_DATE_LABEL = 'No date';
const prettyDate = (key) => (key ? dateFormat().full(dateParts(key)) : NO_DATE_LABEL);
const shortDate = (key) => (key ? dateFormat().short(dateParts(key)) : NO_DATE_LABEL);
// sample renderings for the settings picker
const formatSample = (id) => {
  const f = DATE_FORMATS.find((x) => x.id === id) || DATE_FORMATS[0];
  return f.full(dateParts('2026-07-25'));
};

/* ---------- how far away a deliver-by date is ---------- */
// Compared at local midnight so a task due "today" reads as 0 regardless of clock
// time, and DST shifts can't push a count off by one.
function daysUntil(key) {
  if (!key) return null;
  const [y, m, d] = key.split('-').map(Number);
  const [ty, tm, td] = todayKey().split('-').map(Number);
  return Math.round((new Date(y, m - 1, d) - new Date(ty, tm - 1, td)) / 864e5);
}
function relativeDue(key) {
  const n = daysUntil(key);
  if (n === null) return NO_DATE_LABEL;
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday · overdue';
  if (n < 0) return `${-n} days overdue`;
  return `in ${n} days`;
}
// Compact form for the sticky widget, which has very little room.
function relativeDueShort(key) {
  const n = daysUntil(key);
  if (n === null) return '';                    // widget has no room for "no date"
  if (n === 0) return 'today';
  return n < 0 ? `${-n}d over` : `${n}d`;
}

const DUE_DISPLAYS = [
  ['both', 'Date and days remaining'],
  ['date', 'Date only'],
  ['days', 'Days remaining only']
];
function dueLabel(key) {
  if (!key) return NO_DATE_LABEL;               // both halves would read the same
  const mode = (state.settings && state.settings.dueDisplay) || 'both';
  if (mode === 'date') return prettyDate(key);
  if (mode === 'days') return relativeDue(key);
  return `${prettyDate(key)} · ${relativeDue(key)}`;
}
/* ---------- themes ---------- */
const THEMES = [['light', 'Light'], ['dark', 'Dark'], ['pond', 'Pond'], ['space', 'Outer space'],
  ['ember', 'Ember'], ['tide', 'Tide'], ['moss', 'Moss'], ['clay', 'Clay'], ['dusk', 'Dusk'],
  ['fern', 'Fern'], ['cherry', 'Cherry'], ['saffron', 'Saffron'], ['abyss', 'Abyss'], ['bloom', 'Bloom'], ['hardware', 'Hardware'], ['poster', 'Poster'], ['tokyo', 'Tokyo Underground'], ['station', 'Station board'], ['vorticism', 'Vorticism'], ['futurism', 'Futurism'], ['op', 'Op art'], ['destijl', 'De Stijl'], ['glass', 'Stained glass'], ['dada', 'Dada'], ['zero', 'Zero'], ['bauhaus', 'Bauhaus'], ['concrete', 'Concrete poetry'], ['situ', 'Situationist']];
const THEME_ICONS = { light: '☀️', dark: '🌙', pond: '🪷', space: '✦',
  ember: '🔥', tide: '🌊', moss: '🌿', clay: '🏺', dusk: '🌆', fern: '🍃', cherry: '🍒', saffron: '🌼', abyss: '🕳️', bloom: '🌸', hardware: '🕹️', poster: '📣', tokyo: '⛩️', station: '🚉', vorticism: '🌀', futurism: '💥', op: '🏁', destijl: '🟥', glass: '🪟', dada: '✂️', zero: '⚪', bauhaus: '🔺', concrete: '⌨️', situ: '🗺️' };
// Themes in the dark family wear `dark` as well as their own class, so every
// existing body.dark rule applies and they only override what differs.
/* Gallery previews: [background, surface, primary, accent].
   The four built-in themes are hand-authored in styles.css, so their swatches
   live here; the ten palette themes come from the generated block below, which
   scripts/gen-themes.js rewrites from the same table it builds the themes from.
   Look up through themeSwatch(), never THEME_SWATCH[id] directly — a theme with
   no swatch must lose its preview, not take the app down with it. */
const THEME_SWATCH_BUILTIN = {
  light: ['#ffffff', '#f7f7f5', '#8b5cf6', '#2bff88'],
  dark:  ['#191919', '#202020', '#a78bfa', '#2bff88'],
  pond:  ['#eef5f5', '#f8fbfa', '#2f6b5f', '#5f9e46'],
  space: ['#000000', '#08080b', '#a78bfa', '#67e8f9'],
  hardware: ['#b7b28a', '#fbfbe9', '#ff9a1f', '#0b0b09'],
  poster: ['#958f82', '#ece2cd', '#ee3f28', '#15120f'], situ: ['#e3dac6', '#1b1917', '#c8120f', '#d3d93c'], concrete: ['#edeadf', '#4456c0', '#bb3e33', '#1a1917'], bauhaus: ['#f2e8d8', '#cf3a26', '#1f4f91', '#f0b13c'], zero: ['#e6e6e5', '#fbfbfa', '#c4141c', '#17181a'], dada: ['#b08a50', '#f3efe4', '#c23a2a', '#12100c'], glass: ['#37333a', '#a50d28', '#1b429f', '#f2ae22'], destijl: ['#f7f6f2', '#d8291c', '#1d3f94', '#f3c81b'], op: ['#f3f3f0', '#16161f', '#c4304f', '#3d55c8'], futurism: ['#0f1128', '#f5e6c6', '#ee8a1c', '#ea5226'], vorticism: ['#e76b88', '#f1ead8', '#111111', '#e2503a'], station: ['#ece9df', '#2d3033', '#f4c51c', '#111214'], tokyo: ['#e9d6b9', '#f5e7cb', '#f44b57', '#1f1d1c'],
};
/* GEN:themes-start (scripts/gen-themes.js) */
const THEME_SWATCH_GEN = {
  ember: ['#140e0a', '#221813', '#ff6a1a', '#ffc36b'],
  tide: ['#edf5f7', '#ffffff', '#1f5ad8', '#2ec5b6'],
  moss: ['#0f1511', '#1a241c', '#a4e360', '#f2d466'],
  clay: ['#f8f1e7', '#fffcf7', '#c3410d', '#2f6d5e'],
  dusk: ['#15112a', '#221a3f', '#9278ff', '#ff7eb7'],
  fern: ['#edf7ef', '#fcfefb', '#0b7952', '#93eac0'],
  cherry: ['#170b0f', '#27141a', '#ff3356', '#ffb3bf'],
  saffron: ['#fff8e5', '#fefdf8', '#eca400', '#2b3991'],
  abyss: ['#07111b', '#0d1d2c', '#21c7ed', '#ff8a78'],
  bloom: ['#fff1f6', '#ffffff', '#d92a75', '#ff9b43'],
};
/* GEN:themes-end */
const themeSwatch = (id) =>
  THEME_SWATCH_BUILTIN[id] || THEME_SWATCH_GEN[id] || null;

const DARK_FAMILY = ['dark', 'space', 'ember', 'moss', 'dusk', 'cherry', 'abyss'];
/* How the pickers sort them: the hand-made themes apart, then by ground. */
const SPECIAL_THEMES = ['hardware', 'poster', 'tokyo', 'station', 'vorticism', 'futurism', 'op', 'destijl', 'glass', 'dada', 'zero', 'bauhaus', 'concrete', 'situ'];
const THEME_GROUPS = [['light', 'Light'], ['dark', 'Dark'], ['special', 'Special']];
const themeGroup = (id) => (SPECIAL_THEMES.includes(id) ? 'special' : DARK_FAMILY.includes(id) ? 'dark' : 'light');
const themesIn = (group) => THEMES.filter(([id]) => themeGroup(id) === group);
const themeId = (t) => (THEMES.some(([id]) => id === t) ? t : 'light');
const themeLabel = (t) => (THEMES.find(([id]) => id === themeId(t)) || THEMES[0])[1];

/* ---------- how the sticky widget condenses itself ---------- */
// A stack of category boxes gets unwieldy once there are more than two or three,
// so the widget can also show one category, or a single merged shortlist.
const WIDGET_MODES = [
  ['categories', 'A section per category'],
  ['single', 'One category only'],
  ['top', 'Top tasks across categories']
];
const WIDGET_TOP_MIN = 1;
const WIDGET_TOP_MAX = 12;
// how many sub-tasks the Current objective widget shows at once
const OBJECTIVE_MIN = 1;
const OBJECTIVE_MAX = 10;
// how the Big Picture orders its project cards. Declared up here with the other
// constants because migrate() reads it — a const sitting below its reader is
// what caused the v4 data-loss incident.
const PROJECT_SORTS = ['manual', 'date', 'category'];
// what the calendar lists: everything, or only one-off work
const CALENDAR_FILTERS = ['all', 'oneoffs'];
// how far back a never-cleared recurring task may report as overdue. It stays
// overdue indefinitely; this only stops the date itself becoming absurd, and
// bounds the scan in outstandingInstance().
const RECUR_OVERDUE_CAP = 90;

// ---- logged metrics -------------------------------------------------------
// A metric is a thing the user records by hand, one value per day; `logs` holds
// those values. Charts read nothing else, so a metric's kind decides its input
// control, its clamping and which aggregations make sense for it.
//   number   free value with a unit (kg, pages)
//   scale    bounded rating, default 1-10
//   bool     done / not done, stored 1 or 0
//   duration minutes, entered as minutes
//   count    non-negative whole number (reps, sessions)
// Declared up here with the other constants because migrate() reads them — a
// const sitting below its reader is what caused the v4 data-loss incident.
const METRIC_KINDS = ['number', 'scale', 'bool', 'duration', 'count', 'time'];
// What a duration is shown and typed in. It is always stored in minutes.
const DUR_UNITS = ['min', 'h'];
const METRIC_NAME_MAX = 48;
const METRIC_UNIT_MAX = 12;
const SCALE_FLOOR = 1;
const SCALE_CEIL = 10;
// Metrics borrow the category palette so charts match the rest of the app.
// These must be names the .tint-* classes actually define, or the swatch
// silently falls back to the accent colour and every metric looks alike.
// Ordered so consecutive metrics land far apart in hue. Assigned in list
// order, so neighbours in this array are the ones most likely to share a
// chart: teal (182) next to neon (154) put two near-identical greens on the
// same line chart. Worst adjacent gap is now about 129 degrees.
const METRIC_COLORS = ['neon', 'pink', 'blue', 'amber', 'purple', 'red', 'teal', 'gray'];
// Logs are the only data here with no natural ceiling: one metric logged daily
// is 365 rows a year, and the whole state is one JSON blob that syncs on every
// save. Three years is far more history than any chart range offers.
const LOG_HISTORY_DAYS = 1095;
// ---- dashboard charts -------------------------------------------------------
// A chart is a saved view over one or more metrics. Also read by migrate().
const CHART_TYPES = ['line', 'bar', 'donut', 'number'];
const CHART_RANGES = [['7d', 7], ['30d', 30], ['90d', 90], ['365d', 365]];
const CHART_AGGS = ['avg', 'sum', 'min', 'max', 'last', 'count'];
const CHART_SIZES = ['sm', 'lg'];
const CHART_TITLE_MAX = 40;
// ---- dashboard tiles ----
// Sizes borrowed from the phone: small is a quarter of the row, medium a half,
// large the full width. Declared above migrate() like the rest.
// A twelve-column grid, so a tile can be a quarter, a third, a half or the
// full width -- a third is not expressible on four columns.
// Sixty columns, because that is the smallest number divisible by three, four
// and five -- a fifth, a quarter and a third all have to be exact.
const TILE_COLUMNS = 60;
// 'tq' is offered for "Needs you now" only
const TILE_SIZES = ['xs', 'sm', 'md', 'lg', 'tq', 'xl'];
const TILE_SPAN = { xs: 12, sm: 15, md: 20, lg: 30, tq: 45, xl: 60 };
const TILE_LABEL = { xs: 'Fifth', sm: 'Quarter', md: 'Third', lg: 'Half', tq: 'Three quarters', xl: 'Full width' };
// How tall a tile is relative to its width. 'wide' is the 2:3 height-to-width
// the user asked for; 'auto' lets content decide, as it used to.
// Nothing reads tileRatio any more; it is still kept for older devices.
const TILE_RATIOS = ['wide', 'square', 'auto'];
// How many of the dashboard's rows a tile is tall; three fill the window.
const TILE_ROWS = [1, 2, 3];
// Text size of a project part's name and of the next step under it, and how
// many columns a project's parts are laid in ('auto' follows the tile's width).
const PART_SIZES = ['s', 'm', 'l'];
const PART_TITLE_PX = { s: 12, m: 14, l: 17 };
const PART_SUB_PX = { s: 11, m: 12.5, l: 14 };
const PART_COLS = ['auto', 1, 2, 3, 4];
const defaultRows = (id) => (id.startsWith('project:') ? 2 : 1);
// Where the stats rail sits beside the dashboard grid, and how big it is.
const RAIL_POSITIONS = ['right', 'left', 'top', 'bottom'];
const RAIL_SIZES = ['sm', 'md', 'lg'];
// The built-in panels. Charts join the same grid, keyed 'chart:<id>'.
// How the weekly graphs pick their seven days.
const WEEK_MODES = ['rolling', 'calendar'];
// 'standing' and 'now' are gone; each project is its own tile, keyed
// 'project:<id>', alongside 'chart:<id>'.
const BUILTIN_TILES = ['ratings', 'habits', 'calendar', 'needs', 'caution'];
// Graphs get a quarter, projects a third, everything else a fifth.
const DEFAULT_TILE_SIZE = { ratings: 'sm', habits: 'sm', calendar: 'sm', needs: 'tq', caution: 'sm' };
const PROJECT_TILE_SIZE = 'md';
const PLAIN_TILE_SIZE = 'xs';
// A chart is only graph-shaped if it plots a series; a donut or a single
// figure is not, and does not need the width.
const GRAPH_CHART_TYPES = ['line', 'bar'];
const CHART_MAX_SERIES = 4;   // past this a line chart is unreadable

// How much upkeep a part wants, which is not the same as whether it is done.
// 'idle' is a part that only needs remembering; 'due' wants work; 'today' wants
// it today. Declared above migrate() so the migration can validate against it.
const UPKEEP_STATES = ['idle', 'due', 'today'];
const UPKEEP_LABEL = { idle: 'Just a reminder', due: 'Needs doing', today: 'Needs doing today' };
const upkeepOf = (t) => (UPKEEP_STATES.indexOf(t && t.upkeep) >= 0 ? t.upkeep : 'idle');
const nextUpkeep = (t) =>
  UPKEEP_STATES[(UPKEEP_STATES.indexOf(upkeepOf(t)) + 1) % UPKEEP_STATES.length];
const chartRangeDays = (id) => (CHART_RANGES.find((r) => r[0] === id) || CHART_RANGES[1])[1];

// The seven days the weekly graphs cover. Rolling ends today; calendar snaps
// to the Sunday-to-Saturday week containing today, so the same weekday always
// sits in the same column and weeks can be compared against each other.
function weekWindowEnd() {
  if ((state.settings && state.settings.weekMode) !== 'calendar') return todayKey();
  const sat = 6 - weekdayOf(todayKey());      // 0 = Sunday ... 6 = Saturday
  return addDays(todayKey(), sat);
}
function weekWindowDays() {
  const end = weekWindowEnd();
  return Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));
}
// Day of the month, which is what the user asked the axis to read.
const dayNum = (key) => String(Number(key.slice(8, 10)));

function weekKeyFromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return weekKey(new Date(y, m - 1, d));
}
function weekdayOf(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}
function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return todayKey(new Date(y, m - 1, d + n));
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
// First day of the week containing `key`, per the user's chosen start day.
function mondayOf(key) { return weekRangeOf(key).from; }
function weekDays(startKey) { return Array.from({ length: 7 }, (_, i) => addDays(startKey, i)); }
/* ---------- month grid ----------
   The calendar is a month at a time. The grid always holds whole weeks starting
   on the user's chosen week-start day, so every row is seven cells and the
   leading/trailing days belong to the neighbouring months. */
function monthStart(key) { const [y, m] = key.split('-').map(Number); return `${y}-${pad(m)}-01`; }
function addMonths(key, n) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
}
function sameMonth(a, b) { return a.slice(0, 7) === b.slice(0, 7); }
function monthLabel(key) { const p = dateParts(key); return `${p.ML} ${p.y}`; }
function monthGridDays(key) {
  const first = monthStart(key);
  const start = weekRangeOf(first).from;              // back to the week's start day
  const last = addDays(addMonths(first, 1), -1);
  const end = weekRangeOf(last).from;
  const rows = Math.round((new Date(end.slice(0, 4), +end.slice(5, 7) - 1, +end.slice(8))
    - new Date(start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8))) / 6048e5) + 1;
  return Array.from({ length: rows * 7 }, (_, i) => addDays(start, i));
}

/* What the calendar shows on a given day. Unlike the category boxes this is
   purely date-driven: a task appears on the day it's actually due, and recurring
   work on the days it recurs. Routine never appears — it carries no date at all
   and is a standing list, so it would repeat in all 35 cells and bury the month. */
function calendarTasksFor(dateKey) {
  const oneOffsOnly = (state.settings && state.settings.calendarFilter) === 'oneoffs';
  const live = topLevelTasks(state.tasks).filter((t) => {
    if (catType(t.categoryId) === 'routine') return false;
    if (t.recurring) return !oneOffsOnly && recursOn(t, dateKey);
    return dueDateOf(t) === dateKey;
  });
  if (dateKey >= todayKey()) return live;
  // Completed one-offs are swept at rollover; the daily archive keeps the last
  // week of them, so recent days aren't blank.
  const arch = (state.dailyArchive || []).find((a) => a.date === dateKey);
  if (!arch) return live;
  const seen = new Set(live.map((t) => t.id));
  return live.concat((arch.tasks || []).filter((t) =>
    t && !seen.has(t.id) && catType(t.categoryId) !== 'routine'
    && !(oneOffsOnly && t.recurring)));
}

/* Projects land on the calendar on their deadline — their own if they have one,
   otherwise the last thing inside them, which is what projectDue() reports.
   They are not tasks and carry no weight, so they're drawn as their own kind of
   marker rather than mixed in with the task pills. */
function calendarProjectsFor(dateKey) {
  return (state.projects || []).filter((p) => projectDue(p) === dateKey);
}
// "3 – 9 Aug", for labelling a week without spelling both dates out in full.
function weekRangeLabel(startKey) {
  return `${shortDate(startKey)} – ${shortDate(addDays(startKey, 6))}`;
}

/* ---------- defaults ---------- */
// Selectable category colours (id -> label). Also used for swatches in the UI.
const CAT_COLORS = [
  ['purple', 'Purple'], ['neon', 'Green'], ['blue', 'Blue'], ['amber', 'Amber'],
  ['pink', 'Pink'], ['teal', 'Teal'], ['red', 'Red'], ['gray', 'Grey']
];

const BUILTIN_CATEGORIES = [
  { id: 'weekly',  name: 'Weekly',  builtin: true, type: 'weekly',  color: 'neon',   widget: true, expanded: false, sort: 'manual', limit: 2 },
  { id: 'daily',   name: 'Daily',   builtin: true, type: 'daily',   color: 'purple', widget: true, expanded: false, sort: 'manual', limit: 3 },
  { id: 'routine', name: 'Routine', builtin: true, type: 'routine', color: 'gray',   widget: true, expanded: false, sort: 'manual', limit: 2 }
];

function defaultState() {
  return {
    version: 4,
    categories: BUILTIN_CATEGORIES.map((c) => ({ ...c })),
    projects: [],       // big picture projects; their sub-tasks live in `tasks`
    tasks: [],
    archive: [],        // completed tasks from custom categories
    deleted: [],        // recently deleted tasks, newest first (pruned after 30 days)
    projectArchive: [], // finished projects, each carrying its own sub-tasks
    metrics: [],        // things the user logs by hand; see METRIC_KINDS
    logs: [],           // [{id, metricId, date, value, note}] — one per metric per day
    dailyArchive: [],   // [{date, tasks:[snapshot]}]
    weeklyArchive: [],  // [{week, tasks:[snapshot]}]
    dayOrders: {},      // { 'YYYY-MM-DD': { taskId: index } } — per-day manual order
    settings: {
      showImport: true, showWeightNotes: true,
      dateFormat: DEFAULT_DATE_FORMAT, dueDisplay: 'both',
      widgetMode: 'categories', widgetCategory: 'daily', widgetTop: 5,
      weekStart: 1, milestones: [],
      objectiveProject: null, objectiveCount: 4,
      projectSort: 'manual', calendarFilter: 'all',
      dashCharts: [],     // saved dashboard charts; see CHART_TYPES
      sidebarCollapsed: false,
      dashLayout: [],     // [{id, size, rows}] — tile order, width and height
      partTitleSize: 'm', // see PART_SIZES
      partSubSize: 'm',
      weekMode: 'rolling', // 'rolling' = last 7 days, 'calendar' = Sun–Sat; per tile override in dashLayout
      tileRatio: 'wide',  // see TILE_RATIOS
      railPos: 'right',   // see RAIL_POSITIONS
      cardView: 'details', // see CARD_VIEWS
      partSort: 'manual',  // project cards: manual | colour
      workflowSort: 'colour', // the Workflow board: see BOARD_SORTS
      workflowProject: 'all', // the Workflow board's filter
      railSize: 'md',     // see RAIL_SIZES
      showNeeds: true,     // the "Needs you now" tile
      showCaution: true,   // the "Master caution" tile
      showDust: true       // dust on cards nobody has touched
    },
    taskmasterView: 'categories',   // 'categories' (per-category boxes) | 'grouped' (one due-today box)
    lastDay: todayKey(),
    notToday: [],               // [{id, d}] parts put off until tomorrow
    cautionSeen: [],            // problems already acknowledged; see cautionKeys()
    history: [],                // what happened to projects and parts; see historyPicture()
    historySince: todayKey(),   // the day the log was first switched on
    lastWeek: weekKey(),
    loggedDays: [],
    logTime: '22:00',
    widgetOpen: false,
    objectiveOpen: false,      // the Current objective widget toggles independently
    theme: 'light'
  };
}

/* ---------- the history log ----------
   A dated list of what happened to projects and their parts, added to by save()
   comparing the state with how it last saw it. Ids only: never a name or any
   text the owner wrote. A record is
     { id, d: local date, t: clock time, k: kind, p: project id, c: part id,
       s: step id, from, to }
   with the last five only where they mean something. It is only added to; the
   part itself is always the truth about what is done. */
const HISTORY_MAX = 4000;
const HISTORY_KEEP_DAYS = 730;
// kind -> what it undoes against, and for the on/off kinds which way it goes
const HISTORY_FAMILY = {
  tick: ['tick', 1], untick: ['tick', 0], 'step-add': ['step', 1], 'step-remove': ['step', 0],
  complete: ['done', 1], reopen: ['done', 0], add: ['part', 1], remove: ['part', 0],
  start: ['started'], unstart: ['started'], startBy: ['startBy'], deliverBy: ['deliverBy'], length: ['length'],
  edit: ['edit'],
  'p-startBy': ['startBy'], 'p-deliverBy': ['deliverBy'], 'p-add': ['project', 1], 'p-remove': ['project', 0],
  'p-archive': ['filed', 1], 'p-restore': ['filed', 0]
};

// what the log compares: every project and part, as last seen
function historyPicture(s) {
  const projects = new Map((s.projects || []).map((p) => [p.id, { startBy: p.startBy || null, deliverBy: p.deliverBy || null }]));
  const parts = new Map();
  (s.tasks || []).forEach((t) => {
    if (!t.parentId || !projects.has(t.parentId)) return;
    const steps = Array.isArray(t.steps) ? t.steps : [];
    const byId = steps.slice().sort((a, b) => String(a.id).localeCompare(String(b.id)));
    parts.set(t.id, {
      project: t.parentId, startBy: t.startBy || null, deliverBy: t.deliverBy || null,
      startedOn: t.startedOn || null, done: !!t.done, length: t.estDays || 7,
      steps: new Map(steps.map((x) => [x.id, !!x.done])),
      text: JSON.stringify([t.title, t.note || '', t.weight, t.upkeep || 'idle', byId.map((x) => [x.id, x.title])])
    });
  });
  return { projects, parts, archived: new Set((s.projectArchive || []).map((e) => e.id)) };
}

function historyDiff(before, after) {
  const out = [];
  // a project coming or going takes its parts with it: that is one event
  after.projects.forEach((now, id) => {
    const was = before.projects.get(id);
    if (!was) { out.push({ k: before.archived.has(id) ? 'p-restore' : 'p-add', p: id }); return; }
    ['startBy', 'deliverBy'].forEach((key) => {
      if (was[key] !== now[key]) out.push({ k: 'p-' + key, p: id, from: was[key], to: now[key] });
    });
  });
  before.projects.forEach((was, id) => {
    if (!after.projects.has(id)) out.push({ k: after.archived.has(id) ? 'p-archive' : 'p-remove', p: id });
  });
  const stayed = (id) => before.projects.has(id) && after.projects.has(id);
  after.parts.forEach((now, id) => {
    if (!stayed(now.project)) return;
    const was = before.parts.get(id);
    const at = { p: now.project, c: id };
    if (!was) { out.push({ k: 'add', ...at }); return; }
    now.steps.forEach((done, step) => {
      if (!was.steps.has(step)) out.push({ k: 'step-add', ...at, s: step });
      else if (was.steps.get(step) !== done) out.push({ k: done ? 'tick' : 'untick', ...at, s: step });
    });
    was.steps.forEach((done, step) => { if (!now.steps.has(step)) out.push({ k: 'step-remove', ...at, s: step }); });
    if (was.startedOn !== now.startedOn) out.push({ k: now.startedOn ? 'start' : 'unstart', ...at, from: was.startedOn, to: now.startedOn });
    if (was.done !== now.done) out.push({ k: now.done ? 'complete' : 'reopen', ...at });
    ['startBy', 'deliverBy', 'length'].forEach((key) => {
      if (was[key] !== now[key]) out.push({ k: key, ...at, from: was[key], to: now[key] });
    });
    // wording that changed only because a step came or went is not also an edit
    const sameSteps = was.steps.size === now.steps.size && [...now.steps.keys()].every((x) => was.steps.has(x));
    const plain = (text) => JSON.stringify(JSON.parse(text).slice(0, sameSteps ? 5 : 4));
    if (was.text !== now.text && plain(was.text) !== plain(now.text)) out.push({ k: 'edit', ...at });
  });
  before.parts.forEach((was, id) => {
    if (!after.parts.has(id) && stayed(was.project)) out.push({ k: 'remove', p: was.project, c: id });
  });
  return out;
}

// add events to the state, stamped; an edit counts once per part per day
function recordHistory(s, events, day = todayKey(), time = nowTime()) {
  events.forEach((e) => {
    if (e.k === 'edit' && s.history.some((x) => x.k === 'edit' && x.c === e.c && x.d === day)) return;
    s.history.push({ id: uid(), d: day, t: time, ...e });
  });
}

const sortHistory = (list) => list.sort((a, b) => (a.d + (a.t || '')).localeCompare(b.d + (b.t || '')));

// a copy adopted from another device keeps what this one had recorded
function adoptHistory(next, local) {
  const seen = new Set(next.history.map((e) => e.id));
  next.history = sortHistory(next.history.concat((local.history || []).filter((e) => !seen.has(e.id)))).slice(-HISTORY_MAX);
  if (local.historySince && local.historySince < next.historySince) next.historySince = local.historySince;
}

/* ---- reading it ----
   Worked out once for each change to the list, not once for each card. */
let historyRead = { list: null, length: 0 };
function historyIndex() {
  const list = state.history || [];
  if (historyRead.list === list && historyRead.length === list.length) return historyRead;
  const groups = new Map();           // part, day and what is being changed
  const ticks = new Map(), completes = new Map();
  list.forEach((e) => {
    if (!e.c || !HISTORY_FAMILY[e.k]) return;
    const key = e.c + '|' + e.d + '|' + HISTORY_FAMILY[e.k][0] + '|' + (e.s || '');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
    const into = e.k === 'tick' ? [ticks, e.c + '|' + e.s] : e.k === 'complete' ? [completes, e.c] : null;
    if (into) {
      if (!into[0].has(into[1])) into[0].set(into[1], []);
      into[0].get(into[1]).push(e.d);
    }
  });
  const touched = new Map();          // part -> the days something stuck
  groups.forEach((events) => {
    const first = events[0], last = events[events.length - 1];
    const way = HISTORY_FAMILY[first.k][1];
    // back where it began by the end of the day: ticked then unticked, moved and moved back
    const nothing = first.k === 'edit' ? false
      : way !== undefined ? HISTORY_FAMILY[first.k][1] !== HISTORY_FAMILY[last.k][1]
        : first.from === last.to;
    if (nothing) return;
    if (!touched.has(first.c)) touched.set(first.c, []);
    touched.get(first.c).push(first.d);
  });
  [touched, ticks, completes].forEach((map) => map.forEach((days) => days.sort()));
  historyRead = { list, length: list.length, touched, ticks, completes };
  return historyRead;
}
const latestBy = (days, today) => {
  for (let i = (days || []).length - 1; i >= 0; i--) if (days[i] <= today) return days[i];
  return null;
};

// null means "not known", never "never touched"
function lastTouched(partId, today = todayKey()) {
  const logged = latestBy(historyIndex().touched.get(partId), today);
  if (logged) return logged;
  const part = (state.tasks || []).find((t) => t.id === partId);
  if (!part) return null;
  return [part.completedOn, part.startedOn].filter((d) => d && d <= today).sort().pop() || null;
}

// when the step was last ticked, if it is ticked now
function stepDoneOn(partId, stepId, today = todayKey()) {
  const all = (state.tasks || []).concat(...(state.projectArchive || []).map((e) => e.tasks || []));
  const part = all.find((t) => t.id === partId);
  const step = part && stepsOf(part).find((x) => x.id === stepId);
  return step && step.done ? latestBy(historyIndex().ticks.get(partId + '|' + stepId), today) : null;
}

// the steps and parts finished between two days and still finished, archived projects too
function finishedBetween(from, to) {
  const { ticks, completes } = historyIndex();
  const out = [];
  const add = (days, what) => {
    const d = latestBy(days, to);
    // ticked again after the range: it was finished then, not in it
    if (d && d >= from && days[days.length - 1] === d) out.push({ ...what, date: d });
  };
  const live = (state.projects || []).map((p) => [p.id, (state.tasks || []).filter((t) => t.parentId === p.id)]);
  live.concat((state.projectArchive || []).map((e) => [e.id, e.tasks || []])).forEach(([project, parts]) => {
    parts.forEach((t) => {
      stepsOf(t).forEach((x) => { if (x.done) add(ticks.get(t.id + '|' + x.id), { project, part: t.id, step: x.id }); });
      if (t.done) add(completes.get(t.id), { project, part: t.id, step: null });
    });
  });
  return out;
}

/* ---------- what needs doing, and what has gone quiet ----------
   Days without anyone touching a part: from 7 it is a little stale, from 14
   stale, from 21 very. */
const STALE_DAYS = [7, 14, 21];

// a part waiting for its start date is not stale
function quietDays(part, today = todayKey()) {
  if (part.done) return 0;
  let from = lastTouched(part.id, today) || state.historySince || today;
  const start = startOf(part);
  if (!part.startedOn && start && start > from) from = start;
  return Math.max(0, daysBetween(from, today));
}
const staleLevel = (part, today = todayKey()) => STALE_DAYS.filter((n) => quietDays(part, today) >= n).length;

const openParts = () => (state.tasks || []).filter((t) => t.parentId && !t.done && getProject(t.parentId));
const hiddenToday = (today = todayKey()) => (state.notToday || [])
  .filter((x) => x.d === today && openParts().some((t) => t.id === x.id));

// every part that wants attention, most pressing first
function needsNow(today = todayKey()) {
  const hidden = new Set(hiddenToday(today).map((x) => x.id));
  const open = openParts().filter((t) => !hidden.has(t.id));
  const tie = (a, b) => (b.weight || 1) - (a.weight || 1)
    || String(endOf(a) || '9999').localeCompare(String(endOf(b) || '9999')) || String(a.id).localeCompare(String(b.id));
  const urgent = open.filter((t) => ['black', 'red', 'orange'].includes(statusOf(t, today).key))
    .sort((a, b) => colourRank(a, today) - colourRank(b, today) || tie(a, b));
  const stale = open.filter((t) => !urgent.includes(t) && staleLevel(t, today) >= 2)
    .sort((a, b) => quietDays(b, today) - quietDays(a, today) || tie(a, b));
  return urgent.concat(stale);
}

// why it is on the list, in one line
function needReason(part, today = todayKey()) {
  const days = (n) => n + (n === 1 ? ' day' : ' days');
  const key = statusOf(part, today).key;
  const steps = stepsOf(part), open = steps.filter((s) => !s.done).length;
  const stepsLeft = !steps.length ? '' : open ? open + (open === 1 ? ' step' : ' steps') + ' left' : 'all steps done';
  const end = endOf(part), start = startOf(part);
  const left = end ? daysBetween(today, end) : null;
  const time = left === null ? '' : left > 0 ? days(left) + ' left' : left === 0 ? 'ends today' : days(-left) + ' over';
  const say = (a, b) => {
    const s = [a, b].filter(Boolean).join(', ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  };
  if (key === 'black') return left < 0 ? say(time, stepsLeft) : say(stepsLeft, time) + '. Not enough time';
  if (key === 'orange') return say(stepsLeft, time) + '. No room to slip';
  if (key === 'red') {
    if (!start || !end) return 'Set to do today';
    const away = daysBetween(today, start);
    const when = away === 0 ? 'Planned to start today' : away === 1 ? 'Starts tomorrow'
      : away > 1 ? 'Starts in ' + days(away) : 'Should have started ' + days(-away) + ' ago';
    const length = { 1: '1 day', 7: '1 week', 14: '2 weeks' }[part.estDays] || '1 week';
    return when + ', ' + length + ' of work';
  }
  return 'Untouched for ' + days(quietDays(part, today));
}

// the next part due to begin, for when nothing needs doing
function nextUp(today = todayKey()) {
  return openParts().filter((t) => !t.startedOn && startOf(t) > today)
    .sort((a, b) => startOf(a).localeCompare(startOf(b)) || String(a.id).localeCompare(String(b.id)))[0] || null;
}

/* ---------- master caution ----------
   "Has anything gone wrong since I last looked?" Six lamps, always in this
   order. Each problem has a key, the lamp and what it is about; a key not yet
   in state.cautionSeen is new. */
const LAMPS = [['behind', 'Behind'], ['now', 'Start now'], ['tight', 'No time to spare'],
  ['stale', 'Gone stale'], ['log', 'Not logged'], ['sync', 'Not synced']];
const LOG_LAMP_HOUR = 20;        // local time from which today counts as missed
const CAUTION_SEEN_MAX = 300;

// the day with no reading that the lamp is about, or null
function missingLogDay(now = new Date()) {
  const ids = new Set(activeMetrics().map((m) => m.id));
  if (!ids.size) return null;
  const today = todayKey(now);
  const day = now.getHours() >= LOG_LAMP_HOUR ? today : addDays(today, -1);
  return (state.logs || []).some((l) => l.date === day && ids.has(l.metricId)) ? null : day;
}

// lamp -> what it is about: part ids, or a day
function cautionLit(now = new Date(), syncDown = false) {
  const today = todayKey(now);
  const parts = openParts();
  const by = (key) => parts.filter((t) => statusOf(t, today).key === key).map((t) => t.id);
  const day = missingLogDay(now);
  return { behind: by('black'), now: by('red'), tight: by('orange'),
    stale: parts.filter((t) => staleLevel(t, today) >= 2).map((t) => t.id),
    log: day ? [day] : [], sync: syncDown ? [today] : [] };
}
const cautionKeys = (lit) => LAMPS.flatMap(([lamp]) => lit[lamp].map((x) => lamp + ':' + x));

// At the day's rollover only: forget what has stopped being a problem. Before
// then, ticking a step and undoing it must not set the panel off again.
function pruneCaution(now = new Date()) {
  const live = new Set(cautionKeys(cautionLit(now)));
  state.cautionSeen = (state.cautionSeen || []).filter((k) => live.has(k));
}

// A phone on an older version drops tiles it has never heard of and sends the
// layout back without them. Put them back where this device had them.
const NEW_TILES = ['needs', 'caution'];
function keepNewTiles(remote, local) {
  const mine = (local.settings && local.settings.dashLayout) || [];
  const theirs = remote && remote.settings && remote.settings.dashLayout;
  if (!Array.isArray(theirs)) return;
  NEW_TILES.forEach((id) => {
    const at = mine.findIndex((t) => t.id === id);
    if (at >= 0 && !theirs.some((t) => t && t.id === id)) theirs.splice(Math.min(at, theirs.length), 0, { ...mine[at] });
  });
}

/* ---------- migration from the v1 shape ---------- */
function migrate(s) {
  // Categories are now just grouping — progress is driven by dates, so none of
  // them is load-bearing and any can be deleted. We only seed the starter set
  // when there are no categories at all; we no longer resurrect them, which is
  // what used to make Daily and Weekly undeletable.
  if (!Array.isArray(s.categories) || !s.categories.length) s.categories = BUILTIN_CATEGORIES.map((c) => ({ ...c }));
  BUILTIN_CATEGORIES.forEach((b) => {
    const found = s.categories.find((c) => c.id === b.id);
    if (found) Object.assign(found, { type: found.type || b.type, color: found.color || b.color });
  });
  s.categories.forEach((c) => {
    if (typeof c.widget !== 'boolean') c.widget = true;
    if (typeof c.expanded !== 'boolean') c.expanded = false;
    if (!c.sort) c.sort = 'manual';
    if (typeof c.limit !== 'number') c.limit = 3;
    if (!c.type) c.type = 'custom';
  });
  if (!Array.isArray(s.tasks)) s.tasks = [];
  if (!Array.isArray(s.archive)) s.archive = [];
  if (!Array.isArray(s.deleted)) s.deleted = [];
  // A null or non-object entry from a damaged save or a foreign sync payload
  // breaks every later pass over these lists — and a migrate() throw blocks all
  // saves, so one bad element could lock the app read-only.
  const isRecord = (t) => !!t && typeof t === 'object' && !Array.isArray(t);
  if (!Array.isArray(s.projectArchive)) s.projectArchive = [];
  s.tasks = s.tasks.filter(isRecord);
  s.archive = s.archive.filter(isRecord);
  s.deleted = s.deleted.filter(isRecord);
  // an archived project carries its sub-tasks with it, so both levels need cleaning
  s.projectArchive = s.projectArchive.filter(isRecord).map((e) => {
    e.tasks = Array.isArray(e.tasks) ? e.tasks.filter(isRecord) : [];
    return e;
  });
  s.deleted.forEach(cleanTaskDates);
  s.projectArchive.forEach((e) => { e.startBy = cleanDay(e.startBy); e.tasks.forEach(cleanTaskDates); });
  // recently-deleted is a safety net, not storage — drop anything over 30 days old
  const cutoff = addDays(todayKey(), -30);
  s.deleted = s.deleted.filter((t) => (t.deletedAt || '9999') >= cutoff).slice(0, 200);
  if (!s.dayOrders || typeof s.dayOrders !== 'object') s.dayOrders = {};
  // a non-object here (a string from a corrupted save or a foreign sync payload)
  // used to survive the truthy check and then throw further down, which trips the
  // load guard and blocks every save — replace anything that isn't a plain object
  if (!s.settings || typeof s.settings !== 'object' || Array.isArray(s.settings)) {
    s.settings = { showImport: true, showWeightNotes: true };
  }
  if (typeof s.settings.showImport !== 'boolean') s.settings.showImport = true;
  if (typeof s.settings.showWeightNotes !== 'boolean') s.settings.showWeightNotes = true;
  if (!DATE_FORMATS.some((f) => f.id === s.settings.dateFormat)) s.settings.dateFormat = DEFAULT_DATE_FORMAT;
  if (!DUE_DISPLAYS.some(([id]) => id === s.settings.dueDisplay)) s.settings.dueDisplay = 'both';
  // existing saves keep the stacked layout they already have
  if (!WIDGET_MODES.some(([id]) => id === s.settings.widgetMode)) s.settings.widgetMode = 'categories';
  if (typeof s.settings.widgetCategory !== 'string') s.settings.widgetCategory = 'daily';
  s.settings.widgetTop = Math.max(WIDGET_TOP_MIN,
    Math.min(WIDGET_TOP_MAX, Math.round(Number(s.settings.widgetTop)) || 5));
  if (!WEEK_STARTS.some(([d]) => d === s.settings.weekStart)) s.settings.weekStart = 1;
  // Milestones: user-defined "everything due by this date" bars. Anything without
  // a usable date is dropped rather than allowed to break the bars column.
  if (!Array.isArray(s.settings.milestones)) s.settings.milestones = [];
  s.settings.milestones = s.settings.milestones
    .filter((m) => m && /^\d{4}-\d{2}-\d{2}$/.test(m.date))
    .map((m) => ({ id: m.id || uid(), name: String(m.name || 'Milestone').slice(0, 40), date: m.date }))
    .slice(0, MILESTONE_MAX);
  // current objective widget: which project, and how many sub-tasks to show
  if (!s.projects.some((p) => p.id === s.settings.objectiveProject)) {
    s.settings.objectiveProject = s.projects.length ? s.projects[0].id : null;
  }
  s.settings.objectiveCount = Math.max(OBJECTIVE_MIN,
    Math.min(OBJECTIVE_MAX, Math.round(Number(s.settings.objectiveCount)) || 4));
  if (!PROJECT_SORTS.includes(s.settings.projectSort)) s.settings.projectSort = 'manual';
  if (!CALENDAR_FILTERS.includes(s.settings.calendarFilter)) s.settings.calendarFilter = 'all';

  // ---- metrics and their logs ----
  // Same hardening as tasks and archive above: a damaged save or a foreign sync
  // payload must not be able to throw in here, because a migrate() throw blocks
  // every save and would lock the app read-only.
  if (!Array.isArray(s.metrics)) s.metrics = [];
  if (!Array.isArray(s.logs)) s.logs = [];
  const seenMetric = new Set();
  s.metrics = s.metrics.filter(isRecord).filter((m) => {
    if (typeof m.id !== 'string' || !m.id || seenMetric.has(m.id)) return false;
    seenMetric.add(m.id);
    return true;
  }).map((m, i) => {
    m.name = String(m.name == null ? '' : m.name).slice(0, METRIC_NAME_MAX).trim() || 'Metric';
    if (!METRIC_KINDS.includes(m.kind)) m.kind = 'number';
    // A duration is stored in minutes, so it must not carry a unit of its own:
    // letting one read "h" while the value is minutes makes the figure lie
    // (380 minutes displayed as "380h"). Scales and booleans have no unit either.
    m.unit = (m.kind === 'duration') ? 'min'
      : (m.kind === 'bool' || m.kind === 'scale' || m.kind === 'time') ? ''
      : String(m.unit == null ? '' : m.unit).slice(0, METRIC_UNIT_MAX);
    if (m.kind !== 'duration') delete m.durUnit;
    else if (!DUR_UNITS.includes(m.durUnit)) m.durUnit = 'min';
    if (!METRIC_COLORS.includes(m.color)) m.color = METRIC_COLORS[i % METRIC_COLORS.length];
    // A scale needs a sane window; everything else is free unless bounds were set.
    // Read a bound as a number only when one is really there: Number(null) is 0
    // and Number('') is 0, so a plain Number.isFinite() test turns "no bound"
    // into "bound of zero" on the SECOND migrate, and clampMetric would then
    // floor every future reading to 0. migrate() runs on every load, so that
    // silently flattens the whole history on the next launch.
    const bound = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v))
      || !Number.isFinite(Number(v))) ? null : Number(v);
    if (m.kind === 'scale') {
      m.min = bound(m.min) === null ? SCALE_FLOOR : bound(m.min);
      m.max = bound(m.max) === null ? SCALE_CEIL : bound(m.max);
      if (m.max <= m.min) { m.min = SCALE_FLOOR; m.max = SCALE_CEIL; }
    } else {
      m.min = bound(m.min);
      m.max = bound(m.max);
    }
    if (typeof m.target !== 'number' || !Number.isFinite(m.target)) m.target = null;
    if (typeof m.archived !== 'boolean') m.archived = false;
    if (typeof m.order !== 'number') m.order = i;
    return m;
  });
  // One entry per metric per day. Later entries win, so a sync that merged two
  // edits of the same day collapses to the newer value rather than charting
  // both. Orphans (metric deleted) are kept: deleting a metric should not be
  // what destroys the history, and every reader skips ids it cannot resolve.
  const byDay = new Map();
  s.logs = s.logs.filter(isRecord).filter((l) => {
    if (typeof l.metricId !== 'string' || !l.metricId) return false;
    if (typeof l.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(l.date)) return false;
    const v = Number(l.value);
    if (!Number.isFinite(v)) return false;
    l.value = v;
    if (typeof l.id !== 'string' || !l.id) l.id = uid();
    l.note = typeof l.note === 'string' ? l.note : '';
    byDay.set(l.metricId + '|' + l.date, l);
    return true;
  }).filter((l) => byDay.get(l.metricId + '|' + l.date) === l);
  const logFloor = addDays(todayKey(), -LOG_HISTORY_DAYS);
  s.logs = s.logs.filter((l) => l.date >= logFloor).sort((a2, b2) => a2.date < b2.date ? -1 : 1);

  // Charts are validated AFTER metrics, because they resolve metric ids: run
  // against the raw list and a null entry from a damaged save throws here,
  // which blocks every save and locks the app read-only.
  // Saved charts. A chart pointing at a deleted metric is repaired rather than
  // dropped, and only discarded when nothing it referenced is left -- the same
  // reasoning as keeping orphan logs.
  if (typeof s.settings.sidebarCollapsed !== 'boolean') s.settings.sidebarCollapsed = false;
  // Tile layout. Unknown ids are dropped and missing built-ins appended, so a
  // layout saved by an older or newer build still opens on a sane dashboard
  // rather than a blank one.
  if (!WEEK_MODES.includes(s.settings.weekMode)) s.settings.weekMode = 'rolling';
  if (!PART_SIZES.includes(s.settings.partTitleSize)) s.settings.partTitleSize = 'm';
  if (!PART_SIZES.includes(s.settings.partSubSize)) s.settings.partSubSize = 'm';
  if (!TILE_RATIOS.includes(s.settings.tileRatio)) s.settings.tileRatio = 'wide';
  if (!RAIL_POSITIONS.includes(s.settings.railPos)) s.settings.railPos = 'right';
  if (!CARD_VIEWS.some(([v]) => v === s.settings.cardView)) s.settings.cardView = 'details';
  if (!PART_SORTS.some(([v]) => v === s.settings.partSort)) s.settings.partSort = 'manual';
  if (!BOARD_SORTS.some(([v]) => v === s.settings.workflowSort)) s.settings.workflowSort = 'colour';
  if (!RAIL_SIZES.includes(s.settings.railSize)) s.settings.railSize = 'md';
  if (!Array.isArray(s.settings.dashLayout)) s.settings.dashLayout = [];
  const seenTile = new Set();
  s.settings.dashLayout = s.settings.dashLayout.filter(isRecord).filter((t) => {
    if (typeof t.id !== 'string' || !t.id || seenTile.has(t.id)) return false;
    if (!BUILTIN_TILES.includes(t.id)
        && !['chart:', 'project:', 'slot:'].some((p) => t.id.startsWith(p))) return false;
    seenTile.add(t.id);
    return true;
  }).map((t) => {
    if (!TILE_SIZES.includes(t.size)) {
      t.size = DEFAULT_TILE_SIZE[t.id] || (t.id.startsWith('project:') ? PROJECT_TILE_SIZE : 'sm');
    }
    if (!TILE_ROWS.includes(t.rows)) t.rows = defaultRows(t.id);
    if (t.id.startsWith('project:') && !PART_COLS.includes(t.cols)) t.cols = 'auto';
    // null means "follow the dashboard setting"; only a real mode overrides it.
    if (!WEEK_MODES.includes(t.weekMode)) t.weekMode = null;
    return t;
  });
  BUILTIN_TILES.forEach((id) => {
    if (seenTile.has(id)) return;
    const tile = { id, size: DEFAULT_TILE_SIZE[id] || 'sm', rows: 1, weekMode: null };
    // what needs doing goes first, the calendar at the right-hand end of the
    // first row, the rest last
    let at = id === 'needs' ? 0 : s.settings.dashLayout.length;
    // and Master caution straight after it, filling the first row
    if (id === 'caution') at = s.settings.dashLayout.findIndex((t) => t.id === 'needs') + 1;
    if (id === 'calendar') {
      let used = 0;
      at = s.settings.dashLayout.findIndex((t) => (used += TILE_SPAN[t.size]) > TILE_COLUMNS - TILE_SPAN[tile.size]);
      if (at < 0) at = s.settings.dashLayout.length;
    }
    s.settings.dashLayout.splice(at, 0, tile);
  });
  if (!Array.isArray(s.settings.dashCharts)) s.settings.dashCharts = [];
  const metricIds = new Set((s.metrics || []).map((m) => m.id));
  s.settings.dashCharts = s.settings.dashCharts.filter(isRecord).map((c, i) => {
    if (typeof c.id !== 'string' || !c.id) c.id = uid();
    c.title = String(c.title == null ? '' : c.title).slice(0, CHART_TITLE_MAX);
    if (!CHART_TYPES.includes(c.type)) c.type = 'line';
    if (!CHART_RANGES.some(([r]) => r === c.range)) c.range = '30d';
    if (!CHART_AGGS.includes(c.agg)) c.agg = 'avg';
    if (!CHART_SIZES.includes(c.size)) c.size = 'sm';
    c.metricIds = (Array.isArray(c.metricIds) ? c.metricIds : [])
      .filter((id) => typeof id === 'string' && metricIds.has(id))
      .slice(0, CHART_MAX_SERIES);
    if (typeof c.order !== 'number') c.order = i;
    return c;
  }).filter((c) => c.metricIds.length);

  // Seed the recurring "cleared through" marker for saves written before it
  // existed, so an already-completed task doesn't resurface its whole backlog.
  s.tasks.forEach((t) => {
    if (!t || !t.recurring) return;
    if (typeof t.clearedThrough !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t.clearedThrough)) {
      t.clearedThrough = t.completedOn || null;
    }
  });

  // Repair: completing a sub-task used to archive it, which took it out of
  // s.tasks — and project progress reads s.tasks, so finished work disappeared
  // from its project instead of counting towards it, leaving every project bar
  // stuck at 0%. Put archived sub-tasks back with the project they belong to.
  if (Array.isArray(s.archive) && Array.isArray(s.projects) && Array.isArray(s.tasks)) {
    const live = new Set(s.projects.map((p) => p && p.id));
    const known = new Set(s.tasks.map((t) => t && t.id));
    const belongs = (t) => !!(t && t.parentId && live.has(t.parentId));
    s.archive.filter(belongs).forEach((t) => {
      if (known.has(t.id)) return;
      known.add(t.id);
      const back = Object.assign({}, t);
      delete back.archivedAt;
      s.tasks.push(back);
    });
    s.archive = s.archive.filter((t) => !belongs(t));
  }
  if (typeof s.objectiveOpen !== 'boolean') s.objectiveOpen = false;
  // lastWeek used to be an ISO week number ("2026-W32"). Rewrite it to the new
  // start-date form for the CURRENT week, so upgrading doesn't look like a week
  // boundary and fire a spurious archive + recurring reset.
  if (/^\d{4}-W\d{2}$/.test(s.lastWeek || '')) {
    // NB: use todayKey() directly — `today` is declared further down, so reading
    // it here threw a TDZ ReferenceError, which load()'s catch turned into a
    // silent reset to defaultState().
    const now = todayKey();
    const back = (weekdayOf(now) - s.settings.weekStart + 7) % 7;
    s.lastWeek = addDays(now, -back);
  }
  if (s.taskmasterView !== 'grouped') s.taskmasterView = 'categories';
  s.theme = themeId(s.theme);

  // --- fold the old v1 arrays into the unified task list (once) ---
  const today = s.lastDay || todayKey();
  const adopt = (t, categoryId, extra = {}) => ({
    id: t.id || uid(),
    title: t.title,
    weight: Math.max(1, Math.min(5, t.weight || 1)),
    note: t.note || '',
    categoryId,
    recurring: !!t.recurring,
    cadence: extra.cadence || (t.recurring ? (categoryId === 'weekly' ? 'weekly' : 'daily') : null),
    days: Array.isArray(t.days) ? t.days : [],
    deliverBy: extra.deliverBy || t.date || t.deliverBy || today,
    done: !!t.done,
    completedAt: t.completedAt || null,
    order: typeof t.order === 'number' ? t.order : 0,
    createdAt: t.createdAt || null
  });

  if (Array.isArray(s.dailyTasks)) {
    s.dailyTasks.forEach((t) => {
      if (!t || !t.title) return;
      s.tasks.push(adopt(t, t.routine ? 'routine' : 'daily', { cadence: 'daily' }));
    });
    delete s.dailyTasks;
  }
  if (Array.isArray(s.scheduled)) {
    s.scheduled.forEach((t) => { if (t && t.title) s.tasks.push(adopt(t, 'daily')); });
    delete s.scheduled;
  }
  if (Array.isArray(s.weeklyTasks)) {
    s.weeklyTasks.forEach((t) => {
      if (!t || !t.title) return;
      s.tasks.push(adopt(t, 'weekly', { cadence: 'weekly', deliverBy: t.date || today }));
    });
    delete s.weeklyTasks;
  }
  if (Array.isArray(s.scheduledWeekly)) {
    s.scheduledWeekly.forEach((t) => { if (t && t.title) s.tasks.push(adopt(t, 'weekly')); });
    delete s.scheduledWeekly;
  }
  delete s.dailySplit;

  // Big picture projects. Anything without a usable name or a category that
  // still exists is dropped rather than left dangling in the UI.
  if (!Array.isArray(s.projects)) s.projects = [];
  s.projects = s.projects
    .filter((p) => p && p.id)
    .map((p, i) => ({
      id: p.id,
      name: String(p.name || 'Project').slice(0, 60),
      categoryId: s.categories.some((c) => c.id === p.categoryId)
        ? p.categoryId
        : (s.categories[0] ? s.categories[0].id : 'daily'),
      deliverBy: /^\d{4}-\d{2}-\d{2}$/.test(p.deliverBy || '') ? p.deliverBy : null,
      note: typeof p.note === 'string' ? p.note : '',
      startBy: cleanDay(p.startBy),
      order: typeof p.order === 'number' ? p.order : i
    }));

  if (!s.projects.some((p) => p.id === s.settings.workflowProject)) s.settings.workflowProject = 'all';

  // normalise every task
  const fallbackCat = s.categories[0] ? s.categories[0].id : 'daily';
  const typeOfCat = (id) => { const c = s.categories.find((x) => x.id === id); return c ? c.type : 'custom'; };
  s.tasks.forEach((t, i) => {
    t.weight = Math.max(1, Math.min(5, Number(t.weight) || 1));
    if (typeof t.note !== 'string') t.note = '';
    // the task's category may since have been deleted — rehome rather than orphan
    if (!t.categoryId || !s.categories.some((c) => c.id === t.categoryId)) t.categoryId = fallbackCat;
    if (!Array.isArray(t.days)) t.days = [];
    // A deliver-by date is optional now; only routine is forced to have none,
    // since a chore recurs rather than falling due on a particular day.
    if (typeOfCat(t.categoryId) === 'routine') t.deliverBy = null;
    else if (!t.deliverBy) t.deliverBy = null;
    if (t.recurring && !t.cadence) t.cadence = typeOfCat(t.categoryId) === 'weekly' ? 'weekly' : 'daily';
    // completedAt is a clock time; recurrence needs the DATE it was completed on
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t.completedOn || '')) t.completedOn = t.done ? (s.lastDay || null) : null;
    // a sub-task whose project is gone becomes an ordinary task again rather
    // than an invisible orphan nothing renders
    // Steps are a plain checklist: title + done, nothing else. Anything that
    // arrived carrying a weight or a date has it stripped here rather than being
    // allowed to look like a task.
    t.steps = (Array.isArray(t.steps) ? t.steps : [])
      .filter((x) => x && String(x.title || '').trim())
      .map((x) => ({ id: x.id || uid(), title: String(x.title).trim().slice(0, 120), done: !!x.done }))
      .slice(0, STEP_MAX);
    if (UPKEEP_STATES.indexOf(t.upkeep) < 0) t.upkeep = 'idle';
    cleanTaskDates(t);
    if (t.parentId && !s.projects.some((p) => p.id === t.parentId)) t.parentId = null;
    if (!t.parentId) t.parentId = null;
    // a sub-task always belongs to its project's category
    if (t.parentId) {
      const owner = s.projects.find((p) => p.id === t.parentId);
      if (owner) t.categoryId = owner.categoryId;
    }
    if (typeof t.order !== 'number') t.order = i;
  });
  s.archive.forEach((t) => { t.weight = Math.max(1, Math.min(5, Number(t.weight) || 1)); });
  // parts put off for the day: only today's, and only ones still here
  s.notToday = (Array.isArray(s.notToday) ? s.notToday : [])
    .filter((x) => isRecord(x) && x.d === todayKey() && s.tasks.some((t) => t.id === x.id));
  if (typeof s.settings.showNeeds !== 'boolean') s.settings.showNeeds = true;
  if (typeof s.settings.showCaution !== 'boolean') s.settings.showCaution = true;
  if (typeof s.settings.showDust !== 'boolean') s.settings.showDust = true;
  s.cautionSeen = [...new Set((Array.isArray(s.cautionSeen) ? s.cautionSeen : [])
    .filter((k) => typeof k === 'string' && k))].slice(-CAUTION_SEEN_MAX);

  // ---- the history log ----
  const oldest = addDays(todayKey(), -HISTORY_KEEP_DAYS);
  const seenEvent = new Set();
  s.history = sortHistory((Array.isArray(s.history) ? s.history : []).filter((e) => {
    if (!isRecord(e) || typeof e.id !== 'string' || !e.id || seenEvent.has(e.id)) return false;
    if (!cleanDay(e.d) || e.d < oldest || !Object.prototype.hasOwnProperty.call(HISTORY_FAMILY, e.k)) return false;
    seenEvent.add(e.id);
    return true;
  })).slice(-HISTORY_MAX);
  if (!cleanDay(s.historySince)) s.historySince = todayKey();

  s.version = 4;
  return s;
}

/* ---------- big picture projects ----------
   A project is a named container inside a category. Its sub-tasks are ORDINARY
   tasks carrying `parentId`, so they live in state.tasks and count towards the
   weekly bar, milestones and the overdue indicator exactly like anything else.
   The project itself holds no weight, so nothing is counted twice.

   The inverse is the cost: anything listing top-level work has to filter
   sub-tasks out, which is what topLevelTasks() is for. */
const isSubtask = (t) => !!t.parentId;
const topLevelTasks = (list = state.tasks) => list.filter((t) => !isSubtask(t));

function getProject(id) { return (state.projects || []).find((p) => p.id === id); }

/* ---------- logged metrics ---------- */
function getMetric(id) { return (state.metrics || []).find((m) => m.id === id); }
function activeMetrics() {
  return (state.metrics || []).filter((m) => !m.archived).sort((a, b) => a.order - b.order);
}
// What a metric's value may be. Returns null for "no reading", which is not the
// same as zero: a day you did not log is a gap in the line, a day you logged 0
// is a point at zero.
function clampMetric(metric, raw) {
  if (raw === '' || raw == null) return null;
  let v = Number(raw);
  if (!Number.isFinite(v)) return null;
  if (metric.kind === 'bool') return v ? 1 : 0;
  if (metric.kind === 'count') v = Math.max(0, Math.round(v));
  if (metric.kind === 'duration') v = Math.max(0, v);
  // a time of day, in decimal hours: 10.5 is half past ten
  if (metric.kind === 'time') v = Math.min(24 - 1 / 60, Math.max(0, v));
  if (typeof metric.min === 'number') v = Math.max(metric.min, v);
  if (typeof metric.max === 'number') v = Math.min(metric.max, v);
  return v;
}
/* ---------- showing and reading metric values ----------
   Every value on screen goes through these, so a duration kept in minutes can
   be read in hours, and a time of day as a clock time. */
const niceNum = (n) => {
  if (n === null || n === undefined) return '\u2014';
  const a = Math.abs(n);
  if (a >= 1000) return Math.round(n).toLocaleString();
  if (a >= 100) return String(Math.round(n));
  return String(Math.round(n * 10) / 10);
};
const inHours = (m) => m.kind === 'duration' && m.durUnit === 'h';
function clockText(v) {
  const mins = Math.round(v * 60);
  return String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
}
// A time of day cannot be totalled.
const aggFor = (m, agg) => (m.kind === 'time' && agg === 'sum' ? 'avg' : agg);
// the figure alone, for places that set the unit apart
function metricNumber(m, v, agg) {
  if (v === null || v === undefined || agg === 'count') return niceNum(v);
  if (m.kind === 'time') return clockText(v);
  return niceNum(inHours(m) ? v / 60 : v);
}
function metricUnit(m, agg) {
  if (agg === 'count' || m.kind === 'time') return '';
  return inHours(m) ? 'h' : (m.unit || '');
}
// for running text: hours say so, other units are left to the label beside them
function metricShort(m, v, agg) {
  return metricNumber(m, v, agg) + (v !== null && agg !== 'count' && inHours(m) ? ' h' : '');
}
// what an input field holds for a stored value, and the reverse
function metricFieldValue(m, v) {
  if (v === null || v === undefined) return '';
  if (m.kind === 'time') return clockText(v);
  return inHours(m) ? Math.round((v / 60) * 100) / 100 : v;
}
function parseMetricInput(m, raw) {
  if (raw === '' || raw === null || raw === undefined) return null;
  if (m.kind === 'time') {
    const t = String(raw).match(/^(\d{1,2}):(\d{2})/);
    return t ? Number(t[1]) + Number(t[2]) / 60 : null;
  }
  return inHours(m) ? Math.round(Number(raw) * 60) : raw;
}
function logOf(metricId, date) {
  return (state.logs || []).find((l) => l.metricId === metricId && l.date === date);
}
function logValue(metricId, date) {
  const l = logOf(metricId, date);
  return l ? l.value : null;
}
// Upsert. A null value clears the day rather than storing a zero.
function setLog(metricId, date, raw, note) {
  const metric = getMetric(metricId);
  if (!metric) return null;
  const v = clampMetric(metric, raw);
  const existing = logOf(metricId, date);
  if (v === null) {
    if (existing) state.logs = state.logs.filter((l) => l !== existing);
    return null;
  }
  if (existing) {
    existing.value = v;
    if (note !== undefined) existing.note = String(note || '');
    return existing;
  }
  const entry = { id: uid(), metricId, date, value: v, note: String(note || '') };
  state.logs.push(entry);
  state.logs.sort((a, b) => a.date < b.date ? -1 : 1);
  return entry;
}
// A dense day-by-day series, oldest first, with null where nothing was logged —
// charts need the gaps to be visible rather than silently closed up.
function metricSeries(metricId, days, endKey = todayKey()) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(endKey, -i);
    out.push({ date, value: logValue(metricId, date) });
  }
  return out;
}
function metricAgg(metricId, days, agg = 'avg', endKey = todayKey()) {
  const vals = metricSeries(metricId, days, endKey)
    .map((p) => p.value).filter((v) => v !== null);
  if (!vals.length) return null;
  if (agg === 'sum') return vals.reduce((a, b) => a + b, 0);
  if (agg === 'min') return Math.min(...vals);
  if (agg === 'max') return Math.max(...vals);
  if (agg === 'last') return vals[vals.length - 1];
  if (agg === 'count') return vals.length;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}
// Consecutive days up to today with a reading. Today not yet logged does not
// break the run — the day is not over — so the count starts at yesterday.
function metricStreak(metricId, endKey = todayKey()) {
  let n = 0;
  let date = endKey;
  if (logValue(metricId, date) === null) date = addDays(date, -1);
  while (logValue(metricId, date) !== null) { n++; date = addDays(date, -1); }
  return n;
}
function loggedDayCount(metricId, days, endKey = todayKey()) {
  return metricSeries(metricId, days, endKey).filter((p) => p.value !== null).length;
}
/* Projects pinned above a category's tasks, soonest deadline first. Taskmaster is
   the "what now" view, so a project's date leads here regardless of the Big
   Picture's own ordering; undated projects sink, and ties fall back to manual
   order so the list can't wobble between renders. */
function projectsOf(catId) {
  const manual = (a, b) => (a.order || 0) - (b.order || 0);
  return (state.projects || []).filter((p) => p.categoryId === catId)
    .sort((a, b) => {
      const da = projectDue(a);
      const db = projectDue(b);
      if (da && db) return da < db ? -1 : da > db ? 1 : manual(a, b);
      if (da) return -1;
      if (db) return 1;
      return manual(a, b);
    });
}
/* ---- start, end and expected length ----
   `deliverBy` is the end date. A part without its own start or end borrows its
   project's. */
const EST_DAYS = [1, 7, 14];
const cleanDay = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && !Number.isNaN(Date.parse(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v ? v : null);
function cleanTaskDates(t) {
  t.startBy = cleanDay(t.startBy);
  t.startedOn = cleanDay(t.startedOn);
  if (!EST_DAYS.includes(t.estDays)) t.estDays = 7;
}
const startOf = (part) => part.startBy || (getProject(part.parentId) || {}).startBy || null;
const endOf = (part) => part.deliverBy || (getProject(part.parentId) || {}).deliverBy || null;

const DATE_ORDER = 'The start date is after the end date';
// what is wrong with these dates on a part of this project, or null
function partDatesProblem(project, startBy, deliverBy) {
  const start = startBy || (project && project.startBy), end = deliverBy || (project && project.deliverBy);
  return start && end && start > end ? DATE_ORDER : null;
}
// the same for a project, including every part that borrows one of its dates
function projectDatesProblem(projectId, startBy, deliverBy) {
  if (startBy && deliverBy && startBy > deliverBy) return DATE_ORDER;
  const clash = subtasksOf(projectId).find((t) => !(t.startBy && t.deliverBy)
    && partDatesProblem({ startBy, deliverBy }, t.startBy, t.deliverBy));
  return clash ? `${DATE_ORDER} for the part "${clash.title}"` : null;
}

// how a part's box looks on the dashboard
const CARD_VIEWS = [['details', 'Details'], ['days', 'Days left'], ['blank', 'Blank']];

const PART_SORTS = [['manual', 'Manual'], ['colour', 'Colour']];
const BOARD_SORTS = [['colour', 'Colour'], ['date', 'Date'], ['project', 'Project']];

// Most urgent first. A part without dates ranks by the colour chosen by hand.
const COLOUR_ORDER = ['black', 'red', 'orange', 'yellow', 'blue', 'green', 'done'];
function colourRank(part, today = todayKey()) {
  const colour = cardState(part, today) || { today: 'red', due: 'yellow', idle: 'green' }[upkeepOf(part)];
  return COLOUR_ORDER.indexOf(colour);
}
// A sorted copy: ties go to the earlier end date, then keep the order given.
function byColour(parts, today = todayKey()) {
  const end = (t) => endOf(t) || '9999';
  return parts.slice().sort((a, b) => colourRank(a, today) - colourRank(b, today) || end(a).localeCompare(end(b)));
}

/* ---- the words for a part's colour ----
   One place, so every screen says the same thing. */
const STATUS_LABEL = { black: 'Behind', orange: 'No time to spare', blue: 'On track',
  red: 'Start now', yellow: 'Starts soon', green: 'Starts later', done: 'Done' };
const IMPORTANCE = ['Lowest', 'Low', 'Medium', 'High', 'Highest'];   // weight 1..5
function statusOf(part, today = todayKey()) {
  const colour = cardState(part, today);
  if (colour) return { key: colour, label: STATUS_LABEL[colour] };
  const upkeep = upkeepOf(part);             // no dates: the colour chosen by hand
  return upkeep === 'today' ? { key: 'red', label: 'Do today' }
    : upkeep === 'due' ? { key: 'yellow', label: 'Due' }
    : { key: 'none', label: 'No dates' };
}
// The plain words beside the status. Nothing when undated or done.
function timeLeft(part, today = todayKey()) {
  const start = startOf(part), end = endOf(part);
  if (part.done || !start || !end) return '';
  const days = (n) => n + (n === 1 ? ' day' : ' days');
  if (!part.startedOn) {
    const away = daysBetween(today, start);
    if (away > 1) return 'Starts in ' + days(away);
    if (away === 1) return 'Starts tomorrow';
    if (away === 0) return 'Starts today';
    return 'Due to start ' + shortDate(start);
  }
  const left = daysBetween(today, end);
  return left > 0 ? days(left) + ' left' : left === 0 ? 'Ends today' : days(-left) + ' over';
}

/* ---- what colour a part is ----
   Green, yellow and red are the run-up to the start date; blue, orange and black
   are how a started part is doing against its end date. Everything on screen
   asks this and nothing else works it out. null means the dates don't say. */
const daysBetween = (from, to) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000);
function cardState(part, today = todayKey()) {
  if (part.done) return 'done';
  const start = startOf(part), end = endOf(part);
  if (!start || !end) return null;
  if (!part.startedOn) {
    const away = daysBetween(today, start);
    return away > 7 ? 'green' : away >= 2 ? 'yellow' : 'red';
  }
  const left = daysBetween(today, end) + 1;          // counting today
  if (left <= 0) return 'black';
  const steps = stepsOf(part), length = part.estDays || 7;
  if (steps.length >= 2) {
    const open = steps.filter((s) => !s.done).length;
    const perStep = length / steps.length;
    const need = open * perStep;
    // behind: the current step should already be finished
    if (left < Math.max(0, open - 1) * perStep - 1e-9) return 'black';
    return left <= need + 1e-9 ? 'orange' : 'blue';
  }
  const need = Math.max(0, length - daysBetween(part.startedOn, today));
  return left < need ? 'black' : left === need && need > 0 ? 'orange' : 'blue';
}

function subtasksOf(projectId) {
  return state.tasks.filter((t) => t.parentId === projectId)
    .sort((a, b) => (a.order || 0) - (b.order || 0));
}

// Weighted, like every other bar in the app.
function projectProgress(p) { return asProgress(subtasksOf(p.id)); }

// The project's own deadline; falls back to the last thing inside it.
function projectDue(p) {
  if (p.deliverBy) return p.deliverBy;
  const dates = subtasksOf(p.id).map(dueDateOf).filter(Boolean).sort();
  return dates.length ? dates[dates.length - 1] : null;
}
// The next thing actually needing doing inside the project.
function projectNextDue(p) {
  const dates = subtasksOf(p.id).filter((t) => !t.done).map(dueDateOf).filter(Boolean).sort();
  return dates.length ? dates[0] : null;
}
/* Projects in the order the Big Picture shows them.
     manual   — the order they were added, the drag order everywhere else
     date     — each project's own deadline, falling back to its last sub-task;
                undated sinks to the bottom, as it does in every other view
     category — the category column order, so cards group by colour
   Ties fall back to manual, so the order never wobbles between renders. */
function sortedProjects() {
  const list = (state.projects || []).slice();
  const mode = (state.settings && state.settings.projectSort) || 'manual';
  const manual = (a, b) => (a.order || 0) - (b.order || 0);

  if (mode === 'date') {
    return list.sort((a, b) => {
      const da = projectDue(a);
      const db = projectDue(b);
      if (da && db) return da < db ? -1 : da > db ? 1 : manual(a, b);
      if (da) return -1;
      if (db) return 1;
      return manual(a, b);
    });
  }
  if (mode === 'category') {
    // an orphaned categoryId sorts last rather than throwing the order out
    const idx = (p) => {
      const i = (state.categories || []).findIndex((c) => c.id === p.categoryId);
      return i === -1 ? Number.MAX_SAFE_INTEGER : i;
    };
    return list.sort((a, b) => idx(a) - idx(b) || manual(a, b));
  }
  return list.sort(manual);
}

/* ---------- steps ----------
   The third level: a plain checklist inside a task. Steps deliberately carry no
   weight and no date — the task above them already holds both, and giving a step
   either would double-count it against the bars. They're kept on the task rather
   than in state.tasks precisely because they are not tasks. */
const STEP_MAX = 30;
const stepsOf = (t) => (Array.isArray(t.steps) ? t.steps : []);
function stepProgress(t) {
  const s = stepsOf(t);
  return { total: s.length, done: s.filter((x) => x.done).length };
}

const projectDone = (p) => {
  const subs = subtasksOf(p.id);
  return subs.length > 0 && subs.every((t) => t.done);
};

/* ---------- category + task queries ---------- */
function getCat(id) { return state.categories.find((c) => c.id === id); }
function catType(id) { const c = getCat(id); return c ? c.type : 'custom'; }
// Any category can be deleted now, so nothing may assume 'daily' exists. Prefer a
// dated, weighted category to land new work in; fall back to whatever is left.
function defaultCatId() {
  const pick = state.categories.find((c) => c.type === 'daily')
    || state.categories.find((c) => c.type !== 'routine')
    || state.categories[0];
  return pick ? pick.id : null;
}
function tasksOf(catId) { return state.tasks.filter((t) => t.categoryId === catId); }

// Is a task active (visible) on a given date?
function activeOn(t, dateKey) {
  const type = catType(t.categoryId);
  // Routine is a standing list: it recurs by its nature and carries no date at
  // all, so it's active every day unless pinned to particular weekdays.
  if (type === 'routine') return !t.days.length || t.days.includes(weekdayOf(dateKey));
  if (type === 'custom') return true;            // persists until completed/deleted
  if (t.recurring) {
    if (t.cadence === 'weekly') return true;     // present every week
    return !t.days.length || t.days.includes(weekdayOf(dateKey));
  }
  // Undated work is a someday pile — real, but it doesn't land on any given day.
  if (!t.deliverBy) return false;
  if (type === 'weekly') return weekKeyFromKey(t.deliverBy) === weekKeyFromKey(dateKey);
  return t.deliverBy === dateKey;
}

// Tasks of a category shown for a given date. Sub-tasks are excluded: they're
// represented by their project everywhere outside the project itself, which
// keeps the calendar, the day modal and the daily log from being swamped by one
// large project. This is the single choke point for all of those.
function catTasksFor(catId, dateKey = todayKey()) {
  return topLevelTasks(tasksOf(catId)).filter((t) => activeOn(t, dateKey));
}

/* ---------- ordering (per-day, collision free) ----------
   Reordering a day-scoped list writes ONLY into dayOrders[date]. The old code
   renumbered the visible subset into the shared `order` field, so on days when a
   different subset was active the numbers collided and the sort tie-broke
   arbitrarily — that's what scrambled Routine after a day rollover. */
function orderOf(t, dateKey) {
  const m = state.dayOrders[dateKey];
  if (m && typeof m[t.id] === 'number') return m[t.id];
  return typeof t.order === 'number' ? t.order : 0;
}
function setDayOrder(tasksInOrder, dateKey) {
  const m = state.dayOrders[dateKey] = state.dayOrders[dateKey] || {};
  tasksInOrder.forEach((t, i) => { m[t.id] = i; });
}
// Permute only the slots the given tasks already occupy (used for non-dated lists).
function setGlobalOrder(tasksInOrder) {
  const slots = tasksInOrder.map((t) => (typeof t.order === 'number' ? t.order : 0)).sort((a, b) => a - b);
  tasksInOrder.forEach((t, i) => { t.order = slots[i]; });
}
// Keep dayOrders bounded, and carry the latest arrangement into the new day so a
// routine order you set once keeps applying until you change it again.
function rollDayOrders(fromKey, toKey) {
  if (state.dayOrders[fromKey] && !state.dayOrders[toKey]) {
    state.dayOrders[toKey] = { ...state.dayOrders[fromKey] };
  }
  const cutoff = addDays(toKey, -14);
  Object.keys(state.dayOrders).forEach((k) => { if (k < cutoff) delete state.dayOrders[k]; });
}

function sortInCat(list, cat, dateKey) {
  const byWeight = cat && cat.sort === 'weight';
  return list.slice().sort((a, b) =>
    (a.done ? 1 : 0) - (b.done ? 1 : 0)
    || (byWeight ? a.weight - b.weight : 0)
    || orderOf(a, dateKey) - orderOf(b, dateKey));
}

/* ---------- progress ---------- */
const sumWeight = (l) => l.reduce((a, t) => a + t.weight, 0);
const sumDone = (l) => l.reduce((a, t) => a + (t.done ? t.weight : 0), 0);

// Routine is deliberately weightless — those chores are tracked but never scored,
// so they can't dilute the daily bar.
function catHasWeight(catId) { return catType(catId) !== 'routine'; }

function dailyTasksToday(dateKey = todayKey()) {
  return state.categories
    .filter((c) => c.type === 'daily' || c.type === 'routine')
    .flatMap((c) => catTasksFor(c.id, dateKey));
}
// only weighted categories drive the bar
function scoredDailyTasks(dateKey = todayKey()) {
  return dailyTasksToday(dateKey).filter((t) => catHasWeight(t.categoryId));
}
function weeklyTasksNow(dateKey = todayKey()) {
  return state.categories.filter((c) => c.type === 'weekly').flatMap((c) => catTasksFor(c.id, dateKey));
}
/* ---------- date-driven progress ----------
   Progress keys off deliver-by dates, not category type. That's what lets Daily
   and Weekly be deleted like any other category, and it's why an undated task
   counts towards nothing: it has no date to fall inside a range. */

// Which weekday the week turns over on. 0 = Sunday … 6 = Saturday.
const WEEK_STARTS = [
  [1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'],
  [5, 'Friday'], [6, 'Saturday'], [0, 'Sunday']
];
function weekStartDay() {
  // defaultState() and the calendar's initial week both run while `state` is
  // still in its temporal dead zone, so this has to survive being asked early.
  // `typeof` doesn't help — it throws on a TDZ binding — hence the try.
  let n = 1;
  try { if (state && state.settings) n = Number(state.settings.weekStart); } catch { n = 1; }
  return Number.isInteger(n) && n >= 0 && n <= 6 ? n : 1;
}
function weekRangeOf(dateKey = todayKey()) {
  const back = (weekdayOf(dateKey) - weekStartDay() + 7) % 7;
  const from = addDays(dateKey, -back);
  return { from, to: addDays(from, 6) };
}

// Incomplete, dated and weighted work whose deliver-by has already passed.
function overdueTasks(dateKey = todayKey()) {
  return state.tasks.filter((t) => !t.done && hasDate(t)
    && catHasWeight(t.categoryId) && dueDateOf(t) < dateKey);
}

const asProgress = (l) => {
  const total = sumWeight(l);
  return { total, done: sumDone(l), pct: total ? (sumDone(l) / total) * 100 : 0, count: l.length };
};

// Weighted progress over dated tasks falling in [fromKey..toKey]. With
// includeOverdue, anything still outstanding from before the range is counted
// too — a backlog you're carrying is part of where you actually stand.
/* A sub-task with no date of its own is not someday work: its project carries a
   deadline, and everything inside the project is due by it. For the date-scoped
   bars only, such a sub-task inherits its project's date — which is what makes a
   project count towards a milestone even when its parts are individually undated.
   dueDateOf() is deliberately untouched: the calendar, the overdue check and the
   someday pile all still see the task as undated. */
function scheduledDateOf(t) {
  const own = dueDateOf(t);
  if (own) return own;
  // Finishing undated work should show. A completed task with no date counts on
  // the day it was completed, so it lands in that week's bar and inside every
  // milestone still ahead of it. Because it is done it joins the total and the
  // done side together, which means it can only ever raise a bar, never dilute
  // one. Unfinished undated work still counts towards nothing — it stays a
  // someday pile and can't drag a bar down for work you never promised a date.
  if (t.done && t.completedOn) return t.completedOn;
  if (!isSubtask(t)) return null;
  const p = getProject(t.parentId);
  return p ? projectDue(p) : null;
}

function progressForRange(fromKey, toKey, includeOverdue) {
  const tk = todayKey();
  const pool = state.tasks.filter((t) => {
    if (!catHasWeight(t.categoryId)) return false;
    const d = scheduledDateOf(t);
    if (!d) return false;
    if (d >= fromKey && d <= toKey) return true;
    return !!includeOverdue && !t.done && d < tk && d < fromKey;
  });
  return asProgress(pool);
}
function progressForDate(dateKey = todayKey()) { return progressForRange(dateKey, dateKey, false); }

// Everything dated on or before `dateKey`, however far back — "how much of the
// work due by my deadline is actually done".
const EPOCH_KEY = '0000-01-01';
const MILESTONE_MAX = 4;
function progressUpTo(dateKey) { return progressForRange(EPOCH_KEY, dateKey, false); }

// Kept as named wrappers so existing callers (the widget sections) keep reading
// naturally; both are now date-scoped rather than category-scoped.
function dailyProgress() { return progressForDate(todayKey()); }
function weeklyProgress() {
  const w = weekRangeOf();
  return progressForRange(w.from, w.to, true);
}

/* ---------- taskmaster helpers ---------- */
// For recurring tasks show only the NEXT uncompleted instance date.
/* ---------- recurrence ----------
   `recursOn` is the single answer to "does this land on that date?", used both
   for the deliver-by badge and for deciding when a completed instance clears.
   A weekly task is anchored to the weekday of its deliver-by; without one it
   falls on the first day of the week. */
function recurAnchorWeekday(t) {
  if (t.deliverBy) return weekdayOf(t.deliverBy);
  return weekStartDay();
}
function recursOn(t, dateKey) {
  if (!t.recurring && catType(t.categoryId) !== 'routine') return false;
  if (t.cadence === 'weekly') return weekdayOf(dateKey) === recurAnchorWeekday(t);
  return !t.days || !t.days.length || t.days.includes(weekdayOf(dateKey));
}

// The date this next actually falls due. Previously a weekly task simply
// reported today, whatever weekday it was set to recur on.
function nextInstance(t) {
  const tk = todayKey();
  if (!t.recurring) return t.deliverBy || null;
  // a completed instance points at the following one, not the one just finished
  for (let i = t.done ? 1 : 0; i < 400; i++) {
    const k = addDays(tk, i);
    if (recursOn(t, k)) return k;
  }
  return tk;
}

// When a completed recurring task should clear: the earlier of the next week
// boundary and its own next recurrence. A Mon/Wed/Fri task done on Wednesday
// comes back on Friday; a weekly one done on Tuesday comes back when the week
// turns over, not seven days later.
function resetDueOn(t) {
  const repeats = t.recurring || catType(t.categoryId) === 'routine';
  if (!repeats || !t.done) return null;
  const from = t.completedOn || todayKey();
  const weekReset = addDays(weekRangeOf(from).from, 7);
  for (let i = 1; i < 400; i++) {
    const k = addDays(from, i);
    if (recursOn(t, k)) return k < weekReset ? k : weekReset;
  }
  return weekReset;
}
/* The oldest occurrence still outstanding: the first one on or before today that
   falls after the last time this task was cleared. nextInstance() only ever looks
   forward, so a recurring task could never be overdue — miss Monday's and it
   quietly re-pointed at next Monday as though nothing had been skipped. A missed
   instance now stays dated where it was missed until the task is ticked off.
   The scan is bounded at both ends: it starts the day after the last completion
   (or at the task's anchor, or its creation date) and never reaches back further
   than RECUR_OVERDUE_CAP. */
/* The date through which every occurrence of a recurring task is accounted for.
   This has to be its own field: clearDueRecurrences() wipes completedOn when a
   recurrence resets, so using that as the marker made a just-completed task fall
   all the way back to its anchor and report its whole history as overdue again. */
function clearedThroughOf(t) {
  const floor = addDays(todayKey(), -RECUR_OVERDUE_CAP - 1);
  let from = t.clearedThrough || t.completedOn || null;
  if (!from && t.deliverBy) from = addDays(t.deliverBy, -1);
  if (!from && t.createdAt) {
    const c = new Date(t.createdAt);
    if (!isNaN(c)) from = addDays(todayKey(c), -1);
  }
  return (!from || from < floor) ? floor : from;
}

/* Occurrences that came and went without being cleared — strictly before today,
   so today's instance is "due", not "missed". This is the backlog the user can
   tick off one at a time or clear in one go. */
function missedOccurrences(t, dateKey = todayKey()) {
  if (!t.recurring) return [];
  const out = [];
  const start = addDays(clearedThroughOf(t), 1);
  if (start >= dateKey) return out;
  for (let d = start; d < dateKey; d = addDays(d, 1)) {
    if (recursOn(t, d)) out.push(d);
  }
  return out;
}
const missedCount = (t) => missedOccurrences(t).length;

/* The oldest occurrence still outstanding: a missed one if there is one,
   otherwise today's if it falls today and isn't done yet. */
function outstandingInstance(t, dateKey = todayKey()) {
  if (!t.recurring) return null;
  const missed = missedOccurrences(t, dateKey);
  if (missed.length) return missed[0];
  if (t.done) return null;
  return recursOn(t, dateKey) && clearedThroughOf(t) < dateKey ? dateKey : null;
}

// null when a task carries no deliver-by date at all. Every caller must cope —
// use hasDate()/compareDue() rather than comparing the result directly.
function dueDateOf(t) {
  // Routine is a standing list — it recurs rather than falling due, so it never
  // reports a date even though it is technically recurring.
  if (catType(t.categoryId) === 'routine') return null;
  if (!t.recurring) return t.deliverBy || null;
  return outstandingInstance(t) || nextInstance(t);
}
const hasDate = (t) => !!dueDateOf(t);
// Sort helper: dated work first, oldest first; undated sinks to the bottom.
function compareDue(a, b) {
  const da = dueDateOf(a), db = dueDateOf(b);
  if (da && db) return da.localeCompare(db);
  if (da) return -1;
  if (db) return 1;
  return 0;
}

/* ---------- dashboard helpers ----------
   The dashboard owns no state; these only compose the helpers above. */

/* What needs doing now: overdue, then due today. Unlike every task list, this
   deliberately INCLUDES sub-tasks — a project stands in for its sub-tasks
   elsewhere, but overdueTasks() counts them towards the overdue indicator, so a
   list that hid them could never account for the number beside it. The overdue
   half is overdueTasks() itself, which keeps list and indicator in agreement by
   construction. Each row carries its project (or null) so a sub-task can be
   labelled with where it lives. */
function dashboardNow(dateKey = todayKey()) {
  const byDueThenWeight = (a, b) =>
    dueDateOf(a).localeCompare(dueDateOf(b)) || b.weight - a.weight;
  const row = (t) => ({ t, due: dueDateOf(t), project: isSubtask(t) ? getProject(t.parentId) || null : null });
  const overdue = overdueTasks(dateKey).slice().sort(byDueThenWeight);
  const dueToday = state.tasks
    .filter((t) => !t.done && hasDate(t) && catHasWeight(t.categoryId) && dueDateOf(t) === dateKey)
    .sort(byDueThenWeight);
  return { overdue: overdue.map(row), dueToday: dueToday.map(row) };
}

/* The seven days after today, each with what the calendar would show for it.
   Top-level only, like the calendar: a project lands on its deadline as a
   marker, so its sub-tasks aren't repeated underneath it. */
function upcomingDays(dateKey = todayKey(), n = 7) {
  return Array.from({ length: n }, (_, i) => {
    const key = addDays(dateKey, i + 1);
    return {
      key,
      tasks: calendarTasksFor(key).filter((t) => !t.done),
      projects: calendarProjectsFor(key)
    };
  });
}
