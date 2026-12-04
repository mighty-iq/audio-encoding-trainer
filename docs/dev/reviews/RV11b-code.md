# RV11b-code: re-check of RV11-code on Earshot 1.1 (frozen commit 97235c5)

Re-checked 2026-12-04 07:05–08:35 UTC (`date -u`) by the RV11-code reviewer, an agent that did not build the code. The
work ran on the detached worktree of 97235c5 and edited nothing there; the runs used a byte-identical export of the same
tree. Scope: docs/dev/briefs/m7-recheck.md, section "code" (H1, M1, L1–L7, saves).

**Counts: 2 high, 0 medium, 4 low.** RV11-code H1 is fixed for the generators, the fixed sets and the Lab, but not
for Voices (H1b). M1 and L1–L7 are fixed. The three older saves load and import without loss.

How it was checked:
- **Unit suite** on the export: 487 passed, 2 failed.
  - core.loader (`build-index --rev HEAD` needs git) passes in the worktree, 11/11.
  - engine-conv fails one test; see "Other observations".
- **Node probes** (scratch scripts outside the repository). They ran the real planner, flow and generators, then each
  exercise view's `prepare` hook as js/ui/trialview.js:42 applies it, then the shell gate's own `needed()`
  (js/ui/packgate.js).
  - For each set, the loader held only the 'first' packs and what the gate named for that set.
  - Every clip id in a trial's audio, replays and preview was found by an independent walk. `clipsOf` missed none.
  - Planner sessions: 3 players × 28 days × 4 modes (Edge, Variety, Path, Focus), plus Exercises-list sets on days 1
    and 2. That came to:
    - 23,052 trials (22,368 after the view hooks);
    - 2,036 listen-only items;
    - 336 Trace boards.
  - Shares per day: 3 players × 21 days, Edge and Variety.
  - Fixed sets: 218 sets and 1,652 trials, each made in three separate instances: first packs only, the gate's packs,
    and every pack. The sets were:
    - 60 Daily minutes;
    - 26 weekly nights, all 4 stops;
    - 54 yardsticks (6 exercises × 3 tiers × 3 runs).
- **Browser runs**: Chromium through tools/with-browser.sh, on the e2e harness's Pages-like server, which held every
  lazy pack for 0.6 s. No service worker ran, except in part F.
  - A: a returning player, one set per exercise, each in a fresh page; then a planner session.
  - B: two new players' first sessions; Exercises-list sets on day 1.
  - C: the Daily minute twice, the weekly night (4 stops) and six yardsticks.
  - D: Lab check-ins: Matrix, Two voices and Open sentences.
  - E: Path mode with Conversation.
  - F: offline after a first visit, with the service worker on and sw.js rebuilt for the copy: once with the worker's
    fill done, once without it.
  - tests/e2e/pwa.py: 67/67.
- **M1**: tests/unit/core.budget.test.mjs as is, plus a scratch variant. The variant adds the game window rows at their
  cap, 30-minute sessions twice a day, and three years.
- **Saves**: the 1.0.0 (c5fbb63), 1.0.1 (beec573) and 1.1-dev (07caae4) builds were each played in the browser by a
  simulated player. Each played two sessions over six exercises (Voices meetings included; 1.1-dev also played
  Conversation), a venue set, the weekly night and a Lab Matrix check-in; 1.1-dev also played the Daily minute.
  - 97235c5 then opened the records each build had stored.
  - Each build's backup was imported into an empty 97235c5, which was then reloaded.
  - Records and screens were compared before and after.

## High

### H1b: Voices sets still load sound packs between trials (the view's prepare hook draws from every pack)
- **Where:** js/ex/voices.js. The pieces involved:
  - :79–89 `clipBy`: another clip by a voice, taken from `x.kindsOf(v, kind)`, the index of every pack, loaded or not.
  - :101–107 `meetClips` and :109–126 `prepMeet`: they replace a meet trial's own sound with the voice's intro (in
    `cast`) plus one more clip of the voice.
  - :127–149 `prepWho`: a "Compare: <name>" replay for each other voice in the options (:144).
  - The hook runs when a trial starts (js/ui/trialview.js:42).
  - Every replay is rendered when the answers open (trialview.js:170), so a missing pack is fetched then, through
    js/audio/assets.js:104 `waitPack` → `ES.core.loader.pack`.
  - The gate does not know this reach. `packsNeeded('voices')` names beds, beds-a, cast, starter and words2. On a first
    day it names only 'first' packs (js/engine/packs.js:67–87).
  - Texts that state the opposite: js/engine/packs.js:15–19, js/ui/packgate.js:11–14.
- **What goes wrong:** The cast voices' other clips live mostly in other exercises' packs. Echo holds 215 of their
  sentences, repair 96, far 36 and strange 48 phrases; the intros are in cast. So a pack load starts mid-set in two
  cases:
  - a meet trial's own sound;
  - the compare replays, rendered at every "who" answer.

  On a new player's first day the gate does not load `cast` at all. The Voices tutorial's meet steps run the same hook,
  behind a first-day gate. Offline, before the service worker's fill, these sounds cannot be had.
- **Failing case:**
  - Node, Voices trials with a clip outside the packs loaded for their set:
    - first day: 162 of 276 (59 %), from cast (the meet trial's own sound and compare replays), words2, echo and repair;
    - later days: 176 of 980 (18 %), from echo, repair and far.

    Every other exercise: 0 of 23,052 trials, 2,036 listen-only items and 336 Trace boards.
  - Browser A, a returning player's Voices set of 14 trials in a fresh page. The gate loaded beds, cast and words2.
    `echo` then started loading at trial 1 and `repair` at trial 3; both times a meet trial was on screen in state
    'loading'.
    - The same run for Crowd, Far, Strange, Repair, Echo and Conversation: no load inside a set.
    - Seek's scenes ran 3 s each; Node covers its trials and boards.
    - The planner session (Crowd, Far, Strange, 108 trials): no load inside a set.
  - Browser B, a new player opening Voices from the Exercises list on day 1. The gate loaded nothing, then `cast`
    (1.25 MB gzip) started loading at trial 1, a meet trial.
    - Echo and Repair on day 1: no loads.
    - The two first sessions planned no Voices; they loaded only first packs (3.44 MB on the wire for the whole
      session).
  - Browser F, offline after a first visit:
    - with the worker's fill done: Voices loaded `repair` at trial 1 and `echo` at trial 5, from the cache, and the
      set finished;
    - before the fill (a first-day player): the first Voices trial waited for `cast`, the load failed, and no trial
      was answered in 4 minutes. Crowd and Far played 8 of 8.
  - Why the checks missed it:
    - tests/unit/engine-packs.test.mjs walks the generators' specs, not the views' hooks;
    - tests/e2e/shell_packs.py `--part=midset` plays Voices sixth in one page, after Far, Repair and Echo have already
      loaded the packs its replays read.
- **Fix:** any one of:
  - Draw these clips only from packs that are in: `X.drawableOf(v, kind)` in `clipBy` and `meetClips`, as the
    generators' incidental draws do. A meet trial with nothing else loaded keeps the engine's own clip, as it already
    does when the build has nothing else.
  - Move these picks into the generator (items/voices.js), where `clipsOf` and the gate see them.

  Either way, add the views' prepare hooks to the engine-packs reach test, and give each exercise a fresh page in the
  midset e2e.

### H2b: Path mode cannot play Conversation, and the set ends with a text that blames the sounds
- **Where:**
  - js/engine/path.js:18–52: `STAGES` has no Conversation path, so `list('conversation')` is empty and `next` reads
    `st.mix` of undefined at :86.
  - js/engine/controller.js:221 sends every set that has no pins to `E.path.next` in Path mode.
  - The planner schedules Conversation in every mode (js/engine/planner.js:14 weight, :110–112).
  - js/ui/session.js:207–230 replaces the trial after a generator error 3 times, then ends the set.
  - js/ui/screens/results.js:55 then shows: "Its sounds could not be loaded or prepared (a connection, or this device),
    so it was passed over."
  - The same code is in 07caae4.
- **What goes wrong:** A player who picks Path never plays Conversation; Settings presents Path as "Right for
  beginners" (js/ui/screens/settings.js:8). Each Conversation set:
  - first downloads its sounds (7.2 MB);
  - then fails on every trial;
  - then tells the player their connection or device is at fault.

  Nothing is counted.
- **Failing case:**
  - Node: `E.flow.next` throws "Cannot read properties of undefined (reading 'mix')" on every Path-mode Conversation
    trial. That happened in 253 Conversation sets over 3 players × 28 days in Path mode.
  - Browser E: a returning player in Path mode with one Conversation set. The screen showed "Loading sounds… 7.2 of
    7.2 MB", the console logged 3 generator errors, and the set ended with "Set passed over" and the text above. No
    log entry was written.
- **Fix:**
  - Give Conversation a Path, or run its sets at the edge in Path mode, as Path already does for pinned sets.
  - Give a set that a generator error ends its own text, not the "sounds" one.

## Low

- **L1b: storage still grows past the budget after the first year, and the year test leaves out the game window.**
  - **Where:**
    - js/core/store-merge.js:77–82, the budget;
    - the Lab record (known);
    - js/game/weekly.js:157–170 and js/game/season.js:110: one entry per week and per chapter, no cap;
    - js/game/window.js:24, 61–66: gbuf, 150 rows per exercise.

    tests/unit/core.budget.test.mjs `gameDay` writes no gbuf or west.
  - **Failing case:**
    - The test as is: peak 1.79 M, 2,725 writes, none failed.
    - With the window rows at their cap (real rows of 63–119 characters, about 0.10 M for 8 exercises): 1.89 M in the
      first year.
    - With 30-minute sessions twice a day: 1.95 M, no write failed.
    - Three years at the default pace: 2.17 M at day 720 and 2.41 M at day 1,080 (peak 2.44 M). The Lab adds 0.22 M a
      year, the game 0.02 M and the diary 0.01 M. The 2.2 M budget is passed near day 750, and a 2.5 M quota is
      reached in the fourth year.

    The app then offers only "Export a backup soon" (js/app.js:26) and Delete everything.
  - **Fix:**
    - Cap the Lab runs' trial rows by age (the export can keep them).
    - Cap weekly entries and season cards.
    - Add gbuf to the year test.
- **L2b: the "Voices from your life" practice has no pack gate.**
  - **Where:** js/ex/voices-own.js:186–190 (`maskerPool`: every training voice's sentences, from every pack) and
    :207–211; the trials run at :376 with no gate.
  - **Failing case (Node):** 1,999 of 2,000 simulated practice trials read a later pack: echo, repair, far, cast,
    natural or strange. 1,037 of the pool's 1,165 clips sit in later packs. Offline before the fill, the practice
    fails.
  - **Fix:** use `X.drawableOf`, or run the gate on the pool's packs first.
- **L3b: fixed sets load the exercise's whole pack list, not only the packs their trials play.**
  - **Where:** js/ui/packgate.js:58–66 joins `packsNeeded(exId, 'all')` to clipPacks.
  - **Failing case:**
    - Node, 218 fixed sets: `beds` (2.7 MB gzip) was loaded for 102 sets that play nothing from it. words2 was loaded
      for 16 such sets, rooms for 12 and natural for 5.
    - Browser C: a Repair Daily minute loaded beds and repair. A new player who opens the Daily minute first downloads
      beds for nothing.
  - **Fix:** for a set with clipPacks, load only clipPacks. The identity check above shows its trials never read
    outside them.
- **L4b: RV11-code L3 survives in three comparisons with the last day only.**
  - **Where:**
    - js/engine/stage.js:306 (`passLevel`: `r.days[r.days.length - 1] === today`);
    - js/engine/stage.js:316 (`r.ld !== today`, review days);
    - js/engine/path.js:91 (`ps.rv.ld !== today`).
  - **Failing case:** when the local date goes back (a time-zone change westward, a clock correction), a level can
    count as mastered after two distinct days, and review days count twice.
  - **Fix:** compare by day order (`dayMs`), as stage `roll` now does.

## RV11-code findings, re-checked
- **H1: fixed for the generators, the gate, the fixed sets and the Lab; not for Voices (H1b).**
  - Node, planner sets: none of the 23,052 generator trials, 2,036 listen-only items or 336 Trace boards read a pack
    the gate did not load. This held on first and later days, in all four modes, and in Exercises-list sets.
  - Node, fixed sets: none of the 1,652 trials of the 218 fixed sets read outside its set's packs. Every trial was
    byte-identical in all three instances (first packs only, the gate's packs, every pack).
  - Browser C: Daily minute ×2, the weekly night (24 trials) and the yardsticks of Crowd, Far, Strange, Repair, Echo and
    Conversation. No load started inside a set.
  - Browser D: Matrix (20 trials), Two voices (24) and Open sentences (10). The three lab packs loaded during the
    intro, none during a run.
  - Data: every one of the 400 probe clips, the probe bed included, is in a 'lab' pack.
  - Browser F: with the fill done and offline, Conversation, Echo and Crowd ran 8 of 8 with no load inside a set.
- **M1: fixed for the year the review asked for.**
  - BUDGET_CHARS is 2.2 M, and the near-full mark equals it.
  - The caps hold:
    - log: 0.70 M;
    - trial rows: 0.52 M (3,000 rows, the newest whole, older ones slimmed);
    - learner: 0.14 M (conf 400, bedx kept two weeks).
  - Still growing without a cap: the Lab (known), weekly entries, season cards and the diary. See L1b.
- **L1: fixed.** pwa.py, the L1 checks:
  - a set started during the fill paused it;
  - no lazy pack was requested while the set played (2 of 13 came before it);
  - the fill completed after the set.
- **L2: fixed.** Node, a Strange set with blocks of k = 8, snapshot after 1, 3 or 5 scored trials, then resumed from
  JSON. The owed specs were kept (1, 3 or 5), and the resumed set offered blocks of 8 and 4 items for its 12 scored
  trials.
- **L3: fixed in dose.js** (each row found by its key, rows kept in day order) **and in stage `roll`** (days only move
  forward). What survives is in L4b.
- **L4: fixed.** Node, a Crowd set of 40 trials from 23:45 to 00:11 local time:
  - all 40 counted in one row, on the day the set began, with stage `dn` 40;
  - the next morning's sitting made that day a training day (days 1) and opened a new row.
- **L5: fixed.** In js/ui/session.js:262–266, `n` and `correct` count scored trials only, and `answered` keeps every
  answer when the two differ. The session's `answered` sums it (:237).
- **L6: fixed as a check.** `node tests/unit/run.mjs pwa --release` fails at this commit, as it should: sw.js lacks
  7 files (the two Conversation engine files, js/game/window.js and js/game/ui-home.js among them) and 2 lazy packs.
  The release must run `node tools/build-sw.mjs --rev HEAD` before `main`.
- **L7: fixed.** Node, real store, a v1 learner whose migration throws:
  - status reads saved:false, lastError 'migrate', migrate ['learner'];
  - the record is repaired in memory and stays v1;
  - the stored original is unchanged after `set` and `update`;
  - the export carries it as v1;
  - an import of it is refused ('migrate').

## Saves (1.0.0, 1.0.1, 1.1-dev): no loss
Each build wrote 7 records: 4 or 5 sessions, 90 or 102 trial rows, a game record at v1 or v2 and one Lab run. 97235c5
both opened those records from storage and imported the backup into an empty app (then reloaded). In every case:
- the status was saved, with no corrupt or migrate keys and no page errors;
- nothing in storage was rewritten on load (the raw values were unchanged after start).

The following were identical, in the stored record and in the engine's state:
- the learner's 8 dials (m, s, n), and n, seed, best, cast, path, plat and recent;
- every logged set (ex, n, correct, focus, end);
- all trial rows (the first six columns equal);
- the Lab run (est −16.4 ± 1.56 dB) and its Report;
- every game field, including 1.1-dev's daily, marks, base, start, sure, seasons, yard and crew (game v1 or v2 → v5);
- profile, diary and missions.

Progress, Lab, Report, Cast, Map, Weekly, Daily and Home show the same data. The differences come from 1.1 rules, not
from the saves:
- Crowd levels below 0 dB now read "0 dB (top)". For example, 1.0.0's "Now −3.5 dB · best −4.5 dB" now reads "Now 0 dB
  (top) · best 0 dB (top)" (R4). The stored estimates are unchanged.
- The session counts are now sittings: 1.1-dev's "5 sessions" read 3 (fix3-ui, FRESH-B M6).
- The level reads "measuring" (R16).
- Venue numbers on the Map changed from the 1.0 builds to 97235c5 for the same stored estimates:
  - 1.0.1: Café +11 dB → +4 dB, and the Restaurant now opens at +5 dB;
  - 1.0.0: Café +4.5 dB and Restaurant +11.5 dB → "0 dB (top)".

  From 1.1-dev to 97235c5 they are identical. This is how the 1.1 model reads a 1.0 estimate; the science re-check
  should look at it.

## Other observations (not counted)
- tests/unit/engine-conv.test.mjs fails one test at this commit, every time it runs: "shortcut responders within
  chance + 0.05 … (R14 c)". The 'hub' responder is flagged in the bin "gist similar=1" at 0.291 against a chance of
  0.25 (n 3,205). This belongs to the stimuli and claims re-checks (R17).
- The first-session budget (≤ 3.6 MB) holds for a planned first session: 3.44 MB on the wire for 108 trials. A
  first-day Voices set adds the cast pack mid-set (H1b).
