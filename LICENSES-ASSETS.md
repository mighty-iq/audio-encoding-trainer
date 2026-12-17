# Asset licences (audio and word data)

The app's code is MIT and its texts are CC BY-SA 4.0 (see the repository licence files). The audio clips in
`audio/pack-*.js` and the generated data in `data/` come from the sources below. Every clip's source is
recorded in `data/manifest.js` (`voice` field) and `data/voices.js` (`src`, `licence`). All audio was rendered
or converted at build time by `tools/audio/` (see `docs/dev/STIMULI.md`); no speech synthesiser, phonemiser
or speech recogniser ships with the app.

## Synthetic speech

| Source | Licence | What we used | Attribution |
|---|---|---|---|
| Kokoro-82M v1.0 (hexgrad), ONNX int8 export from the kokoro-onnx releases | Apache License 2.0 (model weights) | English voices (US and UK) and voices of other languages reading English, rendered as phrases and sentences; from 1.2 also call signs called out and short shouts at raised effort (the effort made in signal processing at build time), and the voices of Spanish, French, Italian, Portuguese, Hindi, Japanese and Mandarin speaking Spanish, French, Italian, Portuguese and Hindi from sentences written for this app, mixed into crowd beds | "Speech synthesised with Kokoro-82M by hexgrad, Apache License 2.0." |
| Piper voice en_US-libritts-high (Rhasspy Piper project; sherpa-onnx mirror) | Voice trained from scratch on LibriTTS train-clean-360, CC BY 4.0 | A spread of speakers chosen by pitch and clarity; from 1.1 also eight other speakers, held out from training, for the Lab's weekly Two-voices sentences | "Voices synthesised with the Piper voice en_US-libritts-high, trained on LibriTTS (Zen et al., 2019; CC BY 4.0), which derives from LibriSpeech and LibriVox recordings." |

Provenance note on Kokoro: its model card says the training data were permissive or public-domain audio plus
synthetic audio produced with closed commercial speech synthesisers. The weights are Apache-2.0; we state this
so players know where the synthetic voices come from.

## Natural speech

| Source | Licence | What we used | Attribution |
|---|---|---|---|
| AudioMNIST (Becker et al.), github.com/soerenab/AudioMNIST | MIT ("Copyright (c) 2018 soerenab"; the repository holds code and data) | Isolated spoken digits: 8 talkers held out for the digits probe (never used in training); trimmed and level-measured. (The digits one to nine by 16 other talkers were prepared for training in 1.1 but do not ship while no exercise uses them.) | Becker, S., Vielhaben, J., Ackermann, M., Müller, K.-R., Lapuschkin, S., & Samek, W. (2023). AudioMNIST: Exploring explainable artificial intelligence for audio analysis on a simple benchmark. Journal of the Franklin Institute. https://doi.org/10.1016/j.jfranklin.2023.11.038. MIT licence notice kept below. |
| CREMA-D (Cao et al.), github.com/CheyneyComputerScience/CREMA-D | Open Database License 1.0 (database) and Database Contents License 1.0 (contents) | Neutral readings of the 12 sentences by 8 actors, probe only (two-talker probe) | "Contains information from CREMA-D, which is made available under the Open Database License (ODbL 1.0); its contents under the Database Contents License (DbCL 1.0)." Cao, H., Cooper, D. G., Keutmann, M. K., Gur, R. C., Nenkova, A., & Verma, R. (2014). CREMA-D: Crowd-sourced emotional multimodal actors dataset. IEEE Transactions on Affective Computing, 5(4), 377–390. The CREMA-D subset we ship (clips in `audio/pack-probe.js` with ids `cremad.*` and their manifest entries) is offered under the same ODbL 1.0 / DbCL 1.0 terms. |
| LibriVox recordings via the Microsoft DNS-Challenge 2020 data (github.com/microsoft/DNS-Challenge, branch interspeech2020/master, datasets/clean; its README lists LibriVox under LibriVox's public-domain terms) | Public domain (LibriVox) | Single read sentences from volunteer readers, kept only where two recognisers agreed word for word: background talkers (1.0), and from 1.1 open-set sentences and talkers for training plus sentences by held-out readers for the Lab's open-set check | "Read speech from LibriVox volunteers (public domain), via the Microsoft DNS Challenge dataset." |

## Noise and ambience

| Source | Licence | What we used | Attribution |
|---|---|---|---|
| DEMAND noise database (Thiemann, Ito & Vincent, 2013) via Microsoft MS-SNSD (github.com/microsoft/MS-SNSD) | CC BY-SA 3.0 | From 1.1, 60-second loops from non-overlapping stretches of the café (SCAFE), cafeteria (PCAFETER), traffic (STRAFFIC), square (SPSQUARE), station (PSTATION), metro (TMETRO), bus (TBUS), living-room (DLIVING), office (OOFFICE) and kitchen (DKITCHEN) scenes for training (1.0 shipped 10-second loops of six of them), and a 10-second loop of the restaurant scene (PRESTO) for the Story probe only | "Ambience from DEMAND (Thiemann, J., Ito, N., & Vincent, E., 2013, The Diverse Environments Multi-channel Acoustic Noise Database), CC BY-SA 3.0, via MS-SNSD." Our loops are adaptations under the same licence. |
| Freesound clips via MS-SNSD | CC0 (MS-SNSD selected only CC0 files) | Crowd babble: from 1.1, three 60-second loops from two longer clips, and one clip under the party beat | "Crowd babble from Freesound (CC0), via MS-SNSD." |
| Party bed | generated by `tools/audio/noise.py` (MIT) plus the CC0 babble above | Synthetic kick, hi-hat and bass loop (128 beats, about 62 s) under crowd babble | — |
| Other-language crowds (1.2) | Kokoro-82M (Apache License 2.0); mixing code MIT | One 60-second loop per language (Spanish, French, Italian, Portuguese, Hindi): six synthetic talkers reading sentences written for this app, each at its own distance in a synthetic room | As for Kokoro-82M above |
| Music (1.2), from the librosa example data (github.com/librosa/data; each file's licence note read before use, files checked against librosa's SHA-256 registry) | CC BY 3.0 (Kevin MacLeod), public domain (US Army Strings), CC BY 4.0 (ChoraleBricks), CC BY 3.0 (Mihai Sorohan) | Music beds: "Vibe Ace" and "P. I. Tchaikovsky: Dance of the Sugar Plum Fairy" by Kevin MacLeod; Brahms, Hungarian Dance No. 5, by the US Army Strings; "Jesu geh voran" (Adam Drese) from ChoraleBricks; a jazz trumpet loop by Mihai Sorohan inside one scene. Excerpted, mixed to mono, level-ridden and looped. Pieces whose notes say non-commercial, or disagree with each other, were left out | "Vibe Ace" and "P. I. Tchaikovsky: Dance of the Sugar Plum Fairy" by Kevin MacLeod (incompetech.com), licensed under Creative Commons: By Attribution 3.0. Hungarian Dance No. 5 (Johannes Brahms), US Army Strings, public domain. "Jesu geh voran" (Adam Drese), from ChoraleBricks: A Modular Multitrack Dataset for Wind Music Research (S. Balke, A. Berndt and M. Müller, Transactions of the International Society for Music Information Retrieval 8(1), 2025), CC BY 4.0, piano and string parts synthesised by Brian McFee. "solo trumpet 06" by Mihai Sorohan (Freesound 77711), CC BY 3.0. All adapted (excerpted, mixed to mono, level-ridden, looped). |
| Party and bar scenes (1.2) | CC BY 4.0, with the credits of their parts | Seven 60-second scenes (jazz bar, pub, wine bar, restaurant, beer hall, café terrace, house party) mixed by `tools/audio/scenes.py` from Freesound crowd babble (CC0, via MS-SNSD; recordings no other bed uses), the music above, clatter synthesised here (glasses, cutlery, plates, cups) and synthetic rooms | The credits of the music and babble above |

## Measured rooms (1.1)

| Source | Licence | What we used | Attribution |
|---|---|---|---|
| Aachen Impulse Response (AIR) database, RWTH Aachen University, as packaged in OpenSLR 28 (folder datasets/wideband/impulse_responses_wideband/SLR28 of github.com/microsoft/DNS-Challenge, branch interspeech2021/adddata) | Apache License 2.0 (the package's licence file in that folder); AIR itself is published under the MIT licence (stated on the AIR page and in public dataset indexes); its MIT notice travels with the app (`licences/AIR-MIT.txt`, About → Credits), with the copyright line as the AIR page and paper give it, because the release's own licence file could not be opened from the build machine | 20 room impulse responses measured in a studio booth, an office, a meeting room, a lecture room, a stairwell and a church hall at 0.6-15 m, each trimmed after its decay, started 1 ms before the direct sound (propagation delay removed), mixed to mono and stored as 16-bit WAV; reverberation time, direct-to-reverberant ratio and distance are measured on each response (`data/manifest.js`) | "Room impulse responses from the Aachen Impulse Response (AIR) database of RWTH Aachen University (A Binaural Room Impulse Response Database for the Evaluation of Dereverberation Algorithms, 2009), as packaged in OpenSLR 28 (Apache License 2.0); trimmed, delay-aligned and mixed to mono for this app." |

Not used: the HybridReverb2 impulse-response database (CC BY-SA 4.0) was checked and left out: its own preset
notes say the responses were generated with an auralisation program, so they are simulated rather than measured
rooms.

## Synthesised rooms (1.2)

| Source | Licence | What we used | Attribution |
|---|---|---|---|
| Room responses simulated by `tools/audio/synth_rooms.py` with pyroomacoustics 0.10.1 (image sources and ray tracing) | MIT (code and the responses it writes) | 20 responses of eight shoebox rooms of loud places (bar, restaurant, canteen, café, station concourse, living room, sports hall, shop) at 1 to 15 m, walls absorbing what each room's reverberation time needs; marked `room.synthetic` in `data/manifest.js` and never called measured. In the web version only (pack `rooms2`): the single offline file leaves them out, and no player's held-out rooms come from them. Used because no second measured database could be fetched from the build machine | "Room responses synthesised for this app (pyroomacoustics, MIT); simulations, not measurements." |

## Fonts

| Font | Licence | Files |
|---|---|---|
| Archivo (text) | SIL Open Font License 1.1 | app: `fonts/`, fontsource 5.3.0 latin subset; guide PDF: `docs/guide/fonts/`, latin-ext subset; each with its OFL text |
| JetBrains Mono (numbers, dB, metres) | SIL Open Font License 1.1 | app: `fonts/`, fontsource 5.3.0 latin subset; guide PDF: `docs/guide/fonts/`, latin-ext subset; each with its OFL text |

## Word data and build-time tools (nothing below ships as a program)

| Source | Licence | Use |
|---|---|---|
| CMU Pronouncing Dictionary (raw cmudict.dict, github.com/cmusphinx/cmudict) | BSD-style CMU licence (notice below) | Build time: syllable counts, rhyme families and the phonetic-neighbour lists stored in `data/vocab.js`; matching recogniser spellings to the expected words. From 1.1 also the pronunciations, sound-alike options and homophones stored in `data/phon.js` |
| SCOWL (Spell Checker Oriented Word Lists) by Kevin Atkinson, as packaged for hunspell en_US (Debian package hunspell-en-us 2020.12.07) | SCOWL licence (permissive, notice below), which includes the WordNet 1.6 licence (notice below) | Build time (1.1): which words are ordinary lower-case words rather than names, and their plural and third-person -s forms; the selected words ship in `data/phon.js` |
| espeak-ng through `phonemizer` and `espeakng_loader` | GPL-3.0 (build-time tool only) | Turning text into phonemes for the synthesisers; no espeak code or data ships |
| NVIDIA Parakeet TDT 0.6B v2 (int8, sherpa-onnx export; weights CC BY 4.0 by NVIDIA, who do not endorse this project), Whisper base.en (sherpa-onnx export; MIT) | CC BY 4.0 / MIT (models), sherpa-onnx Apache-2.0 | Build time: checking that every clip says its text |
| onnxruntime, onnx, kokoro-onnx, numpy, scipy, soundfile, ffmpeg/libmp3lame | MIT / Apache-2.0 / BSD / LGPL | Build time: running the models, signal processing, MP3 encoding |
| pyworld (WORLD vocoder by Masanori Morise) | MIT (pyworld) / modified BSD (WORLD) | Build time (1.2): raising the vocal effort of the called-out names and shouts (pitch, spectral tilt, breathiness) |
| pyroomacoustics 0.10.1 (Copyright (c) 2014-2017 EPFL-LCAV) | MIT | Build time (1.2): simulating the synthesised rooms above; nothing of it ships |
| wordfreq 3.1.1 (Robyn Speer; word frequencies from subtitles, Wikipedia, books and the web) | code Apache-2.0; data CC BY-SA 4.0 | Build time only (1.1): keeping open-set LibriVox sentences to words common in today's English (Zipf frequency at least 3.0), and choosing common words for the options (Zipf at least 3.2) and the real-word list (at least 2.5) in `data/phon.js`; no frequency numbers ship |

`data/phon.js` (1.1) is generated from the three word sources above by `tools/audio/phon.py`: for every word the
app can ask for, its CMUdict pronunciation, up to eight common sound-alike words, homophones, plural forms, and
the common real words within a typo's distance (so a typed answer can be told apart from a typo). It is offered
under CC BY-SA 4.0 together with the CMU, SCOWL and WordNet notices below, which its first line also names.

`tests/sim/cmudict-subset.dict` (1.1, tests only; nothing in it ships in the app) holds the CMUdict lines of the
words in `data/`, written by `tools/make-cmudict-subset.mjs`, so the shortcut checks give the same result in every
copy of the repository. It carries the CMU notice in its header.

All word lists, sentences, messages, stories and questions written for this app are original (CC BY-SA 4.0
with the other texts), and none is copied from a clinical or commercial test. The exceptions are the corpora's
own texts: the twelve CREMA-D sentences (Lab only) and the LibriVox readings (background talkers, open-set
sentences and the Lab's open-set check, transcribed by two recognisers). The Lab's
matrix words were chosen by us and checked against the published British English matrix test (Hall, 2006,
University of Southampton MSc dissertation, Table 2.1): they share no word and no verb lemma with it (the
American English list could not be opened for the check).

The table below is generated from `data/manifest.js` by `tools/audio/report.py` and lists exactly what the
current build ships; a source that is not listed there is not in the build.

<!-- ships:start -->
_What ships in this build (generated 2026-12-17 15:40 UTC)._

| Source | Licence | Clips | Seconds | Packs | Use |
|---|---|---|---|---|---|
| Kokoro-82M v1.0 by hexgrad | Apache-2.0 | 1358 | 2967 | babble, cast, conversation, conversation2, crowds, events, probe, starter, strange, strange-a, words2 | Lab probes and training |
| Piper voice en_US-libritts-high, trained on LibriTTS | CC BY 4.0 (training data) | 1320 | 2383 | babble, cast, conversation, conversation2, echo, far, far-a, probe-weekly, repair, strange, strange-a | Lab probes and training |
| AudioMNIST (Becker et al.) | MIT | 80 | 51 | probe | Lab probes |
| CREMA-D (Cao et al., 2014) | ODbL 1.0 / DbCL 1.0 | 81 | 202 | probe | Lab probes |
| LibriVox recordings via the Microsoft DNS Challenge data | Public domain | 119 | 362 | babble, natural, probe-open | Lab probes and training |
| DEMAND noise database via Microsoft MS-SNSD | CC BY-SA 3.0 | 31 | 1810 | beds, beds-a, probe | Lab probes and training |
| Freesound clips via Microsoft MS-SNSD | CC0 1.0 | 5 | 300 | beds, beds-a | training |
| Aachen Impulse Response (AIR) database, RWTH Aachen University, via OpenSLR 28 | Apache-2.0 (OpenSLR 28 package; AIR itself: MIT) | 20 | 21 | rooms | training |
| tools/audio/synth_rooms.py with pyroomacoustics 0.10.1 | MIT | 20 | 23 | rooms2 | training |
| Kevin MacLeod (incompetech.com), via the librosa example data (github.com/librosa/data) | CC BY 3.0 | 2 | 118 | music | training |
| Brahms, Hungarian Dance No. 5, performed by the US Army Strings, via Musopen and the librosa example data | Public domain | 1 | 40 | music | training |
| ChoraleBricks multitrack dataset (Balke, Berndt & Mueller, TISMIR 2025), via the librosa example data | CC BY 4.0 | 1 | 30 | music | training |
| mixed by tools/audio/scenes.py from the sources named here | CC BY 4.0 (with the credits of its parts) | 7 | 420 | scenes | training |
| generated by tools/audio/noise.py | MIT | 1 | 62 | beds | training |

Also shipped: `data/vocab.js` (rhymes and sound-alike lists computed with the CMU Pronouncing Dictionary), `data/phon.js` (pronunciations, sound-alike options, homophones, plural forms and the real-word list for typed answers, from the CMU Pronouncing Dictionary and SCOWL, common words chosen with wordfreq; CC BY-SA 4.0 with the notices below) and the fonts Archivo and JetBrains Mono (SIL OFL 1.1).
<!-- ships:end -->

## Notices

AudioMNIST — MIT License. Copyright (c) 2018 soerenab. Permission is hereby granted, free of charge, to any
person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the
Software without restriction, including without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions: The above copyright notice and this permission notice
shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS",
WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

CMU Pronouncing Dictionary — Copyright (C) 1993-2015 Carnegie Mellon University. All rights reserved.
Redistribution and use in source and binary forms, with or without modification, are permitted provided that
the following conditions are met: 1. Redistributions of source code must retain the above copyright notice,
this list of conditions and the following disclaimer. The contents of this file are deemed to be source code.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the
following disclaimer in the documentation and/or other materials provided with the distribution. This work was
supported in part by funding from the Defense Advanced Research Projects Agency, the Office of Naval Research
and the National Science Foundation of the United States of America, and by member companies of the Carnegie
Mellon Sphinx Speech Consortium. We acknowledge the contributions of many volunteers to the expansion and
improvement of this dictionary. THIS SOFTWARE IS PROVIDED BY CARNEGIE MELLON UNIVERSITY "AS IS" AND ANY EXPRESSED
OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A
PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL CARNEGIE MELLON UNIVERSITY NOR ITS EMPLOYEES BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR
OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

SCOWL (hunspell en_US word list) — Copyright 2000-2011 by Kevin Atkinson. Permission to use, copy, modify,
distribute and sell these word lists, the associated scripts, the output created from the scripts, and its
documentation for any purpose is hereby granted without fee, provided that the above copyright notice appears
in all copies and that both that copyright notice and this permission notice appear in supporting
documentation. Kevin Atkinson makes no representations about the suitability of this array for any purpose. It
is provided "as is" without express or implied warranty. (SCOWL also credits Alan Beale's 12Dicts, the Moby
Words II list and Brian Kelk's UK English word list, all public domain.)

WordNet 1.6 (used in SCOWL's inflection database) — WordNet 1.6 Copyright 1997 by Princeton University. All
rights reserved. Permission to use, copy, modify and distribute this software and database and its documentation
for any purpose and without fee or royalty is hereby granted, provided that you agree to comply with the
following copyright notice and statements, including the disclaimer, and that the same appear on ALL copies of
the software, database and documentation, including modifications that you make for internal use or for
distribution. THIS SOFTWARE AND DATABASE IS PROVIDED "AS IS" AND PRINCETON UNIVERSITY MAKES NO REPRESENTATIONS OR
WARRANTIES, EXPRESS OR IMPLIED. BY WAY OF EXAMPLE, BUT NOT LIMITATION, PRINCETON UNIVERSITY MAKES NO
REPRESENTATIONS OR WARRANTIES OF MERCHANTABILITY OR FITNESS FOR ANY PARTICULAR PURPOSE OR THAT THE USE OF THE
LICENSED SOFTWARE, DATABASE OR DOCUMENTATION WILL NOT INFRINGE ANY THIRD PARTY PATENTS, COPYRIGHTS, TRADEMARKS OR
OTHER RIGHTS. The name of Princeton University or Princeton may not be used in advertising or publicity
pertaining to distribution of the software and/or database. Title to copyright in this software, database and
any associated documentation shall at all times remain with Princeton University and LICENSEE agrees to preserve
same.
