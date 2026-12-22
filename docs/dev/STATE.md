# STATE (rewritten at every milestone; under 100 lines; times UTC)

Updated: 2026-12-22 16:48 UTC

## Phase
**1.2.1 is being finished on `build`; nothing is live yet.** 1.2.0 is live on `main` (fa74bc2). 1.2.1 exists because the
standing rules gained a line on 21 December 2026: every tool can be installed on a phone, and the app itself offers it. A
first release candidate (e677f47) went into a second review round on 22 December, because the rules of that day ask for
separate reviewers on another model than the builder's. The round found one real loss (an iPhone player's import after a
first evening in the new app) and a dead link in the post, among others; the fixes are in 80fd5ac to 7377fcb.

New in 1.2.1: Settings > Earshot as an app (js/core/install.js, js/ui/screens/install.js), one offer after two finished
sessions, notices only between sessions, a safe Update now (js/core/pwa.js, `stop` in sw.js), the phone's Back
(js/core/backkey.js: one history entry per step back, added only after what browsers take for a tap), `?app` as the link
from outside (js/core/router.js), an import rule of its own (js/core/store-import.js).

## In progress
- Re-check of the fixes on the frozen commit 7377fcb by the reviewers of the code, the play-through and the texts (Fable,
  max); they write to the lead's notes folder outside the repository (rv121b/). Unit tests on the same commit.
- Then: fix what they find; docs/dev/reviews/RV121b.md (drafted, placeholders for the play part); `--all` browser suites on
  the final code; guide PDF; earshot.html; sw.js; VERIFY.md; push `build`; checklist page; the owner's yes.

Release day (after the yes): if it is not 22 December 2026 (UTC), move the two dates in docs/guide/guide.html, rebuild the
guide, commit (the guide is not in sw.js, so nothing else changes); `git fetch`; fast-forward `main` to `build` from
a clean push worktree; watch the Pages run; check the live About and ?app; send the post.

## Last verified
- 7377fcb: pwa_install 273/273 (before the import rule), pwa_rv121b, pwa_upgrade 10/10 (from the released 1.2.0), pwa.py 70/70,
  unit tests of the store, the import, the router and the install rules; the new checks fail on e677f47 where they should.
- Unchecked by any person: installing on a real Android phone and on an iPhone, airplane mode there, Back there; and still
  from 1.2.0 how the surprises sound.

## Next three steps
1. The list under "In progress".
2. The owner's yes, then the release day steps; the owner's phone checks (checklist page) go into BRIEF.md word for word.
3. Plan 1.3 from docs/dev/PLAN-v1.3-backlog.md (C-01 to C-12) when the owner asks, with the plan check the rules now ask for.

## Rules that outlive the release
- The offline file leaves out the web-only packs (conversation2, music, scenes, rooms2) and says so; size warning 32.0 MB.
- Parity rule: the weekly, the daily minute, yardsticks, held-out picks, Lab forms and season places draw only from packs
  every build carries (tests/unit/parity.test.mjs compares both builds).
- Test pages are multi-file: `node tools/build-single.mjs --test --external`, with the web-only packs beside the page.
- Push only a commit whose clean checkout passes `node tools/build-index.mjs --check`, from a clean worktree.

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
