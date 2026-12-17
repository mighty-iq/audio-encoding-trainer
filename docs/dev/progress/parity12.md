# parity12 — progress (Earshot 1.2, B-06 parity between the web build and the single offline file; times UTC)

Brief: docs/dev/briefs/v1.2/parity12.md. Rule: docs/dev/DECISIONS.md 2026-12-11 01:06 UTC (parity rule).

## 2026-12-11 01:16 UTC — intent
- Audit every draw that feeds the weekly, the daily minute, yardsticks, held-out tables, the Lab's probe forms and a
  season's places; list below whether it can reach a clip of a `single: false` pack on the web build.
- Code (my files only): js/game/core.js (fixedPacks drops packs not carried by every build; withPacks leaves them out
  of plan.packs), js/game/season.js (the place pool skips clips of such packs), js/engine/items/conversation-pick.js and
  conversation.js (the exchange pool under a pack test), js/engine/heldout.js (fallback table() skips them),
  js/lab/materials.js (the index and lookups skip them).
- Test: tests/unit/parity.test.mjs loads the app twice in Node (data as published; data through
  tools/audio/single_subset.mjs singleCut(root).transform) and compares fixed sets, held-out picks, Lab forms and
  season places; a negative control on a synthetic web-only pack.
- First measurement (exploration script outside the repository, data at 779e2a5 plus stimuli12's uncommitted cut):
  25 of 94 compared outputs differed: every weekly, daily and Crowd/Far yardstick plan named music and scenes in
  plan.packs (packsNeeded), and Echo's yardsticks drew scene recordings (their trials differ).

## 2026-12-11 01:33 UTC — audit: draws that feed what must be the same in both builds
Web-only packs in the published data: music (4 beds, category music), scenes (7 beds: 6 bar, 1 party); stimuli12's
next publish adds conversation2 (Conversation turns) and maybe rooms2 (synthesised room responses). So web-only
material is of three kinds: recorded beds, room responses and Conversation turns (no target words, call signs or probe
clips: tools/audio/layout.py puts every probe-set clip in a Lab pack).
Fixed-item sets (ES.game.weekly, ES.game.daily, ES.game.yardstick; trials made under game core fixedScope):
1. Incidental draws (babble, beds, maskers, Far's room cue, measured rooms) go through items/data.js packOk, which in a
   fixed set is the fromPacks scope = game core fixedPacks(ex). fixedPacks took packsNeeded(ex), which names every pack
   tagged with the exercise, so music and scenes were in the scope of Crowd, Echo and Far sets: REACHED on the web
   (measured: Echo yardsticks played scene recordings; I.beds.pick takes the least-heard stretch among them). Fixed:
   fixedPacks drops packs marked single: false.
2. Target material is the gate's job (no pack test): only Conversation's exchanges can sit in a web-only pack
   (conversation2). Conversation is a fixed set only as a yardstick: REACHABLE once conversation2 ships. Fixed:
   convPick.content(ok) under the draw's pack test (below).
3. Bed kind lists test X.beds[k].length on the index of the whole manifest, not the pack test (items/data.js bedSpec
   `have`, noiseMix `kinds`; items/far.js `rec`): a kind whose recordings are all web-only (bar, music today) would be
   counted on the web only and shift the rng. No list names bar or music today (Crowd babble/cafe/hum/party/street,
   Far hum/cafe/babble/station/hall, Echo and Conversation cafe/party, others babble; party keeps a recording in beds):
   NOT REACHED; a residual risk in engine files (not mine), caught by tests/unit/parity.test.mjs if a list changes.
4. I.beds.pick filters candidates by the pack test and by held-out clips of the set's pseudo-seed (weekly:<week>,
   daily:<day>, yard:<seed>): the same in both builds once the held-out table is (below).
5. plan.packs (withPacks: packsNeeded of the plan) named music and scenes for every weekly, daily and Crowd/Far/Echo
   yardstick plan: not drawn from, but a difference between builds. Fixed: plan.packs leaves them out.
Held-out tables (ES.engine.heldout):
6. data/heldout.js (built 00:09 UTC) has 11 groups of web-only beds (7 scenes, 4 music). The committed cut (d792a2a)
   drops emptied groups, so forSeed picks shift in the offline file (all 50 seeds differ: measured in a clean worktree
   of HEAD plus my files). stimuli12's pending cut leaves data/heldout.js alone (picks identical) and heldout.py builds
   groups only from every-build packs (republish pending).
7. The fallback table() (no data/heldout.js) counted web-only scenes and music: fixed (skips them; music never held
   out, as heldout.py NO_HOLD).
Lab probe forms (js/lab/**):
8. The materials index takes probe-set clips only, all in Lab packs (single: true): NOT REACHED today; the index and
   meta/dur/isProbeClip now skip web-only clips anyway.
9. New places (L.places) holds out training scenes and rooms from forSeed: with today's table a web-only scene was a
   place on the web only (L.soundsHere reads the pack table): REACHED. Fixed through 8 (meta hides web-only clips, so
   soundsHere refuses them as the offline file does); identical even before heldout.py's republish.
10. Through and Story through surprises: event kinds only (no clips); the other probes: the materials index only.
Season places (ES.game.season):
11. placeCats took every training bed's category: bar and music only on the web, so the shuffled place pool differed:
   REACHED. Fixed: placeCats skips web-only recordings.
Other: Wild Night's code (week, version, stops, trial seeds, slots) is pack-independent (compared in the test). Found
on the way: withPacks gave Wild Night's stops (no make) clipPacks [], which the shell's gate reads as "a fixed set with
no packs", so it loaded nothing for a stop; fixed in withPacks (a set without make names no clipPacks).

## 2026-12-11 01:39 UTC — results
- Commit 033db37: code (game core, season, Conversation pool, held-out fallback, Lab materials), the parity test, the
  game-fix3 H1 assertion (plan.packs without web-only packs), requests.md info line.
- tests/unit/parity.test.mjs (10 tests, about 23 s CPU): on the published data (now with conversation2, music and
  scenes web-only; data/heldout.js rebuilt 01:35 UTC without web-only groups) weekly plans of 6 weeks, daily minutes of
  14 days, every yardstick tier for 2 players, Wild Night codes, forSeed for 50 seeds, L.places for 50 seeds, every Lab
  probe on 2 forms (plus a second player for the seed-dependent ones) and season places (12 seeds × 3 seasons) are
  deep-equal in both builds; the engine's fallback table equals the published table (heldout.py and heldout.js agree:
  9 bed scenes, 4 rooms, 5 crowds); synthetic web-only beds, rooms, exchanges and Lab sentences: all equal too.
  Negative controls: code blind to `single` → weekly 4/4, daily 8/8, yardsticks 18/18, held-out 48/50, places 48/50,
  Lab 2/11, season 35/36 differ; the 1.1 fixedPacks → weekly 4/4, daily 1/8, Far, Echo and Conversation yardsticks
  differ; Conversation's pool without the pack test → its 3 yardstick tiers differ, nothing else.
- In a clean worktree of HEAD plus my files (the committed cut, which drops emptied held-out groups, and the 00:09 UTC
  table) the published comparison fails on held-out picks (50/50) and the fixed sets that exclude held-out beds: it
  needs stimuli12's pending cut (data/heldout.js never cut) or the rebuilt table, both now in the working tree.
- Slip: a `run_all.py --help` call started the browser suites outside tools/with-browser.sh at about 01:35 UTC; stopped
  after 2 minutes (three shell suites had run, all passing; nothing written to the repository).

## 2026-12-17 15:54 UTC — final runs (after the pause of 2026-12-11 02:15 to 2026-12-17 14:13 UTC)
- Commits since the 01:39 notes: bbd66e4 (fallback table = published table; synthetic packs moved by kind), 97256b7 and
  99ce1b4 (requests; the times of my two lines corrected to the clock), 8a692cb (engine-packs, engine-follow: a
  first-day Conversation reads its own packs; the offline table gives ['conversation']), 2091adc (engine-conv: first-day
  turns from Conversation's own packs; R14 c runs ceil((K.list.length + 6) / 12) sets: 11 for 121 scored exchanges).
  The engine test edits were asked for by the lead (engine12 had finished).
- Unit, clean worktrees: 622/622 on 8a692cb's code with 0a5d992's data; 620/622 at 2091adc (046b48a's data): the two
  failures are wall-clock budgets measured under load 7-8 on 2 cores (audio-budget: live stage x4 over 30 ms;
  engine-controller: controller.next p99 7.3 ms over 5 ms); both files pass alone (20/20). engine-conv 18/18,
  parity 10/10.
- Sims: `node tests/sim/run.mjs` (default) on 8a692cb's code: solver 7 x 10,000, 0 failing; shortcut flags only Repair
  3/22 bins (fixture); learners edge/path/variety/focus done (accuracy 0.788/0.740/0.788/0.784). A/B at 2091adc with and
  without my three engine files (`--seeds 1000 --learners 20 --days 20`): identical output apart from timing fields
  (0 of 23 lines differ): the fixture has no `single` flags and one café bed, so nothing in the sims reaches my code.
- Browser: game 437/437 (2026-12-11, main tree), lab 229/229 (8a692cb, clean worktree); game at 2091adc 428/429: the
  weekly card's blocked-download fallback timed out at 6 s under load; game_weekly.py alone 20/20.
- Observation (not parity): the other-language crowds use bed category 'lang', so 'lang' enters season place pools in
  both builds (no text names places yet).
