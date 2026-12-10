# R20 brief — more variation and extreme variation (lead, 2026-12-10)

Read docs/dev/briefs/v1.2/research-common.md first: its rules apply. Write your note to
docs/research/v1.2/R20-variation.md. Read docs/research/v1.1/R9-anti-strategy-transfer.md §2.1 and §3 before searching:
they already cover the variability framework, HVPT meta-analyses and the 1.1 dosing rules. Go beyond them.

## Questions
1. Since R9: when does more variability help generalisation in perceptual and speech-in-noise learning, and when does
   it hurt? Learner aptitude or level against variability, staged schedules (low then high) against high from the
   start, recent large replications and null results.
2. Stimulus uncertainty: informational masking grows with trial-to-trial uncertainty about the masker. Can listeners
   learn to cope with uncertainty (training studies)? Is extreme trial-to-trial variation a better training condition
   for real scenes, or does it only add noise to learning?
3. Changing scenes within a trial: fluctuating and modulated maskers, level swings, talkers and maskers that move,
   room acoustics that change, a new talker joining. What learning research shows for dynamic against steady scenes.
4. Audit of Earshot 1.1: read js/engine/dials.js and what it points to (js/engine/items/, js/engine/stage.js,
   js/engine/planner.js, data/ indexes as needed). List every dimension that varies today, its range and how it is
   scheduled; then list what real loud places vary that Earshot does not (from question 3 and from surveys of real
   acoustic scenes). Rank the gaps by how much they matter for hearing people in loud places, far away or in echoey
   rooms, and for unfamiliar talkers.
5. An "extreme variation" mode: what it could be (each trial a different room, talker, noise, level jumps, sudden
   events), what research says about its value against the default training at the edge of ability, and where it
   fits best (its own mode, a weekly challenge, a check in the Lab).
6. Measurement: how to test whether training with variation carries over (held-out talkers, rooms and noises never
   trained), and how the Lab could hold conditions out.
7. New bets: scan 2022–2026 for training approaches to understanding speech in noise that Earshot does not use yet
   and that are new or under-tested (for example audiovisual speech, rhythm or music based training, context use,
   attention training), with the evidence for each; and what recent apps do. Pick the three to five most promising.
8. Design consequences: a concrete variation plan for 1.2 (dimensions to add, schedule, guard rails), and the risks.
