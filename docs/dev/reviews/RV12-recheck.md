# RV12-recheck — are the M7 findings closed? (Earshot 1.2, freeze F12b = 6dc705b)

Reviewer: RV12-recheck, an agent that did not build Earshot and did not write the M7 reviews. Work on a detached
worktree of 6dc705b; nothing in the repository was changed except this file. Written 2026-12-18 00:19 UTC (`date -u`); runs
from 2026-12-17 22:47 UTC. Brief: docs/dev/briefs/v1.2/recheck12.md. Inputs: docs/dev/reviews/RV12-code.md, RV12-claims.md,
RV12-science.md, RV12-play.md, FRESH-12.md; the lead's rulings in docs/dev/DECISIONS.md dated 2026-12-17; the fix agents'
notes docs/dev/progress/fixE12.md, fixP12.md, fixL12.md, fixT12.md.

**Counts (49 high and medium findings): 48 closed, 1 partly (RV12-science M7, B-07), 0 open. New findings: 2 medium (N1, N2), 3 low (N3–N5), no high.**

## How it was checked

All seeds below are new (none used by the fix agents or the reviews) except fxp-p1 and fxp-p2, the lead's seeds for the
Far question. Probes are scratch
scripts outside the repository that load the worktree's own files (the unit runner's window, tests/sim/load.mjs and the
data as built); they can be handed over.
- **Unit suite**: `node tests/unit/run.mjs` on the worktree: 659 passed, 0 failed (22:47–23:06 UTC, under load).
- **Generator checks**: `node tests/sim/run.mjs --real --skip-sim --salt rvrc1` (fixture and stimuli as built, 10,000
  trials a generator).
- **Surprise sims** (tests/sim/surprise.mjs, real planner, flow, controller, generators and events on the data as
  built; trials tagged from the plan's times): Full `--learners 24 --days 28 --seed rc12-s1`, Soft `--soft --seed
  rc12-s1s`, Conversation `--conv --sets 80 --seed rc12-cv`; memory responders `node tests/sim/items.mjs --check`;
  R16 `node tests/unit/game-simlib.mjs --r16 --seed rc12-r16a` and `rc12-r16b`; B-07 `node tests/sim/run.mjs
  --skip-checks --learners 40 --days 42 --modes edge --salt rc12-b07 --calib-why`.
- **Probe A, levels and delivered placement**: event trials from pressure-like sets (every trial after the first two
  planned) of Crowd, Far, Repair and Conversation, Soft at rungs 1–2 and Full at rungs 1–5, speakers (mono) and
  headphones (HRTF), two seeds a case: 224 trials rendered through ES.audio.render in Node with stems (synthetic clips on
  the manifest's word times, as tests/unit/audio-events-m7.test.mjs does), each also rendered without its events.
- **Probe B, Stop and Off through the store** (the app's path: settings read from ES.core.store, no opts.surprise
  unless the session stopped them): Off, a kind switched off and Full → Soft in the middle of sets; a stop inside a set,
  the session's later sets and the next session; five Wild Nights (2026-W44 to W48) with the session's stop, Off, a kind
  switched off and Soft between stops, and Off in the middle of a stop.
- **Browser** (tools/with-browser.sh): `python3 tests/e2e/run_all.py --all`, in two parts (an environment restart about
  00:04 UTC ended the first after ex_conv): 25 shell suites 1,936/1,937 checks, 14 of 15 other owners' suites passing,
  audio_render.py --quick failing (N2); one scratch run (bartag.py, 390×844, real data) for N1. Screenshots I looked at: tests/out/evlayout-360x640-light-feedback 0 miss.png,
  evlayout-640x360-dark-feedback 0 miss.png, evlayout-640x360-light-answer 1.png, evlayout-390x844-dark-feedback 1
  right.png, evlayout-390x844-light-answer 0.png, evlayout-1366x768-dark-feedback 0 miss.png, and the N1 screenshots.
- **The Far question**: tests/sim/surprise.mjs --paired at 48 players × 28 days on fxp-p1 and fxp-p2, with a copy
  that prints per dial the paired difference of the estimates, of the simulated listener's true thresholds and of the
  end errors, trial tallies, and two switches (FIXED: true thresholds drawn per dial; FIXRUN: an event trial's plan never
  moves the held step); see the section below.

## Closure of the high and medium findings

Status against the lead's rulings (DECISIONS 2026-12-17 17:37, 17:48, 18:29, 18:39 UTC; the fix agents' logged choices
where a ruling left one open). "Probe A/B" and the sims are the runs above.

| # | Finding | Ruling | Status | Evidence (the check I ran) |
|---|---|---|---|---|
| 1 | RV12-code H1 — Wild Night ignores "Stop surprises", Off and switched-off kinds | 17:37 Stop and Off act at once | closed | js/engine/events.js:218–229 (the Wild branch reads the settings and the session's stop), :139–147 `live()` read at every trial. Probe B, five nights, 11 stops with surprises (22 event trials): 0 event trials after the session's stop, 0 after Off between stops, 0 after Off in the middle of a stop (4 before it), 0 of a kind switched off between stops. |
| 2 | RV12-code H2 — Off or a kind switched off does not reach the running set | 17:37 | closed | Probe B, store-backed: Off set during the sixth trial of 8 Crowd sets → 24 event trials before, 0 after, 0 planned (eased) after; Sirens off during the fourth trial of 8 Far sets → 0 sirens, 123 other events after. The stopped line stays until the set ends (js/ui/surprise.js:184–187). Browser shell_surprise_m7 64/64 (Off in Settings during a set reaches its next trial). |
| 3 | RV12-code M1 — Soft not kept in Wild Night, the Lab, the sample | 17:37 Soft everywhere | closed | Probe B: Full → Soft mid-set (120 event trials) and Soft between Wild Night stops (22): 0 kinds outside Soft's, 0 above +3 dB, 0 rung above 2, 0 covering events. Sample: Soft kinds only, none when every Soft kind is off (unit engine-events-m7). Lab: Through at +3 dB re the voice for every player and ending before the scored word (js/lab/probes-12.js:36–47); Soft players keep the Lab-only 0.3-s tokens (bark, bell, chirp: DECISIONS 18:13, a logged choice), Story at Soft plays Soft kinds only. |
| 4 | RV12-code M2 — a pressure run never counts in Path or Free | 17:37 | closed | js/game/pressure.js:96 plans the run in Edge; js/engine/events.js:233 takes a pressure plan without a schedule; unit (Path, Free, Edge: every eligible trial but at most one has a surprise). |
| 5 | RV12-code M3 — "I heard my name" scored as a false alarm when the name was said | 17:37 | closed | js/engine/events.js:612–622, :678–679; unit (14 players, call sign kevin: flags right for callout, target and talker cases; taps scored hit or false alarm accordingly); js/ui/eventview.js:147–149. |
| 6 | RV12-code M4 — Storm sets fire false plateau cards | 17:37 | closed | js/engine/plateau.js:59–60, :168–174 (`storm()`, `wild()`, `stormSession()`); js/engine/stage.js:288–291; unit engine-fixp12 reproduces the review's probe (no card, default record untouched). |
| 7 | RV12-claims C12-01 — Soft "never over the words that count" was false | 17:37, 17:48 | closed | Soft sim rc12-s1s: 7,063 events, 0 over a key word (plan times), 0 scored words tagged "during" in any exercise or rung. Probe A: 155 rung 1–2 trials (Soft and Full) checked on the render's delivered word times: 0 "during", 0 key word under an event. |
| 8 | RV12-claims C12-02 — "dB louder than the voice" was re the mix | 17:37 | closed | Probe A, 224 renders (mono 140, HRTF 84), 214 events: an event's loudest 0.4 s over the voice's active level (stems) Soft ≤ +2.5 dB, Full ≤ +6.0 dB; delivered within 0.05 dB of the asked level where no ceiling acted (107 lowered by a ceiling); peaks ≤ −5.00 dBFS and ≤ +15.00 dB over the mix; the voice never quieter with the event than without it (min 0.00 dB). |
| 9 | RV12-claims C12-03 — opt-in said the Lab's check-ins never play surprises | text | closed | js/ui/screens/surprise.js:28. |
| 10 | RV12-claims C12-04 — "now and then two at once" | text | closed | js/ui/surprise.js:84–85 (no such clause). |
| 11 | RV12-claims C12-05 — "noticing it scores" | 17:37 (optional, unscored) | closed | js/ui/screens/surprise.js:107; js/ui/eventview.js:139–150. |
| 12 | RV12-claims C12-06 — the unlock rule said three ways | text | closed | js/ui/screens/surprise.js:31–35, js/game/screen-pressure.js:34, js/ui/surprise.js:112 all state events.js:152–159's rule. |
| 13 | RV12-claims C12-07 — Path and Free get no surprises; texts said otherwise | 17:37 | closed (texts); see N1 | js/ui/screens/surprise.js:28, :232; README.md:22–23. The trial bar still says "Surprises" in Path and Free sets (N1). |
| 14 | RV12-claims C12-08 — Far's noise "mixed fresh for every trial" | text | closed | js/ex/far.js:40; README.md:49. |
| 15 | RV12-claims C12-09 — stated rates not delivered | 17:37 (≥ half the planned rate at every step) | closed | Full sim rc12-s1: delivered ÷ planned 0.84–1.00 for every exercise × rung (Conversation 0.84–0.96); Soft rc12-s1s 0.87–1.00; texts js/ui/surprise.js:88–92 ("about", "a gentler one where a trial is already at your limit"), js/game/screen-pressure.js:62 ("nearly every trial"). Conversation's rung 5 always plays a lower rung's sound (0 of 77 at its own rung). |
| 16 | RV12-claims C12-10 — dose blocks counted in days, texts said sessions | text | closed | js/lab/schedule.js:195–199, js/game/record.js:195, :227. |
| 17 | RV12-claims C12-11 — README called the offline file complete | text | closed | README.md:9–11. |
| 18 | RV12-claims C12-12 — README described 1.1 | text | closed | README.md:14–39 (What's new in 1.2, Storm as a sixth mode). |
| 19 | RV12-science H1 — the recovery meter gets almost no data | 17:48 (measure on real-engine rows; redesign if no verdict) | closed (redesigned) | The measurement (DECISIONS 20:29, 21:10) found no verdict for one player, so the meter now counts honestly and forms changes for pooled files (js/lab/recovery.js MIN_POOL; js/lab/screen-12.js:77–95). Words after surprises now exist: Full sim rc12-s1, after-words per event trial at rungs 1/2 Crowd 0.86/1.55, Far 1.10/1.78, Repair 0.37/0.92 (Soft rc12-s1s 1.08/1.70, 1.46/1.77, 0.39/0.95), against 0.03–0.04 a trial at the M7 freeze (RV12-science H1); Conversation stays near 0 (N2). Power figures not re-run here. |
| 20 | RV12-science M1 — rungs 1–2 cover the scored word | 17:48 | closed | as row 7; Full rc12-s1: 2,114 rung 1–2 events, 0 over a key word, 0 scored slots "during" at rungs 1–2. |
| 21 | RV12-science M2 — F2 counts the base variance twice | 17:48 | closed | e8d9537 (the engine reports seFit and seBase apart; the Lab adds the base variance once); unit lab-v12-sim passes (the SD is √(seFit² + seBase²), non-learners' change z-scores have SD near 1, no gain read from noise over six weekly looks). |
| 22 | RV12-science M3 — Conversation "first option word after the sound" 0.39–0.42 | 17:48 (≤ chance + 0.05 pooled) | closed | `--conv` rc12-cv, 4,000 forced trials: 0.259 pooled (0.252–0.265 by rung), after the sound's end 0.253, avoid-that-word 0.331 vs the word-catcher's 0.328; natural sets rc12-s1 0.255 (n 433), rc12-s1s 0.249 (n 402). Unit: the placement is identical whatever the answer. |
| 23 | RV12-science M4 — Wild Night eases plain trials only | 17:48 | closed | js/engine/controller.js:347–385 (xcost on unscheduled sets); unit engine-fixp12 (surprise, change and plain trials each planned within 0.8 ± 0.04 with their costs, logged without them; fixP12 measured 0.797, 0.802, 0.815). Not re-simulated. |
| 24 | RV12-science M5 — New places shows a bare gain | 17:48 | closed | js/lab/screen-12.js (a verdict under the claim rule or "no change seen", with the 90 % range); unit lab-v12-engine. |
| 25 | RV12-science M6 — composure marks 9 % false | 17:48 (≤ 5 %) | closed (on the fixture traces) | js/game/composure.js:40–45 (z 1.96, per-step baselines, two windows on two days); unit game-v12 replays the real-engine traces (2.0 / 2.3 % in 26 weeks). The traces predate 2635577 and the 26-week set predates B-07; not re-simulated with new seeds. |
| 26 | RV12-science M7 — B-07: Edge observed 0.78 against 0.72 | 17:48 (within ±0.02 per exercise) | partly | Shipped at half strength (DECISIONS 20:39). Salt rc12-b07: edge-planned trials off target −0.014…+0.019 (every exercise within ±0.02), all non-anchor trials 0.746 (review 0.778); fixP12's half-strength salts: g 1 of 7 above +0.02 (Far +0.021), h 5 of 7 (+0.021…+0.028). B-09 creep +0.43 / +0.33 step at half strength (±0.5 limit). R16 0.0 % on rc12-r16a and rc12-r16b. Met on some salts, not on all; full strength waits on B-09 (1.3). |
| 27 | RV12-play H1 — Stop does not stop a Wild Night's later stops | 17:37 | closed | as row 1. |
| 28 | RV12-play H2 — one Stop on rung 1 freezes the ladder | 18:39 | closed | js/engine/events.js:188–201 (`r.sh`); Probe B: three rung-1 players stopped mid-set start the next session on rung 1 with the stop marked handled; unit: the ladder climbs the next day. |
| 29 | RV12-play H3 — sirens and cheers off end every surprise | 18:39 | closed | js/engine/events.js:239–243; js/ui/surprise.js:203–213 (kindsNote); unit (start at rung 2; a Far pressure run plays ≥ 8; Soft with no Soft kind: none, and Settings says so). |
| 30 | RV12-play H4 — event feedback drawn under the keys | 18:39 | closed | shell_evlayout 166/166 (in --all); the six screenshots listed above: nothing under the keys, Next on screen, the picture and unmarked keys hidden at 360×640. |
| 31 | RV12-play M1 — a stop on the day the rung moved up waits a day | 18:39 | closed | js/engine/events.js:195–200; Probe B: three rung-3 players stopped mid-set start the next session on rung 2 (why "stop"); unit. |
| 32 | RV12-play M2 — the stop's toast covers Next | 18:39 | closed | js/ui/surprise.js:176–198 (an inline line, no toast). shell_surprise_m7: no toast over Next, the focus on the stopped line. |
| 33 | RV12-play M3 — Storm opens on day 1–2 | 18:39 | closed | js/engine/wild.js:77–90 (`weekOver`); unit engine-fixp12 (opens on the eighth day, three time zones). |
| 34 | RV12-play M4 — opt-in said no surprises in the Lab | 17:37 | closed | as row 9. |
| 35 | RV12-play M5 — Say that again and Lean in unexplained | 18:39 | closed | js/ui/answerbox.js:227, :248; js/ui/trialview.js:233–235; screenshot evlayout-390x844-light-answer 0 shows "without the surprise" and "the voice louder". |
| 36 | RV12-play M6 — no Stop surprises in Pause | 18:39 | closed | js/ui/screens/play.js:236–258; bartag.py (Edge set): Pause offers it. |
| 37 | FRESH-12 H1 — a Soft pressure run played no surprises | 18:29, 18:53 | closed | js/engine/events.js:654–659 (a tail sound when no rung holds the floor); js/game/pressure.js:98–145 (dry run before the run, a reason, practice only); unit "the floor keeps the rate". shell_surprise_m7: a run that could not score says why before it starts and is offered as practice. |
| 38 | FRESH-12 H2 — Through gives a guessing player the best result | 18:29 | closed | js/lab/probes-12.js:60–63, :280–286; js/lab/runner.js:339, :363–366 ("Not measured", set aside). Browser lab_e2e 238/238: a guessed run reads "Not measured", never a best-end value. |
| 39 | FRESH-12 M1 — two-minute start missed (2:09 / 2:14) | 18:29 (≤ 1:50, careful reader) | closed | shell_twomin12 25/25: FRESH-12's careful reader (230 words a minute, real app waits) answers the first scored Crowd trial at 95.3 s on a phone and 95.4 s on a desktop (limit 110 s); fixT12's real-time runs on the release file 1:46.9 and 1:45.9. |
| 40 | FRESH-12 M2 — the meter collects nothing | 17:48 | closed | as row 19. |
| 41 | FRESH-12 M3 — the timeline's ✕ marks the right answer | 18:29 | closed | js/ui/eventview.js:72 ("word ✓" / "word · missed"); the screenshots show "van · missed", "fan ✓". |
| 42 | FRESH-12 M4 — coping keys unexplained | 18:29 | closed | as row 35. |
| 43 | FRESH-12 M5 — Stop surprises hard to reach | 18:29 | closed | as row 36. |
| 44 | FRESH-12 M6 — Through's dead ends | 18:29 | closed | js/lab/runner.js:373, :408 (Back to the Lab). lab_e2e: after Stop, Back to the Lab and no Next; Pause on the intro and after Stop offers the way back. |
| 45 | FRESH-12 M7 — Soft's promise against the timeline | 17:37 | closed | as row 7. |
| 46 | FRESH-12 M8 — two numbers for one thing on the summary | 18:29 | closed | js/ui/screens/results.js:80–90 (`tally()`, composure's rule; "Trials with a surprise"). |
| 47 | FRESH-12 M9 — Wild Night and Storm out of a tester's reach | 18:29 | closed | js/game/wild.js `open()`, js/game/storm.js:33–38 (test builds), js/game/ui-home.js `indexNote()`. |
| 48 | FRESH-12 M10 — tutorial sounds start before the text can be read | 18:29 | closed | js/ui/tutorial.js:206–207 (1.5–4 s reading lead, one Listen again in practice). shell_twomin12: no tutorial sound starts within 1.4 s of its step. |
| 49 | FRESH-12 M11 — a 773-word opt-in | 18:29 | closed | js/ui/screens/surprise.js (four steps). shell_twomin12: the default path within 300 words with every label and 250 of prose, the briefing within 70. |

## Regressions looked for

| Area | Run (new seeds) | Result |
|---|---|---|
| Unit suite | `node tests/unit/run.mjs` on the worktree (22:47–23:06 UTC, under load) | 659 passed, 0 failed. |
| Default sims: generator checks | `node tests/sim/run.mjs --real --skip-sim --salt rvrc1` | Stimuli as built: solvers 0 failures in 10,000 trials for each of 8 generators; shortcut flags Crowd 0/30, Far 0/31, Strange 1/64, Repair 0/21, Echo 0/29, Seek 0/20, Voices 0/18, Conversation 5/25 (the R13 talker bins without a sampling allowance, RV12-science L4: talkLongest 0.431 against 0.422 pooled); six-option bins 0 flagged. Fixture: Repair 3/22, all below chance (RV12-science L3). As at the freeze. The learner sims of run.mjs's default (200 × 60 × 4 modes) were not run; Edge below. |
| Edge calibration (B-07) | `run.mjs --skip-checks --learners 40 --days 42 --modes edge --salt rc12-b07 --calib-why` | Edge-planned trials off the 0.72 target: Seek −0.014, Strange +0.011, Far +0.019, Crowd +0.015, Echo +0.001, Voices +0.003, Repair +0.006; all non-anchor trials 0.746; typed check pass (worst gap 0.014); plateau detection 50 %, false alarms 2.9 %. |
| R16 gates | `node tests/unit/game-simlib.mjs --r16 --seed rc12-r16a` and `rc12-r16b` (12 + 12 × 56 days) | 0.0 % of players hold an unsupported counted rung at days 7, 14, 28, 42 and 56 on both; improvers +9.5 rungs from day 14 to 56 on both; non-learners' change 28→56 is 67 % and 125 % of improvers' (reported, not gated, as RV12-science saw). |
| Memory responders (R14) | `node tests/sim/items.mjs --check` | Every row within target. |
| Shortcut and memory responders on event and change trials, Conversation included | surprise.mjs Full rc12-s1, Soft rc12-s1s (24 × 28 each), `--conv` rc12-cv | Every bin within target on both; pooled rows within target (Crowd, Far, Repair: memory, before-the-onset, event timing; Conversation after 0.255 / 0.249, after the end 0.262 / 0.249); `--conv` 0.259 pooled. Event trials below the 0.65 floor: 0 of 7,116 (Full, mean planned 0.716, cost 0.057) and 0 of 7,063 (Soft, 0.729, 0.031). |
| Event levels over the voice and the mix | Probe A (224 Node renders); `tests/e2e/audio_events_render.py --spatial hrtf` (Chromium, recorded clips, every kind) | Rows 8 above. Chromium: every event at its asked level re the voice (sirens +3, pass-by +9 with a 4-s talker pause, horn, alarm, cheer +3; laugh, shout, callout 0) or lowered by the −5 dBFS ceiling (dishes −2.24, door −3.62, bark −3.38 dB asked 0); event peaks ≤ −5.00 dBFS, trial peaks ≤ −1.89 dBFS. In Node the mix limiter acted in 2 of 224 Crowd renders (−2.68, −1.32 dB) identically without the event: the stand-in clips' crest factor, not the events. |
| Placement at rungs 1–2 and for Soft | sims rc12-s1, rc12-s1s; Probe A; Probe B (Soft in Wild Night and mid-set) | 0 of 2,114 (Full) and 0 of 7,063 (Soft) rung 1–2 events over a key word by plan times; 0 of 155 rung 1–2 trials with a scored word under the delivered event; Soft in Wild Night and after a mid-set switch: 0 violations in 142 event trials. |
| Stop and Off within a set and across Wild Night | Probe B; shell_surprise_m7 | Rows 1–2, 28, 31; shell_surprise_m7 64/64 (stop line, focus, no toast, Pause's Stop mid-trial, Off in Settings mid-set, the pressure run's dry run). |
| Never lower a dial (paired) | surprise.mjs --paired 48 × 28 fxp-p1 (reproduction) | −0.172 step (gate ≥ −0.25: pass), 53 % lower; see the Far section. |
| Browser suites | `run_all.py --all` | Shell suites (25): 1,936 of 1,937 checks; the miss (shell_m4: a setting still on after a reload) passed alone, 73/73, so a timing flake under load. Other owners' suites: ex_a_tutorial (and --miss), ex_a_layout, ex_b_tutorial, ex_b_layout, ex_b_map, ex_b_own, ex_b_sound, ex_b_trace, ex_b_crowd, ex_conv, lab_e2e (238/238), game_all (430/430) and pwa (67/67) pass; audio_render.py --quick fails (N2). The first --all ran 23:01 UTC until an environment restart about 00:04 UTC ended it after ex_conv; lab, game and pwa ran again with --only (00:06–00:19 UTC). |

## The lead's question: Far ends about a step under the surprises-off run

Runs: `tests/sim/surprise.mjs --paired --learners 48 --days 28` on fxp-p1 (the lead's case) and fxp-p2, through a scratch
copy of it that prints, per exercise and per dial, the median paired difference (on − off, in steps) of the estimates, of
the simulated listener's true thresholds and of the end errors, with trial tallies and a per-dial dump. Two switches:
FIXED draws each dial's true parameters from a stream of its own (player and dial) instead of the listener's response
stream; FIXRUN keeps an event trial's plan from moving the run's held step or the set's caps (N5).

| Run (48 × 28) | overall | Far | far.dist | far.noise | far.rt60 | far.swell | Crowd | Repair | Conversation | Echo, Seek, Strange, Voices (no events) |
|---|---|---|---|---|---|---|---|---|---|---|
| fxp-p1 as shipped (reproduction) | −0.172 | −1.182 | −0.886 | −0.224 | −2.912 | −1.478 | +0.060 | −0.134 | −0.067 | −0.419, −0.147, −0.426, −0.025 |
| its true-threshold difference | | −0.015 | −1.527 | +0.250 | −0.315 | +0.799 | 0.000 | +0.522 | −0.255 | −0.820, +0.892, −0.366, +0.197 |
| fxp-p1 FIXED, surprises and scene | −0.056 | −0.448 | +0.592 | +0.038 | +0.124 | −2.026 | −0.021 | −0.122 | −0.554 | −0.074, +0.174, +0.044, +0.048 |
| fxp-p1 FIXED, surprises only | −0.098 | −0.340 | −0.024 | −0.135 | +0.108 | −1.502 | −0.254 | −0.014 | −0.182 | +0.123, +0.072, −0.070, +0.071 |
| fxp-p1 FIXED + FIXRUN, surprises only | −0.124 | −0.580 | −0.152 | −1.166 | −0.080 | −1.350 | −0.380 | +0.102 | −0.658 | +0.129, +0.536, −0.124, 0.000 |
| fxp-p2 FIXED, surprises and scene | −0.076 | −0.530 | +0.338 | −1.289 | +0.320 | −1.032 | −0.177 | +0.088 | +0.246 | +0.188, −0.202, −0.160, +0.210 |
| fxp-p2 FIXED, surprises only | −0.024 | +0.310 | +0.310 | −0.080 | +0.584 | +0.558 | −0.212 | −0.136 | +0.300 | +0.157, −0.036, −0.236, +0.115 |

1. **Most of the step is the simulation, not the engine.** tests/sim/learners.mjs:42–49 (`trueDial`) draws a dial's true
   threshold, slope and gain the first time the dial is used, from `S.rng`, the stream `respond()` also draws answers
   from (:129–140). Event and change trials change how many numbers `respond()` draws, so after the first one the two
   runs give every dial met later a different truth: in the reproduction the median true difference is −1.53 steps on
   far.dist and −0.82 to +0.89 on exercises without events. With truths drawn per dial the gate reads −0.024 to −0.124
   on two seeds (−0.172 as shipped on fxp-p1), and Far −0.58 to +0.31 over five runs (mean −0.32), against −0.24 to
   +0.54 for the four exercises without surprises in the same runs. This is N4.
2. **What may remain is slower tracking, not a dial that event trials lower.** Event trials are no evidence (B10), so
   Far's evidence trials fall by 20–28 % (fxp-p1 FIXED: 11,540 against 14,427; surprises only: 10,463 against 14,427) and
   its dials get 3–47 fewer updates by the median (far.noise, the staircase dial, 36–47 fewer). The simulated listener's
   true threshold rises with all practice from day one, event trials included (tests/sim/learners.mjs:51–62), while an
   estimate moves only on evidence trials, so an estimate with fewer updates trails further. In every dump the dials that
   lost more than 10 updates read lower than the rest: Far −0.93, −1.64, −0.39 against −0.21, +1.52, +1.51 (three runs);
   and Strange, which has no surprises, shows the same wherever the planner gave a dial fewer trials (−1.19, −0.84, −0.66
   against +0.09, +0.05, −0.15). The evidence trials are not planned easier (Far's edge trials: mean planned accuracy
   0.726 on, 0.727 off). Why Far more than Crowd or Repair on some runs is not settled: the four exercises lose evidence
   alike (0.23–0.41 event trials per evidence trial), and on fxp-p2 with surprises alone Far reads +0.31.
3. **The held-step effect (N5) is real but not the cause**: event trials lowered the held step on 576–615 of 6,257–6,853
   plans, plain trials on 68–183 of 38,487–39,226; keeping it (FIXRUN) left Far within the noise (−0.58 against −0.34).
4. **How big and how real.** Once paired, the gate passes with room on both seeds, and Far's own difference (mean −0.32
   step, 0.5 dB on a dB dial, over five runs) is at the edge of what exercises without surprises show. For a player it
   would be a lag of Far's estimates while surprises are on, closing as evidence trials accumulate, and smaller if real
   listeners gain less from event trials than this listener does; its cost is an Edge plan slightly easier than the edge
   for an improving player. If it should go: count an event trial's scored words tagged 'clear' (neither during nor
   after the sound) as evidence, slot by slot, as the learner already masks the words near a change
   (js/engine/learner.js:485–488); Far's event trials at rungs 3–5 had 385–575 clear slots per rung in rc12-s1.

## New findings

### N1 (medium) — "Surprises" in the trial bar, and Stop surprises, in sets that cannot hold a surprise
- **Where:** js/ui/screens/play.js:35–36 and :41 (the bar's mark and its label come from `ES.ui.surprise.active(set.exId)`),
  :152 (the between-trials control: `stopControl(set.exId)`), :237 (Pause's Stop: the same `active()`);
  js/ui/surprise.js:138–143 (`active()` knows the mode, the family and the session's stop, not the set) and :184–188.
- **Failing case** (browser, scratch bartag.py at 390×844 with real data; surprises Full, both families open): a Crowd
  set in Path mode, for which the engine plans no surprise (`set.sc.set.ev` null, no schedule), shows "Surprises" in the
  bar (label "Trial 1 of 6, surprises on (Full)"), "Stop surprises" under the feedback and in Pause (screenshot looked
  at). The opt-in says surprises come in training sets but not in Path or Free mode, and never in the daily minute; the
  daily minute, the weekly Night Out and yardsticks run learn:false sets of the same exercises through the same check.
  A tap on Stop there appends to settings.surprise.stops, which steps the ladder down at the next surprise set
  (js/engine/events.js:191–199) though no surprise could come. The mark is new in the fix round (15aff56, FRESH-12 L8);
  the stop control's condition was already so at the freeze.
- **Fix:** decide from the set's own plan: show the mark, the control and Pause's Stop only where the set's engine
  context has a surprise plan (`set.sc && set.sc.set && set.sc.set.ev`, which exists with rate 0 in the one set in five
  without surprises, so the mark still never tells which); add a Path-mode set and a daily-minute set to
  shell_surprise_m7.

### N2 (medium, process) — `run_all.py --all` fails: audio_render.py still measures events against the mix
- **Where:** tests/e2e/audio_render.py:290–301: an event's loudest 0.4 s is measured re the mix without the event and
  compared with `report.events[].db`, which since 9357b55 is re the voice to follow (DECISIONS 2026-12-17 17:37 and 18:53
  UTC; the report's figure re the mix is `dbMix`).
- **Failing case:** --all on 6dc705b, "event siren wail +3 (hrtf): loudest 0.4 s re the mix = reported db …: loudest
  2.05 vs 3.00"; pass-by 2.05 vs 3.00, horn −0.95 vs 0.00, dishes −5.62 vs −4.68, cheer −0.95 vs 0.00: a constant
  −0.95 dB, the mix's level over the voice in that scene. The renderer does what the ruling asks (Probe A; the Chromium
  renders above); the check is stale, and none of the fix agents' notes shows a run of this suite after 9357b55.
  Its timing checks also failed at a load of 1.8–2.1 on this two-core machine (in --all: an HRTF trial with a horn
  +65 ms against 40; run alone: live voices 33.5 ms against 30 and an HRTF trial with a siren +52 ms against 40, the
  others passing): not settled here; run them on an idle machine.
- **Fix:** compare with `e['dbMix']` (or measure the event against the target stem and keep `db`); run --all again
  before the release checklist.

### N3 (low) — Conversation's surprises seldom come near a scored word since the M3 placement
- **Where:** js/engine/events.js:501–508 (`convPick`: with three of four options said, tau = 0.76 of the sounds go to
  the tail), :515–547 (a gap only when the kind fits before every said option), :553–570 (rungs 3–5 likewise).
- **Failing case:** Full rc12-s1: rung 1 178 of 180 and rung 2 103 of 117 Conversation event trials have their sound in
  the tail after every key word; words after a sound 0.00 and 0.085 per event trial (Crowd 0.86 and 1.55); at rungs 3–4,
  30 of 170 and 20 of 108 scored slots are during or after the sound. Soft rc12-s1s: 391 of 429 in the tail, no slot
  during, 24 of 858 after. `--conv`: options said {2: 182, 3: 3,145, 4: 667} of 4,000. So Conversation's surprise trials
  rarely ask for a word heard through or just after a surprise, a Soft player's Conversation pressure run is practice
  only (the dry run's 'tail'), and Conversation adds almost nothing to composure windows or the meter. Known and logged
  (DECISIONS 2026-12-17 18:53 UTC: "most rung 1–2 sounds in Conversation therefore come after the last option word").
- **Fix (one of):** more exchanges in which all four options are said (tau(4) = 0); CONV_T nearer the 0.30 limit with the
  pooled check as the guard (tau(3) = 0.40 at 0.30); or place the sound before a non-option content word drawn
  independently of where options are said; or say in Help that Conversation's surprises mostly come after the exchange.

### N4 (low, test harness) — the paired "never lower a dial" check is not paired in the listener's true thresholds
- **Where:** tests/sim/learners.mjs:42–49 (`trueDial` draws a dial's true threshold, slope and gain from `S.rng` the
  first time the dial is used) with :129–140 (`respond()` draws from the same stream, one draw more on a slot with an
  offset, more on wrong answers).
- **Failing case:** fxp-p1, 48 × 28, as shipped: median paired difference of the true thresholds −1.53 steps on
  far.dist and −0.82 to +0.89 on the exercises without events; a 2 × 3 run: Voices −2.95. Drawing the truths per dial
  (scratch switch FIXED) moves the gate's figure from −0.172 to −0.056 and Far from −1.182 to −0.448 on the same seed.
- **Fix:** draw each dial's truth from `ES.core.rng(seed + player + dial key)`; report the per-exercise noise beside the
  medians (exercises without events read ±0.1–0.5 at 48 players).

### N5 (low) — an event trial's plan can lower the run's held step and set a capped set's caps
- **Where:** js/engine/controller.js:487 (the floor of an event trial is raised by its cost), :511 (the floor loop writes
  `run.level` for the rest of the run), :481 (anchors), :503 (`set.caps` from the first edge trial, which may be an event
  trial planned easier).
- **Failing case:** surprises-only run (FIXED, fxp-p1): event trials lowered the held step on 582 of 6,853 plans in held
  runs (8.5 %), plain trials on 68 of 39,226 (0.17 %); 163 sets took their caps from an event trial. The evidence trials'
  mean planned accuracy stays the same (0.726 against 0.727 in Far) and keeping the held step (scratch switch FIXRUN)
  did not change the Far result (−0.580 against −0.340, within the per-exercise noise), so the effect on estimates is
  not measurable here; but one surprise sets the held condition for the rest of its run: B10 keeps event trials out of
  every record, not out of the run's state.
- **Fix:** plan an event trial's easing on a copy of the run's level and caps, so the next trial starts from the run's
  own step.

## Not done
- run.mjs's default learner sims (200 × 60 × 4 modes): only Edge at 40 × 42 (time).
- No new-seed simulation of the recovery meter's power (RV12-science H1, M2) or of composure's false first marks (M6);
  I read the code and ran the unit tests that replay the fix agents' traces. Wild Night's plans with costs (science M4):
  unit test only.
- Story through surprises at Soft: the estimated word times (DECISIONS 21:28: the worst word of a passage off by
  1.24–1.31 s in 95 % of passages) against its 1.5-s keep-out were not checked against recorded timings, so "never over
  the words that count" there rests on that estimate.
- No real phone and no listening; Node renders use stand-in clips (the Chromium renders used the recorded clips, once
  per kind).
- Release steps, not findings: sw.js is stale for the files on disk (`node tools/build-sw.mjs --check`), and earshot.html
  at the root is still the 1.1.0 file; both are rebuilt at release.
