# Stimuli — how every clip is made (owner: stimuli; times UTC)

Rebuild everything: `python3 tools/audio/build_all.py` (resumable; finished clips are skipped). Only encode and
check: `python3 tools/audio/build_all.py pack`. Raw corpora live outside the repository in `../corpora/<name>/`,
scratch renders in `../stimwork/` (WAV, per-step JSONL databases and logs). Nothing GPL ships: the synthesisers,
espeak-ng and the recognisers run at build time only; the app gets MP3 clips and JSON data.

## Outputs (generated; never edit by hand)
- `audio/pack-<name>.js` — `ES.packs['<name>'] = {clipId: base64 MP3}` (16 kHz mono, CBR 24 kbps, LAME Info frame;
  1.1: measured room responses as base64 16-bit PCM WAV; M6: training beds at an average 12 kbps (ABR, was 16 CBR)
  and the background talkers of pack babble at 16 kbps; packs conversation (stage later) and probe-weekly (lab)).
- `data/manifest.js` — `ES.data.manifest = {version, sr, kbps, built, clips}`; per clip `pack, voice, kind, text,
  words, dur, adb, set, asr:{ok}` plus `wt` (word [start, end] s, phrases and sentences), `tags`, `item` (vocab id),
  `rate` (synthesis speed), `bed` (bed category), `diff` (dB, matrix words). 1.1 adds: `kbps` (16 on training beds;
  absent = the manifest's 24), `keys` (content-word indices of natural open-set sentences), and for `kind:'rir'`
  (measured rooms) `fmt:'wav'` (16-bit PCM WAV, not MP3), `rt60` (s, T20), `edt` (s), `drr` (dB), `c50` (dB) and
  `room` {type, name, size ('small'|'medium'|'large'|'hall', lead ruling R1), dist (m, measured from the direct
  sound's delay), head, az, ear, delayMs}; beds carry a `scene:<DEMAND code>` tag.
- `data/packs.js` — 1.1 adds `stage` per pack: 'first' (what a first session needs), 'later', 'lab'.
- 1.1 M6 additions (additive): kind `'turn'` (a Conversation turn; manifest `item` = exchange id, `turn` = index,
  `role` = talker index, `wt`); manifest `lilt: {ok15, ok025}` on every training speech clip (recognised after the
  contour change x1.5 / x0.25, D9 gate); vocab `conversations` [{id, topic, talkers, pair ('mixed' | 'same' |
  'similar' | 'mixed3' | 'same3'), f0gap (st, closest two talkers), voices (per role), sexes, turns [{role, text,
  words, clip}], questions [{id, q, answer, keys, foils, turn, role}]}] and `twovoicesWeekly` [{id (clip id), text,
  words, keys, voice, probe}] (the shape of openProbe); `data/phon.js` (below).
- `data/phon.js` (M6; tools/audio/phon.py) — `ES.data.phon = {v, built, typo: {len: [6, 9], max: [1, 2, 3]}, pron,
  nb, hom, forms, real, num}` for every word the app can ask for: CMUdict pronunciation; up to 8 sound-alike options
  (one or two phoneme substitutions, vowel for vowel and consonant for consonant, so phoneme count, syllables and
  stress stay; two only in words of 4+ phonemes with the stressed vowel kept; ranked by a confusability cost in
  which place of articulation is the cheapest change, then manner, voicing and nasality, vowels dearest (Miller &
  Nicely 1955), commoner words first on ties; never a homophone of the word or of another option, another form of
  the word, a Lab matrix word or Two-voices label, a name, a function or offensive word; Zipf >= 3.2); homophones
  (first CMUdict pronunciations match both ways); plural / -s forms (SCOWL's S flag, irregular plurals); the real
  words (CMUdict and SCOWL lower-case, Zipf >= 2.5, plus rarer real sound-alikes) within `typo` edits of some key, so
  a scorer can tell a real word ("waiter") from a typo ("watre").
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
6. Beds (`noise.py`): seamless loops (tail cross-faded into the head), -24 dBFS RMS; `adb` of a bed = RMS; 10 s in
   1.0 (the probe bed keeps that), 60 s from 1.1 (20 training beds, several non-overlapping windows per scene).
6b. 1.1 (M3): `content_phrases.py` (Far 170: 30 new carriers), `content_echo.py` (Echo 185: echo-101..200 and a
   buffer echo-201..225, values least-used-first across all messages), `content_repair.py` (159 pairs; 1.0 order
   kept), `content_voices.py` (four shared lines) and `jobs.py` job `voices`; `noise.py` 60-s beds; `rooms.py`
   measured rooms; `natural_open.py` open-set LibriVox readers and AudioMNIST training digits; `vocab11.py` (vocab
   additions above); `layout.py` (D1 packs); `bed_exposure.py` (the M3 recurrence check); `pitch.py` (F0 movement).
6c. 1.1 (M6): `phon.py` (data/phon.js, run by registry.py); `content_conversation.py` + `render_conversation.py`
   (Conversation; voicing in the 'convs' database); `content_twovoices.py` + job `twovoices` (the Lab's weekly Two
   voices); `lilt_gate.py` + `lilt.mjs` (D9 gate on the staged MP3s; then pack.py again writes the flags);
   `fix_wt.py` also refines the word times of Piper turns.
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
  161 messages ship (3, 4 and 5 details: see data/vocab.js).
- The Voices lines are said by every cast voice; a voice that misses a line after the speed retries lacks it
  (`voicesLines[i].voices` lists who says it), so the engine should offer a line only when every candidate has it.
- Open-set LibriVox sentences: 2.0-6.0 s, 5-16 words, a capitalised first word and no capitalised word after it,
  every word in CMUdict, Zipf >= 3.0 and not archaic, both recognisers agree on the shipped MP3; sex from the
  median F0 of all a reader's sentences (no metadata);
  readers whose id is a Piper voice are skipped (that voice imitates the reader). Result: 42 LibriVox readers in
  all (10 from 1.0); 24 new training readers with 42 open-set sentences; 8 held-out readers (4 f, 4 m) with 68
  complete sentences (6-10 each) for E1.

Budget (D1; the brief's target was 12 MB of MP3 "unless you show a reason"):
- As built: 17.06 MB of audio (22.8 MB of JS packs). The 1.0 content kept is 7.96 MB; the additions are 20 beds
  2.41 MB at 16 kbps (the 1.0 loops, 0.27 MB, retired), Echo +1.79 MB (105 new messages of about 5.5 s), Repair
  +1.08 MB, Voices lines 0.90 MB, Far +0.87 MB, natural training material 0.75 MB, measured rooms 0.68 MB and the
  Lab's open-set sentences 0.63 MB.
- Why not 12 MB: at the 1.0 speech rate the brief's minimums alone (Far 150, Echo 150, Repair 300, 20 beds of
  60 s, 8 held-out readers, about 20 rooms, the lines for every cast voice, about 40 readers) come to about
  16.7 MB. Coding all training speech at 16 kbps would give about 13.6 MB (12.4 MB with 8-kbps beds), but it
  removes the 4-6 kHz band measured above, where consonant cues live, and every clip's recogniser check ran at
  24 kbps; so this build keeps 24 kbps for speech and 16 kbps only for beds.
- What it means: on Pages a first session needs the 'first' packs, 3.28 MB of JS (target 4 MB); the Lab packs
  load only for the Lab. The single offline file with every pack measured 25.3 MB (tools/build-single.mjs, built
  in the branch and not kept), over the 16 MiB limit of a single artifact page, which the shell's builder flags.
  Options for the lead: publish it as a file (the artifact file publisher takes 32 MiB), let the single file
  leave out some later packs, or trim content (for example Echo to 150 messages saves 0.19 MB, three Voices lines
  instead of four 0.23 MB, church responses cut at 2 s 0.13 MB).

Content corrections found by the real-data tests (1.1):
- Echo template t13 ("Room {room} is booked for {people} people") put two number facts in one message, so the
  engine offered one as a foil for the other; its 10 messages stay in the render list but never ship
  (content_echo.EXCLUDED_TEMPLATES). 161 messages ship.
- 19 new Repair keywords were also Strange (SUS) words, which made Repair's sound-alikes look like neighbours in
  Strange; their 37 sentences never ship (content_repair.EXCLUDED) and 22 new pairs replace them; check() now
  rejects a keyword that is a Strange word. 318 sentences ship.
- LibriVox: 17 kept sentences began in lower case (a full stop in the wrong place, so a fragment) and were dropped;
  two held-out readers whose median F0 over all sentences was ambiguous (156 Hz) moved to training with two
  sentences each; sex labels come from all of a reader's sentences, not the first (05722: 124.9 Hz).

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

## 1.1 (M6): Conversation, weekly Two voices, data/phon.js, lilt gate, budget

Conversation (plan D7):
- 69 original exchanges (content_conversation.py: four one-sentence turns of 3-10 words (one exchange has five), 40 with
  two talkers and 29 with three, 2-3 questions each; no name, no Lab matrix word, no call-sign or cast name; the
  checker also refuses foils that are said in the exchange, are another form of the answer or are not within two
  phonemes of it with the same syllable count). Answers are single words of one turn (the typed keyword); foils are
  hand-picked sound-alikes (3-4; phon.py's `nb` gives the engine more).
- "Cast and natural voices": recorded natural voices cannot say new scripts, so the talkers are the cast's English
  Kokoro voices and the 20 Piper LibriTTS voices (each modelled on a natural LibriVox reader); natural recordings
  stay in the noise (babble) and the Lab. Accented voices are left out so that the exercise's difficulty comes from
  its own dials. Talker classes rotate (render_conversation.py): two talkers 'mixed' (woman and man), 'same' (same
  sex, median F0 >= 3 st apart) and 'similar' (same sex, same synthesiser and accent, <= 2 st); three talkers
  'mixed3' and 'same3' (every same-sex pair >= 2 st apart). Voices are drawn least-used first (42 voices, 2-5 roles
  each after the re-voicings).
- A talker keeps one voice through an exchange: when a turn fails the recogniser at x1, x0.95 and x1.05, the whole
  role is voiced again by the closest voice that fits the class (9 roles in 9 exchanges), and its earlier clips are
  set aside.
- Turns are kind 'turn' (not 'sentence'), so no existing generator (babble draws any 'sentence') picks them up.

Weekly Two voices (Lab E2, the lead's request of 2026-12-03 and m6-lab's 17:43 line):
- 100 original short sentences (content_twovoices.py: 6-9 words, >= 3 keywords, >= 2 keywords no other sentence
  uses, none repeating a training, Conversation or CREMA-D text), each said by ONE of 8 held-out Piper speakers (4 f,
  4 m, clear in scan_piper's scan, not in training, not a LibriVox reader of the build), so a sentence heard as a
  target never returns in another voice. 98 passed the recogniser (alternatives: the other voices of the same sex);
  the build ships the first 60 (layout.WEEKLY_SHIP, 10 weeks of six), 6-9 per voice, 1.4-2.5 s; the rest stay
  rendered.

Lilt gate (D9), build-time part: every training speech clip (1,780), decoded from its shipped MP3, through the app's
own js/audio/dsp/psola.js (D.lilt at 16 kHz, run in Node by lilt.mjs) at x1.5 and x0.25, then the recogniser with
the rule every clip passes. The contour moved as asked (F0 SD x1.45 and x0.26, medians), but word-for-word
recognition fell to 93.0 % and 92.3 %, short of the 98 % bar. A control on 300 of the same clips (white noise at +30
dB SNR, no pitch change) fell to 92.3 %: every clip was kept because it passed on its own audio, so any small change
shows the ~7 % that sit at the edge of the strict rule; the contour change is not worse than that noise. Each clip
carries `lilt: {ok15, ok025}` (1,579 pass both). 20 random processed clips (10 per condition, from clips that passed,
20 different voices, unlabelled) and a private key are outside the repository for the owner's blind check.

Budget (R6 and the brief: single offline file <= 28 MB). With the new content the file measured 29.79 MB. In
order: (1) training beds 16 kbps CBR -> 12 kbps ABR (MPEG-2 at 16 kHz has no CBR between 8 and 16; 8 kbps removes
everything above ~3 kHz): 2.41 -> 1.76 MB of MP3; on 8 of the 20 beds the band levels against the original stay
within 0.5 dB up to 2 kHz and fall by 1.0-7.4 dB at 3.15 kHz, 2.4-12 dB at 4 kHz and 2.1-17 dB at 5 kHz (CBR 16:
<= 0.6, 0.7-2.3 and 1.3-6.3 dB), nothing above 6.3 kHz either way (the traffic and station beds lose most); in
the 1.1 noise mixes a recording is 10-30 % of the noise power beside live babble and synthetic noise; (2) the background talkers of pack babble (masker only) 24 -> 16 kbps: 0.37 -> 0.24 MB, recogniser pass 40 of
43 (3 dropped); (3) the AudioMNIST training digits, which no generator reads, stay out (0.34 MB; renders kept;
layout.SHIP_TRAINING_DIGITS); (4) 60 of the 98 weekly sentences ship. Result: 18.20 MB of audio, single file 27.98
MB with the code as of this build. Further levers if the code grows: WEEKLY_SHIP 48 (-0.10 MB), Echo 161 -> 150
messages (-0.24 MB), church responses cut at 2 s (-0.17 MB).

## 1.1 fix round 3 (R14): crossed sets, so memory does not answer

Ruling R14 (CONTRACTS-v1.1 §7): a scored answer must need the trial's sound even for a player who remembers every
earlier trial. The cue a memory can use is the voice plus every other word of the item, so every scored word is
crossed with the other words inside ONE voice: each cue is shared by at least four items with different answers,
the answer is drawn uniformly inside the set, and the options are the set (cue-matched foils). Content:
tools/audio/content_r14.py; build-time selection: tools/audio/r14.py (a set ships only when complete; the 1.0/1.1
items these sets replace are retired, their renders kept); checks: validate.py r14_checks; engine:
js/engine/items/adapt.js (crossed, cohorts, far cues, echo voices), data.js cueAnswers, common.js slot(cue).

| Exercise | Set (one voice) | Planned | Shipped | Before (1.1 freeze) |
|---|---|---|---|---|
| Crowd | name + word × number, 4 × 4 = 16 phrases; two cohorts with their own words and numbers, other talkers from the target's cohort | 22 voices, 352 | 17 voices (cohort A 12, B 5), 272 | 441 call-sign clips, 52 voices |
| Far | own carrier with two rhyme families crossed, 16 sentences + 2 room cues | 12 voices, 216 | 12 voices, 216 | 163 phrases, 20 voices |
| Strange | "The A verbs the B." two two-syllable families crossed, 16 | 15 voices (+3 stand-ins), 288 | 13 voices (tiers 1/2/3: 3/2/3, plain 5), 208 | 148 SUS, 35 voices |
| Repair | a frame shared by four endings ('hi': class-constrained; 'lo': a rhyme family) | 20 voices × 4 frames, 320 | 78 frames, 312 | 318 sentences, 20 voices |
| Echo | messages composed at run time of one-fact sentences: caller, place, day, time, number, object, 6 values each | 10 voices, 360 | 10 voices, 355 | 161 messages, 24 voices |

Natural recordings cannot be crossed (Strange's LibriVox sentences, Conversation's turns): the generator marks a
trial `meta.memoryPossible` when the player has heard the item before, and the learner, level and plateau skip it.

The variety trade-off (lead's design call, 2026-12-04 01:44 UTC): crossing inside one voice needs 16 or more clips
per voice, so the voices per exercise fall (Crowd 52 → 17, Strange's sentences 35 → 13, Echo 24 → 10) while the
items per voice rise; every voice keeps its own families and carrier where neutrality allows (Far, Strange, Repair,
Echo values), Crowd's cohorts share theirs. Strange's natural sentences, Voices, Conversation and the beds are
unchanged in variety.

Render rules added in this round (DECISIONS 2026-12-04): the scored words must be heard exactly; the carrier may
differ in up to a third of the words in Far, a fifth in Strange and Repair (jobs.py CARRIER_WER); Crowd's phrases and
Echo's fact sentences stay word for word. Alternates per item: Kokoro x0.9, a cut of the hiss some voices leave after
the last word (render_phrases.py tail_cut; heard as "Nines"), full stops, 0.15 s before each word's onset
(word_gaps; "pan, two" heard as "Pantu"), a longer comma pause; Strange x0.85 for three accented voices; Piper
x0.9, x1.1, two steadier readings (noise_scale 0.4), another sample and two with noise_scale 0.3. Stand-ins of the same
tier took over the families of three accented Strange voices (pm_alex for pf_dora, hm_psi for if_sara; hm_omega for
zm_yunjian also failed). Not shipped: Crowd af_aoede, am_liam, bf_alice, bf_lily, bm_daniel (1-3 phrases missing);
Strange pf_dora (pm_alex ships), if_sara, zm_yunjian, hm_omega, p8684 (one sentence); Repair two frames of p1100
('quart' heard as 'court'; 'cola' cut off).

Near-twins (Crowd's hardest similarity step, the target's own voice resampled) need a name the target does not say:
each shipped voice also says four twin-only phrases (content_r14.crowd_twin_items; 66 of 68 rendered) with two names
no voice of its cohort calls, on a diagonal of its words and numbers; tag 'twin', never 'callsign', never a target or
an option (adapt.twinsBy). Small cohorts: Crowd picks a target whose cohort can supply the planned talkers of the
planned sex (and, at level 1, partners 2-6 semitones away where the cohort has them).

Budget after the publish (1cabb5b): 2,444 clips, 18.455 MB of audio (pack.BUDGET 19.5 MB); single offline file
28.78 MB (`node tools/build-single.mjs`; the brief's limit 31.0 MB); first visit 7.30 MB raw, 3.45 MB gzip (sw.js
FILES as S11-08 counts them; limit 3.6 MB), of which the five first packs 2.23 MB.

Rooms (S11-09): rooms.py labels and maps measured rooms by T_mid (the mean of the 500 Hz and 1 kHz octave T20s);
the broadband T20 stays as `rt60bb`. Beds (RV11-science L6): 16 more 60-s beds (noise.py BEDS3; 36 training beds,
2,162 s), and js/engine/items/beds.js counts every hearing a trial can add before it picks a stretch (LIMIT 4 a
fortnight: Crowd and Far with "I didn't catch it" take stretches heard at most once, others at most twice,
listen-only items three times).

## 1.1 fix round 4 (RV11b-stimuli): probes apart, gap lengths, six options, last answers

The independent re-check of R14 (docs/dev/reviews/RV11b-stimuli.md) left these; fix4-items, 2026-12-04.

- S11b-02, the Lab's probe sentences stay out of training. tools/audio/probe_near.py defines a near-match (words
  lower-cased, -s/-es/-ed/-ing taken off): a shared run of four words holding two content words; three of a probe
  sentence's keywords; or two of its keywords within four words of each other in both texts, one of them not among the
  commoner English words (wordfreq Zipf < 4.5). Keywords: the scored words of the weekly Two-voices, open-set and 1.0
  Two-voices sentences; a story sentence's content words (first two rules only). content_r14.check() applies it before
  a render, validate.py to every staged training clip (an error). The probes did not change; training did: four Repair
  frames re-worded (fixed the broken … in the kitchen; a … landed on the garden fence; planted … by the door; painted
  the fence …), Echo's place "the car park" → "the bandstand", Conversation conv-041 t1 (tutorial; umbrella/train →
  book/tram), conv-037 t3 (violin → cello, with its options) and conv-008 t4 (not asked; a flask and a map, as in story
  7), and six background sentences (new ids `-r2`; content_babble.RETIRED never ships).
- S11b-03, the gap's length. A Repair frame now lists six candidate endings of one syllable count (hi: same class, so
  all fit; lo: six rhymes); all are rendered, and r14.repair_choice ships the four whose lost stretches (the word
  times the mask covers) are closest in length; the other two are the frame's six-option extras. 80 frames ship (p1100's
  two are back). Syllable-counting responder: 0.506 → 0.25 (chance). Longest/shortest lost stretch: hi median 1.59 →
  1.23, lo 1.36 → 1.17 (max 1.71; 30 of 80 frames above 1.25, validate warns). A listener who remembers every
  ending's length in that voice to within 15 % still scores about 0.39–0.42 (hi) and 0.33–0.43 (lo) against 0.25
  (tests/sim/items.mjs, reported): matched words cannot take that to chance; a gap of fixed length per frame would,
  but needs the audio engine to insert time (open).
- S11b-04, six options. A crossed set's extra options are its own (vocab.sixExtra): two more rhymes of the family
  (Far 24 of 24 families, Crowd's two word families, Strange 8 of 30) or a Repair frame's two candidates that did not
  ship; else the pool pair as before. They are never an answer for the cue, so the floor stays 1 in 4 (answers.fitOf).
  Rhyme-majority guess at six options: Far 0.247 → 0.167, Crowd 0.208 → 0.167, Repair 0.182 → 0.167, Strange 0.210
  → 0.20–0.22. A guesser who learns which words are ever an answer now also gets 1 in 4 at six (it got 1 in 6 with the
  pool pair), the same as R14's memory floor there.
- S11b-01 (engine, items/voices.js): "Who is talking?" takes its options first (recent talkers out of every option
  while the met cast allows) and the talker uniformly among them.
- S11b-06: fix_wt.py never puts an onset before the previous word's + 50 ms; 24 Piper clips with an inverted or
  3–12 ms word were refined again. S11b-07: "cracker" → "hacker" (im_nicola; content checks apply phon.blocked, with
  "butter" allowed as a known false positive). S11b-09: AIR's MIT notice in licences/AIR-MIT.txt. Pipeline: an exchange
  settled for its texts is never voiced again when the voice plan moves, a re-texted one keeps its voices, and a turn
  ships only in its exchange's voicing (10 unused turns left the conversation pack).
- Not done: S11b-08 (call-sign names that match the voice's sex need every Crowd phrase rendered again; wording asked
  of the Crowd view instead). S11b-05 is a report: tools/audio/asr_margin.py runs a second recogniser pass on every
  shipped R14 clip with 30 ms of silence after its decoded MP3 and lists the clips that flip (progress notes).

## 1.2 (M3, stimuli12): event speech, held-out tables, other-language crowds, music, scenes, Conversation

Brief docs/dev/briefs/v1.2/stimuli12.md; contract docs/dev/CONTRACTS-v1.2.md; progress docs/dev/progress/stimuli12.md.

Event speech (plan B1; contract §2.2 kinds `callout`, `shout`; content_events.py, render_events.py):
- Callouts: every call sign of vocab.names (Crowd's 16, the list a player's own call sign comes from) in three wordings
  ("Daisy!", "Hey, Daisy!", "Daisy, over here!"; "Daisy! Over here!" where the recogniser ran "over here" into
  "overhears") by eight cast voices, four of each sex, two per sex from each Crowd cohort (af_heart, bf_emma, af_nova,
  af_sky; am_michael, bm_george, am_onyx, am_echo). Kept 313 of 384 on the first pass (bare 91, hey 101, over 121);
  every call sign has 7-8 voices of both sexes (harper 7). Shouts: ten friendly lines by the same voices, 74 of 80.
  A retry pass (the 1.1 call-sign fixes: the breathy release after the last word cut, then 0.15 s before each word,
  both wordings) gave every dropped item of the shipped voices one more chance. Shipped (B-06: six voices, bf_emma and
  am_onyx left out; B-11: five fragile "hey" takes set aside): 254 callouts, every call sign in three voices of each
  sex and all three wordings, and 58 shouts; pack 'events' 312 clips, 387 s, 0.886 MB of MP3 (1.193 MB of JS).
- Rules (content_events.check): no word that an exercise with events asks for or offers (answers, written and
  sound-alike options, call signs, cast and caller names, numbers, Lab matrix words: answer_words()), no alarm or
  distress wording, every word in CMUdict; no near-match with a Lab probe sentence (probe_near.scan).
- Raised effort is made in signal processing (the synthesisers have no effort control): Kokoro at speed x0.9 (longer
  vowels), then a WORLD re-synthesis (pyworld, build time) with F0 +3 st and its movement x1.25, +5 dB from 1.5 to
  4 kHz (0 below 500 Hz, 60 % of it at 8 kHz) and voiced aperiodicity x0.7. Measured on the kept clips: F0 +3.0 st;
  energy 1-4 kHz re 0-1 kHz +3.95 dB (2.5-4.8), as loud speech (+3.3 dB, Graetzer 2017 via R13). Level is the
  renderer's (`db`). Timing unchanged, so the synthesiser's word times (`wt`) hold.
- Recogniser check on the 16-kbps MP3 the clips ship as (kbps 16, like the masker-only babble talkers): 387 clips,
  478 s, 1.092 MB of MP3 (1.472 MB of JS), pack 'events' (exercises ['events']: the gate loads it only for sets that
  can hold events). Two takes passed at render and failed the pack's second pass (B-11's margin): dropped.

Held-out tables (plan D3; heldout.py -> data/heldout.js; validate.heldout_checks): beds by recorded scene (never the
only scene of a category, never a first-pack bed, at most one per category per seed; never a music bed, whose piece
also plays inside the party and bar scenes), rooms by measured room (never
the only room of a size), masker kinds = the other-language crowds by language, event kinds horn / alarm / impact /
crowd burst (Lab only for everyone: bark, bell, chirp; never held out: siren, callout, shout, jump). `pick` groups per
dimension (beds 2, rooms 1, masker kinds 1, event kinds 1), drawn by the engine from the player's seed.

Other-language crowds (plan D1, R20 V6; content_babble_lang.py, crowds.py): 24 everyday sentences written for this app
in each of Spanish, French, Italian, Brazilian Portuguese and Hindi; six talkers per language, three of each sex, the
Kokoro voices of that language first, then Kokoro voices of other languages (never an English-model or probe voice);
espeak-ng phonemes of the language (every phoneme in the model's vocabulary, no language switch). Each crowd: six
talker streams (each talker's eight sentences in a seeded order, 0.3-1.0 s apart, repeated in a new order), each at
its own distance (1-6 m: direct-to-reverberant +6 to -6 dB, level -0.5 x 20 log10(d) with +-1.5 dB spread) in one
synthetic room per language (synth_rir: direct sound, 8 early reflections, a diffuse tail decaying with the room's
RT60, longer below 500 Hz and shorter above 2 kHz). Measured rooms are not used for beds: a player may hold out a
measured room (D3), and a bed recorded in it would train that room. Kokoro licence as before (Apache-2.0 weights;
the training-data note in LICENSES-ASSETS.md applies); espeak-ng at build time only.

Music (plan D1; music.py): recorded music with clean licences only, from the librosa example data on GitHub (each
file's .txt and .toml licence notes read; files checked against librosa's SHA-256 registry; raw files in
../corpora/librosa-music/). Kept: "Vibe Ace" and "Dance of the Sugar Plum Fairy" (Kevin MacLeod, CC BY 3.0), Brahms'
Hungarian Dance No. 5 (US Army Strings, public domain), "Jesu geh voran" (ChoraleBricks, CC BY 4.0) and a jazz trumpet
loop (Mihai Sorohan, CC BY 3.0, used in one scene). Rejected: "Choice", "Pistachio Ice Cream Ragtime", "Sweet Waltz"
(CC BY-NC) and "Let's Go Fishin'" (its two notes disagree: CC BY 3.0 and CC BY-NC-SA 4.0), the only piece with vocals.
Four beds (58.5, 60, 40.5 and 30 s): quiet head and tail cut (trim_quiet), level ridden like a venue's sound system
(ride: 60 % of a 1-s envelope's change taken away, at most +-10 dB; the Brahms excerpt's 0.5-s levels spread 8.3 dB
before, 2.7 dB after), looped. Category 'music', tags music:instrumental and genre:<jazz|orchestral|strings|wind>.
No clean piece with singing was reachable: ccmixter.org was requested (requests.md 2026-12-10) and not opened. The
brief's fallback, procedural music with TTS vocals, was not built in 1.2 (open; see the progress note).

Party and bar scenes (plan D1; scenes.py): seven 60-s scenes (jazz bar, pub, wine bar, restaurant, beer hall, café
terrace: category 'bar'; house party: 'party', beside the 1.1 party bed) from CC0 crowd recordings no 1.1 bed uses
(each file or stretch in one scene only, rare full-scale spikes held 18 dB over the layer's RMS), the music beds' pieces
through a synthetic room, synthesised clatter (glasses, cutlery, plates, cups, mugs: damped partials and a contact
noise below 7.5 kHz, 0.5-2 events a second, +-6 dB) and synthetic rooms (RT60 0.25-1.2 s). Every new bed carries `lv`
(L10 / L50 / L90 of 125-ms frames in dB re its RMS, the spread of 0.5-s levels, the spectral centroid) and each scene
`mix` (each part's RMS in dB re the scene): babble -0.2 to -3.1 dB, music -3.1 to -9.9 dB, clatter -11.8 to -18.0 dB;
L10 +2.3 to +3.4 dB, L90 -3.4 to -6.0 dB, spread 1.4-2.7 dB, peaks at most -4.6 dBFS.

Conversation (B-04; content_conversation12.py; R14, R17): 64 exchanges written for 1.2 (conv-070 to conv-133, 134
questions) in pack 'conversation2' (web-only), voiced like 1.1's (render_conversation.py; every turn heard word for
word on its MP3). Every new question stayed practice until the lead's isolated blind readers (sheets from
conv_blind.py, one question per exchange per sheet): two fresh reader sets scored 0.381 and 0.373 against chance 0.250;
the 44 questions both sets got right are practice for good (content_conversation12.PRACTICE), the other 90 scored, so
211 questions in 121 exchanges are scored and 9 exchanges are listen-only (5 of them new). With the 90 scored, the house
option-geometry responders of tests/unit/engine-conv.test.mjs beat chance inside talker classes (the longest option
0.293 overall; by class the shortest 0.292, the phonetic hub 0.298, the most typical spelling 0.30): the one unsaid
written option of 22 new questions was chosen again from a written pool of the same kind (no audio change), and every
bin of that test is now within chance + 0.015 (low ones only where their opposite stays within chance + 0.02);
tests/sim/conversation.mjs passes (a word-catcher 0.339 against its bound 0.35; who said it at chance in every class).
The final blind check runs on the scored questions as committed (conv_blind.py --scored: sheets of 59, 30 and 1).

Synthesised rooms (D2 fallback; synth_rooms.py; the lead's ruling of 2026-12-10 22:53, applied 2026-12-17 because the
owner did not open speech.fit.vutbr.cz): 20 responses of eight shoebox rooms of loud places (bar, restaurant, canteen,
café, station concourse, living room, sports hall, shop) at 1 to 15 m, simulated with pyroomacoustics (image sources to
order 3, ray tracing for the tail, air absorption), walls absorbing what Sabine's formula needs for each room's occupied
reverberation time (0.45 to 3.0 s, x1.25 for the simulation's drier result, more absorption at high frequencies).
Measured like the AIR responses: T_mid 0.44-2.91 s (living room 0.44-0.45, café 0.66-0.69, shop 0.68-0.74, bar
0.80-0.82, restaurant 0.89-0.97, canteen 1.16-1.18, sports hall 1.93-2.09, station 2.28-2.91), DRR +0.8 to -13.3 dB
falling with distance. A first version with named materials gave 3-7 s in bars, shops and canteens and broken tails in
the two largest rooms; it was replaced before any publish. Kind 'rir' with `room.synthetic: true`, "(synthesised)" in
every name, voice 'synth.rooms', pack 'rooms2' (exercises ['far'], web-only: the offline file leaves it out, and the
parity rule keeps it out of held-out picks); validate fails a synthesised room without both marks, and counts only
measured rooms as measured. The app calls a room measured in places (js/game/ui-home.js gift text; far.js and
rhythm.js name every 'rir' a measured room in code): told to the owners in requests.md.

B-11 (asr_recheck.py): every shipped training speech clip (2,559) heard again by Parakeet with 30 ms of silence after
it, and the 130 that flipped by Whisper base.en: 91 fragile (both missed). 74 came from phrase jobs: 67 got a strict new
take (it must pass the plain and the padded pass), 7 kept (no strict take passed, mostly intros whose rare name the
padded pass spells another way). 12 Conversation turns: 11 strict new takes in the same voice and words (tried in a
scratch database, so a failed try never takes a turn out), among them the answers "hall" (conv-003) and "lemon"
(conv-002) that both recognisers had heard as "hole" and "little"; one kept. 5 callouts whose "hey" both heard as
another word were set aside; every call sign keeps three shipped voices of each sex in all three wordings.

Budget (B-06; the lead's 2026-12-11 message: a release blocker). The single offline file measured 32.21 MB with every
pack inlined after the first 1.2 publish (events, music, scenes), over the 31.0 MB warning (R14) and near the 32 MiB
publish limit, before the crowds and the 1.2 Conversation pack. The cut, measured:
- Packs only the Pages build carries (lazy there): conversation2, music, scenes, rooms2 (data/packs.js `single: false`,
  layout.SINGLE_OUT, with `what` in plain words). The offline file keeps every 1.1 pack, 'events' and 'crowds' (the
  lead's decision of 2026-12-11 01:06 UTC: the other-language crowds are the held-out masker dimension the Lab tests).
- Parity rule (DECISIONS, same time): held-out groups come only from packs every build carries (heldout.py; validate
  and single_subset's check fail on a held-out item in a left-out pack), so a seed's picks and the Lab's forms are the
  same in both builds; the cut never touches data/heldout.js.
- The offline file's data is cut to match as the file is built (tools/audio/single_subset.mjs: clips of left-out
  packs, exchanges with a left-out turn, left-out packs), so no code path there asks
  for a sound it lacks, and ES.data.singleLeftOut {packs, what, bytes, mb, text} lets the app say plainly what the
  file leaves out (the shell shows `text`; wiring in tools/build-single.mjs requested from the shell owner).
- Event speech ships in six of its eight voices in every build (content_events.SHIP_VOICES; every call sign keeps
  three voices of each sex).
- Bitrates unchanged: scored speech 24 kbps CBR, event speech 16 kbps CBR, beds (crowds, music, scenes included)
  12 kbps ABR, rooms 16-bit WAV; 8 kbps removes everything above about 3 kHz.
- Measured on the first publish: 30.96 MB with the cut (32.21 MB without); a headless file:// load at 360 x 740 had
  no page errors, every kept clip's pack present, 69 exchanges. With six event voices and the crowds and the 1.2
  Conversation pack out, about 30.65 MB.
- Final 1.2 data (2026-12-17, 3,046 clips, 23.75 MB of audio on Pages): the single offline file is 31.28 MB
  (tools/build-single.mjs; left out conversation2 2.33 MB, scenes 0.64 MB, rooms2 0.73 MB as WAV, music 0.29 MB: 287
  clips, 3.98 MB of sound), 0.72 MB under the 32.0 MB warning; a headless file:// load at 360 x 740: no page errors,
  every kept clip's pack present (2,759 clips), 69 exchanges, the 20 measured rooms, ES.data.singleLeftOut naming the
  four left-out packs.

## Numbers (last build)
<!-- stats:start -->
_Generated by tools/audio/report.py at 2026-12-17 15:40 UTC._

Total: 3046 clips, 133 voices, 23.75 MB of audio (MP3, and WAV for room responses; budget of the single offline file 20.3 MB); recogniser pass on the decoded MP3 of kept speech clips: 100.0%; clips sent back after MP3 coding in the last pack: 0.

| Pack | Stage | Clips | Seconds | Audio MB | JS MB | Exercises |
|---|---|---|---|---|---|---|
| babble | first | 40 | 111 | 0.237 | 0.317 | crowd, echo, repair, far, seek, strange |
| beds-a | first | 3 | 180 | 0.265 | 0.354 | crowd, echo, far, seek, repair, strange, voices |
| far-a | first | 72 | 136 | 0.440 | 0.591 | far |
| starter | first | 239 | 342 | 1.133 | 1.523 | crowd, seek, voices |
| strange-a | first | 64 | 99 | 0.325 | 0.438 | strange |
| beds | later | 33 | 1982 | 2.890 | 3.855 | crowd, echo, far, seek, repair, strange, voices |
| cast | later | 190 | 408 | 1.308 | 1.751 | voices, game |
| conversation | later | 277 | 636 | 2.031 | 2.719 | conversation |
| conversation2 | later | 256 | 737 | 2.325 | 3.110 | conversation |
| crowds | later | 5 | 300 | 0.445 | 0.593 | crowd, echo, far |
| echo | later | 355 | 475 | 1.584 | 2.135 | echo |
| events | later | 312 | 387 | 0.886 | 1.193 | events |
| far | later | 144 | 267 | 0.866 | 1.163 | far |
| music | later | 4 | 189 | 0.291 | 0.388 | crowd, echo, far |
| natural | later | 42 | 130 | 0.410 | 0.548 | strange |
| repair | later | 320 | 568 | 1.847 | 2.489 | repair |
| rooms | later | 20 | 21 | 0.676 | 0.902 | far |
| rooms2 | later | 20 | 23 | 0.729 | 0.973 | far |
| scenes | later | 7 | 420 | 0.635 | 0.847 | crowd, echo, far |
| strange | later | 144 | 224 | 0.738 | 0.992 | strange |
| words2 | later | 99 | 161 | 0.527 | 0.708 | crowd, seek, voices |
| probe | lab | 272 | 676 | 2.152 | 2.877 | lab |
| probe-open | lab | 68 | 200 | 0.631 | 0.844 | lab |
| probe-weekly | lab | 60 | 119 | 0.384 | 0.515 | lab |

By stage: first 2.40 MB audio, 3.22 MB JS; later 18.19 MB audio, 24.37 MB JS; lab 3.17 MB audio, 4.24 MB JS; all packs 23.75 MB audio, 31.83 MB JS.

| Kind | Set | Clips |
|---|---|---|
| bed | probe | 1 |
| bed | train | 52 |
| callout | train | 254 |
| digit | probe | 80 |
| intro | train | 38 |
| phrase | train | 546 |
| rir | train | 40 |
| sentence | probe | 209 |
| sentence | train | 1125 |
| shout | train | 58 |
| story | probe | 10 |
| turn | train | 533 |
| word | probe | 100 |

| Source | Set | Voices | Clips |
|---|---|---|---|
| air | train | 1 | 20 |
| audiomnist | probe | 8 | 80 |
| cremad | probe | 8 | 81 |
| kokoro | probe | 2 | 110 |
| kokoro | train | 36 | 1248 |
| librivox | probe | 8 | 68 |
| librivox | train | 33 | 51 |
| ms-snsd | probe | 1 | 1 |
| ms-snsd | train | 2 | 35 |
| music | train | 3 | 4 |
| piper-libritts | probe | 8 | 60 |
| piper-libritts | train | 20 | 1260 |
| synth | train | 3 | 28 |

Render jobs (render_phrases.py): items, kept, kept on the first render (main wording and voice at the base speed), kept with an alternative voice or wording, recogniser misses logged along the way.

| Job | Items | Kept | First try | Alternative | Misses |
|---|---|---|---|---|---|
| starter | 240 | 239 | 174 (72%) | 53 | 161 |
| babble1 | 16 | 16 | 16 (100%) | 0 | 0 |
| wave2 | 80 | 79 | 52 (65%) | 21 | 90 |
| piper_cs | 100 | 88 | 31 (31%) | 42 | 336 |
| babble2 | 20 | 15 | 13 (65%) | 0 | 9 |
| intros | 78 | 73 | 42 (54%) | 27 | 156 |
| sus | 150 | 148 | 121 (81%) | 11 | 66 |
| repair | 324 | 318 | 248 (77%) | 7 | 152 |
| echo | 175 | 161 | 94 (54%) | 28 | 243 |
| matrix | 80 | 71 | 64 (80%) | 0 | 56 |
| stories | 10 | 10 | 10 (100%) | 0 | 0 |
| far | 170 | 163 | 110 (65%) | 10 | 141 |
| voices | 152 | 152 | 147 (97%) | 0 | 16 |
| twovoices | 100 | 98 | 74 (74%) | 9 | 82 |
| crowd14 | 352 | 344 | 276 (78%) | 44 | 330 |
| crowdtwin | 68 | 66 | 56 (82%) | 6 | 75 |
| far14 | 216 | 216 | 121 (56%) | 43 | 270 |
| sus14 | 288 | 251 | 195 (68%) | 26 | 418 |
| repair14 | 480 | 478 | 363 (76%) | 41 | 280 |
| echo14 | 360 | 355 | 269 (75%) | 23 | 260 |

natural: 437 kept of 596 rows; not kept: {'not recognised': 2, 'actor not chosen': 72, 'ST-14: announcement, replaced by a body sentence': 4, 'mp3-asr': 1, 'reader not used (None, None, 0 sentences)': 35, 'fragment: starts in lower case (a stop in the wrong place)': 17, 'held-out reader without a clear sex label: moved to training': 15, 'reader not used (f, probe, 7 sentences)': 1, 'reader not used (f, probe, 2 sentences)': 1, 'reader not used (m, train, 0 sentences)': 2, 'reader not used (m, None, 0 sentences)': 9}.

words: 201 kept of 206 rows; not kept: {'not recognised': 5}.

Variants that failed and were replaced or dropped (sentences db): 1500; the logs in ../stimwork/logs list each miss with what the recogniser heard.

### Measured rooms (kind rir; tools/audio/rooms.py)

| Clip text | Size word | Distance m | RT60 s (T20) | EDT s | DRR dB | C50 dB | Seconds |
|---|---|---|---|---|---|---|---|
| church hall (Aula Carolina, Aachen), 1.2 m | hall | 1.2 | 3.24 | 0.962 | 6.87 | 12.59 | 3.0 |
| church hall (Aula Carolina, Aachen), 3.2 m | hall | 3.17 | 3.409 | 1.198 | -0.74 | 7.41 | 3.0 |
| church hall (Aula Carolina, Aachen), 5.1 m | hall | 5.14 | 3.462 | 2.43 | -4.99 | 2.66 | 3.0 |
| church hall (Aula Carolina, Aachen), 15.1 m | hall | 15.13 | 3.418 | 3.238 | -6.91 | -0.51 | 3.0 |
| studio booth, 0.6 m | small | 0.56 | 0.097 | 0.035 | 10.68 | 25.49 | 0.229 |
| studio booth, 1.6 m | small | 1.56 | 0.095 | 0.167 | 1.92 | 17.13 | 0.316 |
| lecture room, 2.4 m | large | 2.36 | 0.867 | 0.654 | 3.76 | 9.63 | 0.724 |
| lecture room, 3.9 m | large | 3.88 | 0.877 | 0.74 | -1.68 | 6.01 | 0.79 |
| lecture room, 5.4 m | large | 5.42 | 0.906 | 0.741 | -3.88 | 5.1 | 0.765 |
| lecture room, 7.0 m | large | 6.95 | 0.855 | 0.733 | -4.79 | 4.85 | 0.691 |
| lecture room, 10.0 m | large | 10.01 | 0.823 | 0.712 | -9.12 | 4.45 | 0.702 |
| meeting room, 1.5 m | medium | 1.54 | 0.285 | 0.135 | 5.72 | 17.96 | 0.28 |
| meeting room, 2.0 m | medium | 1.97 | 0.349 | 0.184 | 2.15 | 15.63 | 0.305 |
| meeting room, 2.8 m | medium | 2.79 | 0.351 | 0.242 | 1.83 | 13.8 | 0.323 |
| office, 1.1 m | small | 1.11 | 0.557 | 0.34 | 5.22 | 12.88 | 0.338 |
| office, 2.1 m | small | 2.1 | 0.546 | 0.478 | -0.78 | 8.71 | 0.355 |
| office, 3.1 m | small | 3.07 | 0.555 | 0.493 | -5.33 | 7.36 | 0.422 |
| stairwell, 1.1 m | medium | 1.05 | 0.885 | 0.444 | 9.4 | 14.55 | 0.918 |
| stairwell, 2.0 m | medium | 1.99 | 0.936 | 0.533 | 4.19 | 10.65 | 0.895 |
| stairwell, 3.0 m | medium | 3.02 | 1.0 | 0.717 | 0.95 | 7.87 | 1.052 |

### Synthesised rooms (kind rir, room.synthetic; tools/audio/synth_rooms.py; web-only pack rooms2)

| Clip text | Size word | Distance m | RT60 s (T20) | EDT s | DRR dB | C50 dB | Seconds |
|---|---|---|---|---|---|---|---|
| bar with a wooden floor (synthesised), 1.5 m | medium | 1.53 | 0.804 | 0.867 | -3.52 | 2.16 | 0.721 |
| bar with a wooden floor (synthesised), 3.0 m | medium | 3.01 | 0.82 | 0.788 | -9.7 | 1.18 | 0.742 |
| bar with a wooden floor (synthesised), 6.0 m | medium | 6.01 | 0.822 | 0.747 | -13.29 | 1.36 | 0.731 |
| small cafe (synthesised), 1.0 m | medium | 1.04 | 0.661 | 0.643 | -3.3 | 3.99 | 0.613 |
| small cafe (synthesised), 2.5 m | medium | 2.52 | 0.694 | 0.662 | -10.99 | 2.2 | 0.606 |
| canteen (synthesised), 2.0 m | large | 2.02 | 1.166 | 1.194 | -2.21 | 2.01 | 1.053 |
| canteen (synthesised), 5.0 m | large | 5.01 | 1.177 | 1.084 | -7.79 | -0.54 | 1.053 |
| canteen (synthesised), 10.0 m | large | 10.0 | 1.163 | 1.096 | -12.94 | -2.17 | 1.063 |
| living room (synthesised), 1.0 m | small | 1.04 | 0.442 | 0.446 | -5.76 | 6.02 | 0.424 |
| living room (synthesised), 2.5 m | small | 2.52 | 0.45 | 0.441 | -12.15 | 5.47 | 0.427 |
| restaurant with tiled floor (synthesised), 2.0 m | medium | 2.02 | 0.97 | 0.922 | -5.23 | 1.9 | 0.847 |
| restaurant with tiled floor (synthesised), 4.0 m | medium | 4.01 | 0.948 | 0.869 | -9.18 | 0.35 | 0.845 |
| restaurant with tiled floor (synthesised), 7.0 m | medium | 7.01 | 0.894 | 0.884 | -12.92 | -1.25 | 0.864 |
| shop (synthesised), 2.0 m | medium | 2.0 | 0.737 | 0.66 | -6.27 | 4.03 | 0.615 |
| shop (synthesised), 4.0 m | medium | 4.0 | 0.684 | 0.65 | -11.07 | 3.9 | 0.608 |
| sports hall (synthesised), 3.0 m | large | 3.01 | 1.926 | 2.157 | -1.51 | 2.03 | 1.741 |
| sports hall (synthesised), 8.0 m | hall | 8.0 | 2.09 | 2.031 | -7.89 | -1.38 | 1.829 |
| station concourse (synthesised), 3.0 m | hall | 3.01 | 2.284 | 2.961 | 0.77 | 3.81 | 2.478 |
| station concourse (synthesised), 8.0 m | hall | 8.0 | 2.909 | 2.641 | -5.5 | -3.45 | 2.734 |
| station concourse (synthesised), 15.0 m | hall | 15.0 | 2.626 | 2.833 | -7.93 | -5.31 | 2.754 |

### Recorded-bed recurrence (tools/audio/bed_exposure.py; plan M3 check)

A simulated player trains every day for 14 days; the most-heard half-second of any training bed and the category it belongs to (policy: `random` = uniform offset as the renderer draws today; `least` = the offset this player has heard least, per bed; `pool` = the same over every bed the trial may use).

| Dose and draw | Policy | Most-heard half-second (times) | Worst category | Mean |
|---|---|---|---|---|
| 1.0 dose (20 trials per exercise) | random | 19 | cafe | 2.7 |
| 1.0 dose (20 trials per exercise) | least | 10 | cafe | 2.7 |
| 1.0 dose (20 trials per exercise) | pool | 8 | cafe | 2.4 |
| 1.1 dose (B1: 60 + 40 + 40 trials) | random | 33 | cafe | 6.2 |
| 1.1 dose (B1: 60 + 40 + 40 trials) | least | 20 | cafe | 6.2 |
| 1.1 dose (B1: 60 + 40 + 40 trials) | pool | 16 | cafe | 5.5 |
| 1.1 dose, recorded bed on 45 % of Far and Echo trials, any category | random | 11 | cafe | 2.2 |
| 1.1 dose, recorded bed on 45 % of Far and Echo trials, any category | least | 5 | party | 2.3 |
| 1.1 dose, recorded bed on 45 % of Far and Echo trials, any category | pool | 3 | cafe | 1.7 |

Shared Voices lines: 4 lines; 38 of 38 cast voices say all of them; line-1: 38; line-2: 38; line-3: 38; line-4: 38.

### Conversation (plan D7; content_conversation.py, render_conversation.py)

133 exchanges (61 with three talkers), 533 turns (1372 s; 289 Kokoro, 244 Piper), 290 questions, 42 voices. Talker classes: mixed 24, mixed3 31, same 24, same3 30, similar 24. Every turn recognised word for word on its MP3; 459 of 533 on the first render (voice and speed as planned), the rest after a speed retry or with the role voiced again (19 clips set aside).

### Weekly Two-voices sentences (Lab E2; content_twovoices.py, job twovoices)

60 sentences ship (layout.WEEKLY_SHIP), each said by one of 8 held-out Piper voices (p249 7, p2787 7, p3379 8, p5622 8, p7384 8, p7434 6, p7909 9, p8225 7); 1.37-2.53 s; pack probe-weekly (stage lab).

### data/phon.js (plan A2/A4; phon.py)

1486 keys (1481 with a CMUdict pronunciation); sound-alike options for 656 of 731 closed-set words (518 with at least five); 243 with homophones, 1046 with plural or -s forms; 10695 real words within a typo of some key.

### Lilt gate, build-time part (plan D9; lilt_gate.py, lilt.mjs)

2242 training speech clips through js/audio/dsp/psola.js and the recogniser: x1.5 93.5% recognised (2096), x0.25 91.4% (2049); F0 SD reached x1.447 (IQR 1.297-1.493) and x0.264 (IQR 0.248-0.306) of the original.

| Kind | Clips | x1.5 recognised | x0.25 recognised |
|---|---|---|---|
| intro | 38 | 89.5% | 86.8% |
| phrase | 546 | 90.1% | 90.3% |
| sentence | 1125 | 94.8% | 91.3% |
| turn | 533 | 94.4% | 93.1% |

Control on 300 random clips of the same set: white noise at +30 dB SNR (no pitch change) left 92.3% recognised word for word, against 94.0% (x1.5) and 93.7% (x0.25) for those clips.

### F0 movement of the training voices

Within-utterance F0 SD in semitones (tools/audio/pitch.py: YIN-type track, 10-ms frames, SD of the voiced frames re each clip's median F0, frames more than 0.7 octave off dropped), median over a voice's clips: utterances of four or more words when the voice has at least three (material "sentences"), else all its utterances ("short": call-sign phrases or digits). Natural reading moves about 2.5-2.9 st (0.8 st when asked to be flat, 3.3 st when lively; Calandruccio et al. 2019 via docs/research/v1.1/R13 §3).

88 training voices. Measured on sentences or phrases (88 voices): median 2.75 st, range 1.02-4.77 st, 9 below 2.0 st.

| Voice | Sex | F0 Hz (median) | F0 SD st | IQR st | Clips | Material |
|---|---|---|---|---|---|---|
| kokoro.af_nicole | f | 136.1 | 1.29 | 1.26-1.33 | 5 | sentences |
| kokoro.bf_emma | f | 174.5 | 2.02 | 2.00-2.13 | 5 | sentences |
| kokoro.af_bella | f | 197.5 | 2.14 | 2.03-2.35 | 5 | sentences |
| kokoro.bf_isabella | f | 200.8 | 2.23 | 2.18-2.24 | 5 | sentences |
| kokoro.if_sara | f | 236.7 | 2.42 | 2.01-2.42 | 5 | sentences |
| kokoro.bm_daniel | m | 130.1 | 2.50 | 2.13-2.57 | 5 | sentences |
| kokoro.am_onyx | m | 91.2 | 2.54 | 2.25-2.71 | 7 | sentences |
| kokoro.am_puck | m | 126.7 | 2.67 | 2.56-2.86 | 5 | sentences |
| kokoro.pm_alex | m | 134.2 | 2.70 | 2.57-2.80 | 16 | sentences |
| kokoro.af_heart | f | 210.0 | 2.81 | 2.69-3.16 | 5 | sentences |
| kokoro.jf_alpha | f | 272.0 | 2.81 | 2.63-3.06 | 5 | sentences |
| kokoro.zm_yunjian | m | 121.4 | 3.00 | 2.29-3.27 | 5 | sentences |
| kokoro.af_alloy | f | 158.4 | 3.02 | 2.95-3.26 | 7 | sentences |
| kokoro.bf_alice | f | 241.7 | 3.04 | 2.92-3.46 | 7 | sentences |
| kokoro.bm_george | m | 151.8 | 3.04 | 3.01-3.11 | 5 | sentences |
| kokoro.af_aoede | f | 180.1 | 3.05 | 3.00-3.12 | 7 | sentences |
| kokoro.af_nova | f | 173.2 | 3.07 | 2.96-3.14 | 7 | sentences |
| kokoro.jm_kumo | m | 85.9 | 3.09 | 2.64-3.44 | 16 | sentences |
| kokoro.am_michael | m | 125.4 | 3.16 | 2.97-3.39 | 5 | sentences |
| kokoro.am_liam | m | 119.5 | 3.21 | 2.71-3.65 | 7 | sentences |
| kokoro.ef_dora | f | 186.8 | 3.22 | 3.10-3.39 | 21 | sentences |
| kokoro.pf_dora | f | 182.2 | 3.26 | 2.99-3.43 | 5 | sentences |
| kokoro.im_nicola | m | 100.4 | 3.27 | 3.18-3.35 | 21 | sentences |
| kokoro.em_alex | m | 128.1 | 3.28 | 2.97-3.44 | 21 | sentences |
| kokoro.ff_siwis | f | 212.5 | 3.28 | 3.18-3.32 | 21 | sentences |
| kokoro.hf_beta | f | 187.7 | 3.36 | 3.17-3.47 | 21 | sentences |
| kokoro.am_eric | m | 162.4 | 3.41 | 3.29-3.90 | 5 | sentences |
| kokoro.am_echo | m | 119.5 | 3.43 | 3.35-3.86 | 7 | sentences |
| kokoro.hf_alpha | f | 222.2 | 3.53 | 3.40-3.65 | 5 | sentences |
| kokoro.af_sky | f | 167.4 | 3.59 | 3.41-3.88 | 7 | sentences |
| kokoro.af_sarah | f | 186.7 | 3.62 | 3.50-3.76 | 5 | sentences |
| kokoro.am_fenrir | m | 158.8 | 3.69 | 3.35-3.85 | 5 | sentences |
| kokoro.hm_psi | m | 148.2 | 3.96 | 3.74-4.16 | 16 | sentences |
| kokoro.bf_lily | f | 180.6 | 4.35 | 4.18-4.35 | 5 | sentences |
| kokoro.bm_fable | m | 159.3 | 4.50 | 4.24-4.87 | 5 | sentences |
| librivox.r07339 | m | 148.5 | 1.02 | 1.02-1.02 | 1 | sentences |
| librivox.r00215 | f | 167.0 | 1.69 | 1.69-1.69 | 1 | sentences |
| librivox.r11272 | f | 170.9 | 1.77 | 1.77-1.77 | 1 | sentences |
| librivox.r10051 | u | 150.3 | 2.08 | 1.97-2.19 | 2 | sentences |
| librivox.r07707 | f | 178.8 | 2.16 | 1.59-2.72 | 2 | sentences |
| librivox.r11216 | m | 90.7 | 2.23 | 2.23-2.23 | 1 | sentences |
| librivox.r05362 | f | 197.1 | 2.24 | 2.24-2.24 | 1 | sentences |
| librivox.r08101 | m | 119.0 | 2.26 | 2.26-2.26 | 1 | sentences |
| librivox.r06709 | f | 257.4 | 2.27 | 2.27-2.27 | 1 | sentences |
| librivox.r08692 | m | 106.8 | 2.31 | 2.31-2.31 | 1 | sentences |
| librivox.r05749 | f | 174.3 | 2.34 | 2.25-2.42 | 2 | sentences |
| librivox.r11352 | u | 137.4 | 2.36 | 2.22-2.50 | 2 | sentences |
| librivox.r06592 | f | 169.1 | 2.44 | 2.27-2.61 | 2 | sentences |
| librivox.r05897 | m | 114.9 | 2.50 | 2.50-2.50 | 1 | sentences |
| librivox.r08858 | m | 96.9 | 2.60 | 2.33-2.87 | 2 | sentences |
| librivox.r11917 | m | 115.9 | 2.67 | 2.43-2.91 | 2 | sentences |
| librivox.r05366 | f | 202.9 | 2.72 | 2.72-2.72 | 1 | sentences |
| librivox.r04612 | f | 214.2 | 2.83 | 2.71-2.94 | 2 | sentences |
| librivox.r01491 | m | 102.2 | 2.85 | 2.14-3.56 | 2 | sentences |
| librivox.r01116 | u | 151.0 | 2.89 | 2.89-2.89 | 1 | sentences |
| librivox.r06621 | m | 126.3 | 2.90 | 2.90-2.90 | 1 | sentences |
| librivox.r08431 | m | 127.7 | 2.92 | 2.92-2.92 | 1 | sentences |
| librivox.r10676 | f | 172.9 | 3.11 | 3.05-3.16 | 2 | sentences |
| librivox.r04609 | m | 140.1 | 3.12 | 2.95-3.29 | 2 | sentences |
| librivox.r10485 | f | 208.8 | 3.15 | 2.58-3.72 | 2 | sentences |
| librivox.r01463 | m | 84.6 | 3.45 | 3.45-3.45 | 1 | sentences |
| librivox.r02601 | m | 107.2 | 3.51 | 2.65-4.38 | 2 | sentences |
| librivox.r03323 | m | 87.6 | 3.51 | 2.84-4.18 | 2 | sentences |
| librivox.r03198 | m | 105.4 | 3.53 | 3.53-3.53 | 1 | sentences |
| librivox.r01717 | f | 181.1 | 3.59 | 3.25-3.93 | 2 | sentences |
| librivox.r07840 | f | 287.7 | 3.77 | 3.77-3.77 | 1 | sentences |
| librivox.r01712 | f | 251.5 | 4.13 | 4.04-4.21 | 2 | sentences |
| librivox.r05490 | f | 226.1 | 4.77 | 4.72-4.82 | 2 | sentences |
| piper-libritts.p1383 | m | 110.4 | 1.07 | 0.78-1.24 | 22 | sentences |
| piper-libritts.p8824 | m | 129.3 | 1.60 | 1.34-1.93 | 70 | sentences |
| piper-libritts.p1100 | f | 203.3 | 1.82 | 1.32-2.13 | 35 | sentences |
| piper-libritts.p6509 | f | 194.7 | 1.91 | 1.60-2.42 | 70 | sentences |
| piper-libritts.p8152 | m | 101.3 | 1.98 | 1.42-2.65 | 67 | sentences |
| piper-libritts.p5123 | f | 169.0 | 2.04 | 1.75-2.73 | 32 | sentences |
| piper-libritts.p4434 | f | 186.3 | 2.17 | 1.79-2.68 | 56 | sentences |
| piper-libritts.p3187 | m | 129.0 | 2.25 | 1.91-2.73 | 34 | sentences |
| piper-libritts.p2577 | f | 262.6 | 2.35 | 1.78-2.93 | 69 | sentences |
| piper-libritts.p93 | f | 219.7 | 2.37 | 1.87-2.62 | 35 | sentences |
| piper-libritts.p708 | m | 108.9 | 2.39 | 1.76-2.86 | 62 | sentences |
| piper-libritts.p7383 | f | 192.5 | 2.44 | 1.97-3.04 | 53 | sentences |
| piper-libritts.p8684 | f | 194.8 | 2.47 | 2.03-2.83 | 70 | sentences |
| piper-libritts.p2628 | m | 103.5 | 2.50 | 1.72-2.94 | 37 | sentences |
| piper-libritts.p7484 | m | 153.7 | 2.58 | 1.67-3.06 | 32 | sentences |
| piper-libritts.p7169 | m | 127.4 | 2.66 | 2.10-3.07 | 69 | sentences |
| piper-libritts.p8725 | m | 116.4 | 2.66 | 2.01-2.81 | 16 | sentences |
| piper-libritts.p3094 | f | 173.4 | 2.68 | 2.33-3.05 | 17 | sentences |
| piper-libritts.p637 | m | 94.7 | 2.77 | 2.21-3.22 | 33 | sentences |
| piper-libritts.p2592 | f | 232.0 | 2.97 | 2.38-3.20 | 33 | sentences |
<!-- stats:end -->
