# Brief m3-stimuli — Earshot 1.1 M3, content (written 2026-12-03 UTC by the lead)

You work in your own git worktree on your own branch (the lead merges it into `build` after 1.0.1 is cut). You own
`tools/audio/**`, `data/**`, `audio/**`, `docs/dev/STIMULI.md`, `LICENSES-ASSETS.md`. Read first: CLAUDE.md,
docs/dev/CONTRACTS.md §6 (data formats), docs/dev/CONTRACTS-v1.1.md (§0 rules, §5 your contract), docs/dev/STIMULI.md
(the whole pipeline, decisions and dead ends), docs/dev/progress/stimuli.md, docs/dev/PLAN-v1.1.md items A1, A3, D1–D5,
D9 (F0 movement), docs/research/v1.1/R9 (variety sources), R11 on Agus 2010, R13 §3–§5.

Network: from this container only GitHub, raw.githubusercontent.com, PyPI and npm answer; archive.org, LibriVox,
OpenSLR, Zenodo and Hugging Face do not. Raw corpora already downloaded live in the container's corpora folder (asr-parakeet,
asr-whisper, audiomnist, cmudict, cremad, dns-librivox, kokoro, ms-snsd, piper-libritts-high); keep any new raw
download there in its own folder, never in the repository, and record its source and licence in STIMULI.md.

Tasks, in this order, committing after each working step:
1. F0 movement: for every training voice, the within-utterance F0 SD in semitones (median over its clips) into
   data/voices.js (`f0sd`) and a table in STIMULI.md.
2. D4 bigger pools (TTS with the existing pipeline and voices): Far ≥ 150 sentences, Echo ≥ 150 messages, Repair
   ≥ 300 sentences with the lost word allowed at any position (store each sentence's word times `wt` and which words
   may be lost), Voices sentences said by every cast voice; recorded beds: ≥ 20 beds of ≥ 60 s from licensed
   recordings (check ms-snsd's and other sources' licences; CC0, CC BY, CC BY-SA, MIT or public domain only).
   Original sentences only (no copied test items); every clip passes the recogniser check as today.
3. D2 natural voices: natural read speech for open-set sentences and maskers (about 40 readers if the licences and
   material allow; dns-librivox first, verify its licence and transcripts with two recognisers), natural digits from
   AudioMNIST including non-native speakers; mark `set:'train'` or `'probe'` (held-out voices for the Lab's open-set
   check E1: at least 8 never used in training).
4. D3 measured rooms: look for impulse-response collections on GitHub with an allowed licence (no NC, no GPL; verify
   the licence file in the repository itself); ship about 20 as `kind:'rir'` clips with rt60/drr/room metadata, or
   report that none qualified.
5. D1 pack layout: split packs by what a first session needs vs later material; give a size table (MP3 MB, JS MB per
   pack; first-session total ≤ 4 MB) and the totals. Budget: total MP3 ≤ 12 MB (today 8.24 MB) unless you show a
   reason; propose bitrates if needed. Data formats stay additive (CONTRACTS.md §6 + new fields documented).
Report in under 250 words: branch name, counts per task, sizes, licences, anything that did not qualify.
