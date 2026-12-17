# RV12-claims — Earshot 1.2 player-facing claims against code and research

Reviewer: independent (did not build Earshot). Snapshot: commit 1f874b8, frozen copy, nothing edited. Written
2026-12-17 17:23 UTC. Scope (docs/dev/briefs/v1.2/m7-reviews.md, RV12-claims plus the lean-launch additions): every
player-facing text added or changed since 1.1.0 (`git diff 94a6df8 1f874b8` over js/**, README.md, index.html), 1.1
texts whose truth 1.2 changed, the offline file's left-out text (tools/audio/single_subset.mjs) and the README. The
guide (docs/guide/) is rewritten after the reviews: only what in it is now wrong is listed, at the end.

Evidence: the code behind each number; PLAN-v1.2, CONTRACTS-v1.2, DECISIONS; docs/research/v1.2 R18, R19, R20 with
their read levels. Method: reading, plus Node runs on the real data through tests/sim/load.mjs and tests/sim/learners.mjs
(scripts kept outside the repository; trials tagged from the plan's times, no render, as tests/sim/surprise.mjs does):
(a) Soft: 6 simulated players × 8 days, rungs 1–2; Full: 10 × 8 days, rungs 1–5; (b) planned against delivered events:
10 players × 21 days, Full, rungs 1–5; (c) rung 5: 6 players × 14 days; (d) pressure runs: 30 runs per exercise, and
one per mode; `node tools/audio/single_subset.mjs --json`. No browser runs.

Severity: high = a text says something false in a condition that comes up in normal play; medium = false only in a
narrower condition, or misleading; low = polish.

**Counts: high 3 · medium 9 · low 18 (30 findings).**

## High

**C12-01 (high) — Soft says surprises never sound over the words that count; they do, on almost every Soft event trial.**
- js/ui/surprise.js:82 — "Gentler surprises, from the side, never over the words that count, at most 3 dB louder than
  the voice. A good place to start."
- Why: rungs 1–2 (`over: 0`, js/engine/events.js:61–62) only keep the *onset* off a scored word: it lands 100–300 ms
  before one (events.js:75, :367–381), and the sound then runs on for 0.15–15 s (P.DUR, events.js:70–71), so the next
  scored words fall under it and are tagged `during` (events.js:475–478). Simulation (a), Soft: share of scored slots tagged
  during — Crowd 0.87–0.89, Far 0.61–0.63, Repair 1.00, Conversation 0.28–0.30; trials with at least one scored word
  under the sound — Crowd 100 %, Far 99–100 %, Repair 100 %, Conversation 28–30 %. R18 §8.7 asked rungs 1–2 not to
  overlap scored words; the code does not do that, and the text follows the note, not the code.
- Suggested: change the placement (end the sound before the scored word on rungs 1–2), or say what happens: "Gentler
  surprises from the side: they start just before a word that counts, never on it, though the sound may run on over
  it; at most …".

**C12-02 (high) — "dB louder than the voice" is measured against the whole mix, not the voice.**
- js/ui/surprise.js:82 "at most 3 dB louder than the voice"; :83 "up to 10 dB louder than the voice".
- Why: the renderer sets each event's loudest 0.4 s relative to the mix's output active level, `g = db2g(c.outDb +
  db)` (js/audio/render-events.js:239; header :7–8). The engine's caps are meant "re speech" (events.js:56–58 P.CAP) and
  R18 §5.1 sets them re the speech active level (Soft +3, Full RMS +10). Where the maskers are as loud as or louder
  than the voice the event is that much louder than the voice: in Crowd the planned mix (parts and beds of the spec,
  power-summed) sits a median 3.2 dB above the voice and 12.3 dB at the 90th percentile (the other voice 12 dB louder),
  so a Soft event at its cap is about 6 dB above the voice in the median Crowd trial and up to about 15 dB, a Full one
  up to about 22 dB (the −5 dBFS peak cap still holds). Far, Repair and Conversation sit near the voice (median 0.0–0.5
  dB). The Lab's Through check plays its sounds at +4 dB re the mix for every player, Soft included
  (js/lab/probes-12.js:33–39), with the voice tracked below the other voice (track start −9 dB: about +13 dB re the voice).
- Suggested: level events against the target's active level as R18 §5.1 asks (and keep the text); failing that,
  "at most 3 dB louder than everything else you hear together", and cap Through at the player's mode.

**C12-03 (high) — the opt-in says surprises never come in the Lab's check-ins; two check-ins play them.**
- js/ui/screens/surprise.js:33 — "Where: Crowd, Conversation and Repair once Crowd is ready, Far once Far is ready.
  Never in tutorials, the Lab’s check-ins or the daily minute."
- Why: Through (js/lab/probes-12.js:141–157, its own due card: js/lab/schedule.js:175–201) and Story through surprises
  (probes-12.js:418–431, in the weekly rotation: schedule.js:34) play sudden sounds to every player with Surprises on.
  R19 §6.4 rule 1 allows a held-out event check the player chooses; the opt-in text has to say it exists.
- Suggested: "Never in tutorials or the daily minute. In the Lab, two check-ins use them (Through and Story through
  surprises), and each says so before it starts."

## Medium

**C12-04 (medium) — "now and then two at once" never happens.**
- js/ui/surprise.js:83 — "…sudden, sometimes over the words that count, now and then two at once…".
- Why: a second event starts no earlier than 0.5 s after the first ends and 2.5 s after its onset (events.js:414,
  `from = on.at + max(P.T.second, dur + 0.5)`; onset() rejects earlier times). Simulation (c): 0 trials with two events in
  665 rung-5 event trials of Crowd and Far (their items are too short for a second one); Repair has one scored word, so
  never a second anchor, and Conversation placed no event at all at rung 5 (C12-09).
- Suggested: "now and then two in one trial" (and check that it can happen), or drop the clause.

**C12-05 (medium) — "noticing it scores": nothing scores it.**
- js/ui/screens/surprise.js:127 "…tap “I heard my name”: noticing it scores."; js/ui/eventview.js:119 "Noticing it
  scores: tap “I heard my name” next time."
- Why: the notice is logged (trial row column `notice`, js/engine/migrate.js:27–29, :118; set record ev.notice,
  events.js:591–603), shown once in the feedback line (eventview.js:118) and in the playtest report; no screen counts it
  and no score, mark, level or meter uses it. R19 §8.4 asks that "the score rewards noticing it".
- Suggested: show it ("Names noticed: 2 of 3" on the results card: the set record has the counts), or reword: "noticing
  it is part of the skill: the feedback tells you whether you caught it."

**C12-06 (medium) — the unlock rule is described three ways; two are wrong.**
- js/game/screen-pressure.js:33 — "Surprises open for a kind of place after your first week there, once your level is
  confirmed."; js/ui/screens/surprise.js:144 — "Crowd, Conversation and Repair opens after three training days there and
  your first week (N of 3 days so far)."
- Why: events.js:118–126 ready(): the family's head exercise (Crowd for Crowd, Conversation and Repair; Far for Far) has
  at least 3 training days, and the player's first trial anywhere (state.first, js/engine/stage.js:281) is at least
  7 days old. No level is checked, the week is not "there", and days of Conversation or Repair do not count toward the
  Crowd family (the "N of 3" counts Crowd days). Step 1 of the opt-in ("once Crowd is ready") is the accurate one.
- Suggested: "Surprises open in Crowd, Conversation and Repair after three days of training in Crowd, and in Far after
  three days in Far, once a week has passed since your first session." and "(N of 3 days in Crowd so far)".

**C12-07 (medium) — Path and Free get no surprises, no scene changes and no working pressure run.**
- js/ui/screens/surprise.js:33 (where), :142 "They come in your next … set.", :197 "For everyone, surprises or not:
  once your level holds, the scene starts to move."; js/game/screen-pressure.js:60 "after the first two trials every
  trial has a surprise".
- Why: Path and Free sets have no schedule (stage.js:189–191), and both events.begin (events.js:180) and scene.begin
  (js/engine/scene.js:148) need one. A pressure run starts in the profile's mode (js/game/ui.js:280; js/ui/session.js
  start), so in Path or Free it plays without a single surprise and can never count ("This run had no words after
  surprises to score"). Run (d): 12-trial pressure runs held 7 event trials in Edge, Focus and Variety, 5 in Storm,
  0 in Path and Free.
- Suggested: say where they come ("in Edge, Focus, Variety and Storm sessions; Path and Free stay as they are"), and run
  pressure runs in Edge whatever the mode (code).

**C12-08 (medium) — Far's noise is no longer "mixed fresh for every trial".**
- js/ex/far.js:39 — "The noise is mixed fresh for every trial: a babble of other talkers, a synthetic noise … and, on
  about half the trials, a stretch of a real recording …, so no background repeats exactly."
- Why: 1.2 A3 keeps the place between trials unless a switch comes: the same recording continuing where the last trial
  left it, the same babble talkers, synthetic noise and tilt, and Far's room (js/engine/items/data.js:299–336, :363–364;
  flow.js:194; scene.js:210–221). The switch chance starts at 1/8 (scene.js:58 SW_START) in every scheduled set of at least
  20 trials of Crowd, Far, Strange voices and Repair (scene.js:59 SWX), so about 7 in 8 consecutive Far trials share their
  background at first.
  (README.md:22 keeps the 1.1 bullet "noise mixed anew for every trial" under "What's new in 1.1".)
- Suggested: "The background is a place that holds for a run of trials and then changes, more often as you get used to
  changes: a babble of other talkers, a synthetic noise …, and in about half of the places a stretch of a real recording …".

**C12-09 (medium) — the stated surprise rates are not what a Full player gets at higher steps.**
- js/ui/surprise.js:89 — "In a surprise set, 25 %, 40 % or 60 % of the trials after the first two carry one; one set in
  5 has none."; js/game/screen-pressure.js:60 — "after the first two trials every trial has a surprise".
- Why: a planned event is dropped when the trial could not hold the accuracy floor with the event's planned cost
  (flow.js:228–231) or no onset fits (events.js onset()). Run (b), share of eligible trials that carried an event:
  Crowd 29–34 % at rungs 1–3, 25–27 % at 4–5; Far 22–41 %; Repair 40/35 % at rungs 1–2, 15–17 % at 3–4, 4 % at 5;
  Conversation 41/29 % at 1–2, 12–13 % at 3–4, 0 of 77 planned at 5. Pressure runs, rung 1 (run d): Crowd 83 %, Far and
  Conversation 90 % of the trials after the first two.
- Suggested: "up to 25 %, 40 % or 60 % … (fewer when a trial is already at your limit)" and "nearly every trial after
  the first two"; and for RV12-science, whether Conversation and Repair should ever reach a step where no event fits.

**C12-10 (medium) — dose blocks are counted in days, the texts say sessions.**
- js/lab/schedule.js:195 "You finished a block of N sessions with surprises."; :198 "Next Through check after N more
  sessions with surprises (k of n in this block)."; js/game/record.js:194 "You finished a block of N surprise sessions."
- Why: js/engine/composure.js:41–48 noteDay counts sitting days with at least one event trial; a second surprise session
  on a day adds nothing, so the count visibly stalls for players who train twice a day.
- Suggested: "days with surprises" in all three.

**C12-11 (medium) — README: the offline file is described as complete.**
- README.md:9 — "Offline file: `earshot.html` (one self-contained file; open it in any modern browser, phone or desktop)."
- Why: 1.2's file leaves out conversation2, music, rooms2 and scenes, 4 MB of sound (tools/audio/single_subset.mjs;
  DECISIONS 2026-12-11 01:06 UTC: the file "says so plainly"); the README, the first thing a downloader reads, does not.
- Suggested: add "To fit in one file it leaves out the Conversation exchanges added in 1.2, the music beds, the
  simulated rooms and the party and bar scenes (4 MB of sound); the web version has them."

**C12-12 (medium) — README describes 1.1 as the current version.**
- README.md:12–30 ("What's new in 1.1" only), :57–61 "Edge (default), Path, Variety, Focus and Free modes share one
  learner record", nothing on surprises.
- Why: Settings lists Storm as a sixth mode (js/ui/screens/settings.js:14); 1.2 adds opt-in surprises (Soft/Full,
  per-kind switches, the stop control, the "leave this off" line of R19 §6.4 rule 6), scene changes for everyone, Wild
  Night, pressure runs, composure marks, and three Lab check-ins (Through, New places, Story through surprises).
- Suggested: a "What's new in 1.2" section with those items and the WHO line; "Edge (default), Path, Variety, Focus,
  Free and Storm".

## Low

- **C12-13** js/ui/surprise.js:184 (screen-reader text of the stop control) "Nothing else changes." — the stop also steps
  the surprises down one step at the next set (events.js:149–155, why 'stop') and a stopped pressure run does not count.
  Suggested: "Ends the surprises for the rest of this session; the next ones start a step gentler."
- **C12-14** js/ui/screens/surprise.js:127, :196 — "Now and then at Full, someone calls your call sign":
  the own call sign comes only once Full reaches the mixed step (callout is in LADDER[4–5] only, events.js:64–65; notice
  and key need it, :395, :432). Suggested: "At Full, once surprises reach their mixed step, now and then …".
- **C12-15** js/ui/surprise.js:30 — "The noise steps up and stays up." Event jumps last 2–5 s (events.js:71, :357–359)
  and fall back in 0.3 s (render-events.js:484–486). Suggested: "The noise steps up for a few seconds."
- **C12-16** js/ui/trialview.js:213 — "Again: the words after the surprise…". "Say that again" replays the whole trial
  without the event, every other sound 3 dB down (events.js:440–455). Suggested: "Again, without the surprise…".
- **C12-17** js/ui/surprise.js:82 — Soft "from the side" holds with headphones only; in a mono mix events are panned
  (render-events.js:221–225) and a phone speaker has no side. Suggested: "(with headphones, from the side)".
- **C12-18** js/ui/eventview.js:108 — the tip "…then where (in front of you), then the words" also shows on speakers,
  where all voices share one place (R18 §8.3: mark the target by voice). Suggested: drop "then where" on non-spatial trials.
- **C12-19** js/ui/surprise.js:94 "The Lab’s check-in shows your own answer."; js/lab/schedule.js:195 "so it shows whether
  finding the voice again carries over"; js/game/record.js:194 "it shows whether this carries over" — one Through run has
  a wide interval and runs come once a block (R18 §6.3: four runs a period → 4.9 dB smallest change). The bet sentence is
  R19 §6.5's own wording; only the second needs a name and a softer verb. Suggested: "The Lab's Through check measures it
  with sounds you never train with" / "it tests whether …".
- **C12-20** js/ex/missions.js:53 — "Asking for the lost piece keeps the rest of what you heard." No finding in R18 or R19
  supports it (R18 §8.8 and R19 §8.3 propose it as design). Suggested: delete it from `why` (the `what` already says to ask
  only for the lost bit), or "That is the real-life version of Say that again."
- **C12-21** js/game/season.js:203 — "This season’s surprises: … come more often than the others." The weight applies only
  among the kinds of the player's current step (events.js:263 pickKind); a featured alarm, shout or name never comes at steps
  1–3 or at Soft. Suggested: "… come more often than the others once your surprises include them."
- **C12-22** js/game/screen-wild.js:76, :86; js/game/ui-home.js:181; js/game/wild.js:129; js/ui/screens/home.js:17 — "The
  same night for everyone this week": stops, seeds and slots are shared; the sounds differ by player (held-out beds and
  rooms, own difficulty and kinds) and by build (Wild Night stops are made outside the fixed-pack scope,
  js/game/core.js:272–275, so the web build plays packs the offline file lacks; the night's code omits the data version,
  wild.js:55–60). Suggested: "the same stops and switches for everyone this week".
- **C12-23** tools/audio/single_subset.mjs:54–55 with tools/audio/pack.py:80, js/ui/screens/exercises.js:62 — the left-out
  text says "the synthesised rooms" where Far's feedback says "a simulated room" (js/engine/items/far.js:176) and
  LICENSES-ASSETS.md "simulations, not measurements"; on the Conversation card it also lists music beds, rooms and scenes,
  while the Crowd, Echo and Far cards, which lose those, say nothing. Suggested: "the simulated rooms"; per card, only
  what that exercise lacks.
- **C12-24** js/ui/screens/results.js:84 — "Surprises in this set: N." counts trials with an event (events.js:600, R.length)
  while the news line "N surprises weathered in this set" counts events (js/game/composure.js:168). Suggested: "Trials
  with a surprise: N."
- **C12-25** js/ui/eventview.js:118 — "You heard your name, Juniper and went back to the voice. Noticed." The return is not
  measured (only the tap), and a comma is missing. Suggested: "You heard your name, Juniper. Noticed."
- **C12-26** js/ui/surprise.js:156 — "Your soft setting applies there too." Elsewhere the modes are "Soft" and "Full".
- **C12-27** js/lab/probes-12.js:316 — "How many more words you catch by the last of 16 sentences …": the result is in
  percentage points (unit 'points', "+N pts"). Suggested: "How many points more of the words you catch …".
- **C12-28** js/ui/surprise.js:89 — "one set in 5 has none": "one set in five".
- **C12-29** js/game/storm.js:16 (and settings.js:14) — "the place switches between trials (on half of them, or on every
  one …)": only in Crowd, Far, Strange voices and Repair, in sets of at least 20 trials (scene.js:59 SWX, :154); Storm in
  Conversation and Echo mixes swells only. Suggested: "in Crowd, Far, Strange voices and Repair the place switches …".
- **C12-30** js/lab/screen-12.js:72 — "one player usually needs several hundred such words": at Soft, Crowd, Far and Repair
  event trials yield almost no `after` words (0.00–0.02 of scored slots in run (a); Conversation 0.03–0.09), because the
  sounds outlast the short items; a Soft player who trains Crowd may never leave "measuring". For RV12-science (F2);
  text: "… mostly from Conversation and from louder surprises, where the talker pauses."

## Checked and consistent (no finding)
- howOften's numbers come from events.js P (RATES 0.25/0.4/0.6, NONE 0.2, FIRST 2); the caps 3 and 10 from P.CAP and
  LADDER (their reference: C12-02). The sample plays the first switched-on kind of LOUD (a horn) at the mode's cap over a
  voice with the bed 15 dB down, at the same −20 dBFS output as training, so "the loudest one" holds in absolute level.
- No air-raid kind, explosion, gunfire, scream or eating sound among the kinds (events.js:49–51); the event pack's ten
  shout phrases are greetings and calls ("over here", "excuse me coming through").
- Ladder: up after 12 event trials at ≥ 62 %, at most a step a day; down on stop, tension (mean of 3 taps ≥ 2.5), misses
  or a set left early (events.js:145–162): matches the opt-in line and the results card's reasons.
- Briefing, WHO and BET lines follow R19 §6.4 rule 6 and §6.5; no treatment or calm promises (searched).
- Composure: 120-word windows, 5-point steps, z 1.645, two windows on two sitting days, half credit after a coping action,
  the 90 % band (composure.js P; DECISIONS 2026-12-11 00:17). Pressure: targets −5/0/+5 points around the share after
  20 words (engine composure.js P.PRESSURE); one counted run a sitting day; stopped or partial runs never count.
- Wild Night: switches p = 1/2, target 0.8, learn:false, opens after the measuring week, surprises only for players who
  opted in, met kinds, at most their step (js/engine/wild.js). Storm: 1/2 or 1 per set, past the first stage, no level.
- Lab: Through notes (held-out kinds, 50 % rate, 14 + 14, practice and two baseline runs, then one per block); meter
  verdicts (14-day periods, 150 words, 98 % bound on two looks a week apart: js/lab/recovery.js P); the Story-through-
  surprises study note (R18 §1.4, a preprint read at methods and results: 84.9 vs 83.1 %, a remark about every 11.5 s).
- Export keeps tension taps out unless ticked (js/lab/export.js:218). No count of days in a row in any 1.2 text; the
  Lab's "two weeks running" is a two-look rule. Chimera lines on the Wild Night card and share text repeat the 1.1 forms.
- Missions "Hold the thread": capture for about a second and faster re-locking by voice match R18 §1.1, §1.2, §2.2.
- Left-out text: four packs, 3.98 MB → "4 MB", 287 clips; `single_subset.mjs` reports the cut consistent.

## Guide: statements 1.2 makes wrong (docs/guide/guide.html)
- :185 "The downloaded file carries every sound" (it leaves out four web-only packs) and "a first session takes about
  3.5 MB" (3.84 MB: DECISIONS 2026-12-17 16:54).
- :67, :284 "Five modes" (six, with Storm).
- :662, :665 "nine check-ins", Table 5 (twelve: Through, New places, Story through surprises); :695 the rotation list
  (adds New places and Story through surprises).
- :676 the Diary's "Five quick questions" and :647 "four specific situations … plus one overall rating" (a sixth item,
  'sudden', outside the five-item average: probes-12.js:470–475).
- :133, :148, :274, :416 "mixed fresh / anew for every trial" (A3 keeps a place across trials in Crowd, Far, Strange voices
  and Repair; Echo :508 and Conversation :604 still hold).
- :275 "With two or three other voices" (while the switches dial is between 0 and 1, from the first set, Crowd plays at
  most two: DECISIONS 2026-12-11 00:51).
- :809 "about a year of daily play" (store v3 budgets three years: js/core/store-merge.js:79) and the 1.0 → 1.1 save line.
- :450 and the Strange section's condition label "Other-language model voice" (the app now says "Accented voice":
  js/ex/strange.js:21).

## Notes for the other reviewers
- RV12-code / safety: C12-02 (event level reference; Through at +4 dB re the mix for Soft players), C12-07 (Path/Free
  pressure runs without events); eventview.js:116 looks for `own` on meta.ev.list entries, which never carry it, so the
  missed-name line never shows its time; 40 % of sirens are slow wails (events.js params, u < 0.4) where R19 §6.4 (2)
  prefers two-tone and yelp [an inference in R19].
- RV12-science: C12-09 (delivered against planned rates by rung; none at rung 5 in Conversation), C12-30 (`after` words at
  Soft), C12-04.
