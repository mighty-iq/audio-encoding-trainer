# Progress: guide12 (Earshot 1.2 player guide; resumable notes; newest at the bottom; times UTC)

Owner: guide12. Owned paths: docs/guide/**, docs/Earshot-Guide.pdf, tools/build-pdf.py (only if the build needs it),
this file. Brief: docs/dev/briefs/v1.2/guide12.md; commit and file rules: docs/dev/briefs/v1.2/fix12-common.md.
Earlier guide notes (1.0, 1.0.1, 1.1): docs/dev/progress/guide.md.

## 2026-12-17 22:47 UTC — start
- `python3 tools/build-pdf.py --facts` on 6dc705b: 447 of 456 rows match; 9 changed (version, Home count, Exercises
  row, FC-05 floored dial, Conversation exchanges, weekly Lab rotation, Crowd tutorial, Repair examples, Lab range
  ends). Plan: read PLAN-v1.2, DECISIONS 1.2 lines, R18–R20, M7 reviews (guide notes), LICENSES-ASSETS; then write
  the new chapter, update chapters 2–9, re-shoot figures, rebuild FACTS against the newest `build` commit.

## 2026-12-17 23:40 UTC — full text draft (status: text done; figures next)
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
