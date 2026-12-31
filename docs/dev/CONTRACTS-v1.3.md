# Earshot 1.3 build contracts

Extends docs/dev/CONTRACTS.md, CONTRACTS-v1.1.md (rulings R1 to R17) and CONTRACTS-v1.2.md. Those stay binding unless a line
below names what it changes. The plan is docs/dev/PLAN-v1.3.md; its item names (P1, S3, X1 …) are used here. Times are UTC.

## 0. Ground rules
- **One owner per file** (section 1). What you need from another owner goes to docs/dev/requests.md (append a dated line) and into
  your report; never edit a file that is not yours.
- **Your own worktree and branch.** The lead creates /tmp/w13-<name> on the local branch `w13-<name>`; work and commit there with the
  helper named in your brief (UTC, author Claude, no session link). The lead merges. Nobody pushes.
- **A fix of a fault comes with a test that fails without it.** Say in your report which test, and that you saw it fail on the
  commit before.
- **Design numbers** come from R22 to R25 or from the older notes, sit in one named constant each, with a comment that names the
  note. A number you had to choose yourself is marked `assumption` in that comment and listed in your report.
- **Texts.** Plain, short, in the app's voice: what the app sees, what it does next. No promise, no blame, no word about missed days.
  Every number in a text is read from the code. No em-dash chains, no bold lead-ins inside cards.
- **Records.** A new field of the learner's record needs: a cleaner in js/engine/learner.js, a rule in js/core/store-merge.js, a rule
  in js/core/store-import.js where the newer write need not be the better one, and a round-trip test with a 1.2.1 save. The two
  store files belong to the lead: write the rule you need as a request with its test.
- **Speed of tests.** Two CPUs for everybody. Run the suites you touch, not all; long simulations at most one at a time, `nice -n 5`,
  output to a file.
- **Page weight.** No new sound packs in 1.3. The single file stays under 32.0 MB; the first session's packs under 3.95 MB.

## 1. Owners
| Builder | Files | Plan items |
|---|---|---|
| engine13 | js/engine/{controller,learner,stage,scene,dials,flow,answers,events,plateau,path,typed,score}.js, js/engine/items/*.js, tests/sim/** (but not planner parts), their unit tests | P1, P2, P3, P4, P7 (plan and guard), P8, C-07, C-08, the generators' part of N1, C-12 (js/engine/items/seek.js) |
| planner13 | js/engine/{planner,dose}.js, new js/engine/mix.js, new js/engine/callback.js, their unit tests, tests/sim/mix.mjs | P5b, P5c, P6, X1, X2, X3 and X4 (logic), X6 (engine side), S4 as a set, N1 (choice of questions) |
| game13 | js/game/** but the screens named under ui13b, their unit tests, tests/unit/game-simlib.mjs | S1 and S2 (values), S3, S4 (rule and offer), S5 (values), S8, C-12 (marks), C-15, X6 (season goal, surprises of a family), counts of N1 |
| ui13a | js/ui/screens/{home,exercises,settings,settings-free}.js, new js/ui/mix.js, js/game/ui-home.js, js/ui/today.js, css | X1 to X5, S6, P7 (switch), C-17, C-20 |
| ui13b | js/ui/{trialview,session,session-info,widgets}.js, js/ui/screens/{results,play}.js, new js/ui/settrace.js, new js/ui/callback.js, js/game/{screen-progress,ui,style}.js, js/ui/packgate.js, js/core/install.js, js/ui/screens/install.js | P5a, S1, S2, S4, S5, S7, N1 (screen), C-13, C-14 |
| lead | js/core/store-*.js, js/lab/export.js, index.html and the build tools, docs | X7, merging, release |

engine13, planner13 and game13 start first. ui13a starts when planner13 has delivered section 2.1 and 2.2, ui13b when game13 has
delivered section 2.4. A builder delivers its interface first (working, tested, may be simple), then the rest.

## 2. Interfaces

### 2.1 The mix (planner13: js/engine/mix.js, `ES.engine.mix`)
Stored as `profile.settings.mix = {v: 1, ex: {<exId>: 'more' | 'off'}, goal: '<goalId>' | 'own', at: <ms>, asked: <ms or 0>}`; an exercise
that is on is not listed. No record means everything on.
- `MAX_MORE = 2`, `MIN_ON = 2`.
- `GOALS`: `[{id: 'loud', name: 'Loud places', more: ['crowd', 'conversation']}, {id: 'far', name: 'Far away', more: ['far']}, {id: 'accents', name:
  'Accents', more: ['strange']}, {id: 'names', name: 'Names and details', more: ['echo', 'conversation']}, {id: 'all', name: 'Everything', more: []}]`.
- `clean(x)`: a valid record or null; unknown exercises stay in the record (a newer version may know them) and count for nothing.
- `of(settings)`: the cleaned record, or the empty one. `state(mix, exId)`: 'off' | 'on' | 'more'.
- `set(mix, exId, state, now)`: `{mix, refused: null | 'more' | 'on', holding: [exIds]}`. A third More is refused ('more', holding = the two);
  switching off one of the last two is refused ('on'). A change by hand sets goal 'own', or the goal whose switches it equals.
- `goal(mix, goalId, now)`: sets More as the goal says, everything else that was More goes to On, Off stays Off; an exercise that the goal
  wants and that is off is turned on.
- `on(mix, avail)`: the exercises that are on, in the order of `avail`; when fewer than one of them is runnable, `avail` itself.
- `key(mix)`: '' for the empty mix, else a short stable text such as `more:conversation,crowd;off:seek` (for the log and the seed).

### 2.2 The planner (planner13)
- `planner.session(opts)`: as today, with `mix` and `skip: [exIds]` (not tonight). It alone has side effects (it counts down a rest and a
  dose lever and notes the day's main exercise).
- `planner.tonight(opts)`: the same plan without any side effect, as `{sets, exercises: [{ex, role, trials, scored, total}], seconds, notes, mode,
  effective}`. **What it returns is what `session()` returns next** for the same record, log, mix, mode, length and skip, on the same
  training day. So the draw's seed comes from the player's seed, the training day, the number of sessions with an answer that day, the mix
  key, the mode, the length and the skips, and no longer from the session's id. A caller's `rng` still wins (simulations).
- `planner.forecast(opts, k)`: k future sittings (default 4) as `[{exercises: [exIds]}]` and `share: {exId: count}`, from dry runs on a copy, one
  sitting a day, every planned amount taken as done.
- **More:** an exercise that is More leads (role 'edge', first set of the block) every second sitting; with two of them they take turns, so
  each leads every fourth. Which one leads is read from the log (the session entry's `lead`), not drawn. For the other places it weighs
  double. A dose lever and Focus's exercise take the lead first; the More exercise then leads the next sitting.
- **Off** is left out of `session`, `tonight`, `forecast`, `overnight`, `freshEars`, a new player's first exercises and the plateau's levers.
- **Due (P6):** an exercise that is on, was trained before and has had no training day for 14 days takes the first free place after the
  lead. `freshEars` returns a More exercise if one was trained before, else the one that is on, was trained before and has waited longest.
- **Amounts (P5b):** 40 scored items for every exercise's day, the day's main one as decided in PLAN P5; accent work as today. `assign`
  keeps its schedule arm; the amount arm is no longer read (the field stays in old records and in the export).
- `planner.aim({learner, exId, dial, at, headphones, now, log})`: `{ok, why, set}`; the set is `{exId, trials: 16 (Echo and Conversation 10, Seek its Trace
  board count), kind: 'aim', aim: {dial, at}, role: 'other'}`. Not ok when the engine expects less than 55 % right there with the other dials
  at comfort, when the dial's steps are fine confusable ones still in their first stage, when that exercise had an aimed set today, or
  when the setting is not delivered by this build.

### 2.3 The set runner (engine13)
- `flow.start(ex, opts)` takes `pace: 'normal' | 'hard'` and `aim: {dial, at}`. An aimed set plays every scored trial at `at` on `dial`, the other dials at
  comfort, after its warm-ups; it teaches the learner as any set; it has no anchors and never widens variety.
- A decision that pushes two dials names the second: `dec.second = <dialId>`, `trial.setting.second`, and the trial's level line names both.
- `flow.end(sc)` adds to the set's record: `push: [[dialId, trials], …]` (the dials its edge trials pushed, most first), `wide: true` when the
  set widened variety, `aim: {dial, at}`, `pace: 'hard'` when it was played hard, `eased: true` when the guard played it Normal.
- `E.pace = {HARD: {target: 0.65, floor: 0.60, gap: [5, 6]}, guard(lr, ex)}`: 'normal' when the last 20 edge answers hold fewer than 55 % right.
- `spec.meta.spare` (Echo, Conversation): one detail of the message that this trial does not ask: `{q, answer, options, cue, clips}` where `cue` singles
  the message out in words ("Avery's message", "the two at the bar about the train") and `q`, `options` follow the generator's own rules for
  options (R17: at least three that fit; none said by mistake as the answer). Absent when none qualifies.
- Heard before (P8): the learner's `items[ex]` gets the training day an item was last heard; `memoryPossible` is false again after 21 days
  and 60 other items of that exercise.

### 2.4 The game's values (game13)
- `ES.game.held(exId, results, entry)`: `{dial, text, level, kind: 'held' | 'found' | 'wide' | 'aim', steps: [{i, level, text, r: 'right' | 'part' | 'miss', easy: bool}], last:
  {level, text} | null, second: <dialId> | null}` or null. Pure; the dial is the one the set pushed most.
- `ES.game.reading(exId)`: `{dial, now, from, to, text, range}` in real units: mean ± 1.65 SD of the estimate of the exercise's headline dial, never beyond
  what was played; null without answers.
- `ES.game.marks.ladders(exId)`: `[{dial, label, now, rungs: [{id, at, name, value, shown: <ms> | 0}]}]`; `ES.game.marks.next(exId)`: `{id, dial, at, name, frac, aim: {ok, why}}` or
  null; `ES.game.marks.nearest(k)`: the k nearest next rungs of the exercises that are on.
- `ES.game.marks.level(rec)`: `{level, band, byFamily, marks}`; `measuring` is always false (kept for old callers) and no text uses it.
- `ES.game.contrast(exId)`: `{first: {dials, text}, now: {dials, text}}` or null (S5).
- `ES.game.callback.note({asked, kept, at})` and `.sum()`: `{asked, kept, last: [[ms, kept, asked]]}`.
- News after a set (`results:news`) comes ready to show, at most three lines, the most telling first: a new rung, a venue that opened, a new voice.
  Nothing repeats what S1 already says.

### 2.5 Callback (planner13: js/engine/callback.js)
- `callback.add(store, trial, result)`: keeps a trial's `meta.spare` with the replay it needs (at most 6 kept, in memory only, never saved).
- `callback.pick(store, now, rng)`: up to three questions, at least 90 seconds old, at most one per message, the oldest first; null when fewer
  than two qualify.
- `callback.score(q, picked)`.

### 2.6 Screens (ui13a, ui13b)
- **Home (ui13a), top to bottom:** header; "Tonight" with one chip per planned exercise and "about N min"; Start; "Play one exercise" and "My mix";
  the level in one line with the nearest next rung and "Aim at it"; the week ring in one line; one card "The same for everyone" with
  the daily minute, the weekly night out and Wild Night as three rows; what is due (a Lab check-in, a yardstick, a mission, a gift) as at
  most two one-line rows; the other pages as a two-column list of names. At most 1,500 px at 384 px width for a player of six weeks.
- **A chip of tonight's plan** opens a sheet: the exercise's switch (Off, On, More), "Not tonight", "How it works". Closing it redraws the plan.
- **My mix (ui13a)** is the top of the Exercises screen: goals as chips, the forecast, then one row per exercise with its switch, its count of
  rungs and "Play a set". The rows replace today's long cards; what an exercise trains and bets on is one tap away in "How it works".
- **Results (ui13b):** the exercise and set number; the held line and its staircase (js/ui/settrace.js, `ES.ui.setTrace(held)`, an SVG with a text
  alternative); the score in small type; the news; one card at most of {plateau, tip, surprises}; the day's amount in one line; Next.
- **Session done (ui13b):** one line per exercise with what was held; new rungs; "Three from earlier" when there is one; the first reading in session 1;
  what comes next time in one line; the invitation. The question of X5 after the first session (ui13a gives `ES.ui.mix.ask()`).
- **Progress (ui13b):** level line; a row of exercise chips; for the chosen exercise its ladders, "Aim at it", "Hear the difference", and "Over time" folded
  (today's charts); then "More": milestones, yardsticks, composure, weekly nights, each folded.
- **After an answer (ui13b, P5a):** fully right: next after `RIGHT_MS = 900`, counted from the end of an automatic replay if there is one; a touch or a
  key holds; the held state says how to go on. Everything else as today.
- Nothing moves or flashes while a sound plays. Everything works by keyboard, with a screen reader, at 200 % text and at 320 px.

## 3. What must not change
- The weekly night out, the daily minute, Wild Night, yardsticks, Path steps and the Lab: same items, same order, same results for the same seed as
  in 1.2.1 (a fixture made from 1.2.1 proves it).
- With the empty mix and Normal pace: the exercises a plan can hold, their order rules (A B A B, the main one first) and the overnight check.
- What the level counted in 1.2.1 stays counted.
- The listening level, the event rules of 1.2 and every safety rule.
