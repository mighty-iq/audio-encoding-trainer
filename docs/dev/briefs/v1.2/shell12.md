# Brief — shell12 (Earshot 1.2, M4 screens; lead, 2026-12-10)

You own the shell, exA and exB paths for 1.2 (CONTRACTS-v1.1 §1: `index.html`, `css/**`, `fonts/**`, `js/core/**`,
`js/ui/**`, `js/app.js`, `tools/build-*.mjs`, `sw.js`, `manifest.webmanifest`, `tests/unit/core*`, `tests/e2e/**`
except other owners' suites, `js/ex/**`, `tests/e2e/exA_*.py`, `tests/e2e/exB_*.py`). Read first: CLAUDE.md,
docs/dev/CONTRACTS-v1.2.md (binding; §2.4 is yours to implement), docs/dev/PLAN-v1.2.md (B7–B9, C1–C4, E, G),
docs/research/v1.2/R19-calm-under-stress.md §6 and §8 (safety, briefing, skills), R18 §5 and §8.8 (safety, feedback),
and your backlog rows in docs/dev/PLAN-v1.2-backlog.md (B-01 UI, B-08, B-13 strange.js label, B-14, B-16, B-18).

Other builders: engine12 (js/engine/**), audio12 (js/audio/**), stimuli12 (data/**, audio/**, tools/audio/**); game12
and lab12 start later. Requests through docs/dev/requests.md (append-only; read it at every task boundary). Until
engine12 and audio12 land their interfaces, build against the contract and a small fixture, and wire the real calls
when they appear in the code.

## Order of work
1. **Store schema v3** (§2.4): `settings.surprise` (default off, every kind on, `myCall`), `settings.changes` (per-kind
   opt-outs for swell, join, walk), the new trial fields (`lead`, `ch`, `ev`, `tags`, `act`, `notice`, `tense`), pressure
   runs and Wild Night records; migration from 1.1 saves without loss, merge rules for every new field, export/import
   round-trips. B-08: caps and compaction for Lab runs, weekly entries and season cards (coordinate with game12 and
   lab12 through requests.md once they start); a three-year simulated save stays within the 2.2 M budget.
2. **Opt-in flow and settings (B7)**: Settings › Surprises and a one-time Home card once a venue family is unlocked.
   Steps: what it is; hear one sample event at the cap (with "turn it down" and "stop" right there); a 20-second
   briefing (what happens; a jolt is normal and may stay; the plan is to follow the voice by its pitch and timbre; one
   reappraisal line; how to stop); Off / Soft / Full (Soft suggested first); a switch per kind; pick "your call sign"
   for notice-then-return. A stop control is visible between trials whenever surprises are on, never during a sound.
   No health questions. Wording: confident, accurate, no treatment claims (R19 §6).
3. **Trial screens (B9, C1–C3)**: after an event trial's sound, "Say that again" and "Lean in" (once per set each, as
   engine12's `actions` allow; audio12 renders them); "I heard my name" on notice trials; the feedback panel shows an
   event timeline strip (the event's span and kind, the target words with right or wrong, words during and words after
   apart) and one tip naming the cue to find the voice again; a one-tap tension label on sampled trials (skippable;
   never blocks); between sets only, an optional 1–2 minute breathing reset (6 breaths a minute; reduced motion
   respected). Nothing on screen moves or flashes while a sound plays.
4. **Exercise integration**: Crowd, Conversation, Repair, Far and Missions show events and changes as engine12 plans
   them; Crowd's retro-cue template (the call sign to report shown after the audio, `question.retro`); a headphones
   note for `walk`.
5. **Backlog**: B-01 UI (Echo asks each question with its own answer box, typed and tapped as engine12 marks them);
   B-13 (the jargon condition name in js/ex/strange.js); B-14 (fixed sets load only their own clip packs); B-16 (Seek's
   tutorial gets a hands-on step; a new player reaches the first scored board within two minutes even with a miss);
   B-18 (the playtest frame sampler drops or splits a sample when the page becomes hidden).
6. **Playtest mode** in test builds: the three taps after each exercise also follow surprise sets; the report gains
   surprise settings, event counts, tension taps and coping actions.

## Acceptance
- Unit and browser suites pass (`--only=shell`, `--only=ex_a`, `--only=ex_b`), plus new browser tests: the opt-in flow
  end to end on 390×844 and 640×360 (no scroll needed for any control during a trial), the stop control, coping and
  notice buttons, the timeline panel, a 1.1 save migrating to v3, a two-tab merge of the new fields.
- An accessibility pass on every new screen (focus order, labels, live regions, reduced motion, no flashing).
- Your own two-minute check: a scripted new player reaches a correct surprise trial from the opt-in in under two minutes.
- `node tools/build-index.mjs --check` and `node tools/build-sw.mjs --check --rev HEAD` (the lead rebuilds sw.js at
  release) clean.

Progress notes: docs/dev/progress/shell12.md after each task. Final reply to the lead: 30–40 lines.
