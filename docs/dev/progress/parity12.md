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

## 2026-12-11 01:34 UTC — audit: draws that feed what must be the same in both builds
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
