# Stimuli — how every clip is made (owner: stimuli; times UTC)

Rebuild everything: `python3 tools/audio/build_all.py` (resumable; finished clips are skipped). Only encode and
check: `python3 tools/audio/build_all.py pack`. Raw corpora live outside the repository in `../corpora/<name>/`,
scratch renders in `../stimwork/` (WAV, per-step JSONL databases and logs). Nothing GPL ships: the synthesisers,
espeak-ng and the recognisers run at build time only; the app gets MP3 clips and JSON data.

## Outputs (generated; never edit by hand)
- `audio/pack-<name>.js` — `ES.packs['<name>'] = {clipId: base64 MP3}` (16 kHz mono, CBR 24 kbps, LAME Info frame).
- `data/manifest.js` — `ES.data.manifest = {version, sr, kbps, built, clips}`; per clip `pack, voice, kind, text,
  words, dur, adb, set, asr:{ok}` plus `wt` (word [start, end] s, phrases and sentences), `tags`, `item` (vocab id),
  `rate` (synthesis speed), `bed` (bed category), `diff` (dB, matrix words). 1.1 adds: `kbps` (16 on training beds;
  absent = the manifest's 24), `keys` (content-word indices of natural open-set sentences), and for `kind:'rir'`
  (measured rooms) `fmt:'wav'` (16-bit PCM WAV, not MP3), `rt60` (s, T20), `edt` (s), `drr` (dB), `c50` (dB) and
  `room` {type, name, size ('small'|'medium'|'large'|'hall', lead ruling R1), dist (m, measured from the direct
  sound's delay), head, az, ear, delayMs}; beds carry a `scene:<DEMAND code>` tag.
- `data/packs.js` — 1.1 adds `stage` per pack: 'first' (what a first session needs), 'later', 'lab'.
- `data/voices.js` — per voice `src, sex, accent, set, licence, f0` (median Hz), `f0sd` (1.1: within-utterance F0
  movement, SD in semitones re each clip's median, median over the voice's clips; table below), `clips`, and where it applies
  `tier`, `cast {name, venue, blurb}`, `ageBand`, `label`, `noise:true` (pseudo-voices of beds). `accent` is the
  machine form the app parses ("English with a French accent (synthetic)": js/ex/strange.js takes the language
  from it and words it itself; the engine's isNative reads it). The `label` of a Kokoro voice of another language
  says what it is, for players: "a voice from a French model reading English" (the model reads US-English
  phonemes; the accent comes from the voice embedding). `tier` (1-3) is how hard the voice is to understand, from
  recogniser accuracy at 0 dB SNR (1 = easiest), not a measure of accent strength.
- `data/vocab.js` — names, numbers, nouns, rhymes, family, neighbours (nouns, numbers, names), sus, susPools,
  phrases (Far), repair (one item per sentence), echo (+ echoValues), intros {voiceId: text}, stories, matrix
  {name, verb, num, adj, obj, slots}, twovoices. 1.1 adds (additive, CONTRACTS-v1.1 §5): `repair[i].lose` (word
  indices that may be the lost word: any content word of a high-context sentence that lasts >= 0.12 s in its
  clips, only the keyword in a low-context one), `repairNeighbours` {word: [losable words that sound alike]},
  `voicesLines` [{id, text, words, voices}] (the shared Voices lines and who says each), `open` and `openProbe`
  [{id (clip id), text, words, keys, voice, probe?}] (natural open-set sentences, training and Lab).
- `data/packs.js` — per pack `bytes` (audio), `file`, `fileBytes`, `clips`, `dur`, `exercises`, `stage` (1.1).
- `data/ltas.js` — long-term average spectrum of the training speech: `mag` (257 bins of a 512-point FFT at
  16 kHz, dB re the maximum) and `third` (1/3-octave bands 100 Hz-8 kHz), for speech-shaped noise.

## Pipeline (tools/audio/)
1. Content (original): `content_words.py` (16 call signs with distinct onsets, numbers one-nine, 125 one-syllable
   nouns in 46 rhyme families), `content_sus.py`, `content_phrases.py`, `content_repair.py`, `content_echo.py`,
   `content_cast.py`, `content_babble.py`, `content_probe.py` (matrix, stories, two-voices labels).
2. Voices (`plan.py`): Kokoro-82M English voices (12 starter + 10 second wave), Kokoro voices of other languages
   reading English kept only if the recogniser gets ≥ 5 of 6 test utterances exactly (`scan_accent.py`), 20 Piper
   libritts-high speakers chosen for clarity and an even spread of F0 per sex (`scan_piper.py`). Probe voices
   (af_kore, bm_lewis, AudioMNIST and CREMA-D probe talkers) never appear in training; af_river and af_jessica
   only rendered matrix carrier sentences and ship nothing (review ST-06).
3. Synthesis (`tts.py`, `render_phrases.py`): whole utterances; Kokoro runs from a variant of its int8 graph that
   also outputs its per-token durations (`kokoro_timed.py`), which gives word times. Every clip is trimmed to
   30 ms of silence, measured (active speech level, ITU-T P.56 method B: two-stage 30 ms envelope, 200 ms hangover,
   15.9 dB margin) and checked by Parakeet TDT 0.6B v2: short items must match word for word (homophones and
   spelling variants allowed via CMUdict, espeak-ng pronunciations for unknown spellings, digits and Roman
   numerals of two or more letters normalised, so a lone "V" never counts as "five"); intros must match word for
   word apart from the name, which may be up to 2 phonemes off (`asr.score_named`); stories may differ by ≤ 6 % of
   words and must contain every keyword. A miss is re-rendered at speed ×0.95 and ×1.05, then with alternative
   voices or wordings (call-sign phrases, intro wordings), then dropped and logged.
4. Natural speech (`natural.py`, `natural_librivox.py`): AudioMNIST probe talkers (first of up to six takes the
   recogniser hears correctly), CREMA-D neutral sentences (8 clearest of 14 sampled actors, 4 per sex; clips whose
   active level differs by more than 0.5 dB between P.56 and a second, STL-style method are left out), LibriVox
   body sentences (title, section and author lines skipped; up to 4 files per reader; 10 readers, 5 per sex) cut
   at Parakeet's sentence ends and kept only where Parakeet and Whisper base.en agree word for word.
5. Matrix probe words (`cut_matrix.py`) for the two matrix talkers, af_kore and bm_lewis: cut from their matrix
   sentences at the quietest 5 ms between 5 and 60 ms outside the synthesiser's word times (up to 120 ms after a
   sentence-final word), so onsets and codas stay whole. A take is kept only when open-vocabulary recognition of
   the shipped form hears exactly that word, as for every other clip; the take with the quietest edges wins.
   Missing words try, in order: six new carrier sentences, a wider cut, carriers with commas around the word,
   short final-position carriers, isolated synthesis; the method is in each clip's tags (af_kore: 25 cut, 4 from
   carriers, 21 isolated; bm_lewis: 34, 6, 10).
   `intel.py` adds `diff` (recogniser accuracy at 0, +3, +6 dB SNR in speech-shaped noise, 10 %/dB, capped ±3 dB;
   the recogniser needs about 10 dB more SNR than people, so lower SNRs left it at the floor) and voice `tier`.
6. Beds (`noise.py`): 10-s seamless loops (tail cross-faded into the head), -24 dBFS RMS; `adb` of a bed = RMS.
6b. 1.1 (M3): `content_phrases.py` (Far 170: 30 new carriers), `content_echo.py` (Echo 185: echo-101..200 and a
   buffer echo-201..225, values least-used-first across all messages), `content_repair.py` (159 pairs; 1.0 order
   kept), `content_voices.py` (four shared lines) and `jobs.py` job `voices`; `noise.py` 60-s beds; `rooms.py`
   measured rooms; `natural_open.py` open-set LibriVox readers and AudioMNIST training digits; `vocab11.py` (vocab
   additions above); `layout.py` (D1 packs); `bed_exposure.py` (the M3 recurrence check); `pitch.py` (F0 movement).
7. Packing (`pack.py --asr`): every clip is scaled to -24 dBFS active level (beds: RMS; peak at most -1 dBFS) so
   quiet recordings (AudioMNIST at about -50 dBFS) are not thinned by the encoder's hearing-threshold model,
   then MP3 encode (cached by WAV hash), decode, re-measure `dur`/`adb` on the decoded audio,
   re-check speech with the recogniser on the decoded MP3; `registry.py` writes voices, vocab and LTAS;
   `validate.py` checks the schema, packs ↔ manifest, train/probe separation, ASR pass rate ≥ 98 %, budget.

## Decisions and dead ends (stimuli)
- Single words from Kokoro or Piper are unreliable (about 50-85 % recognised; "six" → "sex"); cutting words out
  of phrases left a loud edge (cut through speech) in 36 % of clips because the model rarely pauses between words;
  forcing pauses by lengthening punctuation or pad tokens makes the model voice filler vowels; a longer-utterance
  style vector adds syllables. So Crowd, Far, Seek and Voices use whole call-sign phrases ("Nora, boat, seven.",
  `kind:'phrase'`, `tags:['callsign']`) with word times; the engine's adapter (js/engine/items/adapt.js) reads them.
- The int8 Kokoro graph hides its durations; exposing /encoder/Cast_output_0 as an output gives word times.
- ffmpeg writes the MP3 Info frame (encoder delay and padding) only to a seekable file; with it, decoded length
  equals the original exactly (checked by cross-correlation), so `wt` and `dur` hold in the browser.
- CBR 24 kbps beats ABR/VBR in size on short clips (per-clip frame overhead dominates).
- AudioMNIST training digits are not built (no generator reads them); CREMA-D is probe-only.
- Bulk renders (Repair, Echo, Far, the non-accented SUS) use the 20 Piper voices (several times faster than
  Kokoro); Kokoro voices are the featured cast, the accented voices and the probe voices.
- Kokoro voices of other languages (reading English with US-English phonemes) are kept when at least 4 of 6 test
  utterances are recognised exactly and the mean word error is at most 12 % (15 of 17 kept); tiers 1-3 grade how
  hard each is to understand (recogniser accuracy at 0 dB SNR), not accent strength. No natural non-native talker
  is in training (backlog); French has one voice.
- Probe matrix: the first draft shared 7 adjectives, 3 verbs and 2 numbers with the published British English
  matrix test (Hall 2006, Table 2.1), so the words were replaced; validate.py now fails on any overlap.
- Stories run 35-40 s (Kokoro at speed 0.95 reads about 3.2 words/s), below the 45-60 s in the plan; longer
  passages would cost about 0.4 MB of the 8.5 MB budget.
- Item lists in data/vocab.js carry only items that have audio, so the app never picks an unplayable item.
- Numbers carry no neighbour list (one-nine have no true sound-alikes); names keep only near-rhymes (harper/parker).
- data/credits.js lists every shipped source with its licence and attribution; LICENSES-ASSETS.md has a generated
  "what ships" table.
- Round 2 (2026-11-27): matrix words pass the open-vocabulary rule like every other clip (ST-04; the closed-set
  check had let clipped onsets and codas through). No take of finds or sticks (af_kore) or holds (bm_lewis)
  passed after every fallback, so the matrix uses hugs, wipes and dolls instead: one syllable like the other
  verbs, recognised from carrier sentences for both talkers, in no training text and not in the published matrix
  (16 one-syllable verbs tried, 7 of them training words; borrows and loses also passed but have two syllables,
  a cue in a closed set).
  Both talkers have all 50 words; `diff` was recomputed. af_jessica and af_river matrix words do not ship (ST-06).
- Story options were rewritten as text only (ST-07): the longest, shortest, middle and heard-word responders score
  0.253, 0.277, 0.225 and 0.253 (chance 0.25; validate.py fails above 0.30), and 50 of 50 questions offer a lure the
  passage mentions (validate.py needs 40).
- F0 (ST-10) is the median of a YIN-type estimate that takes the deepest dip, guards against half-lag errors and
  re-medians within 0.7 octave (bm_fable: 216 Hz before, 135.6 Hz now).
- Intros (ST-12): Anouk (ff_siwis) has one; intros heard as "coffee bees" or "bars" were replaced by wordings the
  recogniser hears exactly; the call signs ruby-door-five (af_nicole) and harper-goat-five (af_nova), heard as
  "V", were dropped. Every Repair clip has word times (ST-11).
- CREMA-D (ST-13): 13 clips whose two level measurements differ by more than 0.5 dB are left out; 81 stay, and
  every one of the 12 texts keeps at least 4 actors for Two voices.
- LibriVox (ST-14): 4 of the first 6 readers' clips were title or section announcements; they were dropped and the
  reader pass now looks further into each reader's files for a body sentence.

## 1.1 (M3): decisions, findings and requests to other owners

Sources and licences (each read in the source repository itself; raw files stay in the corpora folder outside the
repository, `../corpora/<name>/`):
- MS-SNSD (`ms-snsd/`): README "Dataset licenses": Freesound clips "Only files with CC0 licenses", DEMAND CC BY-SA
  3.0. 1.1 fetched 14 more files (bus, kitchen, living room, office, hallway scenes; babble clips 4-12 and the test
  set's babble 1-8).
- LibriVox via DNS-Challenge 2020 (`dns-librivox/`; licence files in `dns-librivox/docs/`): README "Dataset
  licenses" lists LibriVox under its public-domain terms; repository docs CC BY 4.0, code MIT.
- AudioMNIST (`audiomnist/repo/LICENSE`): MIT.
- Measured rooms (`air/`): the Aachen Impulse Response database as packaged in OpenSLR 28 inside the DNS-Challenge
  branch interspeech2021/adddata (`dns2021/files.txt` is the branch's file list; no audio besides AIR). The folder's
  LICENSE is Apache-2.0 and its README names AIR, RWCP and REVERB 2014 as the sources of the real responses; only
  the AIR files are used (RWCP and REVERB terms unverified). AIR's own MIT notice is on the RWTH site, which this
  machine cannot reach; we follow the package's Apache-2.0 terms and credit AIR.
- Not used: the HybridReverb2 database (`hybridreverb2/`, CC BY-SA 4.0): its preset notes say the responses "were
  generated with tinyAVE, the auralization software", i.e. simulated rooms, so they do not meet D3 (R6 had them as
  measured). The dataset index `rir-index/` (RoyJames/room-impulse-responses) lists the other measured sets; those
  with allowed licences (BUT, OpenAIR, MeshRIR, dEchorate, Arni, Motus, MP-RIR) are hosted off GitHub.
- Build time only: wordfreq 3.1.1 from PyPI (code Apache-2.0, data CC BY-SA 4.0) filters open-set sentences to
  common words; no frequency data ships.

Formats and coding:
- Training beds at 16 kbps (2.0 kB/s): measured on four beds, the 16-kbps band levels match the original within
  0.7 dB up to 3.2 kHz, -0.9 to -2.6 dB at 4 kHz and -3.3 to -6.9 dB at 5 kHz, nothing from 6.3 kHz; at 24 kbps
  (the speech rate) the 6.3 kHz band is already -10.6 to -16 dB and nothing passes 7 kHz, so the beds lose the
  4-6 kHz region that the speech itself keeps only partly. 8 kbps cut everything above 3 kHz (rejected). The
  probe bed stays at 24 kbps (Lab comparability).
- Room responses ship as 16-bit PCM WAV (decodeAudioData reads WAV everywhere): MP3 coding at 24-48 kbps moved
  their DRR by up to 3.2 dB, halved the booth's T20 (0.30 -> 0.15-0.18 s) and spread energy before the direct
  sound (pre-echo); WAV costs about 32 kB per second of response, so the church responses are cut at 3 s (their
  decay is about -36 dB there).
- Distances of the measured responses come from the direct sound's delay (343 m/s): the AIR files have the
  system latency removed (booth: 0.56, 1.07, 1.54 m for positions 1-3).

Content rules (1.1):
- Repair's lost word may be any content word of a high-context sentence (vocab `lose`); low-context sentences
  lose only their keyword, because their 40 frames recur across items and would be known by heart.
- Echo values are assigned least-used-first across all messages (1.0 ones counted), so each answer of a question
  recurs about equally (the engine's 'frequent' and 'seen' cues of 2026-11-26); no 1.1 value holds a matrix word;
  messages per detail count: see the vocab numbers below.
- The Voices lines are said by every cast voice; a voice that misses a line after the speed retries lacks it
  (`voicesLines[i].voices` lists who says it), so the engine should offer a line only when every candidate has it.
- Open-set LibriVox sentences: 2.0-5.5 s, 5-14 words, every word in CMUdict, Zipf >= 3.0 and not archaic, no
  capitalised word after the first, both recognisers agree on the shipped MP3; sex from F0 (no metadata);
  readers whose id is a Piper voice are skipped (that voice imitates the reader); 8 held-out readers (4 f, 4 m)
  with 10 sentences each for E1, training readers with up to 2.

Requests to other owners (not done here):
- engine and audio (D1): the first-session packs only help if the first session draws from them: voice pools at
  low variety, Far's same-voice room cue (carrier), live babble (`babbleClips` picks any sentence of any voice)
  and beds should prefer clips whose pack is loaded (`ES.data.packs[name].stage`).
- shell: new pack files (far-a, strange-a, beds-a, natural, rooms, probe-open) need `node tools/build-index.mjs`
  for index.html, and the loader can fetch packs by `stage`. The single offline file grows with the total (see the
  budget below); a file over 16 MiB no longer fits the artifact viewer's single-page publish (publish_files
  takes up to 32 MiB per file).
- audio: js/audio/assets.js keeps at most 60 s of decoded audio (LIMIT_SEC); one 60-s bed fills it, so beds need
  their own allowance or pinning. Measured rooms are WAV clips of kind 'rir' with the room metadata above; the
  renderer does not use them yet (D3 says next to the synthetic rooms).
- engine (A1, M3 check): with 1.0's uniform random offsets a daily player hears a half-second of a café bed far
  more than 4 times a fortnight (table below). The check passes at the 1.1 dose only when the offset is the one
  the player has heard least, pooled over all beds a trial may use, and a recorded bed plays on at most about 45 %
  of Far and Echo trials (the rest live babble and synthetic noise); Echo's early café-only draw is the main
  pressure. The other route is more recorded seconds: the 1.1 dose hears about 8,400 s of beds a fortnight, so
  every trial with a bed needs about 2,100 s of recordings (about 4.2 MB at 16 kbps).
- lead (licence texts): the AIR responses come under Apache-2.0, like Kokoro: the in-app credits link the
  licence; js/ui/licence-texts.js carries only the OFL, CMU and AudioMNIST notices.

## Numbers (last build)
<!-- stats:start -->
_Generated by tools/audio/report.py at 2026-12-03 14:08 UTC._

Total: 1200 clips, 89 voices, 8.24 MB of MP3 (budget 8.5 MB); recogniser pass on the decoded MP3 of kept speech clips: 100.0%; clips sent back after MP3 coding in the last pack: 0.

| Pack | Clips | Seconds | MP3 MB | JS MB | Exercises |
|---|---|---|---|---|---|
| babble | 43 | 118 | 0.373 | 0.500 | crowd, echo, repair, far, seek |
| beds | 9 | 90 | 0.274 | 0.365 | crowd, echo, far, seek, repair, strange, voices |
| cast | 38 | 134 | 0.420 | 0.562 | voices, game |
| echo | 56 | 308 | 0.948 | 1.267 | echo |
| far | 37 | 80 | 0.256 | 0.344 | far |
| probe | 272 | 676 | 2.152 | 2.877 | lab |
| repair | 156 | 300 | 0.970 | 1.301 | repair |
| starter | 239 | 342 | 1.134 | 1.523 | crowd, far, seek, voices |
| strange | 148 | 230 | 0.756 | 1.014 | strange |
| words2 | 202 | 287 | 0.951 | 1.277 | crowd, far, seek, voices, strange |

| Kind | Set | Clips |
|---|---|---|
| bed | probe | 1 |
| bed | train | 9 |
| digit | probe | 80 |
| intro | train | 38 |
| phrase | train | 589 |
| sentence | probe | 81 |
| sentence | train | 292 |
| story | probe | 10 |
| word | probe | 100 |

| Source | Set | Voices | Clips |
|---|---|---|---|
| audiomnist | probe | 8 | 80 |
| cremad | probe | 8 | 81 |
| kokoro | probe | 2 | 110 |
| kokoro | train | 37 | 500 |
| librivox | train | 10 | 10 |
| ms-snsd | probe | 1 | 1 |
| ms-snsd | train | 2 | 8 |
| piper-libritts | train | 20 | 409 |
| synth | train | 1 | 1 |

Render jobs (render_phrases.py): items, kept, kept on the first render (main wording and voice at the base speed), kept with an alternative voice or wording, recogniser misses logged along the way.

| Job | Items | Kept | First try | Alternative | Misses |
|---|---|---|---|---|---|
| starter | 240 | 239 | 174 (72%) | 53 | 161 |
| babble1 | 16 | 16 | 16 (100%) | 0 | 0 |
| wave2 | 80 | 79 | 52 (65%) | 21 | 90 |
| piper_cs | 100 | 88 | 31 (31%) | 42 | 336 |
| babble2 | 20 | 17 | 16 (80%) | 0 | 8 |
| intros | 78 | 73 | 42 (54%) | 27 | 156 |
| sus | 150 | 148 | 121 (81%) | 11 | 66 |
| repair | 160 | 156 | 112 (70%) | 7 | 88 |
| echo | 60 | 56 | 31 (52%) | 11 | 81 |
| matrix | 80 | 71 | 64 (80%) | 0 | 56 |
| stories | 10 | 10 | 10 (100%) | 0 | 0 |
| far | 40 | 37 | 23 (57%) | 6 | 49 |

natural: 184 kept of 262 rows; not kept: {'not recognised': 2, 'actor not chosen': 72, 'ST-14: announcement, replaced by a body sentence': 4}.

words: 201 kept of 206 rows; not kept: {'not recognised': 5}.

Variants that failed and were replaced or dropped (sentences db): 431; the logs in ../stimwork/logs list each miss with what the recogniser heard.

### F0 movement of the training voices

Within-utterance F0 SD in semitones (tools/audio/pitch.py: YIN-type track, 10-ms frames, SD of the voiced frames re each clip's median F0, frames more than 0.7 octave off dropped), median over a voice's clips: utterances of four or more words when the voice has at least three (material "sentences"), else all its utterances ("short": call-sign phrases or digits). Natural reading moves about 2.5-2.9 st (0.8 st when asked to be flat, 3.3 st when lively; Calandruccio et al. 2019 via docs/research/v1.1/R13 §3).

67 training voices: median 2.60 st, range 0.85-4.32 st; 8 below 2.0 st.

| Voice | Sex | F0 Hz (median) | F0 SD st | IQR st | Clips | Material |
|---|---|---|---|---|---|---|
| kokoro.af_nicole | f | 140.0 | 0.85 | 0.56-1.15 | 21 | mixed |
| kokoro.bf_emma | f | 179.3 | 2.02 | 1.79-2.17 | 21 | mixed |
| kokoro.af_bella | f | 195.8 | 2.17 | 2.03-2.24 | 21 | mixed |
| kokoro.am_onyx | m | 91.3 | 2.21 | 2.18-2.25 | 3 | sentences |
| kokoro.bf_isabella | f | 207.5 | 2.27 | 2.25-2.27 | 3 | sentences |
| kokoro.im_nicola | m | 105.7 | 2.35 | 2.31-2.88 | 7 | sentences |
| kokoro.am_fenrir | m | 164.0 | 2.56 | 2.26-3.07 | 21 | mixed |
| kokoro.zm_yunxi | m | 166.0 | 2.57 | 2.30-2.80 | 6 | sentences |
| kokoro.pm_alex | m | 139.0 | 2.59 | 2.57-2.72 | 6 | sentences |
| kokoro.pf_dora | f | 190.2 | 2.60 | 2.56-2.85 | 7 | sentences |
| kokoro.am_michael | m | 126.3 | 2.62 | 2.55-2.82 | 21 | mixed |
| kokoro.if_sara | f | 245.3 | 2.64 | 2.22-2.80 | 7 | sentences |
| kokoro.bm_daniel | m | 132.8 | 2.67 | 2.32-3.07 | 9 | mixed |
| kokoro.af_heart | f | 208.4 | 2.81 | 2.75-2.87 | 4 | sentences |
| kokoro.jf_alpha | f | 270.6 | 2.93 | 2.82-2.94 | 6 | sentences |
| kokoro.bm_george | m | 154.2 | 2.97 | 2.84-3.08 | 21 | mixed |
| kokoro.af_aoede | f | 204.7 | 2.99 | 2.95-3.08 | 3 | sentences |
| kokoro.af_alloy | f | 151.2 | 3.00 | 2.95-3.00 | 3 | sentences |
| kokoro.em_alex | m | 138.9 | 3.03 | 2.80-3.24 | 6 | sentences |
| kokoro.af_nova | f | 167.5 | 3.07 | 2.81-3.10 | 3 | sentences |
| kokoro.zm_yunjian | m | 119.7 | 3.11 | 2.29-3.30 | 8 | sentences |
| kokoro.ff_siwis | f | 212.2 | 3.15 | 2.69-3.20 | 8 | sentences |
| kokoro.ef_dora | f | 191.2 | 3.19 | 2.49-3.37 | 9 | sentences |
| kokoro.am_liam | m | 140.4 | 3.21 | 2.91-3.72 | 3 | sentences |
| kokoro.jm_kumo | m | 87.4 | 3.25 | 2.13-3.75 | 6 | sentences |
| kokoro.bm_fable | m | 135.6 | 3.27 | 2.58-4.33 | 21 | mixed |
| kokoro.hf_beta | f | 193.5 | 3.27 | 3.22-3.31 | 6 | sentences |
| kokoro.af_sky | f | 182.5 | 3.32 | 3.26-3.41 | 3 | sentences |
| kokoro.am_echo | m | 110.8 | 3.33 | 2.91-3.35 | 3 | sentences |
| kokoro.bf_alice | f | 249.9 | 3.41 | 3.20-3.46 | 3 | sentences |
| kokoro.hm_psi | m | 157.1 | 3.42 | 3.06-3.69 | 6 | sentences |
| kokoro.af_sarah | f | 193.3 | 3.66 | 3.60-3.72 | 4 | sentences |
| kokoro.bf_lily | f | 210.7 | 3.77 | 3.57-3.96 | 9 | mixed |
| kokoro.am_puck | m | 134.0 | 3.91 | 3.66-4.12 | 3 | sentences |
| kokoro.hf_alpha | f | 225.5 | 3.94 | 3.71-3.99 | 7 | sentences |
| kokoro.am_eric | m | 167.3 | 4.14 | 3.88-4.73 | 21 | mixed |
| kokoro.hm_omega | m | 139.5 | 4.32 | 4.01-4.51 | 4 | sentences |
| librivox.r07339 | m | 148.5 | 1.02 | 1.02-1.02 | 1 | sentences |
| librivox.r00215 | f | 167.0 | 1.69 | 1.69-1.69 | 1 | sentences |
| librivox.r11272 | f | 170.9 | 1.77 | 1.77-1.77 | 1 | sentences |
| librivox.r11216 | m | 90.7 | 2.23 | 2.23-2.23 | 1 | sentences |
| librivox.r05362 | f | 197.1 | 2.24 | 2.24-2.24 | 1 | sentences |
| librivox.r06709 | f | 257.4 | 2.27 | 2.27-2.27 | 1 | sentences |
| librivox.r05897 | m | 114.9 | 2.50 | 2.50-2.50 | 1 | sentences |
| librivox.r05734 | f | 217.1 | 2.65 | 2.65-2.65 | 1 | sentences |
| librivox.r01463 | m | 84.6 | 3.45 | 3.45-3.45 | 1 | sentences |
| librivox.r03198 | m | 105.4 | 3.53 | 3.53-3.53 | 1 | sentences |
| piper-libritts.p1383 | m | 110.5 | 1.24 | 0.91-1.52 | 9 | sentences |
| piper-libritts.p8152 | m | 91.0 | 1.52 | 1.16-2.27 | 16 | sentences |
| piper-libritts.p8824 | m | 124.7 | 1.74 | 1.45-1.95 | 16 | sentences |
| piper-libritts.p708 | m | 102.1 | 1.97 | 1.27-2.56 | 15 | sentences |
| piper-libritts.p93 | f | 218.0 | 2.04 | 1.74-2.26 | 16 | sentences |
| piper-libritts.p4434 | f | 185.1 | 2.07 | 1.77-2.32 | 15 | sentences |
| piper-libritts.p7383 | f | 184.7 | 2.15 | 2.01-2.46 | 18 | sentences |
| piper-libritts.p5123 | f | 166.4 | 2.17 | 1.94-2.30 | 15 | sentences |
| piper-libritts.p6509 | f | 190.5 | 2.17 | 1.81-2.41 | 17 | sentences |
| piper-libritts.p7169 | m | 119.4 | 2.22 | 1.91-2.62 | 14 | sentences |
| piper-libritts.p1100 | f | 201.6 | 2.23 | 1.62-2.51 | 15 | sentences |
| piper-libritts.p2592 | f | 212.8 | 2.27 | 1.96-2.62 | 15 | sentences |
| piper-libritts.p3187 | m | 124.6 | 2.32 | 1.92-2.60 | 18 | sentences |
| piper-libritts.p8684 | f | 187.4 | 2.33 | 1.93-2.81 | 16 | sentences |
| piper-libritts.p2628 | m | 100.4 | 2.39 | 2.02-2.88 | 14 | sentences |
| piper-libritts.p8725 | m | 104.5 | 2.40 | 2.32-2.79 | 17 | sentences |
| piper-libritts.p7484 | m | 144.7 | 2.53 | 2.06-2.66 | 16 | sentences |
| piper-libritts.p2577 | f | 251.7 | 2.62 | 2.08-3.04 | 14 | sentences |
| piper-libritts.p3094 | f | 179.8 | 2.68 | 2.56-3.12 | 17 | sentences |
| piper-libritts.p637 | m | 96.9 | 2.73 | 2.39-3.08 | 20 | sentences |
<!-- stats:end -->
