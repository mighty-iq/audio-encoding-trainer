# Brief — fixP12 (planning: Wild Night costs, plateaus, the Edge target; lead, 2026-12-17). Rules: fix12-common.md.

Files: js/engine/controller.js, js/engine/plateau.js, js/engine/planner.js, js/engine/dials.js, js/engine/learner.js
only where the Edge target needs it, and their unit and sim tests (tests/unit/engine*, tests/sim/**).

Close: RV12-science M4 (Wild Night planned with the surprise and change costs; the logged plan includes them), M7 and
backlog B-07 (per-exercise Edge correction so that observed accuracy lands within ±0.02 of 0.72 in sims of mixed
learners in Edge, with and without surprises), RV12-code M4 (Storm, Wild Night and event trials out of plateau windows;
no Storm breaker changes the default record), and keep RV12-science L1 (event trials never lower a dial) passing with
margin. Re-run the R16 gates and the shortcut and memory responders after your changes. fixE12 works in events.js and
scene.js at the same time: coordinate through docs/dev/requests.md for anything that crosses.
