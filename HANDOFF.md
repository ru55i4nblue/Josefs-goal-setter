# Goal Setter — session handoff

Paste this into a new chat to pick up where we left off.

---

## What this is

**Goal Setter** — a weighted goal/checklist tracker. Electron desktop app (Windows +
macOS) that is also a PWA for phones, with optional live sync via Supabase.

- **Project folder:** `C:\Users\ru55i\Documents\Claude Files\Goal Setter`
- **GitHub:** https://github.com/ru55i4nblue/Josefs-goal-setter (public)
  - ⚠️ The repo was **renamed** from `goal-setter`; old URLs still redirect.
- **Current version:** 2.13.0 (tag `v2.13.0`) · **save format v4**
- **Stack:** vanilla HTML/CSS/JS — no framework, no build step — wrapped in Electron.

## The idea

Work is weighted **1–5** rather than counted, so one big task moves the bar more than
five trivial ones. **Routine** is deliberately weightless — chores shouldn't inflate
progress.

**Progress is driven by dates, not by category.** This is the single most important
thing to understand: `progressForRange()` / `progressUpTo()` / `overdueTasks()` all
iterate `state.tasks` and key off `deliverBy`. Nothing keys off category type any more.
That is what allows every category — including Daily and Weekly — to be deleted.

## Three levels of work

```
Project            grouping, no weight of its own          state.projects[]
└── Task           weight + optional deliver-by            state.tasks[] with parentId
    └── Step       plain checklist, NO weight, NO date     task.steps[]
```

- A **sub-task is an ordinary task** carrying `parentId`. That's deliberate: it means
  sub-tasks feed the weekly bar, milestones and the overdue indicator for free. The
  project isn't a task, so it can't double-count.
- The cost is the inverse and it's the quiet one: anything listing *top-level* work must
  filter sub-tasks out. `topLevelTasks()` is applied at `catBoxTasks()`,
  `renderGroupedView()`, `buildIcs()` and — covering the calendar, day modal and daily
  log in one — `catTasksFor()`. **A miss shows sub-tasks twice rather than throwing**, so
  it fails silently. Assert each surface rather than assuming.
- **Steps carry no weight and no date on purpose** — the task above holds both, and
  giving a step either would count the same work twice. `migrate()` strips any that
  arrive. They live on the task, not in `state.tasks`, because they aren't tasks.
- Ticking every step deliberately does **not** complete the task.

## Files

| File | Role |
| --- | --- |
| `main.js` | Electron main: windows, IPC, **both** sticky widgets, log/ics writing, autostart |
| `preload.js` / `widget-preload.js` | contextBridge APIs (`window.goalAPI`, `window.widgetAPI`) |
| `model.js` | **Data model**: state shape, migration, dates, recurrence, progress math, themes |
| `renderer.js` | Core: load/save, rollover, task + project CRUD, category boxes, Big Picture, bars, modals, boot |
| `pages.js` | Secondary pages, day modal, log, `.ics`, Supabase sync, **all event wiring** |
| `store.js` | Swappable storage layer (local by default) |
| `supabase-backend.js` / `supabase-config.js` | Cloud sync layer + keys |
| `index.html`, `styles.css` | UI |
| `widget.html/js/css` | "All goals" sticky widget |
| `objective.html/js/css` | "Current objective" sticky widget (rides on `widget.css`) |
| `sw.js`, `manifest.webmanifest` | PWA |
| `build-icon.js`, `build-ico.js`, `build-web.js` | Icon generation + assembling `www/` |
| `scripts/release-notes.js` | Extracts a version's CHANGELOG section for GitHub release notes |

**Script load order matters:** `model.js` → `pages.js` → `renderer.js` (renderer's boot
code calls `wire()`, which lives in pages.js).

## Data model (v4)

```js
state = {
  version: 4,
  categories: [ {id, name, type, color, widget, expanded, sort, limit} ],
  projects:   [ {id, name, categoryId, deliverBy, note, order} ],
  tasks: [ {id, title, weight:1-5, note, categoryId, parentId,
            recurring, cadence:'daily'|'weekly', days:[],
            deliverBy: 'YYYY-MM-DD' | null,        // OPTIONAL
            steps: [ {id, title, done} ],           // no weight, no date
            done, completedAt, completedOn, clearedThrough, order, createdAt} ],
  archive: [], deleted: [], projectArchive: [], dailyArchive: [], weeklyArchive: [],
  dayOrders: { 'YYYY-MM-DD': { taskId: index } },
  settings: { showImport, showWeightNotes, dateFormat, dueDisplay,
              widgetMode, widgetCategory, widgetTop,
              weekStart: 0-6, milestones: [{id,name,date}],
              objectiveProject, objectiveCount },
  taskmasterView: 'categories' | 'grouped',
  lastDay, lastWeek, loggedDays, logTime,
  widgetOpen, objectiveOpen, theme
}
```

**Category types:** `weekly` · `daily` · `routine` (weightless, **never carries a date**) ·
`custom` (persists until completed, then archives). Every category is renameable and
deletable; only the last one is protected.

**Undated tasks are a someday pile** — visible in their category under a "No date"
heading, never overdue, excluded from every date-scoped bar.

**Ordering is per-day** (`dayOrders`), not global — reordering used to renumber a shared
`order` field and scramble Routine after rollover.

## Behaviour worth knowing before you change it

- **Unfinished work carries forward.** Rollover used to delete past-dated one-offs, so
  nothing could ever *stay* overdue. Only completed ones are cleared, after archiving.
- **`clearedThrough` is the recurring task's high-water mark** and must outlive the
  reset. `clearDueRecurrences()` wipes `done`/`completedAt`/`completedOn` when a
  recurrence comes round again, so `completedOn` cannot be the "last cleared" marker —
  using it meant a just-completed task fell back to its anchor and re-reported its whole
  history as missed. `missedOccurrences()` reads `clearedThrough`, ticking a task with a
  backlog advances it one occurrence instead of completing anything, and
  `clearRecurringBacklog()` jumps it to the last missed occurrence — never past it, so
  today's instance survives. `migrate()` seeds it from `completedOn` for older saves.
- **A missed recurrence stays missed.** `nextInstance()` only ever scans forward, so a
  recurring task could never satisfy `dueDateOf(t) < today` and was never overdue.
  `dueDateOf()` now prefers `outstandingInstance()` — the oldest occurrence on or before
  today that falls after the last clear — so a skipped instance keeps its own date until
  the task is ticked. Bounded by `completedOn`/anchor/`createdAt` and by
  `RECUR_OVERDUE_CAP` (90 days), which keeps both the reported date and the scan sane for
  a task that has never once been cleared. The calendar is unaffected: it keys off
  `recursOn()`, not `dueDateOf()`.
- **Recurrence** goes through one predicate, `recursOn()`. A weekly task is anchored to
  the weekday of its `deliverBy`; a daily one to its `days`. `resetDueOn()` clears a
  completed instance at **the earlier of the next week boundary or its next recurrence**,
  measured from `completedOn` (a date — `completedAt` is only a clock time).
- **The week's start day is configurable.** `weekKey()` returns the week's *start date*,
  so the progress bar, the weekly archive, the calendar week and the recurring reset all
  agree. Changing the setting resets `state.lastWeek` so it doesn't look like a new week.
- **The main bar is the week and carries the whole overdue backlog**, so it can't read
  100% while last week's misses are open.

## Themes

Four: **light**, **dark**, **pond** (lily pads), **space** (jet black, sparkles).
`applyTheme()` sets `body.dataset.theme` plus mutually exclusive classes. Space is in the
**dark family** — it also wears `dark`, so all existing `body.dark` rules apply and
`body.space` only overrides what differs. Its block must stay *after* `body.dark`: equal
specificity, so source order decides.

**House UI conventions**, applied across the app:
- **Nested radii**: an inner element that hugs its parent takes `outer radius − padding`.
  `.cal-cell` and `.due-today-box` expose `--cell-r`/`--cell-pad` and `--box-r`/`--box-pad`
  so the relationship is in the CSS rather than in two numbers that drift apart. Where
  padding exceeds the radius the formula goes negative and the rule simply doesn't apply;
  pills (`999px`) are deliberately round and exempt.
- **Borders are alpha**, not fixed hexes, so one value reads on `--bg` and on `--bg-elev`
  alike. Light family uses alpha black, dark family alpha white, and pond alpha *ink* so
  its edges keep the theme's green cast. Measured: on `--bg-elev` this is a real gain
  (light 1.09→1.17, dark 1.14→1.25, space 1.15→1.27).
- **Two-colour gradients interpolate `in oklch`**, or the midpoint desaturates toward grey.
- **Dark themes show depth with a lighter surface plus a hairline**, never a shadow — a
  black shadow on a dark background is invisible. `--shadow` in dark/space leads with
  `0 0 0 1px rgb(255 255 255 / .05)`.
- **The category palette is generated, not authored.** `node scripts/palette.js --emit`
  prints the `.tint-*` block that both `styles.css` and `widget.css` carry; they must stay
  identical. Every colour in a family shares one OKLCH lightness — 0.55 for the light
  family, 0.75 for the dark one — which took the measured spread from 0.125 (light) and
  0.273 (dark) to under 0.003. Chroma is each hue's own gamut maximum at that lightness
  (×0.93 to stay off the boundary, capped at 0.19), *not* a shared value: a shared chroma
  is limited by teal and amber to ~0.10 and leaves purple and red washed out. Hue is
  constant across themes. **Re-emit rather than hand-editing** — nudging one value by eye
  is exactly the inconsistency this replaced. Re-measure after any change: 640 points
  across four themes and eight colours, text ≥ 4.5 and indicators ≥ 3.

**Measuring colour: resolve through a canvas, never by regex or `getComputedStyle`.**
Four separate probes in one session reported false failures, each from a notation the
parser didn't know: `#ffffff` read as black, `color(srgb 0.4 0.3 0.7)` as near-black,
`color-mix()` tying fg to bg at exactly 1.00, and — once the palette moved to OKLCH —
`oklch(0.55 0.19 25.3)` read as `rgb(0.55, 0.19, 25.3)`, because **Chrome returns `oklch()`
unchanged from `getComputedStyle`** rather than converting to rgb. The only reliable
method is a 1×1 canvas: set `ctx.fillStyle` to the value, fill, and read the pixel back —
it normalises every notation the browser supports. A gradient needs its endpoints resolved
from the tokens, since `backgroundColor` on a gradient-filled element is transparent and
will silently measure the parent. **Identical values across every theme or every colour,
or a flat 1.00, is a probe bug, not a finding.**

**Old guidance, superseded:** Three separate probes in
one session reported false failures because a hand-rolled parser met a notation it didn't
know — `#ffffff` read as black, `color(srgb 0.4 0.3 0.7)` read as near-black, `color-mix()`
tied fg to bg at exactly 1.00. Set the value on a throwaway element and read
`getComputedStyle().color` back, with a sentinel to catch a rejected assignment. **A flat
1.00 across every theme is a parser bug, not a finding.**

**The PWA service worker will serve you stale CSS while you develop.** `sw.js` is
network-first, but if the dev server is down for even a moment it caches that failure and
then answers from cache — including for `fetch()` from the page, which fails outright while
`curl` to the same URL succeeds. That mismatch is the tell. Unregister it and clear its
caches in the pane (`navigator.serviceWorker.getRegistrations()` / `caches.keys()`), then
reload; a plain reload is not enough.

**There is a contrast standard here, and it is enforced by measurement.** Text ≥ 4.5:1,
non-text indicators ≥ 3:1, in every theme. Nearly every visual bug found in this project
has been "a fill colour used as text" — the raw palette is for fills; text reads from the
`--chip-text` / `--accent-text` / `--danger-text` / `--ok-text` tokens, which have
per-theme values. Category colours use `--c` via `tint-*`, with darkened variants in the
light-family themes.

## Sync

Supabase, one JSON row per user in `user_state`, protected by row-level security.

- URL `https://jbrlyvpfornjbkbksbwd.supabase.co`, anon key in `supabase-config.js`
  (safe to publish — RLS is what protects data). Schema in `supabase/schema.sql`.
- **`isStaleSchema()` refuses v1, v2 and v3 payloads** when local holds tasks, and
  republishes ours. Each older version would mangle something the newer one added
  (v2 re-dates undated tasks; v3 turns sub-tasks into loose tasks).
- **An empty remote payload is refused whatever version it claims**, if local has tasks —
  and, since 2.10.0, a payload with no projects is refused if local has projects. The
  emptiness test covered only `tasks`, so a payload with tasks and no projects sailed
  through and wiped them. **Any new top-level collection needs adding to this test.**
- **`reconcile()` in pages.js is the only place that decides** whether to adopt the cloud
  row, republish over it, or do nothing. Boot, the realtime handler, the focus/online
  checks, the five-minute sweep and the ↻ Sync now button all go through it, so they
  can't drift apart.
- **Realtime is the fast path, never the only one.** A websocket drops (sleep, wifi
  change) and nothing used to notice: `subscribe()` ignored the channel status, so sync
  stopped until the app restarted. It now watches the status, rebuilds with a backoff,
  and the periodic/focus reconcile means sync still converges if realtime is blocked
  outright.
- **Never swallow a sync error.** `push`, `pull` and the channel all report through
  `GoalCloud.status()` / `onStatus()`, which drives the status line in the account row.
  A silent sync is indistinguishable from a working one — that is what made the last
  outage impossible to diagnose remotely.
- Diagnosing sync against the real account: **copy `%APPDATA%\Goal Setter` and run
  Electron with `--user-data-dir` pointed at the copy** — the session comes with it, so
  you get real pulls without a second process on the live leveldb. Stub
  `GoalCloud.push` to a no-op first or the throwaway profile will write to the real row.

### The data-loss incident — read this before touching `migrate()`

A TDZ `ReferenceError` in `migrate()` (reading a `const` declared further down) fired for
every existing save. `load()` caught it, returned an empty `defaultState()`, the next
`save()` wrote that over 18 real tasks, and sync pushed the blank to every device.

Three guards now exist. **Don't remove them:**

1. `load()` records the failure, stashes the raw payload on `window.__goalRawBackup`, and
   **blocks both `save()` and every cloud push** until the data is understood.
2. Empty remote payloads can't replace local work (above).
3. `migrate()` is checked against a battery of save shapes — v1 arrays, v2 with an ISO
   `lastWeek`, v3, current v4, garbage settings, orphaned `parentId`, steps carrying
   weights, an empty object. Re-run that whenever you touch it.

Recovery, if it happens again: the pre-wipe value survives in an uncompacted leveldb
sstable. Copy `%APPDATA%\Goal Setter\Local Storage`, delete the newest `.log` from the
copy, and open it with a throwaway Electron script pointed at that userData.

## Build & deploy

```powershell
npm start                 # dev
update.bat                # rebuild + reinstall the local Windows app (run after code changes)
deploy-mobile.bat         # build www/ and deploy the PWA to Netlify
npm run build:web         # just assemble www/
node scripts/release-notes.js v2.7.0   # preview a release's notes
```

**The version on screen comes from `package.json`, by two different routes.** The desktop
reads it in main.js (`require('./package.json').version`) and hands it over on the
`app-version` channel; the PWA has no Electron to ask, so `build-web.js` stamps
`window.__APP_VERSION` into `www/index.html` as it assembles. `showAppVersion()` tries the
IPC first and falls back to the stamp. **Do not use `app.getVersion()`** — it reports the
app's version only when Electron is launched with the app directory and returns Electron's
own version otherwise, which is how this first displayed "v31.7.7". There is no third copy
to bump at release: `package.json` is the only place the number lives.

**Two different packagers, and the difference bites.** `update.bat` runs
`npm run package` (**electron-packager**), which ships the whole folder minus an ignore
list. Releases run `npm run dist` / `dist:mac` (**electron-builder**), governed by the
`build.files` **whitelist** in `package.json`. A file missing from that whitelist is
absent from the release installer while working perfectly in every local build — which
is how 2.7.0 shipped without `objective.*` and nobody noticed. `npm run check:files`
([scripts/check-package-files.js](scripts/check-package-files.js)) walks every
`<script src>`/`<link href>` in the packaged HTML, the manifest's icons and main.js's
`loadFile`/preload paths, and fails the build if any of them is off the list. It runs
automatically as part of `dist` and `dist:mac`. **Add new runtime files to `build.files`.**

Note the local `electron-builder` run can't finish NSIS packaging on this machine —
extracting winCodeSign needs symlink privileges — but it writes `app.asar` first, so
`npx electron-builder --win --dir` plus an asar read is still a valid way to check what
would ship. CI runners are unaffected.

**Releases:** push a `v*` tag → `.github/workflows/release.yml` builds the Windows
installer + macOS artifacts and publishes a GitHub Release whose body comes from that
version's CHANGELOG section. `build-mac.yml` is manual-only.

**macOS packaging:** arm64 ships as `.dmg`, Intel as `.zip` — electron-builder's DMG step
fails cross-building x64 on Apple Silicon runners. `build/afterPack.js` ad-hoc signs the
bundle. This has now built cleanly for 2.3.0 through 2.13.0; treat it as solved.

## Open items

1. **Older releases** (v1.0.0, v2.0.0, v2.1.0) still have generic notes. Backfill with
   `node scripts/release-notes.js v2.1.0` and paste into each release's Edit box.
2. **`gh` is not installed**, so releases can't be watched or PRs opened from the CLI.
   The GitHub REST API over `Invoke-RestMethod` works fine unauthenticated for reads.
3. A **"Blocked" view** (weight-sized tetris blocks) was built, reviewed and **scrapped**.
   Don't reintroduce unless asked.

**Desktop-only settings** are hidden by one list in `applyPlatformUI()`
([renderer.js](renderer.js)), keyed off `window.goalAPI` being absent — which is exactly
the PWA condition, so loading `index.html` in a plain browser *is* the mobile case. Hide a
whole card (`#objectiveCard`, `#widgetCard`, `#dailyLogCard`) rather than its controls one
by one — doing the latter leaves an empty heading behind — and tag it with
`<span class="desktop-only-tag">desktop only</span>`. `sw.js` is network-first, so a UI
change needs no `CACHE` bump to reach phones.

**The Current objective widget** shows one project's next few outstanding sub-tasks, each
with its steps listed under it in full, tinted with the project's category colour. How
many sub-tasks appear is Settings → Current objective → **Sub-tasks shown**
(`settings.objectiveCount`, clamped 1–10 by `OBJECTIVE_MIN/MAX` in model.js). Clicking the
project name opens a picker — the full project list rides along in every payload, so it
draws without a round trip and only the chosen id goes back
(`objective:set-project`). Steps are deliberately read-only: they carry no weight, so
ticking one would move no bar. `widget.css` holds the widget's own copy of the theme
tokens — it is *not* `styles.css`, so a token that exists in the app may not exist here;
check before using one (`--border-strong` had to be added for the step rule).

**The widget's `tint-*` values are not the app's.** A category colour there is a fill on
`--track`, a mid-grey, which is the tightest contrast pairing in the project — five of the
32 colour/theme combinations failed 3:1 on the styles.css values. `widget.css` carries its
own measured set with each family stated explicitly. Change one and re-measure all 32.

**Only the renderer holds state, and the main window can be closed while a widget lives
on.** Nothing in main.js may touch `mainWindow` directly — go through `liveMain()`, which
returns null once it's destroyed. Reaching a destroyed window from an IPC handler throws
`Object has been destroyed` as an uncaught main-process exception, which Electron shows as
a modal error dialog. Anything routed to the renderer (task toggles, the project picker) is
simply a no-op in that state; `widget:open-app` recreates the window instead.

**Project ordering** lives in `sortedProjects()` (model.js), driven by
`settings.projectSort` — `manual` | `date` | `category`, whitelisted by `PROJECT_SORTS`.
Every surface that lists projects goes through it: the Big Picture grid, the objective
widget's picker and the Settings dropdown. Ties always fall back to manual order so the
list can't wobble between renders. The `.sort-btn` class deliberately is **not**
`.view-btn` — pages.js binds every `.view-btn` on the page to `state.taskmasterView`, so
reusing the class would have silently broken the Taskmaster switch; they share the CSS
only.

**Projects have two exits.** `deleteProject()` destroys; `archiveProject()` files the
project and its sub-tasks whole into `state.projectArchive` (each entry is the project plus
`archivedAt`/`archivedTime`/`pct`/`tasks`), and `restoreProject()` puts both levels back,
re-homing anything whose category was deleted meanwhile. Archived projects are out of
`state.projects`, so they leave Taskmaster, the Big Picture, the calendar and the bars for
free — and they don't count towards `isStaleSchema()`'s project guard, which is correct.
`migrate()` cleans both levels of the list.

**`projectsOf()` orders by deadline; `sortedProjects()` obeys the Big Picture switch.**
Two different questions — "what's next" versus "how do I want to browse these" — so they
are deliberately separate functions. Don't collapse them.

**A completed sub-task stays in `state.tasks`.** `projectProgress()` is
`asProgress(subtasksOf(p.id))`, and `subtasksOf()` reads `state.tasks` — so anything that
removes a task from that array erases the finished work from its project instead of
counting it. Two paths used to: the custom-category archive in `toggleTask()` and the
daily/weekly rollover sweeps. All three now skip `isSubtask(t)`; sub-tasks are cleared when
their project is deleted, nothing else. `migrate()` also rescues sub-tasks already stranded
in `state.archive` whose project still exists.

**Undated is not always someday.** `scheduledDateOf()` is the one place that decides what
date a task counts on for the bars, and it has two exceptions to `dueDateOf()`:
a **completed** undated task counts on its `completedOn`, so finishing it credits that
week's bar and every milestone still ahead; and an **incomplete** undated sub-task inherits
its *project's* deadline. Both land on the total and the done side consistently, so neither
can dilute a bar. Order matters — `completedOn` is checked before the project fallback.
`progressForRange()` keys off it, so a project counts towards a milestone even when its
parts are individually undated. `dueDateOf()` is deliberately NOT changed: the calendar, the overdue
check and the someday pile all still see those tasks as undated. An undated task outside a
project is unaffected. This is the one exception to "undated work counts towards nothing".

**The calendar is date-driven, not category-driven.** `calendarTasksFor()` in model.js is
its only source: a task appears on the day `dueDateOf()` reports, recurring work on the days
`recursOn()` says, and routine never — it carries no date and would otherwise repeat in all
42 cells. Don't reach for `catTasksFor()` here: `activeOn()` returns true for every `custom`
task on every date, which is harmless in a category box and catastrophic in a month grid.
The day modal is a separate surface and still shows routine, deliberately — it is the only
place those chores can be ticked against a date.

**Calendar pills are coloured by category** via `tint-*` → `--c`, but `--c` is a *fill*.
As pill text on its own 15% wash it measured 3.27:1 on dark, so the label mixes `--c`
towards ink in the light family and towards white in the dark family, and the coloured
edge is `currentColor` rather than raw `--c` (which bottomed out at 2.75:1).

**`color-mix()` computes to `color(srgb r g b)` with 0–1 components**, not `rgb()` 0–255.
A contrast probe that regex-scrapes numbers will read those as near-black and report a
flat 1.00 for everything. Scale by 255 when the string starts `color(srgb`.

**`justify-content: center` on a scrollable flex container clips the start.** Once the
content is taller than the box, centring pushes its beginning above the scroll origin and
`scrollTop` cannot go below 0, so the first item is unreachable — this hid the topmost
project bar in `.bars-col`. Use `safe center`, which centres only while there is room.
Anything scrollable and centred in this app should be checked for it.

**Opacity is not a free way to de-emphasise.** The month grid is mostly past and
out-of-month days; fading them at `.6`/`.38` put the dates at 2.89:1 and 1.62:1. They're
distinguished by dropping the card surface instead, with the text left alone. When
measuring, composite semi-transparent backgrounds properly — treating `rgba(...,.14)` as
opaque produced a bogus 1.2:1 for pills that actually measure ~6:1.

**A UI control must never display a value the state doesn't hold.** `renderSettings()` used
to set the objective project dropdown's `value` to a fallback without writing it back, so
the select showed a project that `settings.objectiveProject` didn't hold — and since the
option already looked chosen, no `change` event was ever fired to correct it and the widget
stayed empty for good. If you catch yourself writing `el.value = state.x || fallback`, write
the fallback into the state too.

**Testing the widgets end-to-end** is worth the trouble, since neither the static preview
nor Electron alone covers the IPC seam. A throwaway entry script at the project root that
does `require('./main.js')`, waits for `app.whenReady()`, then drives
`mainWindow.webContents.executeJavaScript()` to seed state and
`BrowserWindow.getAllWindows()` to find the widget window and read its DOM back, works
well. Run it with `--user-data-dir` pointed somewhere disposable so it can't touch the real
save. Keep it at the root — `loadFile()` resolves against the app path, so a harness under
`scripts/` breaks it.

## Environment gotchas (learned the hard way)

- **PowerShell mangles git here-strings** → write the message to a file, `git commit -F`.
- **Never rewrite source files through PowerShell.** `Get-Content`/`Set-Content` round-trip
  UTF-8 through the ANSI codepage and destroy every em-dash, smart quote and symbol
  (`＋ ✎ ✕ ⠿ ↻`), and PS 5.1 adds a BOM that becomes a stray `?` on line 1. Use the editor
  tools. If it happens, `node --check` every file to find it.
- **git writes progress to stderr**, so PowerShell reports a scary exit code even on
  success. Read the output lines, not the code.
- The packaged `.exe` file date is Electron's binary date, not your build date. To verify
  what shipped, read `resources/app.asar` and grep for a known symbol.
- **`codesign` writes its report to stderr** — use `spawnSync` and concatenate both streams.
- Browser-pane **screenshots need the pane visible**. When it isn't, the page also stops
  compositing, which **freezes CSS transitions at their start value** — so `body`'s
  background/colour read as the *previous* theme. Inject
  `*{transition:none!important}` before measuring anything themed.
- When measuring an element's own fill (a dot, a checkbox), composite from its **parent** —
  including its own background gives a ratio of exactly 1.0.

## Working style that fit this project

Make the change; verify it in the static preview with **real assertions, not assumptions**
— seed state via `javascript_tool`, then read back computed styles, geometry and DOM;
run the contrast sweep across all four themes; boot Electron headlessly for console
errors; run `update.bat`; then commit. Keep `CHANGELOG.md` current — release notes are
generated from it. Flag trade-offs plainly rather than silently choosing, and say what was
verified versus assumed.
