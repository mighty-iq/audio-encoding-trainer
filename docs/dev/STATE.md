# STATE (rewritten at every milestone; under 100 lines; times UTC)

Updated: 2026-12-31 20:58 UTC

## Phase
**1.3, phase 2 (build).** Plan and contracts are checked and corrected. Two aims lead it: progress that comes faster where it is slow today, and a mix of
exercises that the player chooses. Then the backlog (docs/dev/PLAN-v1.3-backlog.md) and what the ideas round brings.
The rules of 24 December 2026 (reviews per step, fixes that must not create new problems, docs/dev/USAGE.md) hold for all
of 1.3; nothing of the older way is mixed in. The rule "Easy to understand" (31 December 2026) is taken in as part U of the plan.

**1.2.1 is finished on `build` (app code and release files at f309c03) and is not live.** 1.2.0 is live on `main` (fa74bc2).
Unless it is released on its own first, 1.2.1 ships inside 1.3. What it holds: Settings > Earshot as an app
(js/core/install.js, js/ui/screens/install.js), one offer after two finished sessions, a safe Update now (js/core/pwa.js,
`stop` in sw.js), the phone's Back (js/core/backkey.js), `?app` (js/core/router.js), records that went separate ways
(js/core/store-import.js, the mark `imp`). Release day steps for it alone: move the two dates in docs/guide/guide.html and
rebuild the guide; fast-forward `main`; check the live About (1.2.1) and `?app`; the post docs/dev/announcement-1.2.1.md.

## In progress
- Five builders, one worktree each: /tmp/w13-engine13, w13-planner13, w13-game13, w13-ui13a, w13-ui13b (branches of the same names). All interfaces
  are merged; `build` holds every committed step up to 2026-12-31 20:58 UTC. Notes outside the repository. engine13 still builds P2, P7 (rest), P8, C-07, C-08, C-12.
- Done on `build`: store v4, X7 (pooled export), C-10, C-18, the log's share of the storage budget (680 K). Lead's own next: the column `ret` in the pooled
  export once P8 is in; guide facts that changed (planner, dose, Seek 40 s, Conversation 22.9 s).
- Local branches only: after a lost container the builders' work is gone unless it was merged, so merge and push often.

## Last verified
- f309c03 (release commit, clean worktree): unit 674/674 with --release; pwa.py 70/70, pwa_install 275/275, pwa_upgrade 10/10,
  pwa_rv121b 39/39, game suites, eight shell suites; sw.js and index.html up to date; guide facts 644/644.
- 123c384 (the same app code but for four merge rules): every browser suite; the two that failed are a storage check that
  now runs over http and the render times, which pass alone.
- The import: the reviewers' simulated players, both directions and twice, give one record (docs/dev/reviews/RV121b.md).
- Unchecked by any person: installing on a real Android phone and on an iPhone, airplane mode there, Back there; and still
  from 1.2.0 how the surprises sound.

## Next three steps
1. Merge the five branches when their builders hand back; checks 1 to 17 on the merged tree; the full unit suite and every browser suite.
2. 1.3.0-dev: the first playable test build with playtest mode, sent with one line on what to try.
3. M7: reviews on one frozen commit (engine and scoring by two models, claims, code, play-through, fresh players), one round of fixes, a check.

## Rules that outlive the release
- The offline file leaves out the web-only packs (conversation2, music, scenes, rooms2) and says so; size warning 32.0 MB.
- Parity rule: the weekly, the daily minute, yardsticks, held-out picks, Lab forms and season places draw only from packs
  every build carries (tests/unit/parity.test.mjs compares both builds).
- Test pages are multi-file: `node tools/build-single.mjs --test --external`, with the web-only packs beside the page.
- Push only a commit whose clean checkout passes `node tools/build-index.mjs --check`, from a clean worktree.
- A new field of the learner's record needs a line in js/engine/learner.js (`load` drops what it does not know), a rule in
  js/core/store-merge.js (two tabs) and, where the newer write need not be the better one, in js/core/store-import.js.

## Open questions
- D9 melody (lilt) stays behind its gate unless the owner's blind check passes (R11).
- The owner may rename the repository: the Pages address changes with it, and the guide, the post and SITE in
  js/core/install.js need a rebuild.
- Single file 31.45 MB: watch for a report from a real phone about load time and memory.
- One person's recovery after surprises cannot be read within weeks at 1.2's surprise rates; the verdict needs pooled
  exports, and no viewer for them exists yet (C-05).
- Known and logged: Edge a little easy (up to +0.03 over its target); Crowd's loudness dial drifts up for simulated
  players who never improve (B-09, C-03); Conversation's gentle surprises come after the talk (C-09).

## Dead ends
- gh CLI token invalid; api.github.com refused → no repo rename or Pages switch by API (owner taps).
- Hugging Face/OpenSLR/Zenodo blocked. Piper models fine-tuned from Lessac rejected (research-only data).
- sherpa-onnx 2.0.3 has no espeak front end for Piper models → run ONNX via onnxruntime + build-time phonemiser.
- Web-search budget is shared by all agents and ran out in research; WebFetch of URLs not from a search needs the
  owner's approval prompts → plan future research with few agents and known URLs.
- The shell reaches package registries and GitHub only → check reference links against the research notes, not with curl.
- Single TTS words (50–85 % recognised) and word cutting from phrases → whole call-sign phrases with word times.
- Agent isolation "worktree" is refused here → manual git worktrees; push from a clean temp worktree when builders
  have uncommitted files (the pre-push index check reads the working tree).
- Tests that read the corpora folder outside the repository gave a different result in a clean clone → vendored
  subsets only (tests/sim/cmudict-subset.dict).
- Full-strength B-07 calibration: non-learner drift +0.57 steps and one R16 seed failed → half strength until B-09.
- A recovery verdict for one player from training rows: 0 of 24 simulated players in 10 weeks → counts, pooled verdicts.
- Back with one history entry added again after every Back → browsers step over entries added without a tap, the second
  Back closed the app; `history.back()` in a test does not show it → one entry per step, real Back button in the test.
- Asking the old service worker anything after skipWaiting → it stays in charge (0 of 5 hand-overs in 20 s) → silence.
- Steering an import through the two-tab merge with changed times (7377fcb) → lost answer steps, breadth and kinds from the
  third evening on → the joined record is decided field by field and marked.
