# Dashboard retool — parked 2026-12-19, resume Sun 2026-12-20 11:00

## What was decided
Redesign the Dashboard into a dense KPI + chart grid (reference: supply-chain
dashboard screenshot), with user-created charts over **hand-logged metrics**.
Presets: none — generic builder, the user defines their own metrics.

## Privacy constraint (important)
The protocols / reconstruction material the user pasted is sensitive (health,
money, family) and their own project rules say it must not be published or
pushed to a public repository. This repo IS public and deploys to a public
Netlify URL. So:
- No personal content, metric names or protocol text goes into the repo.
- Ship an empty generic builder; the user enters their own metrics at runtime.
- Their logged data lives in localStorage / Supabase, same as tasks today.

## Build plan
1. **Model** (`model.js`)
   - `state.metrics = [{ id, name, unit, kind, min, max, color, order, archived }]`
     kind: number | scale | bool | duration | count
   - `state.logs   = [{ id, metricId, date, value, note }]`  one per metric/day, upsert
   - migrate(): seed `[]`, drop non-records, same hardening as tasks/archive.
     Declare the consts ABOVE migrate() (the v4 data-loss rule).
2. **Log page** — today's metrics, quick entry, date stepper to backfill.
3. **Chart builder** — `settings.dashCharts = [{ id, title, metricIds[], type,
   range, agg, size }]`; type line|bar|donut|number, range 7d|30d|90d|ytd,
   agg raw|sum|avg|streak.
4. **SVG chart renderer** — zero-dep, theme-aware via CSS vars (no new deps;
   matches the project's existing style).
5. **Dashboard layout** — KPI strip (configurable tiles) + chart grid, denser
   than the current 2x2.

## Gotchas carried forward
- `build.files` is a whitelist: add every new file, then `npm run check:files`.
- Test in the REAL Electron window, not just the browser — Electron 31 is
  Chromium 126 and its UA stylesheet differs (that's what made the theme
  previews collapse to 2px in 2.15.0).
- Service worker caches: unregister + clear caches before browser re-checks.

## Release state at park time
2.15.1 tagged and pushed. First run failed: the mac job was CANCELLED (runner/
concurrency, not a code fault), so the release job was skipped. Re-run was
triggered 19 Dec. On resume: confirm the v2.15.1 release exists and has its
assets; if mac was cancelled again, re-run it or ship windows-only.

