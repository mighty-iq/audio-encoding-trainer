# Brief — parity12 (Earshot 1.2, B-06 parity between the web and the offline file; lead, 2026-12-11)

## Why
The single offline file (`node tools/build-single.mjs` → dist/earshot.html; the root earshot.html at release) can no
longer carry every 1.2 sound: it would pass 32 MiB. It leaves out the web-only packs that data/packs.js marks
`single: false` (conversation2, music, scenes, rooms2 when built; 'crowds' stays in). tools/audio/single_subset.mjs
(stimuli12) cuts data/manifest.js, data/vocab.js, data/heldout.js and data/packs.js as the file is built
(`singleCut(root).transform(src, code)`) and sets `ES.data.singleLeftOut`. The Pages build is unchanged and loads every
pack lazily.

Parity rule (docs/dev/DECISIONS.md, 2026-12-11 01:06 UTC): what must mean the same between players, or between one
player's runs, draws only from packs that every build carries: the weekly, the daily minute, yardsticks, held-out
picks, the Lab's probe forms and a season's places. Web-only packs are training variety only: never held out and
never in a fixed-item set. "Every build carries" = listed in data/packs.js and not `single === false` (in the offline
file the left-out packs are simply absent).

## Your files for this task
js/game/core.js (fixedPacks, fixedScope, withPacks only), js/game/season.js (the place pool only),
js/engine/items/conversation-pick.js and js/engine/items/conversation.js (the exchange pool only), js/engine/heldout.js
(the fallback rules in table() only), js/lab/materials.js, and a new tests/unit/parity.test.mjs plus additions to the
existing unit tests of those modules. If your audit finds another file that needs a change, ask the lead first in
docs/dev/requests.md. Running builders: shell12 owns the shell and exercise screens and tools/build-single.mjs;
stimuli12 owns tools/audio/**, data/**, audio/**. The other 1.2 builders (engine, game, lab, audio) have finished.

## Work
1. Audit. List every draw that feeds a fixed-item set (ES.game.weekly, ES.game.daily, ES.game.yardstick), the
   held-out tables (ES.engine.heldout), the Lab's probe forms (js/lab/**) and a season's place pool (ES.game.season),
   and whether it can reach a clip of a `single: false` pack on the web build. Write the list to
   docs/dev/progress/parity12.md.
2. Restrict each to packs that every build carries. fixedPacks(ex) drops `single: false` packs; a fixed plan's
   plan.packs and set.clipPacks need not name them. Conversation's exchange pool excludes, at least under a fromPacks
   scope, exchanges with a turn in a pack that the scope or ES.engine.items.data.packOk refuses; normal sets on the web
   keep every exchange once the gate has loaded the packs (choose where the filter sits and say why). A season's places
   and the Lab's materials skip clips of `single: false` packs. heldout.js table() (the rules used when data/heldout.js
   is absent) skips them too; stimuli12 makes tools/audio/heldout.py follow the same rule, and single_subset.mjs then
   removes no group (heldout.forSeed picks groups by position, so a removed group would shift the picks).
3. The acceptance test, tests/unit/parity.test.mjs: load the data twice in Node, as it is (the web build) and through
   singleCut(root).transform (the offline file), and check over several weeks, days and seeds that these come out
   deep-equal in both: the weekly plan's trial specs (made by the code the app runs), the daily minute's, each
   exercise's yardstick trials at each tier, heldout.forSeed for 50 player seeds, the Lab's probe forms, and a season's
   places. Add a negative control that shows the test can fail (for example the old unfiltered fixedPacks on a
   synthetic web-only pack, if the published data cannot show a difference yet).
4. Keep every suite passing: `node tests/unit/run.mjs`, `node tests/sim/run.mjs` if you touch the engine, and the
   browser suites of the modules you touch (`tools/with-browser.sh python3 tests/e2e/run_all.py --only=game`, then
   `--only=lab`; three machine-wide browser slots, so run them one at a time, heavy jobs under `nice -n 10`).

## Report
Progress notes in docs/dev/progress/parity12.md. Final reply to the lead: 20–30 lines (what changed, the audit's
findings, test counts, anything you could not make identical and why).
