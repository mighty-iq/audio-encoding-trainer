# PLAN v1.2 — "Hold the thread" (approved: the owner's go 2026-12-10 21:59 UTC, no board answers, so every
# recommendation stands; lead, 2026-12-10)

Research: docs/research/v1.2/R18-sudden-events.md, R19-calm-under-stress.md, R20-variation.md; the 1.1 backlog in
docs/dev/PLAN-v1.2-backlog.md. Section references (R18 §8.4 …) point into those notes.

## 1. Concept
Real loud places do not stand still. The crowd was already talking when you came in, it swells, someone joins,
someone walks past, a siren goes by, a tray of dishes hits the floor, someone calls a name. Earshot 1.1 trains
listening in scenes that start fresh and stay steady for each trial. 1.2 trains holding on to a voice while the
scene changes and finding it again after a surprise, which is the owner's ambulance example, and it measures that
as a recovery cost with an interval. That cost is checked on surprises the player never trained. Surprises are opt-in and graded on five axes. They are never
loud enough to startle, and they come with a way to act (ask again, lean in) and with composure marks. More variety goes
where research says it pays: kinds of scenes, music and other-language crowds, more rooms. Extreme variety is
a weekly Wild Night and an opt-in Storm, not the default.

## 2. The owner's hunches against the research
- **More variation: kept, aimed.** More talkers do not help (2 vs 6 trained equally, R20 §1). Variety pays in kinds of
  scenes and maskers, and in changes inside a trial; real listening also needs the settled second that 1.1 never
  gives (R20 §4).
- **A mode with extreme variation: changed.** Random schedules help in the lab (effect size 0.75–0.92) but not
  reliably in applied settings (0.23–0.34), and constant change removes what makes listening work after the first
  second (R20 §5). So: a weekly Wild Night that is the same for everyone and an opt-in Storm for advanced players,
  not a default mode.
- **Self-regulation and staying calm: changed.** Performing while aroused is well supported (pressure training
  g = 0.67); feeling calm is not (reappraisal d = 0.14–0.23, no change in physiology; breathing works only while
  you do it) (R19 §3–§4). The skill is "keep hearing through surprises". Calm support stays light: a briefing,
  breathing between sets, a one-tap tension label, composure marks.
- **The ambulance: kept, as one event kind among eleven.** A close siren is 30–45 dB above speech and stops real
  conversation (R18 §4). What can be trained is finding the voice again within the next second or two (d ≈ 1–1.6 on
  the next item in the closest studies, R18 §1.1), so events sit at −10 to +15 dB relative to speech, and the talker
  pauses through the loudest part.
- **Standing hunches (interleaving, variability):** change kinds enter blocked, then in runs, then interleaved, like
  1.1's live dials. Surprise kinds, timings and rates stay unpredictable, because expectation, not familiarity,
  shrinks the cost (R18 §3.1).

## 3. Parts

### A. Changing scenes (for everyone)
- A1 **The others were already talking** (masker lead 0.3–3 s, mean ≈ 1 s, drawn per trial; the model learns its
  offset) — R20 V1. Roved from the first week so that lead time is never a cue.
- A2 **The crowd swells** (+4 to +10 dB for 0.5–2 s), **a talker joins** (0.5–1.5 s into the sentence), **someone
  walks past** (headphones; ≤ 30°/s) — R20 V2–V4. Each enters like a 1.1 live kind: blocked, then runs, then mixed,
  after an exercise's level has held for two training days; one new kind per training day; per-kind opt-outs.
- A3 **Scene switches** — a switch-probability dial 0, 1/8, 1/4, 1/2, 1, constant within a set; at most three
  talkers while switches are on (R20 V5; Brungart & Simpson 2007).
- A4 **Templates that vary** — Crowd's "who to report" shown after the audio on some trials; the key word anywhere
  (R20 V7).
- A5 Words heard less than about 1 s after a change carry a change cost in the learner model, so changes never look
  like lost ability (R20 §5.4).

### B. Surprises (opt-in)
- B1 **Event library, synthesized at render time** (no download): siren wail, yelp and two-tone, passing with Doppler
  and distance or switched on nearby; car horn; alarm beeps; impacts (dishes, a door); a cheer or laugh burst built
  from babble; a raised call or shout from a cast voice; a non-target call sign called out; a scene jump (the bed
  rises 6–12 dB). Not used: air-raid or civil-defence wails, explosions, gunfire, screams, eating sounds. At least
  three kinds (bark, bicycle bell, phone chirp) are held out for the Lab only (R18 §8.2, R19 §6).
- B2 **Engine rules**: events are their own stem, outside the output normalisation, so speech never gets quieter
  because an event plays; event peaks at most +15 dB over the mix (−5 dBFS) so the limiter never acts; events are
  deterministic from the trial seed; energy below 8 kHz (R18 §8.3).
- B3 **Timing**: never in the first 0.5 s of target speech; onset 100–300 ms before a scored word on two thirds of
  events, over a scored word on one third; at least 1.5 s of target speech after the onset; from 45° to 180° away
  from the target, never from its place (R18 §8.4).
- B4 **Ladder** (an `events` dial): none · distant · sudden · overlap · mixed · rush, moving on five axes
  (predictability, intensity, overlap with key words, density, novelty). Up after success, down when the safety
  signals rise; never up on two axes at once on the low rungs (R18 §8.7, R19 §8.2).
- B5 **Rate**: per set 25, 40 or 60 % of trials (drawn); one set in five has none; two events in one trial only at
  the top rung. Never announced on screen during the sound (R18 §8.5).
- B6 **The talker reacts**: under a +6 dB rise the talker carries on a little louder (0.35 dB per dB, with the Lombard
  tilt); above it, the talker pauses at the next word boundary (at most 4 s) and resumes, which is itself a test of
  finding the voice again (R18 §8.6).
- B7 **Opt-in flow**: hear one sample event at the cap; a 20-second briefing (what happens, a jolt is normal and may
  stay, the plan is "follow the voice", one reappraisal line, how to stop); Off / Soft / Full; a switch per kind; a stop
  control always visible between trials. It opens only after the player has a confirmed level in that venue family.
  No health questions (R19 §6, §8.1).
- B8 **Where**: Crowd, Conversation, Repair, Far (outdoor sirens), Missions; Echo later; not Strange or Voices.
- B9 **Feedback after the trial, never during it**: a timeline showing where the event fell and which words it hit,
  with words during and words after the event scored apart, and a tip that names the cue to find the voice again: its
  pitch and timbre first (R18 §8.8).
- B10 Event trials are modelled apart: a surprise set never lowers the Earshot level or a dial.

### C. Composure
- C1 **Say that again / Lean in** (new bet: control and bridging): once per set, the player may ask for the lost
  phrase again, or lean in for a small level gain for the rest of the sentence. A repaired word counts less than a
  clean one, and these trials are logged apart (R19 §8.3).
- C2 **Notice, then return**: rarely, the player's own call sign is called from elsewhere; noticing it scores. The
  training must never teach people to ignore what matters (R19 §8.4).
- C3 **Between sets only**: an optional 1–2 minute paced-breathing reset (6 breaths a minute); a one-tap tension label
  on a sample of event trials, shown as a weekly average (R19 §4, §5).
- C4 **Composure marks** against the player's own baseline (words caught during and 2 s after events); totals,
  never streaks. **Events weathered** counter.
- C5 **Pressure run**: one counted attempt at a surprise set with a target the player picked; retry tomorrow; nothing
  is lost (R19 §8.5).
- C6 **Dose**: blocks of 6–8 surprise sessions over 2–4 weeks, then a held-out check in the Lab; the first event of
  each session is logged apart.

### D. More kinds of sound
- D1 Other-language crowds (synthetic multilingual voices reading public-domain text; licence check per voice),
  music beds (instrumental and with vocals; CC0 or CC BY), at least six party and bar scenes (1.1 has one synthetic
  party bed) — R20 V6.
- D2 About 20 more measured rooms from a second database, with rooms held out per player — R20 V8.
- D3 Each player's seed holds some beds, rooms and masker kinds out of training; different players hold out
  different ones, so pooled data shows whether learning travels.

### E. Extreme variation
- E1 **Wild Night** (weekly, seeded, the same for everyone): every place, voice and surprise kind the player has met,
  scene switches at p ≈ 1/2, eased to about 80 % predicted correct; it never moves a dial; share card; Chimera
  invitation at the end.
- E2 **Storm** (opt-in): for exercises past their first variety stage; one switch rate per set of at least 20 trials.

### F. Measurement (Lab)
- F1 **Through** (mid distance): an adaptive check with held-out event kinds and a different rate, alternate forms;
  reports the recovery cost in dB with an interval (modelled on the Space probe; R18 §6).
- F2 **Recovery curve**: accuracy by time since a change, from pooled training trials with per-player shrinkage.
- F3 **Learning speed**: the slope over the first 16 trials in a condition never heard (D3) (R20 §6).
- F4 Far distance: a diary item and an event version of Story, as a no-harm check on comprehension.
- F5 Pooled export: event kind, timing and level, change kinds, recovery estimates, tension taps (opt-in, no device
  facts).
- Claims appear only when the interval clears zero; small effects go to the pooled export (R19 §5.3: about 120 event
  sentences per period for a 10-point change).

### G. From 1.1 (docs/dev/PLAN-v1.2-backlog.md)
- B-01 Echo asks typed questions one at a time; B-02/B-09 level fairness for non-learners; B-03 Repair's gap length;
  B-04 more Conversation exchanges (blind-reader checked); B-06 single-file size and a real-phone load report; B-07
  Edge plans slightly easy; B-08 storage caps; B-13 to B-16 small fixes; B-18 the playtest sampler.

## 4. Transfer portfolio
| Component | Mechanism it bets on | Status |
|---|---|---|
| Finding the voice again after surprises (B) | attention control | new; d ≈ 1–1.6 costs in the lab, never trained for speech |
| Masker lead, swells, joins, walk-pasts (A1–A2) | variability; settled listening | new for training |
| Scene switches (A3), Wild Night, Storm | variability (uncertainty) | tested in the lab (Jones 2014: −6 dB over 4,500 trials) |
| Music and other-language crowds, rooms (D) | variability (coverage) | babble training spreads weakly to other noise (Zhang 2021) |
| Say that again / Lean in (C1) | explicit bridging; control | new, untested |
| Notice, then return (C2) | attention control with orienting kept | new |
| Pressure run (C5) | pressure training | g = 0.67 in sport and police; new for listening |
| Learning speed in held-out conditions (F3) | learning to learn | Kattner 2017 (visual); new for listening |

## 5. Interface
The 1.1 identity stays (a research-lab instrument, the earshot field). New elements: the event timeline strip after a
trial, a recovery meter in dB with its band, composure marks, a night-palette Wild Night card. Avoided: flashing alerts,
red overlays or shaking screens during a sound, streak flames, countdowns.

## 6. Milestones and acceptance checks
- **M0 Fixes** (G small items, B-18). Check: unit and browser suites pass; a test per fix.
- **M1 Engine**: A1–A5, the `events` dial and its ladder, events modelled apart, the recovery estimator. Check:
  simulations: memory responders and shortcut responders (including "answer from what was audible before the event")
  within chance + 0.05; event sets never lower a level; R16 gates hold; non-learners do not rise with A–B.
- **M2 Audio**: the event library and renderer rules (B1–B3, B6). Check: render tests (events outside the
  normalisation, peaks ≤ −5 dBFS, no limiter action during events, deterministic from the seed), spectrogram checks,
  and the owner's listening check page.
- **M3 Content**: D1–D3 and more Conversation exchanges. Check: licence ledger; recogniser checks; blind readers on
  new questions (R17); single-file size within budget, or a documented split.
- **M4 Surprise and composure screens** (B7–B9, C1–C4). Check: a fresh player reaches a correct surprise trial
  within two minutes from the opt-in; accessibility review; browser suites.
- **M5 Game**: E1, E2, C5, events weathered, share cards, a seasonal event pool. Check: the same Wild Night for every
  player on a given week; no streak mechanics; share cards carry no device facts.
- **M6 Lab**: F1–F5. Check: simulations show a real gain becomes visible within weeks in the pooled data; alternate
  forms equivalent; held-out kinds never trained.
- **M7 Release**: independent reviews (claims, code, stimuli, science, accessibility, play), fresh players, fix rounds,
  guide, single file, announcement, release checklist.

## 7. Risks
1. Harm to players with post-traumatic stress, war exposure, panic, hyperacusis, misophonia or tinnitus: opt-in,
   excluded sounds, controls, step-down, sample first.
2. Bracing instead of skill: only the held-out Lab check can show a real gain.
3. Expensive measurement per player: pooled models, intervals, no claims before the band clears zero.
4. Fun: too strong feels hostile, too mild is noise; the ladder adapts per player; playtests decide.
5. Single-file size (28.86 MB in 1.1) against new content: synthesis costs nothing; new beds and rooms may need a
   split between the single file and the Pages build.
6. Phone speakers and Bluetooth processing may duck speech after a loud event: keep events moderate on speakers and
   log the output route.
