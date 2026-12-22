# STATE (rewritten at every milestone; under 100 lines; times UTC)

Updated: 2026-12-22 21:07 UTC

## Phase
**Release candidate 1.2.1 is on `build` (app code and release files at f309c03) and waits for the owner's yes. Nothing of
it is live.** 1.2.0 is live on `main` (fa74bc2). 1.2.1 exists because the standing rules gained a line on 21 December 2026:
every tool can be installed on a phone, and the app itself offers it. The rules of 22 December asked for separate reviewers
on another model; their round (docs/dev/reviews/RV121b.md) led to a rule of its own for imports and many smaller fixes, and
every reviewer of the last looks would release it.

New in 1.2.1: Settings > Earshot as an app (js/core/install.js, js/ui/screens/install.js), one offer after two finished
sessions, notices only between sessions and none while one waits, a safe Update now (js/core/pwa.js, `stop` in sw.js), the
phone's Back (js/core/backkey.js: one history entry per step back, added only after what browsers take for a tap), `?app` as
the link from outside (js/core/router.js), records that went separate ways (js/core/store-import.js: an import, and a tab
that has not met one yet; the mark `imp` in the learner's record).

## In progress
- Nothing. After the yes, the release day steps:
  1. If it is not 22 December 2026 (UTC): move the two dates in docs/guide/guide.html, rebuild the guide, commit (the guide
     is not in sw.js, so nothing else changes).
  2. `git fetch`; fast-forward `main` to `build` from a clean push worktree; watch the Pages run (Actions list on the
     website, or the live About with WebFetch).
  3. Check the live About (Version 1.2.1) and `?app`; send the post (docs/dev/announcement-1.2.1.md) with the picture.
  4. The checklist page (link in BRIEF.md) is for right after the release: installing works only on the live site. Copy the
     owner's answers into BRIEF.md word for word.

## Last verified
- f309c03 (release commit, clean worktree): unit 674/674 with --release; pwa.py 70/70, pwa_install 275/275, pwa_upgrade 10/10,
  pwa_rv121b 39/39, game suites, eight shell suites; sw.js and index.html up to date; guide facts 644/644.
- 123c384 (the same app code but for four merge rules): every browser suite; the two that failed are a storage check that
  now runs over http and the render times, which pass alone.
- The import: the reviewers' simulated players, both directions and twice, give one record (docs/dev/reviews/RV121b.md).
- Unchecked by any person: installing on a real Android phone and on an iPhone, airplane mode there, Back there; and still
  from 1.2.0 how the surprises sound.

## Next three steps
1. The owner's yes, then the release day steps; the owner's phone checks go into BRIEF.md.
2. Plan 1.3 from docs/dev/PLAN-v1.3-backlog.md (C-01 to C-17) when the owner asks, with the plan check the rules now ask for.
3. Tell Machi's maintainer chat (the owner knows): Machi 2.0.1 closes on the second Back in a row.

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
