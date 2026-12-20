# Metric inbox

A drop folder that lets another tool add readings without holding any
credential. Write a JSON file into `.inbox/`; the desktop app ingests it on
next focus (and every minute while open), then moves the file into
`.inbox/applied/`. Normal Supabase sync carries the readings to other devices,
so the phone needs no file access.

`.inbox/` is gitignored.

## Format

```json
{ "date": "2026-12-20",
  "entries": { "Sleep": "7h30", "Mood": 6, "Gym": true, "Reading": 14 } }
```

`entries` may instead be an array, which lets each reading carry its own date:

```json
{ "entries": [
  { "metric": "Sleep", "value": "6:45", "date": "2026-12-19" },
  { "metric": "Mood",  "value": 8, "note": "after the exam" }
] }
```

- `date` is optional and defaults to today. A per-entry `date` wins.
- Metric names match case- and space-insensitively.
- Values accept numbers, `true`/`false`, `yes`/`no`/`done`/`skipped`, and for
  durations `7h30`, `6:45`, `90m`.
- Values are clamped to the metric's kind and range, exactly as typed entry is.

## What it refuses, and why

- **An unknown metric name is skipped, not created.** Inventing a metric from a
  typo would quietly fork the history into two series.
- **A future date is refused.** A wrong date silently overwrites the wrong day.
- **One reading per metric per day.** A second write replaces the first.
- Files that parse but resolve nothing are archived as `failed-…` so they stand
  out; nothing is deleted, so a bad file can be inspected afterwards.
- Files over 512 KB, and more than 50 at once, are ignored to stop a runaway
  writer stalling the app.
