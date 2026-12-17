# Brief — guide12 (Earshot 1.2 player guide; lead, 2026-12-17)

You own docs/guide/** and docs/Earshot-Guide.pdf for 1.2. The guide is the PDF for players: what the tool does, how
to train with it, and the research behind each choice, with references and clickable links. Read first: CLAUDE.md,
the guide as it stands (docs/guide/guide.html, built by `python3 tools/build-pdf.py`, facts checked with
`python3 tools/build-pdf.py --facts --code <commit>`), docs/dev/PLAN-v1.2.md, docs/dev/DECISIONS.md (every 1.2 line),
the research notes docs/research/v1.2/R18-sudden-events.md, R19-calm-under-stress.md, R20-variation.md with their
read levels, and the M7 reviews in docs/dev/reviews/RV12-*.md and FRESH-12.md (their notes on the guide).

## Work
1. A new chapter on 1.2's theme, in the guide's confident, curious voice: sudden events (opt-in, Off / Soft / Full,
   kinds, the stop control, coping keys and notice-then-return), changing scenes (lead, swell, join, walk, switches),
   why (R18–R20, each claim worded at its source's read level), and what the app measures (Through, recovery).
2. The game layer: Wild Night, Storm, pressure runs, composure marks and surprises weathered (never streaks).
3. The Lab: Through, New places, the recovery meter, held-out conditions per player and what pooled exports can show.
4. The offline file and the web version: what the single file leaves out and why (the parity rule in plain words).
5. Updates where 1.2 changed things: Strange's "Accented voice" (B-13), simulated rooms in Far, Conversation's new
   exchanges and practice questions, the first-session size, credits and licences (music beds, other-language
   crowds, simulated rooms, event speech) from LICENSES-ASSETS.md, and new references from R18–R20.
6. Figures from simulated players only (never anyone's saves or screen), rendered in UTC.

## Acceptance
Every number and claim matches the code at the release candidate (`--facts --code <commit>` all pass); every
reference has a working link or DOI; no promised outcomes, no clinical framing, no section that opens with what
training cannot do; PDF metadata names the Chimera community, dates in UTC, CC BY-SA 4.0, no file:// links; the
Chimera link https://discord.gg/chmr is in the guide; repository-relative paths only; no quotes from any owner brief.
Progress notes: docs/dev/progress/guide12.md. Final reply to the lead: 20–30 lines.
