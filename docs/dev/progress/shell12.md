# Progress — shell12 (Earshot 1.2, M4 screens; brief docs/dev/briefs/v1.2/shell12.md)

## 2026-12-10 22:41 UTC — task 1: store v3 and B-08 (6732bd7)
- js/core/store-merge.js (end of file): profile 2 with settings.surprise {mode off by default, at, kinds ×8 on, myCall,
  sampleAt, briefedAt, unlocked, stops} and settings.changes {swell, join, walk on}; learner/log/trials 3 through the
  engine's ES.engine.migrate.v3 steps (version only without them); new records `pressure` and `wild`; learner maps
  ev/scn/evb by newer `at`; compacted sessions keep 1.2 set fields (ev, surprise, stopped, storm, …).
- Merge rules: mode and call sign follow the side the player changed last (`at`), a tie goes to the milder mode (a
  race never turns surprises on or up); kind and scene-change opt-outs stick; unlocked days keep the earlier; stops
  join. store-schema.js: child merges see their parent objects (ctx.up); mergeRecord re-applies the schema's caps.
- B-08: Lab runs past the newest 100 K characters slimmed to their item codes (baselines whole; ES.lab.records.slim
  overrides), dropped past 300 K (oldest slim non-baselines); game.weekly newest 104 weeks; wild 160 weeks; pressure
  200 runs / 30 K. Shares: trial rows 600 K, log 580 K with 60 whole sessions (was 700 K / 100), Lab 300 K.
- Tests: tests/unit/core.v3.test.mjs (8: defaults, a 1.1.0 save loads without loss and is not rewritten, first write,
  1.1 backup import and a 1.2 export/import round trip, two-tab merges, a 1.1.0 tab (its store from 94a6df8) goes
  read-only, B-08 caps, log compaction); core.budget is now three years (1,095 days) with the game window (real
  compact rows), v3 row columns, surprise settings, pressure runs and Wild Nights: peak 2,017,921 of 2,200,000
  characters, 3,000 rows, 523 sessions, 523 Lab runs (429 slim). Older core tests now assert the current versions.
  Fixture tests/unit/core-save110.json written by the 1.1.0 single file (tests/e2e/make_save110.py, a simulated player).
- Unit: node tests/unit/run.mjs core → 139/139. ES.VERSION '1.2.0-dev' (tests/e2e/shell_m0.py expects it).
- Open: lab12 to read run.codes in ledger.avoid (requests 22:39); game12's window is ~100 K at three years.
