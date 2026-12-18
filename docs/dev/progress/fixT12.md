# fixT12 — M7 fix round, texts, screens, two-minute start, README (times UTC)

Brief: docs/dev/briefs/v1.2/fixT12.md; rules docs/dev/briefs/v1.2/fix12-common.md; rulings DECISIONS 2026-12-17
17:37, 17:48, 18:29 and 18:39 UTC. Files: js/ui/screens/** (not play.js's Pause sheet), js/ui/eventview.js and the
other shell views (not js/ui/surprise.js, js/ui/session.js), css/**, js/ex/**, js/game/ui-home.js, js/game/screen-*.js,
js/game/wild.js and js/game/storm.js (texts and the test build's unlocks), README.md, and their browser tests.
Screenshots under /tmp/fixT12/ (never in the repository).

## 2026-12-17 18:43 UTC — start
To close: RV12-claims C12-03, C12-06, C12-07, C12-08, C12-11, C12-12 and the low items in my files; RV12-play H4, M4,
M5 and the low items in my files; FRESH-12 M1, M3, M4, M8, M9, M10, M11 and the low items in my files; RV12-code L2.
Shared files: js/ui/surprise.js and js/game/screen-pressure.js (fixE12 has edits there): asked in requests.md
18:43 UTC; texts there wait for fixE12's word. Unowned text lines (record.js, season.js, pack.py): asked the lead.

Plan (in order):
1. H4 layout: event trials at 360×640, 390×844, 640×360, 1366×768, light and dark (nothing under the keys, no
   overlap, Next visible); an event trial in the layout suite with an overlap check.
2. FRESH-12 M1 (careful reader to the first scored Crowd answer within 1:50, phone and desktop), M10 (tutorial: time
   to read before the sound, one replay before answering), L1, L3, L4.
3. FRESH-12 M11 (opt-in about 250 words, briefing within 20 s), C12-03/M4, C12-05, C12-06, C12-07, C12-14, L7.
4. Coping keys explained once (RV12-play M5, FRESH-12 M4), status lines (C12-16), timeline marks (FRESH-12 M3),
   summary lines (FRESH-12 M8, C12-24), eventview lows (C12-18, C12-25, L2, L4, L5).
5. FRESH-12 M9 (test builds open Wild Night and Storm; Home rows say when and why locked), C12-22, C12-29, L14.
6. Far's text (C12-08), Missions (C12-20), breathe (L9), trialaudio stop (L1), Settings targets (L3), README.

## 2026-12-17 20:05 UTC — closed so far (commits; the check that shows each)
- RV12-play H4 (db6bd73, 9ad5f2f): content-sized words row, scroll under a pinned Next, event feedback compacted and
  reordered on phones, coping keys in the extras row. tests/e2e/shell_evlayout.py 166/166 (no overlap of any text
  block, key or button; Next on screen; the answer state never scrolls) at 360x640, 390x844, 640x360, 1366x768, light
  and dark; screenshots looked at (worst case: a long review, a missed call sign and the tension tap fit 360x640).
- FRESH-12 M3 (labels "word ✓" / "word · missed", ink, second row where they meet), M4 + RV12-play M5 (first-time key
  notes, status lines; C12-16), M8 + C12-24 (Results tally as composure), L5, L6 (event trials wait for Next), L11.
- FRESH-12 M1 + M10 + L1 + L3 (db6bd73): Crowd tutorial in five steps, reading lead, one Listen again. Careful reader
  (FRESH-12's model, real time over HTTP): phone 1:47, desktop 1:48 (was 2:09, 2:14); shell_twomin12 models 100 s.
- FRESH-12 M11 + RV12-code L2 (3d69d22, 977d151, db6bd73): opt-in in four steps; 295 words with labels, 220 prose
  (773 before); briefing about 60 words. shell_twomin12 checks the counts (25/25).
- RV12-claims C12-03, C12-05, C12-06, C12-07, C12-08, C12-11, C12-12 (a059b2f README), C12-14, C12-16, C12-18,
  C12-19 (BET, record.js), C12-20, C12-21, C12-22, C12-23 (per-card left-out lines; single_subset.mjs ex), C12-24,
  C12-25, C12-29; RV12-play M4, L1, L2 (tension half), L3, L4, L5, L6, L7, L9; FRESH-12 M9 (002fb61: test builds
  open Wild Night and Storm; Home rows say when and why), L4, L7, L14, L15, L17 (Home; composure.js asked of fixL12).
- fixE12's requests: trialview dropEvents (Pause › Stop surprises), kindsNote on the kinds step and in Settings.
- My error: 320e578 carried two requests lines stamped with a local clock as UTC; corrected in aee399b; the lead
  must fold 320e578 before pushing (privacy check refuses it). Times now come from `date -u` into a variable.

## Not mine / asked
- FRESH-12 L8 (a "surprises on" chip, play.js) and L10 (pressure set title, pressure.js): asked of fixE12.
- FRESH-12 L2 (trial header wording: engine dials.js/stage.js), RV12-play L10 (planner, Far's rung-1 kinds): engine.
- C12-13, C12-15, C12-17, C12-26, C12-28, C12-04: done by fixE12 in js/ui/surprise.js; C12-10/19/27/30 in js/lab by fixL12.

## 2026-12-17 21:12 UTC — final checks (on 15aff56 and later)
- Browser, shell: shell_evlayout 166/166, shell_twomin12 25/25, shell_layout 549/549, shell_m0 56/56, shell_m12 47/47,
  shell_fix3 32/32, shell_fix4 94/94, shell_m4 73/73, shell_open 40/40, shell_packs 76/76, shell_round1 117/117,
  shell_round2 44/44, shell_session 80/80, shell_ui 32/32 (expected warnings only).
- Other owners' suites: ex_a_tutorial (and --miss), ex_a_layout, ex_b_tutorial, ex_b_layout, ex_b_map, ex_b_own,
  ex_b_sound, ex_b_trace, ex_conv, game_all: pass; ex_b_crowd failed once on a timing check under load (3.95 s cold
  prepare, limit 3 s) and passed alone (2.1 s): unrelated to these changes (Seek's audio scene).
- Unit: exa-views, ex-fix3, ex-fix4, ex-seek-fix3, engine-m0, game-*, core.loader, core.session-store, parity: all pass
  (135); the full suite was not finished in this round (the machine was loaded; engine-scene had one failure from
  fixE12's work in progress at the time).
- Two-minute start on the release single file built from 579d0aa (file://, FRESH-12's careful-reader model, real time):
  phone 1:46.9, desktop 1:45.9.
- Opt-in: 295 words with every label (220 of prose) on the default path; briefing 69 words with headings.

## 2026-12-18 00:43 UTC — second pass (FRESH-12b, then RV12-recheck N1)
- H1 + M1 + M2 + L1–L4 (626e812): "Start listening" opens the Crowd how-to on first launch; shorter example screen
  (only the blue voice's words labelled), no "Next:" lines after an example or on the end card, a step strip, no
  replays after a fully right practice, Crowd's rings without metres, no pre-pick answer line on touch ("Keys 1–4, top
  row first." on a desktop). FRESH-12b's model (my script counts about 10 % more words than theirs), release file:
  first scored answer phone 145.6 → 87.0 s (554 → 331 words), desktop 173.5 → 100.7 s (662 → 384 words).
  shell_twomin12 now measures it that way (27/27: phone 88.2 s, desktop 99.7 s; reading lead measured in the page).
- M3 (626e812): Stop surprises shown at once, a tap during a replay stops it and drops the surprise. M4 (626e812):
  one Storm session from Storm's list (session.start opts.only), "Storm" tag in the bar.
- Lows (626e812, 0a8dcce): L6 "Next skips it.", L7 retry rule, L9 sample names both strengths, L10 "pitch and tone",
  L11 "Turn on" and Through explained, L12 Home cards of listed families marked, L13 coping rule under the keys (only
  on screens taller than 700 px), L14 "All eight on, gentlest first", L15 "…without the surprise", L16 Wild Night
  texts, bar and skip sheet, L17 Storm text. Kept: L5, L8 (DECISIONS).
- RV12-recheck N1 (dd2c080): the mark, the between-trials stop and Pause's stop only in a set with a surprise plan;
  results.js offers the next set's stop only in a session whose sets have held a plan.
- Checks: shell_fresh12b 22/22 (new: M3, M4, L6, L13, L15, L16, N1), shell_evlayout 166/166, shell_layout 549/549,
  shell_twomin12 27/27, shell_surprise 253/253, shell_surprise_m7 64/64, shell_fix4 94/94, shell_m0 57/57, shell_m12
  47/47, shell_fix3 32/32, shell_open 40/40, shell_srcdoc 17/17; ex_a_tutorial (and --miss), ex_b_tutorial pass; unit
  exa-views, ex-fix3, ex-fix4, engine-m0, engine-items-m2, engine-conv-view, ex-voices-packs: 45/45.
- Figure 12 (surprise-answer, 390×844) needs no re-shoot: the rule line is its own paragraph now, same text, same
  style, still shown at that height.
