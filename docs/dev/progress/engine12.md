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
