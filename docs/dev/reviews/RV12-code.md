# RV12-code: logic, robustness and safety review of Earshot 1.2 (frozen commit 1f874b8)

Reviewed 2026-12-17 16:55–17:31 UTC (`date -u`) by an agent that did not build the code, on a detached worktree of
1f874b8. Scope as in docs/dev/briefs/v1.2/m7-reviews.md, lean launch: RV12-code + RV12-safety + the B-06 cut and the
parity rule (DECISIONS 2026-12-11 01:06 UTC), checked against docs/dev/PLAN-v1.2.md and docs/dev/CONTRACTS-v1.2.md.

**Counts: 2 high, 4 medium, 6 low.**

How it was checked:
- Read: js/engine/{events,scene,wild,composure,heldout,recovery,flow,learner,migrate,packs,plateau,stage}.js (1.2 parts),
  js/audio/{events,render-events,render}.js, js/core/{store,store-merge,store-schema,loader}.js (v3 parts),
  js/ui/{surprise,session,trialview,answerbox,eventview,breathe,trialaudio}.js, js/ui/screens/{surprise,play}.js,
  js/game/{wild,pressure,storm}.js, js/lab/{probes-12,runner}.js, sw.js, tools/build-single.mjs,
  tools/audio/single_subset.mjs, tests/unit/parity.test.mjs.
- Unit suite on 1f874b8: 632 passed, 0 failed (parity.test.mjs 10/10 with its negative controls; core.budget three
  years; core.v3). `pwa --release` 10/10; `tools/build-sw.mjs --check`: sw.js current (203 files, 19 lazy, among them
  pack-events.js and the four web-only packs); build-index, build-licences and single_subset checks consistent.
- Browser (tools/with-browser.sh): shell_surprise 267/267 and shell_store12 15/15 (one expected warning);
  audio_events_render.py --spatial hrtf (real clips, every kind); a B-06 run of both built files (below).
- Node probes (scratch scripts outside the repository) through the real flow, generators, controller and renderer on
  the data as built: the paths below, event levels on 298 renders, held-out conditions over 4,200 training trials,
  parity on the built files, a 250-trial memory run.
- Not done: a 30-minute memory run in a browser (Node only, see the last section); renders with recorded speech in
  Node (stub clips on the manifest's word times, as tests/unit/engine-events.test.mjs does; real clips only in the
  HRTF browser run).

## High

### H1: Wild Night ignores "Stop surprises" (and Off or a switched-off kind set during the night)
- **Where:** js/engine/events.js:172–178 (the Wild Night branch of `begin` builds `set.ev` from `opts.wild.events`
  and never reads `settings(opts)`, so `opts.surprise` is ignored); js/ui/session.js:109–111 (after the stop control,
  `S.evOff` sets `fo.surprise = {mode: 'off'}`, but `fo.wild` still carries the night's surprise plan); the plan is
  built once when the night starts (js/engine/wild.js:45–50, js/game/wild.js `plan`); js/ui/surprise.js:135–139,175
  (`active()` is false once the session is stopped or the mode is Off, so no stop control is shown any more).
- **Failing case:** a Full player with Crowd and Far open plays Wild Night; in the first stop with surprises they tap
  "Stop surprises" (toast: "Surprises stopped for this session"). That stop's remaining events are dropped, but the
  next stop with surprises starts with them: probe with the options the session builds
  (`Object.assign({learner}, stop.flow, {surprise: {mode: 'off'}})`, week 2026-W40): the Crowd stop got `set.ev`
  and 5 of 12 trials with events. Between those trials there is no stop control. The same happens when the player
  leaves the night, sets Surprises to Off (or switches a kind off) and resumes it.
- **Fix:** in the Wild Night branch read `settings(opts)` like the normal path: return null when the mode is off or the
  family is not open, cap the rung for Soft, and drop kinds switched off; and/or have session.js remove `fo.wild.events`
  when `S.evOff`. Add a unit test: a Wild Night stop started with `surprise: {mode: 'off'}` has no event trials.

### H2: Off in Settings, or a kind switched off, does not reach the set that is running, and the stop control disappears
- **Where:** js/engine/events.js:180–202 (`begin` fixes the set's event trials and kinds at the set's start) and
  js/engine/events.js:386 (`plan` places each event from that plan without reading the settings again);
  js/ui/screens/play.js:265–273 (leaving mid-set keeps the set waiting); the settings view writes at once during a
  session (js/ui/screens/surprise.js:170–173, 193); js/ui/surprise.js:135–139,175 (stop control hidden once the mode
  is Off). The briefing promises the opposite: js/ui/surprise.js:101 ("Off in Settings ends them for good").
- **Failing case:** probe, store-backed settings: a Crowd set with 2 events in its first 5 trials; the player sets Off
  (what Settings writes) and goes on: 9 more event trials in the same set (Far: the same). A Far set where Sirens are
  switched off after trial 3 still played 3 sirens. With Off there is no stop control on those trials. A second tab
  that switches Off has the same effect on a set running in the first tab. (Scene-change opt-outs behave the same.)
- **Fix:** let `plan` re-read `settings()` (cheap) and skip the event when the mode is off, the family closed or the kind
  switched off; or call `events.stop(sc)` from the shell when the profile's surprise settings change while a set is
  open. Keep the stop control visible while the open set still has planned events.

## Medium

### M1: Soft's promise is not kept outside normal sets (Wild Night, the Lab, the sample)
Soft is offered as "Gentler surprises, from the side, never over the words that count, at most 3 dB louder than the
voice" (js/ui/surprise.js:82; engine: rungs 1–2, kinds siren, cheer, laugh, horn, impact; CAP.soft 3 dB).
- **Where and failing cases:**
  - Wild Night: js/engine/wild.js:46–50 passes every kind the player has met and only caps the rung;
    js/engine/events.js:172–176 keeps those kinds; js/engine/events.js:275 draws a jump at 6–12 dB with no mode cap.
    Probe: a Soft player who met jumps and alarms at Full got, at "rung 2", alarm@2, jump@8, alarm@1, alarm@1.5,
    jump@11, alarm@2 dB in one Crowd stop.
  - Lab: js/lab/probes-12.js:39 (Through at +4 dB for every mode, above Soft's 3 dB); js/lab/probes-12.js:59–61,
    394–397 (Story through surprises plays alarms and +6 dB jumps, at fixed times over the passage's words, also for
    Soft players).
  - The opt-in sample: js/engine/events.js:625,638 (LOUD order ignores the mode's ladder, a jump is always +12 dB):
    Soft's "loudest" is an alarm when horns and sirens are switched off, and a +12 dB jump when alarms are off too.
- **Fix:** one Soft filter used everywhere (kinds of `LADDER[SOFT_MAX]`, CAP.soft on every level, jumps capped or left
  out): in the Wild Night branch, in Through/Story-through-surprises (`opts.mode` is already passed) and in `sample`.

### M2: A pressure run never counts for players in Path or Free mode
- **Where:** js/game/pressure.js:86–91 and js/game/ui.js:271–281 start the run with no mode, so js/ui/session.js:68
  uses the player's own mode; js/engine/stage.js:191 sets no `set.sched` in Path and Free; js/engine/events.js:180
  then plans no events.
- **Failing case:** probe, `composure.pressure.options` through `flow.start`: Edge 10 of 12 trials with events (verdict
  14/14), Focus 10/12, Variety 9/12, but Path 0/12 and Free 0/12 (no verdict: "This run had no words after surprises to
  score, so it did not count. Today's counted attempt is still open."). The screen keeps offering the counted run.
- **Fix:** give the pressure plan `mode: 'edge'` (session.start(opts.mode) already supports it), or let `begin` accept
  `opts.pressure` without `set.sched`; add a test for a Path-mode player.

### M3: "I heard my name" is scored and answered as a false alarm when the name really was said in the trial
- **Where:** js/engine/events.js:432 (offered on every event trial of a Full set), js/engine/events.js:395 (an own
  call only when the target's call sign differs), js/engine/events.js:557 (a tap on any other trial is −1);
  js/ui/eventview.js:120 ("Your name was not called this time."). Crowd's generator never keeps the player's call sign
  out of the trial's own target and talkers (js/engine/items/crowd.js, call-sign phrases from data vocab.names).
- **Failing case:** probe, 16 players (one per call sign), Crowd at rung 4, Full: 314 event trials offered the button;
  25 were own-call trials; in 37 of the other 289 the player's call sign was spoken by the trial itself (26 times by the
  target, whose name is on screen, 11 by another talker). A tap there is logged as a false alarm and the feedback says
  the name was not called, which teaches the opposite of C2 and adds false alarms to the notice data.
- **Fix:** while notice is on, keep the player's call sign out of Crowd's target and talker call signs; or log such
  taps as neither hit nor false alarm and word the line for that case.

### M4: Storm sessions produce false plateau cards whose breakers change the default record
- **Where:** js/engine/plateau.js:57–62 counts every learning set's trials except memory and event trials; Storm sets
  are learn:true and carry no flag in the log (js/engine/flow.js:203 marks only the trials; `flow.end` adds nothing);
  js/ui/session.js:320–327 checks the plateau after every learning set and applies the breaker.
- **Failing case:** probe, an improving player (misses one answer in 3, 4, 5 … per session), 10 Edge sessions of Crowd,
  then 12 more: in Edge no plateau card; in Storm the index stays at 5.98 (Storm never moves a threshold) and cards fire
  at sessions 17 ("material": a live kind unlocked in the default record) and 20 ("anchors"), with the text "Crowd has
  set no new best in 3 sessions …". Storm days also add to the stage record's day and trial counts.
- **Fix:** mark Storm set records (`out.storm = true` in `flow.end`; store-merge already keeps `storm`) and leave them
  out of `sessionsWith` and of the plateau check; skip stage counts for Storm sets.

## Low

- **L1 Opt-in text says the Lab never plays surprises.** js/ui/screens/surprise.js:33 ("Never in tutorials, the Lab's
  check-ins or the daily minute"), but Through and Story through surprises are Lab check-ins with sudden sounds
  (js/lab/probes-12.js:145, 421: `events: true`). Fix: "… or the daily minute; two Lab check-ins that say so play them".
- **L2 The briefing is longer than "about 20 seconds".** js/ui/surprise.js:96–102: about 100 words, about 25 s at an
  average reading speed of 240 words a minute. Fix: trim to about 80 words.
- **L3 Two tabs can each count a pressure run on one day.** js/game/pressure.js:86–89 decides `counted` when the plan
  is made and `onSet` (js/game/pressure.js:95–110) never checks again; `sessionRunning` only sees this tab. Fix: inside
  `onSet`'s update, make the run practice when a counted run of that day is already stored.
- **L4 Event-trial tags mix event and scene-change spans.** js/engine/events.js:463–476 (as contract §2.2 defines
  tags), so composure windows, the pressure verdict and the recovery cost count words near a swell or a join as words
  "through surprises": probe, a Crowd player with swell and join on: 30 of 54 event trials also had a change, and 12 of
  them got different tags. Fix: tag events and changes apart (e.g. `etags` for events only) for those consumers.
- **L5 The opt-in sample plays the player's held-out kind.** js/engine/events.js:626–638 picks the loudest switched-on
  kind with no `kindHeld` check: the default sample is a horn, and 36 of 200 player seeds hold horns out for Through.
  Fix: skip held-out kinds in `sample` (pass the player's seed).
- **L6 Speech 0.12 dB quieter in renders where the talkers pause.** js/audio/render.js:233 with
  js/audio/render-events.js:352–358: the mix gain comes from the level outside the pauses, which differs slightly from
  the event-free render: a Conversation trial with a +6 dB siren delivered the target 0.12 dB lower (mono and ild).
  Fix: take G from the same mix without the pauses' extra length, or measure the base level on the speech stems.

## Checked, no finding
- Opt-in boundary: defaults off in the v3 schema; a 1.1.0 save and an old backup migrate to Off; import merges with
  "newest `at` wins, milder on a tie, opt-outs stick"; daily minute and weekly (learn:false, own items), tutorials and
  yardsticks (no flow), Path and Free (no events), Lab check-ins (need Surprises on, a Stop between trials), the sample
  (only on a tap) never play events without opt-in. The stop control works in normal, Focus, Variety, Storm and
  pressure sets (engine `stop` drops the set's later events; `S.evOff` survives a reload); a stopped pressure run never
  counts. Coping actions: one of each per set in the engine (`ev.act`), one per trial in the answer box, and the next
  trial is made only after the answer, so a used action is never offered again in the set.
- Event trials never move thresholds, format offsets, response-time records, Path or the level (learner.update skip,
  game window, plateau `ev.n`); the 'events' and 'babble' packs load only where `events.level > 0`.
- Levels: 298 renders (Soft rungs 1–2, Full rungs 1–5, every kind, Crowd, Conversation, Repair, Far, mono and ild, plus
  every kind forced to +15 dB): event stem peaks at most −5.00 dBFS and +15.00 dB over the mix; the mix limiter never
  acted (limitDb 0 in all); the layer guard brought sums to the −1 dBFS ceiling but never clipped (158 renders summed
  before the hard clamp: none above it); real clips with HRTF in Chromium: every event kind at most −5 dBFS. Excluded
  sounds: no recipe exists for them (wail: 2–6 s periods, 500–2000 Hz).
- Held-out conditions: 10 player seeds × Variety, Edge, Storm × 7 exercises (4,200 trials): no held-out bed, room,
  crowd or event kind in training; Wild Night filters held-out kinds; Story-through-surprises skips them.
- Wild Night: two profiles in one week get the same stops, trial seeds, change and event slots and place switches
  (22/22); places matched in 20/22 trials and target sentences in 8/22, by design (own difficulty, own held-out beds).
- B-06 and parity: both builds made with tools/build-single.mjs (release 31.28 MB, left out conversation2, music,
  rooms2, scenes; test --external 31.53 MB). The DOM-free scripts of the two built files, compared: held-out picks,
  Lab places and kinds for 200 seeds, 4 weekly plans, 10 daily minutes, 4 Wild Night codes, 54 Lab runs (Through, New
  places, Story, Story through surprises, Two voices, Matrix; 3 seeds × 3 forms) and 120 season pools: all identical;
  no held-out group names a clip the release file lacks. In Chromium the release file at file:// booted without errors,
  About says what is left out, the loader refuses 'music', Conversation drew only from its 69 exchanges with no missing
  clip; the multi-file test page over http fetched all four web-only packs by their Pages paths (Conversation: 133).
- First session: the files index.html loads come to 3.63 MB gzip plus 0.09 MB of fonts (the lead's check: 3.84 of 3.9).
- Memory (Node, no Web Audio or DOM): 250 trials, 77 with events, every trial and every coping sound rendered: heap after
  GC 17.0 → 18.8 MB, the learner record 3.8 → 12.1 K characters; the renderer's caches are bounded (event sources 12,
  fx 8, room models 6, decoded clips by an LRU). Browser memory over 30 minutes remains unmeasured.
