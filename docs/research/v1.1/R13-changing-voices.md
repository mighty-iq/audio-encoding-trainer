# R13 — Voices that change while they speak (a proposed difficulty layer for 1.1)

Started: 2026-11-30 17:03 UTC. Finished: 2026-11-30 17:26 UTC.

Question from the owner: add a layer in which the target voice changes within an utterance (pitch contour or
inflection, loudness, "other stuff"), as a new dial. This note asks what research says, what is worth building,
and how.

Method: Google Scholar in the cloud browser to locate open copies (PubMed Central, publisher open access, university
repositories), read through the browser or a page fetch; at most 10 web searches. Nothing was saved to disk and no
text was copied from a paper; all findings are in our own words. Read levels used below: **full text**, **methods
and results** (those sections read, not the whole paper), **abstract only**, **secondary report** (named source).
Project context read first: docs/dev/PLAN-v1.1.md (A1, B2, D2–D3), js/engine/dials.js, js/audio/dsp/tsm.js (WSOLA,
resampler and an F0 estimator already ship), docs/dev/STIMULI.md, and earlier notes R2 §1.2 and §1.10, R3 §2 and
§5, R9 §1.4, R10 (Darwin 2003; Brungart 2001).

What 1.0 has: only per-clip constants (one compression factor, one filter, one vocoder setting, one level per
voice per trial). Nothing varies inside an utterance except what the synthesiser itself produced.

## 1. How within-utterance changes of a target voice affect understanding

### 1.1 Pitch contour: flattened, exaggerated, inverted, natural

Sources
- Shen & Souza 2017, J Speech Lang Hear Res 60(9):2725–2739, doi:10.1044/2017_JSLHR-H-16-0389,
  https://pmc.ncbi.nlm.nih.gov/articles/PMC5831627/ — **full text** (introduction and methods read directly;
  results through a page summary, absolute thresholds are only in figures).
- Calandruccio, Wasiuk, Buss, Leibold, Kong, Holmes & Oleson 2019, JASA 146(2):1065–1076, doi:10.1121/1.5121314,
  https://pmc.ncbi.nlm.nih.gov/articles/PMC6690832/ — **methods and results**.
- Deroche, Culling, Chatterjee & Limb 2014, JASA 136(3):1225–1236, https://pmc.ncbi.nlm.nih.gov/articles/PMC4165228/ —
  **methods and results**.
- Binns & Culling 2007 (JASA 122:1765), Laures & Bunton 2003, Miller, Schlauch & Watson 2010 (JASA 128:435–443,
  doi:10.1121/1.3397384, not open) — **secondary report** through Shen & Souza's introduction (and R3 §2 for Binns).

Findings
- A natural contour helps; removing it costs about 2 dB in young listeners. Shen & Souza: 18 young normal-hearing
  adults, low-predictability sentences from one woman, contour scaled around the mean with pitch-synchronous
  overlap-add (factor 0 = monotone, 1 = original, 1.75 = "strong"), adaptive thresholds in non-speech noises with
  the modulation of no, one or two talkers. Natural-or-strong vs monotone: about 2.0 dB better; in 30 older adults
  (56–83 years, normal hearing to moderate loss) about 3.7 dB, and less with more hearing loss. The benefit was
  larger in modulated than in steady noise (strong vs monotone ≈ 1.5 dB vs ≈ 0.5 dB in the young group).
- Exaggeration does not help and costs a little: the 1.75× contour was about 0.9 dB (young) and 1.2 dB (older)
  worse than the original. Miller et al. 2010 (secondary): 1.75× exaggeration and flattening hurt about equally in
  noise, an inverted contour or an arbitrary frequency-modulated one hurt most; Binns & Culling (secondary): the loss
  grows step by step from original to inverted, more against one competing talker than in noise (up to ≈ 4 dB,
  R3 §2).
  So what matters is whether the contour is linguistically right for the sentence, not how much it moves.
- Against competing talkers the contour is also a *segregation* cue, and the effect is far larger than in noise.
  Calandruccio 2019: 75 young adults, one female target and a two-talker female masker, each *produced* (not
  processed) flat, normal or exaggerated (within-sentence F0 SD about 0.8, roughly 2.5 and 3.3 semitones; the
  exaggerated style also raised the target's mean F0 from 231 to 264 Hz). Thresholds (dB, lower is better):
  flat target in flat / normal / exaggerated masker −1.7 / −6.9 / −9.5; exaggerated target −6.9 / −7.2 / −0.7;
  normal target −4.4 / −4.2 / −4.1. Matched extreme styles averaged −2.2 dB, mismatched −6.5 dB; two styles apart
  was worth about 7–9 dB. With energetic masking alone (ideal binary mask) target style made no difference, so this is
  informational masking. In steady noise the exaggerated target was 0.7–0.8 dB *worse* than normal or flat.
  A normal-contour target was almost immune to the masker's style.
- Flattening a voice makes it a worse target for a second reason: a monotone voice at 100 Hz was about 2 dB less
  intelligible in noise than the same voice with its intonation (Deroche 2014, 14 listeners); and a *masker* with a
  moving F0 fills its own spectral dips, which removes glimpses (their discussion, citing Deroche & Culling 2011).
- Consequence for Earshot: (a) the liveliness of a voice is a real, measurable difficulty dimension only in
  *relation* to the other voices: a target that is as lively (or as flat) as the maskers is 4–9 dB harder than one
  that stands apart; (b) in noise alone, contour changes move thresholds by only ≈ 1–2 dB; (c) a synthetic contour
  that is wrong for the sentence (inverted, random) is a different thing from a lively one and costs most.

### 1.2 Rhythm and speaking-rate changes inside a sentence

Sources
- McAuley, Shen, Dec & Kidd 2020, Attention, Perception & Psychophysics 82(6):3222–3233,
  https://pmc.ncbi.nlm.nih.gov/articles/PMC10575213/ — **methods and results**.
- Aubanel, Davis & Kim 2016; Wang et al. 2018; Kidd & Humes 2014 — **secondary report** (McAuley's introduction).
- Sommers, Nygaard & Pisoni 1994, JASA 96(3):1314–1324, https://pmc.ncbi.nlm.nih.gov/articles/PMC3499952/ —
  **methods and results** (see also §2).

Findings
- McAuley 2020 is the closest published analogue of the proposed layer. Call-sign sentences (colour + number,
  chance ≈ 3.6 %) were stretched and squeezed over time with overlap-add: the local rate followed a 1-Hz sinusoid
  with depth m = 0, 0.25, 0.5 or 0.75 (at m = 0.5 the local duration ratio swings between 0.5 and 1.5), random phase.
  Alone, even m = 0.75 sentences stayed ≈ 99 % intelligible. In two or six background talkers at 0 and −2 dB, altering
  the *target* (m = 0.5) cut accuracy from 57 % to 46 % (d ≈ −2.5, n = 19); altering the *background* instead raised it
  from 46 % to 57 %. Accuracy fell roughly linearly with m (slope about −0.27 per unit m in two talkers, −0.25 in
  speech-shaped noise at −6 dB), and wrong answers became more often the other talkers' words.
- Rate that changes from word to word costs more than a fixed fast or slow rate: lists that mixed three speaking
  rates (mean word durations 905, 533 and 375 ms) were identified worse in noise than single-rate lists, about as
  much as mixing ten talkers, and the two costs added up (Sommers 1994, +5 to −5 dB).
- Consequence: within-sentence rate wobble is a strong, graded, well-anchored difficulty dial (m = 0.25, 0.5, 0.75),
  it leaves the clean sentence intelligible, and Earshot already ships the overlap-add time scaler it needs.

### 1.3 Voice and object continuity: what a change does to tracking a target

Sources
- Bressler, Masud, Bharadwaj & Shinn-Cunningham 2014, Psychological Research 78(3):349–360,
  https://pmc.ncbi.nlm.nih.gov/articles/PMC4648263/ — **methods and results** (percentages only in figures).
- Maddox & Shinn-Cunningham 2012, JARO 13(1):119–129, https://pmc.ncbi.nlm.nih.gov/articles/PMC3254717/ —
  **methods and results**.
- Lin & Carlile 2019, Scientific Reports 9:8085, https://pmc.ncbi.nlm.nih.gov/articles/PMC6542845/ — **methods and
  results**.
- Liang, Noyce, Brown & Shinn-Cunningham 2025, bioRxiv preprint (not peer reviewed),
  https://pmc.ncbi.nlm.nih.gov/articles/PMC12724169/ — **methods and results**.
- Best, Ozmeral, Kopčo & Shinn-Cunningham 2008, PNAS 105(35):13174–13178 — **secondary report** (Bressler's
  introduction; R3 §5 through Bronkhorst 2015). Not opened.

Findings
- Attention works on objects that hold together over time. Five target digits against time-reversed digits at
  −10 dB: the same target voice throughout beat a voice that changed at every digit (F(1,10) = 40, n = 11), and the
  advantage sat almost entirely on digits that followed a correct one: continuity helps a listener who is *on* the
  stream, more with no gap between digits than with 500 ms. When repeats and switches were mixed at random and
  listeners were not told, repeats still won (n = 7), so the benefit is automatic rather than a strategy
  (Bressler 2014). Best 2008 (secondary): the same build-up for a fixed location, about 10 points across a
  sequence, weaker with longer gaps, stronger when the voice also stays the same.
- Continuity of a feature the listener is told to ignore still steers them. With two simultaneous digits, attending
  location was disrupted when the target's pitch jumped (worst at a 10° separation; more wrong-pitch answers as the
  jump grew from 0.05 to 2.5 to 5 semitones), and the other way round (Maddox 2012, n = 6, the same talker for all
  digits; most errors were the other digit, not guesses).
- A whole-voice change at a turn costs about 7 points: the second of two sentences was recognised at 85.6 % when
  the voice stayed and 75–77 % when it changed (d′ 1.3 vs 0.6–0.75); if the old target voice became the masker,
  confusions with the masker rose from 43 % to 56 %. The size of the voice difference (same vs other sex) did not
  matter (Lin & Carlile 2019, n = 15, no spatial cues). Their summary of the literature: switch costs of about 5–15
  points in normal-hearing listeners.
- A voice that differs from the distractor's protects against interruptions: a sudden unrelated sound cost about 20
  points on the next syllable when target and distractor shared a voice and about 10 when they differed; a target
  whose talker changed at random on every syllable was recalled worse throughout (Liang 2025, preprint, n = 45 + 44).
- Consequence: changes *within* one voice (pitch register, level, quality) are the natural, ecologically valid version
  of these laboratory switches. They attack exactly the cue Crowd asks players to hold on to. The literature gives
  two design rules: (1) a change is most disruptive when the changed feature moves toward the competing voice
  (a pitch excursion that crosses the masker's register; a level dip below it); (2) the cost is on *staying on*
  the stream, so scoring must ask for words after the change, not only before it.

Added to §1.1 from abstracts (numbers the secondary reports lacked)
- Binns & Culling 2007, JASA 122(3):1765, doi:10.1121/1.2751394 — **abstract only**. In speech-shaped noise a flat
  contour raised the threshold by only 0.4 dB (not significant) and an inverted one by 1.3 dB; against one competing
  talker flat cost 2.0 dB and inverted 3.8 dB. Changing the *interferer's* contour did nothing. Removing the 2–4 Hz
  part of the contour's movement hurt most (that is the syllable-to-word rate of intonation).
- Miller, Schlauch & Watson 2010, JASA 128(1):435–443, doi:10.1121/1.3397384 — **abstract only**. Five talkers, 180
  sentences in noise: flattening at the median or exaggerating the natural contour each cost 13 points of keyword
  recognition; inverting it or replacing it by a 2.5- or 5-Hz sinusoid cost 23 points.
- Darwin & Hukin 2000, JASA 107(2):970–977, doi:10.1121/1.428278 — **abstract only**. With two simultaneous
  sentences, pitch contour and the other prosodic cues (level, stress) each helped decide which word belonged to
  the attended sentence, but did not override a small spatial difference; a ±15 % vocal-tract size difference did,
  ±4 % did nothing. So prosody is a real but weaker tracking cue than talker identity or place.
- Dupuis & Pichora-Fuller 2014, Ear and Hearing 35(6):695–707, doi:10.1097/AUD.0000000000000082 — **abstract
  only**. Words in babble spoken with seven portrayed emotions, 56 younger and 56 older listeners: fearful speech
  was the most intelligible and sad the least; lists with one emotion beat lists that mixed emotions, for both ages;
  accuracy rose over repeated presentations of each emotion. (A 2026 Mandarin study found neutral prosody the most
  intelligible; there pitch also carries lexical tone.) Expressive style is therefore not uniformly "harder"; mixing
  styles is.

### 1.4 Loudness: emphasis, fluctuation, trailing off, Lombard speech

Sources
- Sommers, Nygaard & Pisoni 1994 (above) — **methods and results**; Nygaard, Sommers & Pisoni 1995, Perception &
  Psychophysics 57(7):989–1001, https://pmc.ncbi.nlm.nih.gov/articles/PMC3495320/ — **methods and results**;
  Bradlow, Nygaard & Pisoni 1999, Perception & Psychophysics 61(2):206–219, doi:10.3758/bf03206883 — **abstract only**.
- Graetzer, Bottalico & Hunter 2017, JASA 142(2):974–983, https://pmc.ncbi.nlm.nih.gov/articles/PMC5648561/ —
  **methods and results**.
- Summers, Pisoni, Bernacki, Pedlow & Stokes 1988, JASA 84(3):917–928, doi:10.1121/1.396660 — **abstract only**;
  Lu & Cooke 2008, JASA 124(5):3261–3275, doi:10.1121/1.2990705 — **abstract only**.

Findings
- Overall level by itself is close to a "free" variation for perception: word lists whose level changed from word to
  word across a 30-dB range were identified as well as fixed-level lists (F < 1), while mixed rates or talkers hurt
  (Sommers 1994); level variation did not change serial recall (Nygaard 1995, 40/50/60 dB) and a word repeated at
  another level was recognised as "old" as well as at the same level, although listeners could tell that the level
  had changed (Bradlow 1999). So level variation costs nothing *in itself*; what it changes is the local
  signal-to-noise ratio. A dip of x dB on a word is simply that word at SNR − x.
- That makes within-utterance level a clean engineering lever: its cost is predictable from the slope already in
  js/engine/dials.js (≈ 4 %/dB against talkers, 8–13 %/dB in steady noise), and it is concentrated on the words that
  dip. Sentence-final trailing off puts the cost on the last word, which is where 1.0's Repair always put its gap.
- Lombard speech is more than louder speech. In 61 dB(A) babble vs 40.5 dB(A) quiet, 19 talkers raised their level
  by about 9 dB (≈ 0.44 dB per dB of noise, our division), F0 by ≈ 0.8 semitone (≈ 2.1 st for deliberately loud
  speech), shifted energy toward 1–4 kHz (spectral balance +1.75 dB, +3.3 dB when loud) and lengthened vowels;
  listeners at a fixed −6 dB found it less effortful, and spectral balance was the one acoustic predictor
  (Graetzer 2017). At equal SNR, speech produced in noise is more intelligible than speech produced in quiet
  (Summers 1988, two talkers in 80–100 dB noise; Lu & Cooke 2008: the gain grows with the number of background
  talkers and the noise level and is explained by reduced energetic masking).
- Consequence: a "talker leans in / raises the voice" event can be simulated honestly as + level, + ≈ 1 st, flatter
  tilt, and it makes the stretch *easier*; the opposite ("drops the voice", "mumbles the end") is − level, − tilt,
  and makes it harder. Both are everyday events with measured sizes.

### 1.5 Voice quality: whisper, creak, breathiness

Sources
- Freyman, Griffin & Oxenham 2012, JASA 132(4):2514–2523, doi:10.1121/1.4747614 — **abstract only**.
- R2 §1.10 (no perceptual-learning study of whisper was found in 1.0's research).

Findings
- Whispered sentences keep the vocal-tract detail and lose periodicity; listeners still used dips in modulated
  noise as well as with voiced speech, and even at positive SNRs (Freyman 2012). The main loss with a whispered
  stretch is therefore pitch as a tracking cue against other voices (§1.1, §1.3), not glimpsing.
- Creaky and breathy stretches: no intelligibility-in-noise study was located on this run (search gap, not
  evidence of absence). Earshot ships a whisper converter (js/audio/dsp/whisper.js) that can be faded in for the
  last words of a phrase; creak and breathiness would need new signal processing with unknown quality. Recommended:
  whispered endings as a later bet; creak and breathiness not built.

### 1.6 A talker who turns the head or moves

Sources
- Monson, Rock, Schulz, Hoffman & Buss 2019, Hearing Research 381:107773,
  https://pmc.ncbi.nlm.nih.gov/articles/PMC6860371/ — **methods and results**.
- Davis, Grantham & Gifford 2016, Hearing Research 337:80–88, doi:10.1016/j.heares.2016.05.011 — **abstract only**.
- Monson, Hunter & Story 2012 (directivity by band), https://pmc.ncbi.nlm.nih.gov/articles/PMC3407162 — **could not
  open** (bot check on the fetcher).

Findings
- Speech gets more directional with frequency: turning the head by 60° loses little at low frequencies and 6–10 dB
  above 8 kHz; listeners notice a head turn of about 41° (55° without the band above 8 kHz); maskers that face
  away mask less (Monson 2019, n = 18 and 20). Earshot's audio is 16 kHz (nothing above 8 kHz), so only the
  smaller in-band part of this cue can be simulated: a few dB of high-frequency roll-off plus a lower
  direct-to-reverberant ratio. Band-by-band numbers below 8 kHz were not read (paper not opened); treat any tilt
  values as placeholders until they are.
- A target that moves in space is not harder: with two competing sentences, motion of the target or of the
  distracters *improved* keyword scores, mostly because it opened small separations (5–8°) at the key words
  (Davis 2016, 17 listeners, loudspeakers in an anechoic room).
- Consequence: head turns and walking are honest variety for Far (through the existing room model: distance and
  tilt as a function of time), but they are not a tested difficulty dial; movement in azimuth would make Crowd
  easier, not harder.

### 1.7 Disfluencies

Sources
- Fraundorf & Watson 2011, Journal of Memory and Language 65(2):161–175, doi:10.1016/j.jml.2011.03.004 —
  **abstract only** (the open copy sat behind a bot check on the fetcher).

Findings
- Fillers help memory for what follows: passages with spliced-in "uh/um" were recalled better than fluent ones,
  coughs of the same length made recall worse (so it is not the extra time), and fillers helped whether or not
  their position predicted what came next (an attention-orienting account).
- Consequence: fillers and restarts are not a "harder" condition; if anything they are a cue. They are also
  expensive (new synthesis; 1.0 has no disfluent clips). Natural LibriVox and conversational material planned in
  D2/D7 will bring some for free. Not a dial.

## 2. Does practising with such variability make listeners more robust?

Sources (new on this run; R2 §2–3, R9 §3 and R11 §8 already cover talker variability and its meta-analysis)
- Sommers & Barcroft 2007, Applied Psycholinguistics 28:231–249, doi:10.1017/S0142716407070129 — **abstract only**.
- Barcroft & Sommers 2014, Studies in Second Language Acquisition (F0 variability), doi:10.1017/S0272263113000582 —
  **abstract only**; Barcroft & Sommers 2005 (SSLA 27:387–414) — **secondary report** (that abstract).
- Nygaard, Sommers & Pisoni 1995 (§1.4) — **methods and results**.
- Lavan, Knight, Hazan & McGettigan 2019, Cognition 193:104026, doi:10.1016/j.cognition.2019.104026 — **abstract only**.
- Golomb, Peelle & Wingfield 2007, JASA 121(3):1701–1708, doi:10.1121/1.2436635; Peelle & Wingfield 2005, JEP:HPP
  31(6):1315–1330, doi:10.1037/0096-1523.31.6.1315; Simhony, Grinberg, Lavie & Banai 2014, J Basic Clin Physiol
  Pharmacol 25(3):285–288, doi:10.1515/jbcpp-2014-0023 — all **abstract only**.
- Lim, Shinn-Cunningham & Perrachione 2019, Attention, Perception & Psychophysics 81(4):1167–1177,
  doi:10.3758/s13414-019-01684-w — **abstract only**.
- Marrufo-Pérez, Sturla-Carreto, Eustaquio-Martín & Lopez-Poveda 2020, J Neurosci 40(34):6613–6623,
  doi:10.1523/JNEUROSCI.0469-20.2020 — **abstract only**.
- Dupuis & Pichora-Fuller 2014 (§1.1) — **abstract only**.

Findings
- No study was found that trains listeners with within-utterance prosodic, rate or level variability and tests
  transfer to untrained talkers or situations. This is a gap, so every training claim for the new layer is a bet.
- The nearest evidence is about *which* variability matters for learning. Variability that listeners must
  normalise (talker, speaking style, speaking rate) slows immediate recognition yet improved the learning of new
  word forms; variability in overall level and in F0 did neither for English speakers (Sommers & Barcroft 2007;
  Barcroft & Sommers 2005 via the 2014 abstract). F0 variability did help speakers of a tone language learn words
  (Barcroft & Sommers 2014): variability helps when the varied cue is one the listener's speech system uses. For
  Earshot's skill, following a voice in a crowd, pitch contour and timing are such cues (§1.1–1.3), while overall
  level is not (it only moves the local signal-to-noise ratio).
- Memory: at fast presentation, mixed talkers or mixed rates hurt early-list recall; at slow presentation (4-s gaps)
  mixed talkers *improved* recall of early items, mixed rates did not, and level variation never mattered
  (Nygaard 1995, 180 + 120 listeners). Seven-digit recall after 5 s was slower and less accurate when the talker
  changed between digits, most with no gap between digits (Lim 2019). So for Echo, change costs encoding under time
  pressure and can add distinctiveness when there is time.
- Learning a voice: training on one person's voice across speaking styles, sessions and rooms gave *worse*
  recognition when the test matched the low-variability training material, and *better* recognition when the test
  used new styles and sessions (Lavan 2019). This is the usual signature of useful variability (a cost in session
  scores, a gain on new material; same pattern as R11 §8) and bears on Voices and on the cast (D5): a cast voice
  heard in several manners should be recognised more robustly.
- Mixing does not block rapid learning of fast speech: alternating compressed and normal sentences (singly or in
  fours) or inserting silences left adaptation intact in young and older adults (Golomb 2007); interleaving two
  compression rates did not disturb it (Simhony 2014); older adults adapted as much as young ones but did not carry
  the learning to another rate (Peelle & Wingfield 2005).
- Mixing has a session cost and benefits from staging: word lists that mixed vocal emotions were recognised worse
  than lists with one emotion, and accuracy rose with repeated exposure to each emotion (Dupuis 2014). That fits
  B2's blocked → runs → random.
- Fluctuation removes a peripheral aid: words in noise are recognised better when steady noise precedes them, and
  that adaptation vanished when the preceding noise fluctuated strongly in level every 50 ms (Marrufo-Pérez 2020,
  n = 28). Real backgrounds fluctuate, so practice only in steady conditions trains with an aid that the real world
  often withholds (supports A1's modulated maskers; says nothing about training effects).

## 3. Real-world ranges (anchors for dial steps)

| Quantity | Measured value | Source (read level) |
|---|---|---|
| F0 movement within read sentences | SD ≈ 35–42 Hz around 231 Hz (≈ 2.5–2.9 semitones, our conversion) for three young women speaking normally; ≈ 0.8 st when asked to be flat; ≈ 3.3 st when lively | Calandruccio 2019 (methods and results) |
| F0 difference between two utterances of one talker | ≈ 5–17 % (≈ 1–3 st) | Darwin 2003 (R10, full text) |
| F0 rise when talking over noise or loudly | +0.8 st in 61 dB(A) babble; +2.1 st for a deliberately loud voice | Graetzer 2017 (methods and results) |
| Level rise when talking over noise | ≈ 9 dB for +20.5 dB of noise (≈ 0.44 dB/dB); loud vs normal voice ≈ 12–17 dB | Graetzer 2017 (our arithmetic on its values) |
| Speech level vs noise in daily life | noise 40 → 74 dB(A): speech 60 → 74 dB(A), SNR +20 → 0 dB | Wu 2018 (abstract; 894 situations, 20 older adults) |
| Everyday SNRs | 62.9 % between +2 and +14 dB; 7.5 % below 0 dB; noisy situations mean +7.4 dB, the noisiest cluster +4.2 dB | Wu 2018 (abstract) |
| Everyday SNRs, hearing-aid users' recordings | few situations at or below 0 dB; speech in babble ≈ +5 dB on average | Smeds 2015 (abstract) |
| Conversation in recorded scenes | average SNR turns negative above ≈ 69 dB SPL of noise at 1 m, ≈ 75 dB SPL at 0.5 m | Weisser & Buchholz 2019 (abstract) |
| Level range of speech itself | 30 dB assumed in the Speech Intelligibility Index; predictions hold for 20–60 dB | Jin 2017 (abstract) |
| Level variation with no cost in itself | words roved over 30 dB | Sommers 1994 (methods and results) |
| Speaking rate inside an utterance | "substantial" variation in articulation rate within single utterances of 30 interviewed talkers (no figure in the abstract) | Miller, Grosjean & Lomanto 1984 (abstract) |
| Slow / medium / fast speech of the same talkers | mean word durations 905 / 533 / 375 ms (a factor of 2.4 from fast to slow) | Sommers 1994 (methods and results) |
| Phrase-to-phrase tempo | depends mainly on phrase length (longer phrases are spoken faster); 160 talkers | Quené 2008 (abstract) |
| Rate wobble tested in the laboratory | local duration ratio 1 ± m at 1 Hz, m = 0.25–0.75; m = 0.5 cost 11 points | McAuley 2020 (methods and results) |
| Contour exaggeration tested | × 1.75 of the natural excursion (costs ≈ 1 dB or 13 points in noise) | Shen & Souza 2017; Miller 2010 (abstract) |
| Head turned 60° | little change at low frequencies, −6 to −10 dB above 8 kHz; a turn of ≈ 41° is noticeable | Monson 2019 (methods and results) |

Gaps: no published figure was read for (a) how many dB a talker's level falls across a phrase or on its last word,
(b) semitone range of conversational (not read) speech, (c) in-band (below 8 kHz) loss for a turned head. Steps
that lean on these are marked as placeholders in §7.

## 4. Anti-strategy: are steady level and fixed intonation shortcuts?

Reasoning from the sources above plus R9 §1.4, R10 §1–2 and plan A1 (our analysis; no study tested these shortcuts
in a trainer).
- Stored clips are frozen performances. A given voice saying a given phrase has the same contour, the same timing
  and the same loudness shape at every presentation (the synthesiser is deterministic and the clip is a file). A
  player who meets a clip repeatedly can learn *when* the key word arrives and what its pitch accent sounds like in
  that voice, which is item memory, not listening. A3's fresh items reduce the exposure; a per-trial random change
  of timing and loudness shape makes each presentation acoustically new at no download cost.
- Level rank. A1 roves the target's level rank between trials. Inside a trial every voice still holds one level, so
  after the first syllable the rule "stay with the quieter (or louder) one" works to the end. Slow level movement
  of every voice by a few dB makes the rank flip inside the utterance whenever the movement exceeds the planned
  difference, which is exactly the region around 0 dB where the rank cue matters (Brungart 2001, R10 §1). This is
  the within-trial complement of A1 and costs nothing in itself (§1.4).
- Pitch as a rail. If each voice's F0 moves little, two same-sex voices 2–6 semitones apart (plan B10) never cross,
  and "follow the higher voice" is a complete strategy. Natural sentences move with an SD of about 2.5–3 st
  (§3), so real voices that close cross often. Darwin 2003 found that the benefit of a pitch difference was largest
  for flat, repetitive talkers and absent for a lively one (r² = 0.93, R10 §2): the pitch-difference cue Earshot
  trains on is strongest with exactly the kind of voice a synthesiser tends to produce. Whether Earshot's voices
  are that flat is unmeasured: the build stores only the median F0 per voice (data/voices.js). First action: measure
  the within-utterance F0 SD of every training voice with js/audio/dsp/tsm.js `D.f0` and compare with 2.5–3 st.
- Target-only changes are themselves a cue. In McAuley 2020, making only the background uneven *raised* accuracy by
  11 points; in Calandruccio 2019 any style mismatch helped. If only the target ever moves, "follow the voice that
  wobbles" becomes the new shortcut. Rule: all voices in a mix draw from the same movement distribution; the dial
  sets the amount for everyone, and the target's draw is not special.
- What it does not fix: closed-set guessing, option tricks and item memory for words (A2–A4 handle those).

## 5. Implementation at near-zero download cost

What the code already has (read on this run): js/audio/render-prep.js applies an fx chain per part on Float32Arrays
at 16 kHz before the mix (`wsola`, `resample`, `tilt`, `whisper`, `gate`, `mask`, …); js/audio/dsp/tsm.js holds
WSOLA (32-ms frames, ±10 ms search), a band-limited resampler and an autocorrelation F0 estimate; js/audio/render.js
calibrates every stem by measurement (so a planned level is the delivered level) and keeps the direct sound and
the room sound of a part as separate gains; the manifest carries word times (`wt`) per clip.

| Change | How | Bytes | Compute per trial (estimate, to be measured) | Artefact risk |
|---|---|---|---|---|
| Level movement | multiply the part by a smooth gain curve (raised-cosine segments, ≥ 150 ms per 6 dB) before calibration; log the local offset at each scored word from `wt` | 0 | negligible | none (no click if slopes are limited) |
| Rate wobble | WSOLA with a per-frame analysis hop `Ha(k) = Hs × speed(t)`, `speed = 1 / (1 + m·sin(2πft + φ))`; return the time map so `wt` can be remapped | 0 (≈ 20 changed lines in `D.wsola`) | same as today's fast-speech dial | the known WSOLA ones (doubled transients when slowed below ≈ 0.6×); keep local speed within 0.57–4 and prefer m ≤ 0.6 |
| Head turn, stepping back (Far) | time-varying gain on the direct sound only (the room sound stays), plus a cross-fade to a copy with high-frequency roll-off (`tilt`) | 0 | one extra filter pass | none expected |
| Whispered ending | cross-fade to the `whisper` fx output for the last word(s) | 0 | one extra pass of an existing effect | moderate: the join must sit in a low-energy spot (use `wt`) |
| Pitch contour scale (flat … lively) and register step | time-domain pitch-synchronous overlap-add: track F0 (10-ms frames), place pitch marks on voiced stretches, re-space two-period Hann grains to the new contour `f′ = f̄·(f/f̄)^k`, copy unvoiced stretches unchanged | 0 if tracked at run time; ≈ 100 bytes per second of speech if an F0 track is shipped (≈ 0.2 MB for ≈ 1,800 s of training speech) | F0 tracking ≈ 20–60 ms for a 2-s clip in plain JS (22 M multiply-adds), synthesis < 5 ms | the real risk: octave errors and voicing mistakes give a gargling or buzzy voice; shifts beyond about ±5 st roughen; 24-kbps MP3 sources make tracking harder |

Notes
- The studies that produced the numbers in §1 used this same family of methods (pitch-synchronous overlap-add for
  contours in Shen & Souza and Deroche, for time warping in McAuley), with factors 0–1.75 and m ≤ 0.75, and their
  clean stimuli stayed intelligible (≈ 99 % at m ≤ 0.75). That is evidence the manipulations can sound acceptable
  on studio recordings, not on our coded synthetic clips.
- Resampling plus WSOLA (what the near-twin voice uses) is *not* suitable for contour changes: it moves the formants
  with the pitch, and a few percent of vocal-tract change plus 2 st already reads as another talker (Darwin 2003,
  R10 §2). A within-talker change needs the pitch-synchronous method, which leaves formants alone.
- No AudioWorklet is needed: trials are rendered to buffers before playback. Live paths (js/audio/live.js) can use
  native gain and filter automation for level and head-turn movement.
- Quality gate without bytes: run the same JS at build time in Node over every training clip at each dial's top
  step and pass the result through the recogniser already used by tools/audio; ship one flag per clip
  ("safe for pitch changes") instead of pitch data.
- Libraries: none required. From memory and **not checked on this run**: one MIT-licensed C++/WASM time-and-pitch
  stretcher exists but adds a WASM payload; the well-known JS port of a tempo/pitch library is LGPL and a widely
  used high-quality stretcher is GPL or commercial, both outside the project's licence rule; a BSD-style analysis–
  synthesis vocoder exists in C++ only. Own code (≈ 150 lines, MIT) in a new js/audio/dsp/psola.js is the
  recommendation. Any library licence must be verified before use.

## 6. Existing listening trainers

Source: the product table in docs/research/R1-auditory-training-efficacy.md §"what existing apps do" (store pages
and a third-party directory, **secondary report**; no product was tested and none was re-checked on this run; the
web-search budget went to the research questions).
- What they vary is per clip or per level: sentences in babble, a competing talker, uniformly faster speech
  (rate presets or time compression), telephone-band speech, different voices.
- Nothing in those descriptions varies prosody, rate or level *inside* an utterance, makes the relation between the
  target's and the other voices' liveliness a difficulty dimension, or logs the local level of the scored word.
- So this layer would be new among trainers as far as our notes reach. Because the evidence is product pages, the
  safe statement is "we found none that does", not "none does".

## 7. Proposed design: "Live voices"

### 7.1 Verdict
Build it, as three separate, named kinds of movement with their own steps, not as one "changing voice" number, and
in this order of confidence: loudness movement (free, artefact-free, closes a real loophole), uneven pace (strong
direct evidence, code nearly there), melody (largest effects in the literature but conflicting about processed
contours and with the only real artefact risk: gated bet). Do not build synthetic disfluencies, creak,
breathiness, inverted or random contours, or sideways motion as a difficulty.

### 7.2 Always-on floor (not a dial)
Every voice in every mix (target and others alike) gets a small random loudness drift (about ±1.5 dB, slower than
2 Hz) and a small pace wobble (m ≈ 0.08–0.1), new each trial. Purpose: no two presentations of a clip are the same
sound, and no voice holds a perfectly steady level. The local level offset on each scored word is logged as a trial
feature so the model does not mistake it for noise in the player. Expected accuracy change: about ±6 points on a
single word at 4 %/dB, averaging to zero.

### 7.3 Dials (ordered easy → hard; all voices draw from the same distribution unless stated)

**`swell` — "Loudness moves"** (Crowd, Far, Echo; Repair gets the cousin "the word fades out" as a new step of its
`fill` ladder)
- Steps: peak-to-trough range of the slow loudness curve 0, 3, 6, 9, 12, 15 dB. The mean active level, and so the
  primary dial's meaning, is unchanged.
- Shapes drawn per trial and named in the log: trail-off (falls over the last third), dip (one scored word sits in
  the trough), lean-in (rises on a scored word, the easy shape), drift.
- Anchors: 3 dB ≈ ordinary emphasis (placeholder, gap (a) in §3); 9 dB = what talkers add over 61 dB(A) babble;
  12–15 dB = normal vs loud voice; 30 dB was still free of cost in itself. Everyday SNRs span about 20 dB across
  situations.
- Predicted cost: the primary dial's slope × the mean offset of the scored words (≈ 4 %/dB against voices,
  8–13 %/dB in steady noise). A 6-dB dip on one of two scored words ≈ 12 points on that word.
- In Far the movement is applied to the direct sound only (a talker who turns or steps back: the room sound stays),
  with a high-frequency roll-off whose size is a placeholder until band data are read (§1.6).

**`pace` — "Uneven pace"** (Crowd; Strange as a new family "an uneven talker"; Echo at the low steps only, because
Echo has its own rate dial)
- Steps: m = 0, 0.2, 0.35, 0.5, 0.65, 0.75; wobble rate drawn from 0.7–1.3 Hz, random phase; total duration kept
  within ±3 %.
- Anchors: m = 0.25 / 0.5 / 0.75 are the tested values; accuracy fell about 2.7 points per 0.1 of m among two
  talkers at 0 dB and in noise at −6 dB; clean sentences stayed ≈ 99 % intelligible up to 0.75. The same talkers'
  slow-to-fast span is a factor of 2.4, which corresponds to m ≈ 0.4: steps up to 0.35 are "as people talk", 0.5
  and above are a stress test and are labelled so.
- The whole ladder is worth about 20 points (≈ 4–5 dB at 4 %/dB): a modest dial. Prior slope ≈ 0.2 logit per step.
- An easy step exists below zero: others uneven, target steady (+11 points in the study). Use it only as a named
  warm-up, never as a hidden default (§4, last rule).

**`lilt` — "Melody"** (Crowd and Voices; a bet, behind the quality gate in §7.6)
- Kinds, each a named condition with its own estimate rather than steps of one ladder, because the published
  ordering conflicts: everyone natural (× 1); everyone lively (× 1.5); everyone flat (× 0.25); target apart from
  the others (lively among flat or flat among lively: the easy kind).
- Anchors: produced styles differing by two steps were worth 7–9 dB against two talkers, matched extreme styles were
  hardest (−1.7 and −0.7 dB vs −4.2 dB for natural); with *processed* contours a flat target cost 2 dB against one
  talker and the interferer's contour did not matter; in noise alone flat or × 1.75 cost ≈ 1–2 dB or 13 points.
  × 1.5 stays inside the lively-speech SD (≈ 3.3 st) if our voices' natural SD is ≈ 2.2 st or more; measure first.
- Never inverted, never a sinusoid: those cost most (23 points) because they are wrong for the sentence, which
  teaches nothing a real talker will ask for.
- Later bet in the same code: a register step of 2–4 st at a phrase boundary (the within-voice version of the
  continuity experiments in §1.3), and a whispered last word.

### 7.4 Staging (plan B2, B4, B5)
- The three kinds are distinct and nameable, so they may mix once each has been learned; the depth steps of one kind
  are confusable neighbours, so they go blocked → runs of ≥ 5 trials with the condition named on screen ("This
  voice speeds up and slows down") → random, each stage after ≥ 2 training days (≥ 40 trials) on the one before;
  the runs stage is not judged on its first day; a sitting that introduces a kind does not end with a random mix.
- Entry: a kind unlocks for an exercise when the primary dial's edge has been stable for ≥ 2 days, or as a
  plateau breaker (B4 "new material" lever), or when a dial sits at its ceiling (B5). First-week players never
  meet steps above the always-on floor.
- Variety is paid for: when a kind or a deeper step enters, the primary dial eases by the predicted cost, and
  difficulty and variety never both rise in one set. Each kind keeps its own estimate at the same target accuracy.
- Yardstick sets (C2) and all Lab probes stay at the always-on floor of 1.0-equivalent settings so baselines remain
  comparable; E1's natural held-out voices are the transfer test for this layer.

### 7.5 Transfer bets and what the app may say
- Tag: "holding on to a voice that moves" (attention to an object through change) plus "variability that defeats
  task-specific tricks". Both are **new, untested as training**: §2 found no study that trained with
  within-utterance movement.
- May say: what studies found about listening (for example "when the voice people followed sped up and slowed
  down, they caught about 11 points fewer words, although the voice alone stayed clear"; "voices that move alike are
  harder to tell apart"), that everyday talkers raise the voice by roughly 9 dB over loud babble and let phrases
  trail off, that Earshot bets practice with moving voices makes a player less dependent on a voice holding still,
  and that the Lab's natural-voice check measures it.
- May not say: that this training has been shown to transfer; that the steps are calibrated in real-life units
  beyond the anchors above; anything about expressive or emotional speech (not simulated).

### 7.6 Acceptance checks for a builder
1. Level: after `swell`, the part's active level equals the plan within 0.5 dB; the logged offset of each scored
   word equals the measured one within 0.5 dB; gain slope never exceeds 6 dB per 150 ms; no sample step > 0.01
   of full scale introduced.
2. Pace: output duration within ±3 % of the input; realised local speed within ±5 % of the curve; remapped word
   times within 15 ms of an independent alignment on 50 clips; m = 0 returns the input bit-for-bit.
3. Melody (gate): k = 1 reproduces the input (≥ 25 dB signal-to-difference on voiced stretches); k = 0.25 and 1.5
   give an F0 SD of 0.25× and 1.5× the original within ±15 %; duration unchanged; long-term spectrum within 1 dB
   in third-octave bands; the recogniser passes ≥ 98 % of training clips at each kind in quiet, failures are
   flagged per clip and excluded; the owner hears 20 random clips blind and marks each "lively" or "broken", with
   ≤ 1 "broken" to pass.
4. Voices' natural F0 SD (within utterance, semitones) reported per training voice in docs/dev/STIMULI.md.
5. Compute: added render time per trial ≤ 30 ms for swell + pace and ≤ 100 ms with melody on a mid-range Android
   phone (playtest report timings).
6. Sims: a responder that picks the momentarily quieter (or louder) voice stays within chance + 0.05 at every
   `swell` step ≥ 6 dB; a responder that follows the only moving voice stays within chance + 0.05; the model
   recovers planted slopes for `swell` and `pace` within 30 % from 2,000 simulated trials.
7. Staging: no set raises a live kind and the primary dial together; runs are ≥ 5 with a label; unit test on the
   planner.
8. Export: every trial carries kind, step, shape, wobble rate and phase, and the scored words' local offsets (B6).
9. Fresh-player test: the on-screen label is understood without the guide.

### 7.7 Risks
- Broken, not lively. Pitch processing on coded synthetic clips can gargle; a player then learns to decode an
  artefact. Mitigation: the gate in §7.6-3, per-clip flags, shifts limited to ±5 st, melody last.
- Difficulty that teaches nothing. Steps beyond what talkers do (m ≥ 0.5, × 1.75, inverted contours) are harder
  without being real. Mitigation: natural-range steps are the default path; the rest is labelled a stress test and
  excluded from marks (C1–C2).
- A new shortcut ("follow the wobbly one") if only the target moves. Mitigation: one distribution for all voices
  and the responder in §7.6-6.
- Staircase noise. `pace` moves accuracy by only ≈ 3–4 points per step, so its estimate converges slowly.
  Mitigation: treat it as a condition with a per-step offset learned from pooled exports (B6) rather than a
  fast-adapting dial.
- Variety overload in the first weeks (B2). Mitigation: entry rule in §7.4.
- Conflicting evidence on melody: the large effects come from one study with three female talkers whose "lively"
  style also raised mean F0 by ≈ 2.3 st, while a study with processed contours found no effect of the interferer's
  contour. The pooled export decides the ordering; the app claims nothing until then.
- Head-turn numbers below 8 kHz and phrase-final level drop are placeholders (not read).
- Echo: change during encoding costs most at fast pace (Lim 2019); keep Echo's live steps low while its own rate
  dial is above normal.

## 8. Ranked list: what to build first
1. Always-on floor + `swell` with logged word offsets, in Crowd, Far (direct-sound movement) and Echo; Repair's
   "fades out" fill. 0 bytes, no artefacts, closes the within-trial level-rank loophole left by A1. Fits M2.
2. Measure every training voice's within-utterance F0 SD (an hour's work at build time). Decides how much
   `lilt` is needed and documents how flat the cast is.
3. `pace`: variable-hop WSOLA with a time map; Crowd first, then the Strange family "an uneven talker". Fits M2–M3.
4. Sim responders and export fields for the two dials (M1/M2 checks).
5. `lilt` behind the quality gate: pitch-synchronous code, build-time recogniser pass, owner's blind check; ship
   the kinds as conditions with their own estimates. Candidate for a 1.2 if the gate fails.
6. Register step and whispered ending as optional bets after 5.
Not planned: synthetic fillers and restarts (natural material in D2/D7 brings real ones), creak and breathiness,
inverted or sinusoidal contours, target motion in azimuth as a difficulty.

## 9. Could not open, and search log
- Google Scholar showed a bot check in the cloud browser on the first query; it was not attempted again. Papers were
  located with ten web searches (all used; nine restricted to PubMed Central, one open) and with the Europe PMC and
  PubMed listing services in the cloud browser (abstracts). PubMed Central showed a bot check to the page fetcher
  on roughly every second request; those pages were skipped, not retried past the check.
- Not opened in full (abstract or nothing), in order of how much the design leans on them:
  1. Miller, Schlauch & Watson 2010 (doi:10.1121/1.3397384): per-condition scores and SNRs for flat, exaggerated,
     inverted and modulated contours. Leaned on by `lilt`.
  2. Binns & Culling 2007 (doi:10.1121/1.2751394): the graded contour conditions and the interferer manipulation.
  3. Monson, Hunter & Story 2012 (https://pmc.ncbi.nlm.nih.gov/articles/PMC3407162): directivity per band below
     8 kHz. Needed for Far's head-turn roll-off.
  4. Wu et al. 2018 (https://pmc.ncbi.nlm.nih.gov/articles/PMC5824438/) and Smeds 2015: full SNR distributions.
  5. Zhang, Sares, Delage, Lehmann & Deroche 2024, Sci Rep 14:22595 (https://pmc.ncbi.nlm.nih.gov/articles/PMC11442447/):
     pitch changes within and across words, effort and short-term memory. Relevant to Echo; not read at all.
  6. Lim 2019 (PMC6752734), Best 2008 (PMC2529120), Bradlow 1999 (PMC3468904), Fraundorf & Watson 2011
     (PMC3134332), Summers 1988 (PMC3507387): open copies exist; abstracts only on this run.
  7. Aubanel, Davis & Kim 2016 (https://pmc.ncbi.nlm.nih.gov/articles/PMC5006149/), Wang et al. 2018 (rhythm against
     two talkers), a 2017 study of linear vs nonlinear rate change (https://pmc.ncbi.nlm.nih.gov/articles/PMC5459614/).
  8. Sommers & Barcroft 2007; Barcroft & Sommers 2005, 2014 (publisher paywall).
  9. Phrase-final level decline and conversational F0 range: no source found.
- Read but not used for design: Deroche 2014's masker-F0 results; Pearson et al. 2023 (regular vs irregular vowel
  sequences, young and older listeners: regular timing helped, less so in older adults;
  https://pmc.ncbi.nlm.nih.gov/articles/PMC10460128/, methods and results); Chiu et al. 2025 (talker-specific
  phonetic boundaries are overwritten by the most recent talker; https://pmc.ncbi.nlm.nih.gov/articles/PMC13225674/,
  first part of the text); Pastore & Yost 2017 (no pop-out for a moving 0.75-s target word; abstract); Su et al.
  2016 (speaking styles in implant users; abstract); Cooke, Mayo & Villegas 2014 (the Lombard benefit comes from
  spectral change, not from longer durations or F0; abstract, doi:10.1121/1.4861342).
