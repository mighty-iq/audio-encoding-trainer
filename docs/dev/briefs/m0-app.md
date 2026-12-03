# Brief m0-app — Earshot 1.0.1, engine and exercise/game texts (written 2026-12-03 UTC by the lead)

You own, for M0 only: `js/engine/**`, `js/ex/**`, `js/game/**`, `tests/unit/engine*`, `tests/unit/game*`,
`tests/sim/**`, `tests/e2e/exA_*.py`, `tests/e2e/exB_*.py`, `tests/e2e/game_*.py`. Nobody else writes these until you
report. Read first: CLAUDE.md (map, commands), docs/dev/CONTRACTS.md (APIs, ground rules), docs/dev/CONTRACTS-v1.1.md
(§0 rules, §2 M0 items), docs/research/v1.1/R0-internal-audit.md §4 and the lines it cites, R10-papers-read.md §1–2
(Brungart 2001, Darwin 2003) and docs/dev/progress/engine.md (how the engine evolved).

Tasks (contract items M0.1, M0.2, M0.3, M0.5-generator side):
1. M0.1 Crowd with exactly one other voice: the delivered target-to-masker ratio never goes below 0 dB (clamp in
   the generator or controller, whichever keeps the learner honest: the learner must be updated with the delivered
   value, and planned-accuracy predictions must use it). Add a quieter-voice responder to tests/sim (it picks the
   quieter voice's words whenever the target is the quieter voice, else guesses like the existing shortcut
   responders) and show it stays within chance + 0.05 in every bin of one-voice Crowd trials. Two or more other voices
   are unchanged in 1.0.1 (1.1 roves level rank).
2. M0.2 Near-twin: draw the near-twin's pitch-shift direction at random per trial (seeded rng) and record the closest
   other voice's pitch gap in semitones as `meta.f0gap` (use the voices' median F0 in data/voices.js plus the shift).
3. M0.3 Claim fixes (R0 §4): the variety breaker's text never promises variety it cannot add (check breadth before
   choosing that text or that breaker); the "10 voices"/"20 voices" milestones are not offered while unreachable in
   this build; "A voice from one word" is not awarded for phrases (no word clips exist: rename to what is played or
   withhold); Repair's texts drop "early or late" (every lost word is final in 1.0); Voices' bet text matches what
   the build delivers. Search js/ex, js/game, js/engine for each claim; numbers in texts must match the code.
4. M0.5 generator side: every keyword exercise's TrialSpec (crowd, far, strange, repair, echo, voices' who-is-
   talking) carries in `feedback.replays` an entry `{label:'Again, with the words', audio:<the trial's own audio
   object>, showText:true}` and the words to show in `feedback.text` (keep the existing replays after it). The shell
   (m0-shell) auto-plays that entry after every miss and shows the words. Seek and custom views are out of scope.
5. Tests: unit, sims, and your e2e suites pass (`--only=ex_a`, `--only=ex_b`, `--only=game`); add unit tests for
   1–4. Report counts. Append a dated note to docs/dev/progress/engine.md (and game.md / exA.md / exB.md if you
   touched those areas). Commit your paths only (rules in CONTRACTS-v1.1 §0); do not push.

Reply when done with under 200 words: what changed (files), test counts, anything the shell or guide must know.
