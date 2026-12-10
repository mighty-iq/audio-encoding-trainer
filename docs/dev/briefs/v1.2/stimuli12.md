# Brief — stimuli12 (Earshot 1.2, M3 content; lead, 2026-12-10)

You own the stimuli paths (`tools/audio/**`, `data/**`, `audio/**`, `docs/dev/STIMULI.md`, `LICENSES-ASSETS.md`) for
1.2. Read first: CLAUDE.md, docs/dev/STIMULI.md, docs/dev/CONTRACTS-v1.2.md, docs/dev/PLAN-v1.2.md (D1–D3, B-04,
B-06, B-11), docs/research/v1.2/R20-variation.md §4.2–§4.3 and V6, V8, R18 §8.2 (`shout`, `callout`), and the 1.1
Conversation rules in docs/dev/CONTRACTS-v1.1.md §7 (R14, R17). Raw corpora live outside the repository in
../corpora/<name>/ relative to the repository root (untrusted downloads: one new empty folder per download, scripts kept elsewhere, Python
run with `-I`); never commit raw files. Heavy TTS renders run under the lock:
`flock ../stimwork/render.lock nice -n 10 python3 -I …` from the repository root.

Other builders now: engine12 and audio12 (requests through docs/dev/requests.md; read it at every task boundary).

## Tasks, in this order
1. **Callout and shout phrases** (for audio12's `callout` and `shout`, and engine12's notice-then-return): every call
   sign in the current set called out ("Max!", "Hey, Max!", "Max, over here!") by at least six voices of both sexes,
   with raised effort where the TTS allows it; manifest entries with word times; recogniser-checked like 1.1 clips.
   Report the clip ids to audio12 and engine12 in requests.md as soon as they exist.
2. **Held-out tables (D3)**: a data file listing beds, rooms, masker kinds and event kinds with the groups that a
   player seed may hold out (engine12 reads it through `ES.engine.heldout.forSeed`).
3. **Other-language crowds (D1)**: babble from synthetic voices speaking languages other than English (at least four
   languages), from text you write yourself (no copied text); at least 40 s per language, cut into beds the way 1.1
   beds are; licence of every voice model checked and recorded (no research-only or NC training data).
4. **Music beds (D1)**: instrumental and with vocals. Licences: CC0 or CC BY only, from a source the container can
   reach (package registries and GitHub; Hugging Face, OpenSLR and Zenodo are refused here). If nothing suitable can
   be fetched, generate music procedurally (drums, bass, chords; vocals from TTS if they sound acceptable) and say so.
5. **Party and bar scenes (D1)**: at least six, built from babble, music, low clatter and room responses; each with
   its level statistics in the manifest.
6. **Rooms (D2)**: about 20 more measured rooms from a second database with a clean licence that the container can
   reach; if none, tell the lead in requests.md with what you tried, then propose a synthesis fallback.
7. **Conversation (B-04)**: at least 60 more exchanges written, rendered and checked exactly as in 1.1 (R14 cue-matched
   foils, crossed sets; R17: write `questions.json` and `key.json` for the lead's isolated blind readers, who check
   every new question before it ships).
8. **B-11**: re-check the clips that passed the recogniser on one pass only, with a second pass or a second
   recogniser; re-render what fails.
9. **B-06 pack budget**: the single file must stay within the budget (warn at 31.0 MB, fail at 32 MiB): measure the
   new content, choose bitrates, and propose which new packs the single file carries and which only the Pages build
   loads lazily; write the numbers in STIMULI.md.

## Acceptance
Licence ledger and LICENSES-ASSETS.md generated from the manifest; recogniser checks for every speech clip; pack
sizes reported; `node tools/build-licences.mjs --check` and `node tools/make-cmudict-subset.mjs --check` clean (run
`node tools/make-cmudict-subset.mjs` after data changes and commit the subset with your data); unit tests pass.

Progress notes: docs/dev/progress/stimuli12.md after each task. Final reply to the lead: 30–40 lines.
