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
