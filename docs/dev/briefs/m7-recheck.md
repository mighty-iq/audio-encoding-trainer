# Brief m7-recheck — independent re-checks of fix round 3 (lead's plan; each section goes to one agent)

Each re-check runs on a frozen worktree of the fix round 3 freeze (the lead names the commit and path), edits nothing
there, writes its findings to `docs/dev/reviews/RV11b-<name>.md` in the live repository and commits only that file
(TZ=UTC, author Claude <noreply@anthropic.com>, last line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`).
Times from `date -u`. Severity: high = a ruling's target missed or a text false; medium; low. Reply in ≤ 20 lines.

## stimuli (the RV11-stimuli reviewer, resumed)
R14 with your own responders and new seeds: the strict memory responder (every other word of the item heard, prompt,
voice; most specific cue first), the call-sign-only responder (S11-02), the "answer-frequency" cue (S11-05), at the
default options and the six-option step, low- and high-variety profiles, weeks 1–4. Re-check S11-04, S11-09, S11-11,
S11-12, the budget (single file ≤ 31.0 MB, first session ≤ 3.6 MB compressed), recogniser pass on a sample of new clips,
packs ↔ manifest, train/probe separation, and that every clip a planned set draws is in a pack its gate loaded.

## science (the RV11-science reviewer, resumed)
R15: your hedging responders on real trials (two and three candidates, the options typed), and your held-out cases
(the lead already ran them: 98.3 % keyword decisions); R16: your non-learner vs improver runs with new seeds (median
levels at days 7/14/28/42/56; per-mark unsupported claims); the typed share in the learner sims; stage gates by
sitting; R7 beds share; every other number you checked in RV11-science.

## claims (the RV11-claims reviewer, resumed)
Every player-facing text changed since 07caae4 (`git diff 07caae4 <freeze>` over js/**, index.html, README.md,
docs/guide/guide.html): against the code and the research notes, as in RV11-claims; plus C11-01 … C11-11 fixed.

## code (the RV11-code reviewer, resumed)
H1: no pack loads after a set's first trial starts (planner sets, Daily minute, weekly, yardsticks, Lab), online with
packs held back and offline after a first visit; fixed sets identical across load states. M1: the year-long storage
test and its budget; L1–L7. Saves: 1.0.0, 1.0.1, 1.1-dev (07caae4) saves load without loss.

## fresh player C (a new agent that has never seen Earshot)
Only what a new player sees: the single test file with `?captions=1`, a phone profile (390×844, touch) and a
desktop profile (1366×768). Time from the first tap to the first scored trial in Seek, Far, Conversation, Repair and
Crowd; would a hearing player know what to do; anything confusing, cut off or broken.

## blind reader (a new agent)
Only /tmp/conv-blind/questions.json (no audio, no answers, no repository): answer every question with the option
that seems most likely from the question and options alone, and write the answers to /tmp/conv-blind/answers.json.
The lead scores them against /tmp/conv-blind/key.json (R17 target: ≤ chance + 0.05).
