# RV11-code: logic and robustness review of Earshot 1.1 (frozen commit 07caae4)

Reviewed 2026-12-04 00:16–01:05 UTC (`date -u`) by an agent that did not build the code, on a detached worktree of
07caae4. Scope as in docs/dev/briefs/m7-reviews.md (RV11-code) and the 1.0 RV-code list in docs/dev/briefs/phase3.md,
checked against docs/dev/PLAN-v1.1.md and docs/dev/CONTRACTS-v1.1.md (rulings R4–R13).

**Counts: 1 high, 1 medium, 7 low.**

How it was checked:
- Read: js/core/{store,store-schema,store-merge,loader,pwa}.js, js/engine/{migrate,dose,stage,flow,packs,answers}.js,
  js/engine/items/data.js (beds), js/audio/assets.js and the audio caches, js/ui/{session,session-store,packgate,
  listen,trialview,trialaudio}.js, js/ui/screens/play.js, js/game/{migrate,core,daily,yardstick}.js, sw.js, and the
  1.0.1 store (git show beec573) for the two-versions case.
- Unit suite on 07caae4: 433 passed, 0 failed (warning: sw.js lists fewer files than index.html loads, see L6).
- Node probes (scratch scripts outside the repository) on the real data through the real planner, flow and generators:
  pack coverage (3 players × 21 days, plus 60 forced sets per exercise at random dial values; 12,126 trials), the
  Daily minute for 40 UTC days, v2 trial-row width and learner growth over 10 simulated days.
- Browser (Chromium via tools/with-browser.sh, Python Playwright, the e2e harness's Pages-like server, no service
  worker): a returning player's Crowd + Far session on the multi-file build, logging every `pack:loaded` with the
  trial state at that moment.
- Not done: a 30-minute browser memory run (all three browser slots were busy with other reviewers; the caches were
  checked by reading instead, see "Checked, no finding"), and a browser run with a slow later pack (the failure path
  below is from the code).

## High

### H1: Sets load sound packs between trials; the gate does not load what the generators draw (D1)
- **Where:** js/engine/packs.js:55–72 (`packsNeeded` takes the packs whose `exercises` in data/packs.js name the set's
  exercise); js/engine/items/data.js:214–216 (`babbleClips`: any training voice's sentence clip, from any pack), used by
  the noise mixes and beds at data.js:274, 298, 304, 308; js/audio/assets.js:150–170 (a clip from an unloaded pack waits
  for `ES.core.loader.pack`); js/ui/trialaudio.js:66 (render timeout 15 s); js/ui/trialview.js:161–168 (error →
  "Skip this trial"); js/ui/session.js:207–230 (3 replacements → set ends as partial, reason 'sounds').
  Texts that state the opposite: js/ui/screens/play.js:8 ("so no stimulus ever waits for a pack"), js/engine/packs.js:5–6.
- **What goes wrong:** from a player's second day, live babble, reversed and modulated beds and masker sentences come
  from the cast, repair, echo, far, natural, strange, words2, rooms and beds packs, but the gate loads only the packs
  tagged with the set's exercise. The trial then waits in its 'loading' state while the pack's script is injected,
  between trials, mid-set. With the service worker's fill done, that wait is a cache read and a parse (0.04–0.26 s
  per pack from a local server in the browser run here). Without it, the pack comes from the network. On a slow connection a wait
  over 15 s fails the trial ("This sound could not be prepared"). Three such failures end the set early as partial,
  and offline the set cannot finish. Cases where the fill is missing: the first days, a fill cut short, a browser
  without a service worker.
  - Listen-only items go through the same generators (js/ui/listen.js:56–58).
  - The Daily minute (js/game/daily.js:96–101) and yardstick sets (js/game/yardstick.js:93–108) carry no `packs`
    field. Their items come from every pack, so even a first-day player's Daily minute reads about nine later packs.
- **Failing case:**
  - Node, planner-driven, 3 players × 21 days. Share of trials that read a pack the gate did not load (first-day
    trials included, which are clean): Conversation 100 %, Echo 98 %, Crowd 90 %, Far 88 %, Seek 22 %, Voices 3 %.
    Forced sets: Strange 96 %, Voices 19 %, Repair 5 %.
  - Far reads `natural` for every open sentence: that pack's exercises list leaves out `far`.
  - Conversation reads `beds` (café beds): that pack's list leaves out `conversation`.
  - Browser, returning player (learner n = 120, first day earlier), session `[crowd × 8, far × 8]`, packs 'all'.
    The gate loaded natural, words2 and beds. Then, with a trial body on screen in state 'loading':
    - cast and echo at the first trial;
    - far at the second;
    - repair at the fourth.

    Network log: pack-cast.js +0.3 s, pack-echo.js +0.4 s, pack-far.js +4.9 s, pack-repair.js +12.8 s after the
    session started.
  - Daily minute, 40 UTC days, first-day phase: clips from words2, beds, natural, cast, far, echo, repair, strange and
    rooms, none of which the gate loads for that player.
- **Fix:** make the gate's list follow what the generators can reach. Choose one:
  - (a) Restrict the babble, rev and mod clip draws (and masker pools) to the packs `packsNeeded` returns for the set:
    a `using(allowedPacks)` scope like the 'first' phase, passed by flow.next and flow.listen.
  - (b) Compute each pack's `exercises` in tools/audio from the generators' real reach, and add the cross-exercise
    sentence packs to every exercise that draws babble.

  Also give the Daily minute and yardstick sets an explicit `packs` value and have their gate load what their fixed
  items use (`flow.clipsOf` over the made trials). Add a check, as a unit or sim test: for every exercise, phase and
  generator call, every clip's pack is staged 'first' or is in `packsNeeded`. tests/e2e/shell_packs.py:231–265 only
  counts the three packs it holds back, so it does not see this.

## Medium

### M1: The 1.1 storage budget no longer fits the quota RV-code M10 set as the test target
- **Where:** js/core/store-merge.js:79–84 (`TRIALS_MAX_CHARS` 1,000,000 for the v2 trial rows), :156 (`KEEP_FULL`
  200, `LOG_MAX_CHARS` 2,200,000); js/engine/migrate.js:21–22, 92–105 (v2 row: 32 columns with clip ids, maskers and
  their words); js/core/store.js:20 (`NEAR_FULL_CHARS` 3,500,000). The 1.0 review (docs/dev/reviews/RV-code.md, M10)
  asked for a simulated long log to be tested against about 2.5 M characters.
- **What goes wrong:** 1.1 adds a second large record and wider log entries.
  - Trial rows average 301 characters; Far, Echo and Conversation rows run 450–600. The 3,000-row ring fills after
    about 3,000 trials, about a month at the simulated 105 trials a day, and then holds about 0.9–1.0 M characters.
  - A full 1.1 session entry is about 5.3 K characters (1.0: 2.9 K), so the 200 full entries alone are about 1.05 M.
  - The learner grew by about 3.7 K characters a day in the simulation (largest: conf, bedx, items).

  After 200 daily sessions that is already about 2.0 M for log and trials, plus the learner, game and Lab records:
  about 2.5 M within the first year of daily play. The caps themselves allow about 3.3 M or more. Where the quota is that size, every write then fails ("Not saved: storage is full").
  The app offers no way to free space short of Delete everything. The near-full mark (3.5 M) cannot warn first; only
  the 256 K headroom probe at start does.
- **Failing case:** Node, 10 simulated days through planner, flow and `E.features.row`: 1,046 rows, mean 301
  characters (Far 464, Echo 456, Conversation 447, Crowd 278), 1M ÷ 301 ≈ 3,325 rows. Learner JSON 37,091 characters
  after 10 days; log 52,697 characters for 10 sessions.
- **Fix:** one budget for all records (for example ≤ 2.2 M characters together). Give trials about 0.4 M: put clip
  ids and masker words in a per-export index or leave them out of the stored row (the Lab export can rebuild them from
  the log), or keep fewer rows. Give the log about 100 full entries. Lower `NEAR_FULL_CHARS` to that budget. Add the
  M10 test: a simulated year of daily 1.1 play against a 2.5 M-character quota, with no failed write.

## Low

- **L1 — the SW fill keeps fetching during a set** (js/core/pwa.js:176–188; the 'fill' in sw.js, header lines 15–17).
  The fill is posted only outside a set. Once started, though, the worker fetches every lazy pack (about 20 MB) two at
  a time, even after the player starts a set: there is no pause message. That contradicts "the service worker never
  fetching during a set" and competes for bandwidth with H1's loads. Fix: post {type:'pause'} at set start and
  {type:'fill'} again after it, and have the worker finish the current file and stop.
- **L2 — a reload mid-set loses the listen-only block it was due** (js/engine/flow.js:432–434: `KEEP` omits
  `blockSpecs`; filled at flow.js:282). Up to 8 heard items of the day's amount are never offered for the trials
  answered before the reload; accent work (Strange) needs them to reach 80 items. Fix: keep the scored specs' seeds and
  settings, or the block's planned items, in the snapshot.
- **L3 — day rows compare only with the last row** (js/engine/dose.js:57–65; js/engine/stage.js:138–143). If the
  local date goes backwards (a time-zone change westward, or a clock correction), dose adds a second row for a day it
  already has, `trainingDays` counts that day twice, and `stage.roll` counts an extra training day. `mergeDays` later
  folds the duplicate rows by max, losing their sum. Fix: look up today's row by key, and roll a stage record only
  when the day is later than `rec.d`.
- **L4 — a set across local midnight splits its counts** (dose.js:67–86; stage.js:266). For example, 30 trials
  before midnight and 10 after: neither day reaches the 40-trial floor, so the B2 gate loses a training day. Heard
  items after midnight count only once that day has scored trials. Fix: count a set's trials on the day the set
  started, and log that day with the set.
- **L5 — the logged `n` includes set-aside and "not there" trials but `correct` excludes them**
  (js/ui/session.js:262–263, overriding flow.end's `n`/`correct`/`scored`; read with correct/n in
  js/game/record.js:126 when `acc` is missing). Accuracy from the log is understated. Fix: keep `entry.scored` and
  use it as the denominator wherever correct/n is computed.
- **L6 — sw.js at this commit misses files** (sw.js:24–210): six code files (Conversation's engine and view, three
  game screens) and two packs (conversation, probe-weekly). tests/unit/pwa.test.mjs:133 only prints a warning. If
  `node tools/build-sw.mjs --rev HEAD` were skipped at release, the installed app would fail offline on those
  scripts. Fix: make the check fail on a release build (or in the release script), not just warn.
- **L7 — a migration that throws is stamped v2 anyway** (js/core/store-schema.js:370–381 with sanitizeRecord:
  the error is swallowed and the record is stamped v2). A 1.0 learner whose step threw would load as v2 without
  `v1days`, so conditions the player already knows would restart blocked, silently. Not seen with the 1.0.0 or 1.0.1
  fixtures. Fix: on a throw, keep the record at its old version in memory, report it (`_keepError`, `S.corrupt`),
  and do not write it back.

## Checked, no finding
- Store v2: the 1.0.0, engine 1.0.0 and 1.0.1 fixtures load without loss and nothing is rewritten on load
  (tests/unit/core.v2.test.mjs). Their backups import whole, with the learner's days taken from the backup's own log.
  Damaged imports are refused all or nothing.
- Two versions in two tabs: 1.0.1 (beec573, store-schema `migrate` → newer → `goNewer`) goes read-only as soon as a
  1.1 tab writes a v2 learner, log, trials or game record, so it cannot overwrite them. A 1.0.1 write of a v1 record
  is migrated by the 1.1 tab on its storage event.
- Merge rules: the game v2 rules (js/game/migrate.js:69–165) are sound, and game code writes through `store.update`
  only (js/game/core.js:184–194).
- Catch trials:
  - the learner skips them (js/engine/learner.js:379);
  - their share stays within 5 % (catchP 0.035 from the 4th trial, at most 1 a set, after the first week, never in
    tutorials, warm-ups or overnight checks);
  - Far keeps its room-cue phrase (role 'cue');
  - "I didn't catch it" is scored once, and a pause during the louder replay reveals without a second count.
- Listen-only blocks: store hold/release balanced per item; pause, resume, Next, End set and unmount count the heard
  items exactly once (js/ui/listen.js); the Pause sheet and hidden tab pause the block.
- Yardstick and Daily minute sets run fixed items with learn:false and no flow, so they never count toward the day's
  amount (R12).
- Memory: every audio cache is bounded:
  - assets LRU at 40 MiB, beds as 16-bit at most 60 % of it;
  - render caches of 6–16 entries;
  - the HRTF latency cache per sample rate.

  Global listeners are paired with removals; the answer panel unbinds its keys when marked.
- Day keys: the engine uses local calendar days everywhere (dose, stage, planner, answers, migrate, packs); only the
  Daily minute uses the UTC date, as C8 says.
- The single file inlines all 13 lazy packs (tools/build-index.mjs --lazy) and the loader never injects there.
