# Progress: exercise views A — Crowd, Far, Strange voices, Repair (resumable notes; newest at the bottom; UTC)

## 2026-11-26 17:20 UTC — plan (intent, written before the code)
Owned: js/ex/crowd.js, js/ex/far.js, js/ex/strange.js, js/ex/repair.js, js/ex/strategies.js,
tests/e2e/ex_a_*.py, this file.

Module shape (CONTRACTS §11 plus optional hooks, requested from the shell in requests.md 17:19):
`ES.ex[id] = { id, name, short, card:{trains, bet}, bet, betNew, venues, view:'keyword', feedback, tips,
tutorial:{steps}, strategies:[cardId], help(), openHelp(), prepare(trial), review(trial, result),
field(trial, phase, result), tutorialTrial(step, i, rng) }`.
- Files are independent at load time (alphabetical load puts strategies.js after crowd/far/repair/strange):
  shared helpers live in strategies.js as `ES.ex._kit` and are only touched inside functions.
- Copy for Home/map: the decision-board wording the owner approved (short + bet).
- Help sheet text is generated from ES.engine.dials at call time, so ranges always match the code.
- prepare(): exercise prompt, field picture (who stands where; room outline; distance labels; colocated
  voices fanned ±10° with "same place"), replay labels, derived replay audio when the generator gives none
  (Crowd: target alone + the mix; Far: at 1 m + from the real distance; Strange: degraded again; Repair:
  clear + degraded), text-first prime for aid trials.
- review(): Crowd intrusion message (which voice the picked word came from); Far DRR line (−6 dB per
  doubling: direct sound vs the room's echo); Strange pop-out (words shown, then the degraded clip again,
  always); Repair (clear version, then degraded with the words, on a miss).
- Tutorials: play-to-learn, easy forced settings first, captions ≥ 3 s with the next action stated,
  answers at varying key positions, foil types annotated after the first practice, end caption (the shell's
  runner adds the Chimera link). Shim generators (marked SHIM) used only when ES.engine.items[id] is absent.
- Strategy cards (plateau breaker), each from the notes: R3 §1/§3/§5 (Crowd), §10 (Far), R2 §1.0/§1.11/§3.3
  (Strange), R3 §4/§6 (Repair).

Tests: tests/e2e/ex_a_*.py via `tools/with-browser.sh` (two browser slots), outputs in tests/out/exa/.

## 2026-11-26 18:03 UTC — modules, tests, first review
Done (commit 0605c4a + this one): js/ex/{crowd,far,strange,repair,strategies}.js. The shell adopted prepare, prime,
review, tutorialTrial and "Try again" (js/ui/trialview.js, tutorial.js); Results renders strategy cards via
ES.ex.strategies.pick. Help: the shell's Play sheet still uses short/tips/bet; helpBody() + styles requested.
Engine TrialSpecs read: crowd meta.cue/items/maskers (who said a borrowed word), far audio.room {rt60, dist,
size word} + meta.text, strange meta.family/text/synthetic, repair meta.items/keyPos + bracketed feedback.text.
Rooms drawn from CONTRACTS §12 R1 sizes; rings fitted to the far wall. Crowd: voices without a direction cue
are drawn as a group at one distance, 32° apart (no fake level difference).
Tests (Playwright, under flock): tests/e2e/ex_a_common.py builds tests/out/exa/page.html from index.html's script
list + fixtures (data-fixture, audio-fixture aliased so the real renderer runs; adds js/ex files the index lacks).
- ex_a_tutorial.py [--miss]: fresh profile → Home plan → tutorial → set. Last run: 76/76 pass; tutorial time of
  simulated play: crowd 28.5 s, far 48.7 s, strange 31.9 s, repair 29.6 s (limit 120 s); a miss shows "Try again"
  and stays on the step; every practice/set trial fits 360×640 in answer and feedback states.
- ex_a_layout.py [--quick]: 360×640 light/dark, 390×844, 1366×768 dark; miss feedback fits; Help ranges = code;
  strange text-first prime shows the words ≥ 1 s before the sound. Last run: all pass except a transient Far
  render error seen once while other builders were editing (passed on rerun).
Open: Help sheet styles/adoption (shell); index.html lacks far/strange/repair until the shell reruns build-index.

## 2026-11-26 18:29 UTC — after the restart
- Real starter pack landed (data/*, audio/pack-starter.js: 133 phrase clips, 8 voices; covers crowd, far, seek,
  voices). In phrase mode the generators ask for one word, so every exA caption, prompt and Help goal is now
  slot-count agnostic (Far builds its prompt from the slot labels: "two words" / "the word and the number" /
  "the word"); Far says "phrase". Node check of both data worlds: /tmp scripts only (not committed).
- Tests: default = fixture world (real data/ and audio/ scripts dropped from the test page, data/ltas.js kept);
  `--real` = index.html's own data and packs (Crowd and Far only for now).
- Copy review against the notes: claims narrowed to their sources (same-sex study, 30-sentence block, implicit
  multi-room result, babble language); Help sheets de-duplicated; Crowd tips trimmed to three.
- Browser lock is shared by every builder (shell run_all, audio, lead play-tests); queue long runs in the
  background with a long flock wait (e.g. timeout 3400 flock …) — a 600 s wait timed out once.

## 2026-11-26 18:51 UTC — status
- Layout suite (fixtures): 81/81 pass at 360×640 light/dark, 390×844, 1366×768 dark (answer + miss feedback fit,
  Help ranges = code, Strange text-first prime ≥ 1 s before sound). Crowd on the real starter pack (--real): pass.
- Tutorial suite: the four tutorials finish in 28.6 / 50.1 / 32.1 / 29.8 s (crowd/far/strange/repair) and a miss
  shows "Try again" and stays on the step; BUT after the tutorial the set does not start: tutorial.js scores practice
  trials through the set's flow (session.scorer → flow.answer needs meta.decision) — reported to the shell
  (requests.md, BLOCKER line). Not worked around here on purpose (a fake decision would let tutorial answers move
  the learner).
- Far on the starter pack: adapt.farItems() returns vocab.phrases that have no clips → "no speech material";
  reported to the engine. Repair/Strange on the starter pack use call-sign phrases: Repair's copy adapts (no
  context claims, "phrase" wording).
- ES.ex[id].venues now reads ES.game.venues.forExercise(id) (fallback lists match the map).
Next: rerun ex_a_tutorial.py --miss once the shell fix lands; then final report.

## 2026-11-26 19:24 UTC — done (brief's acceptance met)
- Shell fixed tutorial scoring (plainScorer); engine falls back to call-sign phrases when content has no clips.
- Final runs (all pass):
  - fixtures: ex_a_tutorial.py --miss 76/76 (tutorial time crowd 28.3 s, far 48.8 s, strange 31.7 s, repair
    29.5 s; a miss shows "Try again" and stays; 3 set trials each after the tutorial, right answers accepted);
    ex_a_layout.py 81/81 (360×640 light+dark, 390×844, 1366×768 dark; answer and miss feedback fit; Help ranges
    equal the engine's dials; Strange text-first prime ≥ 1 s before the sound).
  - real starter pack (--real): ex_a_tutorial.py 68/68 (19.6 / 29.0 / 23.1 / 18.9 s); ex_a_layout.py --quick 25/25.
- Screenshots reviewed (tests/out/exa/*.png): phone light/dark, desktop dark, Help sheet, examples, miss feedback.
- Open (other owners, in requests.md): Help sheet CSS for .help-* classes and "Replay the tutorial" via
  openHelp({actions}) (shell); strategy-card `seen` + skipping the engine's duplicate line on the plateau card
  (shell); number "neighbours" in data/vocab.js are not sound-alikes (stimuli); optional run_all entry (shell).
- Run: `tools/with-browser.sh python3 tests/e2e/ex_a_tutorial.py --miss` and `… ex_a_layout.py`.
- Commit hygiene: the git index is shared by all builders; commit with explicit paths
  (`TZ=UTC git commit -m … -- <own paths>`). f5f401f accidentally carried the game's staged deletion of
  js/game/fallback.js (reported in requests.md; history not rewritten).

## 2026-11-26 20:38 UTC — fix round 1 (docs/dev/reviews/FIX-ROUND-1.md)
- C12 fixed: Strange adapts to the families the build can play (accent only with accented voices, judged like the
  engine: adapt.isNative). Without them the last practice is "a voice through a wall", Help hides the accent row,
  Home/map copy drops "Accents", the goal lists only playable kinds, and the accent strategy card is skipped.
- C16 fixed: borrowed-words card and tip say "many", "reported in a review", "one same-sex voice"; no "heard clearly"
  (also the intrusion line now reads "Real words, from the wrong voice").
- C18 fixed: call-sign card keeps pitch and pace, continuity (+ ~10-point cost of a move); the 10–40 figure moved to
  the headphones card; "place" in Crowd tips and why only "with headphones".
- C21 fixed: "glimpses of most words"; transfer "from one kind of gap (silent or noise-filled) to the other" (card +
  Repair why).  C22 fixed: room adaptation "most of all with headphones" (card + Far tip).
- C36 fixed: without Repair sentences, Help hides the Context row and the context sentence; the context tip, the bet's
  context half and the repair.wait card are hidden too; gate text says "phrase".  C39 fixed: "Our bet: …".
- Far room vs "you" fixed: the outline is laid out at the field's ring scale so the back wall sits ≥ 20 units below
  "you" (clear of the label) and the far wall ≥ 9 units beyond the talker's dot; the true room size is kept, except
  near the far wall where it is drawn up to 22 % deeper behind you (5 m room, talker at 4 m).
- Foil types (CONTRACTS §5): 'number' gets a plain "it was X, not Y" (never "sounds like"); 'similar' "is a close
  one"; examples annotate number foils ("another number").
- Tests: ex_a_layout.py review_checks (10 checks) — on the pre-fix files (git show HEAD) 8 failed, after 10/10 pass.
  New `--head` flag tests exA's working copy against everyone else's last commit (the shell's uncommitted
  session.js — persist() undefined — broke a working-tree run). Head mode, fixtures: tutorial 76/76, layout 91/91;
  real starter pack: tutorial 68/68, layout --quick 35/35.

## 2026-11-27 00:24 UTC — fix round 2 (FRESH-A, RV-play-a11y, RV-stimuli)
- FRESH-A tutorials fixed: tutorialTrial remembers each exercise's last 5 tutorial items and redraws (≤ 16 rng forks),
  so the example, each practice step and each "Try again" get their own item (Crowd steps 3/4 and Far 3/4 repeated).
- Repair fixed: the weak-clue step forces the context level the build has (little context; the real sentences come as
  strong/little pairs) and its caption says so, matching the feedback line. P17 fixed: marked sentences keep the
  data's capitals and full stop (generator text or fixtures get a capital and a full stop too).
- P11 fixed: Crowd says "the voice you follow" in Help, replays ("… alone"), tutorial, feedback and the card; the dial
  label itself is the engine's (requested in requests.md with the ST-08 labels).
- FRESH-A p-072: the worked example's line names the red dot in readable text ("Molly (red) said “rice, three”.") and
  drops the "others said" sentence the key labels already show; a larger field minimum in tutorials requested from
  the shell.
- ST-08 fixed: the accent family is worded as what it is: "A voice from a French model reading English, in babble at
  +6 dB" (recorded talkers: "A talker whose first language is …"); Help row "Voices from other-language models",
  ranges "easiest, quiet → hardest, −3 dB" (tiers = how hard a speech recogniser found them); Home/map copy, tutorial
  step and the card reworded; no "accent strength" or "speaker" wording. C12 check: with the final stimuli the
  other-language voices exist and the family shows (families() includes accent; the tutorial ends on one of them).
- A1 (640×360): fits() now also fails on scrolling boxes inside the app and keys/Next/feedback outside the window
  (it had missed A1); with the shell's ff62544 all four exercises fit at 640×360 light and dark (`--landscape`).
- Tests: tests/unit/exa-views.test.mjs (7 tests: distinct tutorial items, P11, P17, weak clue, ST-08/C12, Far room,
  number foils). Simulated player taps an early Continue once and waits (12f2120 made Continue always enabled).
  Results: unit 7/7; head mode fixtures tutorial --miss 76/76, layout 91/91, landscape 43/43; real data tutorial
  68/68, layout --quick 35/35; `tools/with-browser.sh python3 tests/e2e/run_all.py --only=ex_a` 3/3 suites
  (note: `--only=exA` matches no file name and runs nothing).

## 2026-12-03 14:59 UTC — 1.0.1 M0 (builder m0-app; contract M0.1, M0.3, M0.5)
- Replays (M0.5): kit withWords(trial, rest) in js/ex/strategies.js; Crowd, Far, Strange and Repair views put
  "Again, with the words" (the trial's own sound, its words on screen) first and drop 1.0's same-sound replay; keys:
  with-words + alone / up close / whole sentence. review().auto after a miss: Crowd [0], Far [0], Strange [0] (every
  answer), Repair [1, 0] (whole sentence, then the broken one with its words: Benard & Başkent's order). The Crowd and
  Far closing captions say what now happens after a miss.
- Claims (M0.3): Crowd Help names the one-voice floor ("With only one other voice it stops at 0 dB, because below
  that the voice to follow would always be the quieter one"); Crowd tips and the "Wrong voice, not wrong ears" card
  cite Brungart 2001 directly (lead, 2026-12-03: most wrong answers were the other voice's words; about 20 points for
  a same-sex voice and about 40 for the same voice when the other voice was louder, against the other sex; R10 §1).
  Repair: the "Wait for the end" tip and card only when the build has lost words with words after them
  (hasLaterWords(); none in 1.0, where every lost word is the last); a true tip in their place; the weak-clue
  captions drop "wait for the end before you choose".
- Tests: tests/unit/engine-m0.test.mjs covers the views (replays after prepare, review auto, Repair texts on real
  data); tests/e2e/ex_a_layout.py C16 now expects the direct citation. Runs: unit exa 7/7; `--only=ex_a`:
  ex_a_tutorial 68/68, --miss 76/76, ex_a_layout --quick 35/35.

## 2026-12-03 15:49 UTC — 1.0.1 release fix (Repair card)
- The Repair card said words are rebuilt "from what came before and after"; in 1.0.1 the lost word is always the
  last, so it now reads "Rebuild them from what came before." (the guide's wording), and "and after" only for a build
  with later lost words (hasLaterWords()). Test: engine-m0 claims. Runs: unit 242/242; --only=ex_a 68/68, 76/76, 35/35.

## 2026-12-03 17:50 UTC — m12-ui: texts for 1.1 A1, R4, B5 and D9 (builder m12-ui, brief docs/dev/briefs/m12-ui.md)
- Crowd: Help says the dial is, with one other voice, how far apart the two voices are, down to equally loud, with
  the louder one drawn anew every trial, and with two or three others how much louder the voice to follow is, each
  other voice up to 4 dB above or below (js/engine/items/crowd.js, ruling R4: never below 0 dB); the tutorial's close
  says "either voice may be the louder one, so follow the call sign, not the loudness" (tutorials keep the target
  louder). Help rows for D9's Loudness moves and Uneven pace (stress tests from ±50 %; when they join: after the
  first week once the level has held for two training days, or as a plateau lever; the always-on drift).
- Far: the noise note says the background is mixed fresh every trial (babble, a synthetic noise, 10–30 % of a real
  recording, tone tilted) (items/data.js noiseMix); Loudness moves on the direct sound.
- Strange: 'uneven' (An uneven talker) is a family that joins later (Help row with its own range ±20 %, quiet →
  ±75 %, −3 dB; never among the kinds named from the start); the combined top steps are named per family; the accent
  range names its room; a tip on the listen-only blocks (8 answered, then 8 heard; Wright et al. 2015 as PLAN B1
  words it: 40 + 40 a day helped as much as 80 practice sentences, tested with a new talker of the accent).
- Repair: fill levels 4–6 in Help (fading out by 12 dB, a second word lost, babble with speech 6 dB above it); with
  two lost words the prompt says which one to tap ("the second of them" / "the first") and both are bracketed in the
  words; the correct-answer line names a fill level ≥ 4; the tutorial's close mentions the later steps.
- Kit (js/ex/strategies.js): Help ranges stop at the engine's delivery limits (limits.hardAny: Crowd "+12 dB → 0 dB"),
  an edge past them reads "(top)"; ES.ex.strategies.add(cards) for other modules' cards (exB 2026-11-26 19:12).
- Tests: tests/e2e/ex_a_layout.py's Help check passes the exercise to the kit's range. Runs (shared tree after the M3
  merge): ex_a_tutorial 68/68, --miss 76/76, ex_a_layout --quick 35/35; unit exa-views passes.

## 2026-12-03 19:24 UTC — m4-ui: views for M4 (brief docs/dev/briefs/m4-ui.md)
- Crowd and Far: on a "not there" trial (meta.catch) prepare() keeps the engine's feedback.text ("Nora did not call
  this time…") and leaves out the alone / up-close replays (no voice to play); question, picture and keys stay as on
  every trial, so nothing cues it before the answer.
- Prompts say "type" in typed rounds (ES.ex._kit.verb(trial)): Crowd, Far, Strange voices, Repair.
- Tests: ex_a_tutorial 68/68 and --miss 76/76, ex_a_layout --quick 35/35 on the shared tree (two-minute start kept;
  tutorials never type or show the extra keys); ex_a_common.answer waits until the answers have been open ~650 ms.

## 2026-12-03 20:25 UTC — fix-1 (brief docs/dev/briefs/fix-1.md)
- tests/e2e/ex_a_common.py: the fixture world's packs count as loaded (requests 19:12 UTC: without it the D1 gate
  stopped every fixture-world test at "Some sounds could not be loaded"); answer() waits ~500 ms after the answers
  open (R8 floor 400 ms, lead's amendment). Runs: ex_a_tutorial 68/68, --miss and layout --quick pass.

## 2026-12-03 21:44 UTC — m6-conv: Conversation view (js/ex/conversation.js; brief docs/dev/briefs/m6-conv.md)
- A 'keyword' exercise: copy (short, card, the bet marked new and untested as training, from R3 §5 Lin & Carlile 2015:
  about 10 points of words and 7–9 of comprehension when the voice to follow moved between turns), Help per dial (ranges
  from the engine's dials), tips, three strategy cards (conversation.switch, .tag, .thread; ES.ex.strategies.add),
  venues fallback (party, bar, restaurant).
- prepare(): a one-line prompt while the sound plays (the questions come with the options, after the sound: A2); typed
  rounds get one line per question (typeLayout 'each'; flow sets 'one' for all but Echo, request to fix-1); the words
  one turn a line. review(): a said-but-wrong word, a sound-alike, the other voice; the words per turn; after a miss
  the conversation again with its words (A5). CSS (injected, scoped to Conversation trials): words keep their lines;
  feedback hides the field on portrait screens ≤ 760 px high; keys 44 px under 720 px; while typing, the "Your answers:"
  status and the empty actions row step aside (the shell's text row shrinks in a 360×360 window and the prompt ran
  under the first typed line).
- Tutorial: caption, example (all option kinds annotated), two practice conversations (Voice 2's word, then Voice 1's,
  the right answer in keys 3 and 1), caption; the runner adds the Chimera link.
- Browser test tests/e2e/ex_conv.py (+ ex_conv_common.py; real data over the harness's HTTP server, the page adds my
  two scripts until index.html lists them): `tools/with-browser.sh python3 tests/e2e/ex_conv.py` 41/41 at 360×640 —
  fresh player: tutorial 38.9 s of simulated play, Chimera link, the answers out of sight while a conversation plays,
  every trial fits while answering and in feedback, right answers accepted, a miss replays with its words one turn a
  line; returning player: typed round, one labelled line per question, line and Done in view with the keyboard open,
  prompt clear of the first line; no page errors.
- Open (requests 21:28 UTC): ORDER/NAMES/Home tile/run_all, the typed intro's "in any order" for Conversation (shell).

## 2026-12-03 23:59 UTC — fix-2 (brief docs/dev/briefs/fix-2.md)
- js/ex/conversation.js Help: the conversation may be joined late or left early (R13 versions, 325da44).
- js/ex/far.js Help: a recorded room counts by the distance it sounds like (62aa9c6).
- tests/e2e/run_all.py runs ex_conv.py (41/41); ex_a_tutorial (both) and ex_a_layout --quick pass after the bar change.

## 2026-12-04 02:36 UTC — fix3-ui (brief docs/dev/briefs/fix3-ui.md)
- Far: tutorial = example + two practice steps (1.5 m; 6 m with 0.8 s echo and noise) + a one-line ending (C11-08 "that
  is Far's bet"); a miss replays the second phrase alone with its words; feedback plain words first ("the echo is much
  louder than the voice itself (…)"); Help: a recording joins about half the trials (C11-03).
- Conversation: one practice conversation (2 tries), shorter captions; talkers' dots apart on the map (FRESH-A L12);
  sound-alike lines only for real sound-alikes; Help: recordings on about half, typed answers to the questions.
- Crowd: "a name first, its call sign"; short ending. Strange: plain accent wording. Repair: R14 wording (the sentence
  narrows the word to a kind of thing; the sound decides), textFor per drawn item, "doesn't fit here", no context
  named for call-sign phrases, short ending. Kit: verb() 'pick' with a mouse, alike(), a run's items remembered.
- Measured (390×844, immediate taps, one near miss and one full miss where there are steps): first scored trial's
  answers open at Far 44.5 s, Crowd 29.5 s, Strange 31.9 s, Repair 28.0 s, Conversation 50.9 s (one near miss).

## 2026-12-04 09:24 UTC — fix4-ui (brief docs/dev/briefs/fix4-ui.md)
- Far (43e2542, RV11b-C1): after a miss at 2 m or more the echo line follows meta.acoustics.drrDb: "the voice is still
  about N dB louder than its echo" (≥ 1.5), "about as loud" (|drr| < 1.5), "about N dB louder" (to −6), "much louder …
  by about N dB" (≤ −6); the relative fact (6 dB per doubling against 1 m) stays; echo times "3.4 s", not "3.409 s".
- Repair (FRESH-C 3, RV11b-C2, C6): texts follow the pack phase of the player's next items (inPhase: a first-day
  player gets call-sign phrases from the 'first' packs; sentences come from the next day of training): tutorial
  (phrase steps, ending says when sentences come), card trains and bet (getters), Help goal; a little-context sentence
  is a sentence in every text (isPhrase, not hasContext: its weak-clue step had said "a name, a word and a number");
  Help: at four options every option fits, at the six-option step two words from other sentences join; endings
  "adapt to your answers, always near your edge" (also Crowd's).
- Kit (FRESH-C 5): a tutorial item also avoids the answers of the two tutorial trials before it, when a draw allows.
- Tests: tests/unit/ex-fix4 (5). engine-m0 M0.3 reads the card with a fresh learner: request to fix4-engine.
- 09:51 UTC — fix4-items' publish (a26c86e) made Repair's six-option extras the frame's own endings, so Help says
  "every option fits the sentence, also at the six-option step" (ex-fix4 checks it on 40 trials of the data); Crowd
  names the voice by what it says (S11b-08: "Follow the voice that says “Daisy”"); Credits show AIR's MIT notice.
