# engine12 progress (Earshot 1.2, M1 engine; brief docs/dev/briefs/v1.2/engine12.md)

## 2026-12-10 22:32 UTC — tasks 1–2: events, engine side; the end-to-end test
What: js/engine/events.js (new): the surprise layer's engine side (B3–B5, B8, B10, C1–C3 fields). Settings from
profile.settings.surprise (or flow.start opts.surprise); events only in scheduled training sets of Crowd, Conversation,
Repair and Far, for a player in Soft or Full with the venue family unlocked. Set plan at flow.start (rate 25/40/60 %
drawn, one set in five without, never the first two trials); per trial at flow.next after the generator and the answer
format (never on a "not there" trial): kind from the rung's kinds and the player's switches, never a held-out kind,
never one of the last two; onset on a scored word (100–300 ms before; over it on one event in three from rung 3), never
in the first 0.5 s of target speech, ≥ 1.5 s of speech after it where the item allows (Crowd's call-sign phrases do
not: logged as ev.short); 45°–180° from the target; parameters named as js/audio/events.js reads them; an optional
anchor {part, word, rel} for the renderer. Conversation anchors on the question's option words said in the exchange
(a timing shortcut otherwise). Ladder (rungs 1–5) per exercise in learner.state.ev: up after 12 event trials ≥ 62 %
right (once a training day), down on a stop, tension taps ≥ 2.5, 8 trials < 45 % or a surprise set left early; Soft
caps at 2. The controller plans an event trial easier by the event's cost (prior per rung, shrunk toward the player's
own cost measured against their trials without events; target and floor raised alike).
Tags: annotate() tags each scored slot during / after / clear from report.parts[i].words and report.events (the plan's
times until the renderer reports events); 'after' = starts after the end, before max(end + 2 s, onset + 3 s).
B10: event trials skip learner updates (exposure only), RT, format offsets, error profiles, switch costs, run
step-downs, level passes, focus counts and plateau windows; E.evidence(spec). Rows: ROW_V3 adds lead, ch, ev, tags, act,
notice, tense. Learner VERSION 3 with ev, scn, evb maps; E.migrate.v3 for the store.
Files: js/engine/events.js; controller.js (event cost), flow.js (begin, plan, answer, end), learner.js (B10, v3, CLEAN),
stage.js (no switch-cost or level evidence from event trials), plateau.js (event trials out of windows), migrate.js
(ROW_V3, v3, col/set), items/common.js (annotate → tags); tests/sim/load.mjs; tests/unit/engine-events.test.mjs (new);
row-length asserts in engine-conv, engine-core-v11, engine-follow.
Tests: node tests/unit/run.mjs engine → 168/168 (engine-events 5/5: the Crowd event trial renders through
ES.audio.render in Node, is tagged, answered, scored with tags, moves no threshold; rates and timing rules over 160 sets
in four exercises; ladder moves; notice and tension sampling). Quick sim (300 seeds, 12 learners × 14 days, edge):
identical to the baseline with surprises off (as they are by default).
Open: the renderer does not report events yet (audio12 in progress); the test checks report.events when it appears.

## 2026-12-10 22:53 UTC — task 3: scene changes (A1–A5)
What: js/engine/scene.js (new). A1: a masker lead drawn per trial from {0.3, 0.6, 1, 2, 3} s (weights 0.3/0.3/0.2/0.1/0.1,
mean 0.97 s), realised in the spec for Crowd, Conversation, Echo, Far, Strange and Repair (all parts move so the first word
of the voice to follow starts at the lead; Crowd's other talkers get lead-in lines of their own voices without any word
the trial asks about, when one fits), logged in audio.lead / meta.lead; the learner takes it as an item feature
(−g·(h(L) − h(0.6)) dB, g learned per context from a 1.5 dB prior with a strong prior weight: one player's trials are too
noisy to move it fast). A2: swell (4–10 dB, 0.5–2 s, sudden or ramped), join (Crowd: a new talker 0.5–1.5 s into the
target's speech saying a line of its own), walk (Crowd with headphones, 15–30°/s) enter like live kinds (stage.js
kindStage: once the level held two training days after the first week, one kind a training day, blocked → runs →
random), opt-outs from settings.changes, named on screen in blocked and runs stages (setting.change). A3: the switches
dial (p 0, 1/8, 1/4, 1/2, 1; starts at 1/8; moves at the first set of a day on the measured switch cost) for sets of ≥ 20
trials; a held place keeps its background (items/data.js keepPlace: same recording continuing, same babble, noise kind
and tilt) and Far's room; Crowd plays at most two other voices while 0 < p < 1 outside venue sets (see the request to
the lead). A4: Crowd's retro-cue (question.retro, with a learned offset like an answer format's) and "talks first"
(the voice to follow says a line before its call sign). A5: scored words starting < 1 s after a change (or under a
swell) are left out of threshold updates until 30 of them estimate the change cost (against the same player's other
words), then counted with it. The controller plans change, retro and fresh-place trials easier by their cost.
Files: js/engine/scene.js; flow.js (begin, trial, keepPlace, apply in the pack phase, after; snapshot keeps the place),
controller.js (scene cost; Crowd talker cap via dials.js LIMITS 'crowd.talkers' and E.limits.cap), learner.js (lead
feature, retro offset, near-change slots), stage.js (kindStage), items/data.js (keepPlace), items/crowd.js (retro),
items/far.js (room with the place), dials.js; tests/unit/engine-scene.test.mjs (new); engine-follow's B2 test runs
without the scene plan (scene: false) because the talker cap changes its scenario.
Tests: engine unit 170/170. Quick sim (300 seeds, 12 × 14 days, edge) runs clean; shortcut flags as in the baseline
(Crowd 2, Strange 1 at 300 seeds). Controller timing in sims is noisy now (machine load 6 on 2 cores from other
builders' renders): the median call is unchanged (0.03 ms).
Open: the 3-talker cap reading (asked the lead); Conversation's join and walk wait for masker parts there.

## 2026-12-10 23:35 UTC — tasks 4–6: composure, held-out sets and estimators, Wild Night and Storm (6f9e8ab, caea550, 6bdcfb6)
What: C1 coping (spec.coping.again: the mix without events, others −3 dB; lean: part.lean {from, db 3}; once each a
set), C2 notice-then-return (own call sign at about 1 in 12 Full event trials; question.notice on every Full event
trial), C3 tension tap (question.tense on the first event of a sitting, at most 3 a set; ≥ 2.5 mean over 3 steps the rung
down), C5 pressure runs (composure.pressure: targets ±5 points around the player's own share during/after events, 12
trials, an event on every trial after the first two), C6 dose blocks (6–8 training days of events, then the Lab's
held-out check is due), events.stop and events.sample (Full cap +10 dB, Soft +3 dB re speech: P.CAP). D3: heldout.js
(each player's seed holds out beds, rooms, masker kinds and one trainable event kind; data/heldout.js when stimuli12
publishes it, else the same rules on the manifest; training never draws them). F2: recovery.estimate (after-event cost
in dB on each exercise's level dial, baseline-corrected, prior 4.5 dB talkers / 2 dB noise, SD 3 dB; 90 % interval about
1.2 dB wide on 1,000 after-words); F3: adapt.rate (learning speed in logits a trial over the first 16 trials of a
condition). E1: wild.plan (three stops by the week, the same seeds and slots for everyone, each player's own kinds and
rung, mode 'wild' at about 80 %, learn:false). E2: Storm (every change kind, switches at 1/2 or 1, only past the first
variety stage; never evidence).
Tests: engine-events 6/6, engine-scene 6/6, engine-estimators 4/4 (the estimator recovers a simulated 4 dB cost);
learner state byte-identical after a Wild Night; engine unit 177/177 at 6df5d77.

## 2026-12-10 23:35 UTC — acceptance sims so far; B-03 item side (6df5d77)
tests/sim/surprise.mjs (new; 24 players × 28 days, Full, every kind, real data; R14 targets: chance + 0.05, six options
1/4 + 0.05): 35,202 trials, 4,070 with an event, 16,699 with a change, 8,415 with a template (retro 1,843, pre 6,572);
planned accuracy with the event 0.707 on average (event cost 0.069), 0 trials below the 0.65 floor. Responders, pooled by
trial kind (memory responder minus chance): Crowd plain trials +0.053, retro +0.052, talks-first +0.025, join +0.034,
swell +0.045, walk +0.002, event trials +0.046; Far plain +0.066, swell +0.042, events +0.038; Conversation, Echo, Repair
+0.000. These match 1.1's own Crowd/Far rows (tests/sim/items.mjs: memory 0.246-0.261 against chance 0.18-0.25, inside
the six-option target 0.30, the B-12 floor), so the new kinds add no memory route. One of 140 bins flagged (Crowd, rung 4,
swell, retro, during: 0.490 vs 0.225, 43 slots from about five players; rungs 1-3 of the same kind read 0.12-0.29):
clustered noise. Before-the-event responder (answers from what was audible before the onset) and event-timing responder
(keys on the event's place in the phrase): no bin above target. After-the-onset responder (Conversation): within target.
Learner maps after 28 days (max over players): ev 1,640, scn 2,186, evb 212 characters (shell12's budget: 40 K together).
B-03 (audio12's span): Repair's lost stretch lasts the frame's longest in that voice; gap-length responder 0.40-0.42 →
0.24-0.27 (chance 0.25); tests/sim/items.mjs (12 × 28, edge, tap): every row within target.

## 2026-12-11 00:34 UTC — task 7: backlog (403dad8, 7eaa19e) and the remaining acceptance numbers
- B-01 engine side (7eaa19e): Echo's typed step asks one question typed and the others tapped (question.mixed, slot.mode),
  planned as a mix (controller pMix), scored per slot, learned per slot (floors and offsets), the typed offset from the
  typed slot alone. Off until the answer box sets ES.engine.answers.uiMixed (request to shell12). tests/sim/run.mjs
  --mixed (40 learners × 42 days, Edge): Echo typed share 0 → 14.3 %, planned 0.720 vs observed 0.719, 0.1 % below floor.
- B-03 item side (6df5d77): see above. B-10 (L1): function words that are values, word options beside a number, values
  one edit from a frame word alone beside a keyword are second guesses; R15 cases 317/317; two-candidate hedging now
  right 0 % in every exercise (was up to 14 % in Voices). L2's semantic and homophone residuals not changed (several of
  those keywords left the data with R14). B-12 documented at the six-option extras (items/common.js). B-13 done in
  stage.js (js/ex/strange.js's "Other-language model" is not an engine file). B-15: sitting days, forward only, in
  stage.js, path.js, plateau.js and the 1.2 modules (tests/unit/engine-backlog12.test.mjs).
- B-09 (non-learner drift, tests/sim/drift.mjs, 24 stalled × 56 days, two new seeds): pooled signed median shift
  +0.254 / +0.442 steps (header target ±0.5: met); crowd.tmr +1.25 / +1.05 steps (n 10 each), end error +2.4 / +1.8.
  Crowd-only diagnostic: tmr's posterior SD stays about 3 dB after 500+ updates (random-walk widening 0.12 dB an update
  against little information per trial), so estimates wander ±3 dB per player. Tried and dropped (no gain): no
  widening on trials at the dial's hardest deliverable value (tmr median error 0.61 → 0.61 steps); lower tmr drift
  0.035 (stalled 0.61 → 1.28 steps; improvers lag −1.05 steps); without held-step learning tmr learns 4× less and errs
  more (1.31). Not fixed; next idea: a joint (two-dial) update on held-step trials, or tmr's prior/drift per context.
- B-07: Edge planned vs observed on the same runs: +0.022 overall for stalled players (Crowd +0.028, Far +0.017, Echo
  +0.034); 40 mixed learners × 42 days: Far +0.046, Repair +0.043, Crowd +0.038. Cause as in DECISIONS 2026-12-04 09:27;
  no plan change shipped this round (fix round 4's two candidates traded it against B-09).
- B-02: game-side (window.js, game12); the engine's part is B-09 above.
- "Never lower a dial": tests/sim/surprise.mjs --paired (16 players × 28 days, the listener pays −0.8/−0.4/−0.5 logit on
  covered words, the engine is not told): median (on − off) −0.140 and −0.128 steps on two seeds (target ≥ −0.25), 53–54 %
  of dials lower (coin flip). Per exercise the medians are noisy (Far −1.1 / −1.4 there, while a Far-only check with 30
  players gives events +0.01, scene changes +0.66, scene without a listener cost +0.22): no sign of lowering; scene
  changes may lean Far's estimates slightly toward "more able" (left for the review).
- Unit: engine 184/184 at 7eaa19e; build-index --check clean (187 scripts).

## 2026-12-11 00:48 UTC — after the restart: requests from shell12, lab12, stimuli12
- First surprise set of an exercise never draws the none-rate (shell12's two-minute check); recovery.estimate adds the
  base's variance and offers a data-only fit (prior: false) (lab12); tests/sim/load.mjs loads data/heldout.js (stimuli12
  published it; it parses as published and matches the fallback rules). Engine unit 184/184 after the restart;
  build-index --check clean.
