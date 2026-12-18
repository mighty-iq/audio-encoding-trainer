# Progress: guide12 (Earshot 1.2 player guide; resumable notes; newest at the bottom; times UTC)

Owner: guide12. Owned paths: docs/guide/**, docs/Earshot-Guide.pdf, tools/build-pdf.py (only if the build needs it),
this file. Brief: docs/dev/briefs/v1.2/guide12.md; commit and file rules: docs/dev/briefs/v1.2/fix12-common.md.
Earlier guide notes (1.0, 1.0.1, 1.1): docs/dev/progress/guide.md.

## 2026-12-17 22:47 UTC — start
- `python3 tools/build-pdf.py --facts` on 6dc705b: 447 of 456 rows match; 9 changed (version, Home count, Exercises
  row, FC-05 floored dial, Conversation exchanges, weekly Lab rotation, Crowd tutorial, Repair examples, Lab range
  ends). Plan: read PLAN-v1.2, DECISIONS 1.2 lines, R18–R20, M7 reviews (guide notes), LICENSES-ASSETS; then write
  the new chapter, update chapters 2–9, re-shoot figures, rebuild FACTS against the newest `build` commit.

## 2026-12-17 23:23 UTC — full text draft (status: text done; figures next)
- Chapter 05 "Hold the thread" (new): the first seconds after a change (Hicks & McDermott 2024, Best 2018, Brungart &
  Simpson 2007, Zhang 2021, Nagle 2025); scenes that move for everyone (lead, swell, join, walk past, templates, place
  switches, change costs); opt-in surprises (kinds, WHO line, unlock, four-step opt-in, Soft/Full, levels re the voice,
  when, Table 5 the ladder, talkers react, Stop); after a surprise (timeline, tip, Say that again, Lean in, I heard my
  name, tension tap, breathing reset); research (R18 §1–§4, R19 §3–§7) and Table 6, the 1.2 bets.
- Chapters renumbered 05–09 → 06–10 (contents, kickers, cross-references); figures and tables numbered in order.
- Lab (06): twelve check-ins (Table 7), Through, the recovery meters, New places and held-out conditions, Story through
  surprises, the sixth diary question. Game (07): Wild Night and Storm, composure, surprises weathered, pressure runs,
  season surprises; level leaves out event, Storm and Wild Night trials. Chapters 1–4, 8, 9: Table 1, Table 2, fresh
  stretches and places, six modes (Storm row), plateau watch, offline file and parity, first session 3.8 MB, Crowd,
  Far (simulated rooms), Strange "Accented voice" (B-13), Repair examples, Echo mixed typed step (B-01), Conversation
  (133 exchanges, R17 readers), nine missions, data (three years, export fields), credits and 31 new references (one
  dropped again: Niles 2015, uncited after trims).
- FACTS: 610 of 611 match on the working tree (6dc705b + guide commits); the version row waits for 1.2.0.
- Layout: body 9.3 pt (was 9.4), exercise pages 8.7 pt (was 9) so each exercise fits one page; PAGES_OK (24, 56);
  draft PDF 53 pages, no nearly empty page, only Archivo and JetBrains Mono (a ✓ glyph had pulled in a fallback font:
  replaced by words).

## 2026-12-17 23:37 UTC — figures, proofreading, numbers after the fix round (status: waiting on fixT12's second pass)
- Figures (a5a4186): 14 re-shot from the simulated player of docs/guide/player11.mjs on the 1.2 app (captions and
  alt texts follow figures.json); two new ones from docs/guide/shots12.py, a Crowd set at Full with forced events:
  surprise-answer.png (the coping keys) and surprise.png (the timeline, the scored-apart line, the tension row, Stop).
- Proofread chapters 5, 6 and 7 as plain text. Fixes: the room getting louder rises 6 to 12 dB and stays within 10 dB
  of the voice (events.js jumpDb); the plateau watch quotes fixP12's 1.2 runs with the calibrated plan (about a third
  of true stalls, false alarms in under 5 % of improving exercises; requests.md 21:01 UTC) instead of the 1.1 runs; a
  change trial is planned easier by the cost for the share of words a change touches (2635577).
- Checked and unchanged: typed trials planned 71 to 75 % right and under 1 % below the floor still hold at half
  strength (fixP12's c5 runs: 0.711–0.742; 2 and 26 floor trials of about 95,000–99,000); Edge's 72 % is the plan's
  target; no text claims two surprises in one trial (C12-04).
- FACTS 611 of 612 on the working tree; the version row waits for 1.2.0. PDF 53 pages, clean apart from that row.
- Waiting on fixT12's second pass (DECISIONS 23:27 UTC): first launch straight into the Crowd how-to, a shorter first
  example screen, Stop surprises shown at once between trials, a Storm label in the trial header. Chapter 2's "first
  two minutes" and chapter 5's Stop paragraph may need words; figures only if a pictured screen changes.

## 2026-12-17 23:48 UTC — reference links, offline (the shell reaches only package registries and GitHub)
- One curl pass from the shell at about 23:37 UTC was refused by the network for every host (doi.org, PMC, NTRS and
  others); no more probing from the shell. The PDF's 135 unique link targets (196 annotations) are all https, every
  doi.org link has the form doi.org/10.xxxx/..., none is file://.
- 127 of 135 appear in docs/research/ as written; 3 more in another form (arXiv:1310.3174, PubMed 10589297, PMID
  26901263); Kuai 2005's doi:10.1038/nn1546 (1.1) is in R11 by citation only; the Chimera and CC BY-SA links are fixed.
  Two 1.2 links are not in the notes: Low et al. 2021's repository PDF (shura.shu.ac.uk) and Pearsons & Horonjeff
  1982 (ntrs.nasa.gov); both URLs appear as results of today's web searches, neither was opened. No WebFetch used.

## 2026-12-18 00:26 UTC — final (status: done; the version row waits for the release commit)
- Followed fixT12's second pass (626e812; requests 00:14 UTC) in add7c83: Start listening opens the first session,
  the tutorial's example labels (Crowd: the other voice's words), "its call sign (a name)", "pitch and tone" where
  the guide quotes the app, Turn on, Stop surprises on screen at once (a replay stops too), Wild Night and Storm
  texts, One Storm session. FRESH-12b L14 explained in chapter 5 (a667b00; requests 00:05 UTC).
- Figures re-shot on add7c83 (86ee728): 10 PNGs changed (Crowd's rings without metres, answer screens without the
  pre-pick line, the surprise trial now a car horn with Tyler, Seek traced again); captions and alt texts follow
  figures.json. shots11's Seek shot paused twice inside a full run and finished when run alone (the same shooter,
  through a wrapper outside the repository): a timing flake of the script, not of the app (a diagnostic trace on the
  same build finished).
- Facts: `python3 tools/build-pdf.py --facts --code` on a clean worktree of 86ee728: 625 of 626 match; only the app
  version row waits for 1.2.0. PDF 53 pages, 2884 KiB, fonts Archivo and JetBrains Mono only, 135 https link targets.
- Open for the lead: the cover and back page say 17 December 2026 (set the merge day at release, as for 1.1); the
  release build needs --pages-url/--repo-url/--guide-url; RV12-recheck N1 (the Surprises mark and Stop in sets that
  cannot hold one): the guide describes the intended rule; an uncommitted answerbox.js/css change (the coping keys'
  rule under the keys) may change Figure 12 slightly if it lands.
