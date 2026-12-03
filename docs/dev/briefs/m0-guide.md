# Brief m0-guide — guide 1.0.1 (written 2026-12-03 UTC by the lead)

You own `docs/guide/**`. Read first: CLAUDE.md, docs/dev/CONTRACTS-v1.1.md §2 (what 1.0.1 changes in the app),
docs/dev/progress/guide.md (how the guide and its PDF are built and fact-checked), docs/research/v1.1/R10-papers-read.md
(§1 Brungart, §4 Whitton, §3 Cameron & Dillon, §8 its list of guide fixes with line numbers), R11-papers-fetched.md and
R12-papers-fetched.md (where the guide cites those studies), and RULES-style wording rules in CLAUDE.md.

Tasks (M0.6):
1. Correct every guide statement that the R10–R12 readings show to be wrong or second-hand: Whitton 2017 (median
   35 h against a 28-h goal, 30–60-minute sittings; the gain was about 25 % relative on sentences and digit streams,
   about 1.5 dB, single words did not improve; gone two months after play stopped; transfer followed the tracing game;
   Earshot's Seek copies only the search part at a much smaller dose; drop "known to us from a news release"), Brungart
   2001 (the ~40-point case is the same talker; cite it directly), Far (its in-game growth is growth in Earshot's own
   rooms, whose recorded noise recurs; the Lab is the listening evidence), Wright 2010/2015 (now read in full: the
   tested listen-only dose equalled the practice dose and came right next to it; Earshot 1.0's short interludes are a
   smaller dose), and any other line the notes flag.
2. Describe the 1.0.1 changes where the guide explains those exercises: options appear after the sound; after a miss
   the same mix replays with the words; Crowd with one other voice no longer goes below an even level (why: the
   quieter-voice cue, Brungart 2001); the near-twin's direction varies. Wait for the lead's message that the app
   builders are done before you check these against the code; meanwhile do task 1.
3. Version 1.0.1 and the date (UTC) on the title page and metadata; author metadata stays the Chimera community.
4. Rebuild the PDF with the guide's own build step, check every changed number against the code (list each check in
   docs/dev/progress/guide.md), keep links clickable. Wording: confident and curious, no stacked disclaimers, no
   section that opens with what training cannot do. Commit your paths only; do not push.

Reply when done with under 200 words: what changed, the PDF's page count, facts checked.
