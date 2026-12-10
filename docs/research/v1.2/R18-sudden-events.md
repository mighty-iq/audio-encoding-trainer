# R18 — Sudden events in loud scenes (siren, horn, crash, alarm, shout, a name called)

Status: complete (started 2026-12-10 16:54 UTC, finished 2026-12-10 17:26 UTC)

Question (lead's brief, docs/dev/briefs/v1.2/R18-sudden-events.md): what a sudden sound event does to understanding
of a talker in a loud scene, during and after the event; whether the cost can be trained down in a way that carries
over; real-world event statistics for synthesis; hearing safety; measurement of recovery; what existing apps do; and
concrete parameters for Earshot 1.2.

Method: web search (standard mode, budget shared with R19 and R20), page fetches of open full texts (PubMed Central,
publisher open access, repositories), and Google Scholar in the cloud browser to find open copies. Nothing downloaded
to disk; no text copied from papers; findings in our own words. Read levels: **[full text]**, **[methods and
results]** (those sections read), **[abstract only]**, **[secondary report: where]**.

Scope split with the other 1.2 notes: R19 covers acute stress, the acoustic startle reflex and its habituation, coping
techniques, and the ethics of exposure (trauma, panic). This note covers hearing and attention: masking by the event,
capture of attention, losing and re-finding the target talker, habituation of *distraction* (not of startle), event
acoustics, peak levels, and the recovery measure. R20 covers variation in general.

Earlier notes this builds on (not repeated here):
- R13 §1.3: object continuity; switch costs of about 5–15 points; Liang et al. 2025 (preprint): a sudden unrelated
  sound cost about 20 points on the next syllable when target and distractor shared a voice and about 10 when they
  differed.
- R3 §1: energetic vs informational masking; R3 cross-cutting: interrupted-speech training transferred across gap
  types.
- R4 §6e: WHO–ITU H.870 weekly allowance; browser apps cannot know dB SPL.
- R5 (Lumsden et al. 2016 via JMIR review): sound effects during trials slowed responses through attentional capture.

Engine facts that bound the design (read in js/audio/render.js, js/audio/ctx.js, js/audio/dsp/mix.js,
docs/dev/STIMULI.md on 2026-12-10):
- Every trial's mix is set to an output active level of −20 dBFS (`ES.audio.ctx.outDb`) and limited to peaks at or
  below −1 dBFS (look-ahead limiter, 5 ms look-ahead, 80 ms release), then a hard ceiling. Headroom from the active
  level to the ceiling is therefore 19 dB.
- The output level is measured on the whole mix: a loud event inside the trial would raise the measured level and so
  push the speech *down*. An event needs its own stem, excluded from the normalisation (see §8).
- Beds have their peaks held at most 15 dB above their own RMS (`CREST_DB`), so transients inside recorded beds are
  already flattened; there are no sudden events in 1.1 beyond what survives that cap.
- Audio is 16 kHz (nothing above 8 kHz): sirens, horns and alarms fit; glass and dish crashes lose their top octave
  and will sound dull unless synthesised with energy concentrated below 8 kHz.

## Summary (details and sources in the sections below)

1. **Size and time course.** A short salient sound during a listening task costs the next target item heavily
   (Cohen's d ≈ 1.0–1.6; up to about 20 points) and the cost lasts 1–2.5 s when the target is told apart only by place;
   with a distinct target voice it is confined to about the next 0.7 s (§1.1). With continuous meaningful speech,
   tracking dips only while the event plays, is back within about a second, and gist comprehension does not drop
   (§1.4). Salient events in real scenes cost attention for about a second (§1.2).
2. **What drives it.** Abrupt *rises* in level (sudden falls and gradual changes do little, §2.1), unpredictable
   timing (§1.1), salience relative to the scene rather than loudness as such (§1.2), memory load (§1.1). Not the
   event's direction, and not novelty: one repeated sound disrupted as much as 48 different ones (§1.1).
3. **Re-locking.** The target's voice is the fastest route back; place alone is slow (§1.1, §2.2).
4. **Trainability.** No sign that the cost fades by repeating a sound within a session; expectation (predictable
   timing, sometimes a higher event rate) lowers it (§3.1). Distraction control can be trained with some carry-over
   to untrained distraction tasks (§3.2), but no study has trained speech understanding *through* sudden events: this
   is a new, untested bet, and the transferable target is the re-locking skill, not habituation.
5. **Real events.** Close sirens and horns are 30–45 dB above conversational speech, so conversation stops; talkers
   raise their voices by only ~0.35 dB per dB of event (§4). The trainable range is roughly −10 to +15 dB re speech.
   Enough acoustics are documented (siren sweep rates and ranges, horn spectra, impact timing) to synthesise every
   event at render time (§8.2).
6. **Safety.** The engine can cap events (RMS ≤ +10 dB re speech, peak ≤ +15 dB re the mix) so the limiter stays idle;
   the layer should be opt-in with Soft/Full and per-kind switches (§5).
7. **Measurement.** A per-player recovery cost is expensive to measure: about 670 scored post-event words per period
   to see a 10-point change; pool training trials and keep a Lab probe with held-out event kinds (§6).
8. **Existing products.** No training app found advertises sudden events; hearing devices treat transients as noise
   to remove (§7).
9. **Against the idea.** For easy targets the cost is short and comprehension holds (§1.4); masking during a loud
   event is physics, not skill (§8.1); there is no quick "habituation" gain to show players (§3.1).

## 1. What a sudden event does to understanding of the target talker

### 1.1 The closest analogue: "interrupters" during spatial selective listening (one lab, 2022–2026)

Sources
- Liang, Brown, Noyce & Shinn-Cunningham 2025, "Cat-astrophic update: What makes an interrupter more disruptive?",
  JASA 158(5):4048–4058, doi:10.1121/10.0039946, author copy on the lab site (cmu.edu) — **[full text]** (raw percent
  correct is only in their supplement, not read).
- Liang, Noyce, Brown & Shinn-Cunningham 2025, "Distinct talkers combat catastrophic failures of spatial attention due
  to interruption", bioRxiv preprint (not peer reviewed), doi:10.64898/2025.12.16.694683, PMC12724169 — **[full text]**
  (first 100,000 of 114,000 characters; percent-correct values only in figures). A journal version appears in Trends
  in Hearing 2026 under a different title ("Effects of task-irrelevant talker identity and continuity on spatial
  selective attention under interruption") — **not opened**.
- Liang, Brown & Shinn-Cunningham 2022, "Cat-astrophic effects of sudden interruptions on spatial auditory attention",
  JASA 151(5):3219–3233, doi:10.1121/10.0010453, author copy on the lab site (cmu.edu) — **[methods and results]**
  (per-syllable percentages only in figures).
- Figarola, Liang, Luthra, Parker, Winn, Brown & Shinn-Cunningham 2026, "Acoustic salience drives pupillary dynamics in
  an interrupted, reverberant task", preprint, doi:10.64898/2026.03.31.715639, PMC13060271 — **[full text]**.

The paradigm (shared by all four)
- Two streams of consonant–vowel syllables (/ba/ /da/ /ga/), 450 ms each, one every 600 ms, target at ±30° and a
  distractor at the mirror position (generic KEMAR head responses over headphones); the listener reports the target
  syllables in order. On half the trials (a quarter in most 2022 experiments) a 250-ms natural non-speech sound (a
  cat's meow, a door knock, glass breaking, a dog bark) starts 125 ms before one target syllable, from 90° on the
  distractor's side (either side in one 2022 experiment), with its RMS 5 dB above the syllables (7.4–10.3 dB in 2022).
  The Liang studies ran online: own headphones, Huggins-pitch screen, about 45 adults per experiment, 96 trials (48
  interrupted) in 2025 and 96–288 in 2022, uncontrolled playback level. Figarola 2026 ran in the lab with eye
  tracking (four-syllable streams, 80 unique sounds).

Findings
- **The cost is large and lands on the next item.** The syllable right after the interrupter lost accuracy with
  Cohen's d between 1.0 and 1.65 (nine estimates from seven experiments; Liang 2025 JASA). In the preprint the next
  syllable lost about 20 points when target and distractor were the same voice and about 10 when they were different
  voices.
- **It lasts.** With five-syllable streams the cost stayed significant on every later syllable, still present four
  syllables (about 2.5 s, our arithmetic from the 600-ms rate) after the event when the event came before the first
  syllable; with the same voice for target and distractor the cost was about 8 points one syllable later and about 5
  points two syllables later (≈ 0.7 and 1.3 s after the event onset). The authors attribute the slow recovery to the
  slow build-up of spatial attention. Even the syllable *before* the event lost a little (2022 study, and small costs
  on earlier items in 2025): the event also disrupts what is being held in memory, not only what comes next.
- **Voice identity speeds re-locking.** When the target and distractor were different voices, the cost was confined to
  the next syllable (≈ 10 points) and later syllables recovered; with the same voice it persisted (preprint,
  interaction F(1,44) = 6.96). A target whose voice changed at random on every syllable behaved like a stream with
  built-in interruptions: it reset the build-up, and the benefit of a continuous voice reappeared only by the last
  syllables. Consequence: the size and duration of the cost depend on which cue the listener uses to stay on the
  target. A distinctive target voice is the listener's best route back.
- **A repeated sound disrupts as much as novel ones.** One cat meow on every interrupted trial disrupted as much as 48
  unique sounds heard once each (F(1,88) = 0.02, p = 0.88). Within a 48-event session, therefore, there was no sign of
  sound-specific habituation of this cost. (No trial-by-trial habituation analysis was reported in any of the four
  papers.)
- **Unpredictable timing makes it worse.** When the event could come before the first, third or fifth syllable at
  random, the cost was larger than with fixed timing (F(1,155.6) = 12.0, p < 0.001); the baseline on uninterrupted
  trials did not change with expectation.
- **Event rate: an inconsistent effect.** In 2022 (one meow, 7.4–10.3 dB above the syllables, 45 adults per
  experiment), events on 25 % of trials cost d = 0.54 / 1.36 / 1.04 on syllables 1–3; on 50 % of trials only d = 0.19 /
  0.38 / 0.25, with only the next syllable significant. But the 50 % experiment also had a higher baseline (86 % vs
  75 % correct) and new recordings, and in 2025 events on 50 % of trials still cost d ≈ 1.0–1.6 on the next item.
  So a higher rate *can* lower the cost (expectation), but not reliably.
- **Memory load raises the cost.** The cost on the next syllable was larger with five-syllable than with
  three-syllable streams (post hoc, p = 0.037).
- **Direction did not matter**: an interrupter on the target's side or on the distractor's side (both at 90°) cost
  the same (F(1,44) = 0.48, p = 0.49; 2022). Not manipulated later.
- **Timing within the stream (2022).** An interrupter 300 ms before the first target syllable cost only that syllable
  (d = 0.51); one that came after the target stream had ended (replacing the last distractor syllable) cost nothing
  (d ≤ 0.20, n.s.). Events during the stream hurt the items before them as well as after them. So an event costs what
  is still being listened to or rehearsed, not what is already finished. Errors were mostly wrong *order* (each
  syllable reported once, misplaced) rather than repeats.
- **Reverberation.** In a concert-hall response (RT60 1.9 s) against a dry version, recall was 5–10 points worse
  overall, but the *interruption* cost was not larger in the reverberant room (if anything smaller: Δ = 0.022,
  p = 0.067). Interrupters produced large, early pupil dilations in both rooms (60 young adults; Figarola 2026). So
  for Echo, the room and the event add their costs; there is no evidence that they multiply.

What these studies do not answer
- The level of the event was fixed within each study (+5 dB RMS re the syllables in 2025, 7.4–10.3 dB in 2022): no
  data on level as a variable, on spectral overlap, or on onset sharpness.
- The events are 250 ms: no data on long events (a siren lasting seconds), where energetic masking during the event
  dominates.
- The targets are syllables in a closed set of three; there is no sentence context to help the listener re-lock.
- No practice or habituation analysis.

### 1.2 Salient events in real soundscapes pull attention off an attended stream for about a second

Source: Huang & Elhilali 2020, "Push-pull competition between bottom-up and top-down auditory attention to natural
soundscapes", eLife (2020), doi:10.7554/eLife.52984, PMC7083598 — **[methods and results]**.

- Listeners followed a 2.5-Hz tone rhythm and pressed for modulated target tones while 2-minute natural scenes played
  as "background" (20 scenes; salient moments located beforehand from other listeners' choices of which of two
  scenes grabbed them; 351 events split into high, mid and low salience). Behaviour: 81 online adults; EEG: 12.
- Targets 0.25–1.25 s after a salient event were detected worse than targets more than 4 s from any event, in an easy
  and a hard version of the task (t(62) = −5.6 and −5.3). High- and mid-salience events cost; low-salience events did
  not (no hit rates in the text, only t values).
- In the EEG, phase-locking to the attended rhythm *dropped* after salient events (it rose after targets), scaled with
  salience, and survived removing the loudest events; the ignored scene became more decodable after high-salience
  events. Bottom-up and top-down attention competed for the same frontal–parietal resources.
- The salient moments did not differ globally from other moments in loudness, brightness, pitch or harmonicity
  (overlap coefficients 0.97–0.99): salience is about *change in context*, not about a sound being loud in itself.
- Consequence for Earshot: a real-scene event costs attention for roughly a second even when the listener is told to
  ignore it, and the cost grows with how much the event stands out from its scene. "Stands out" is relative: a
  siren in a café is more salient than the same siren in street traffic.

### 1.3 Distraction is driven by violated expectations, and subtle deviants are weak

Sources
- Röer, Bell & Buchner 2014, "What determines auditory distraction? On the roles of local auditory changes and
  expectation violations", PLoS ONE 9:e84166, doi:10.1371/journal.pone.0084166, PMC3882218 — **[methods and results]**.
- Kattner, Hanl, Paul & Ellermeier 2022, "Task-specific auditory distraction in serial recall and mental
  arithmetic", Memory & Cognition 51(4):930–951, doi:10.3758/s13421-022-01363-6, PMC9569014 — **[methods and results]**
  (first 100,000 of 174,000 characters).
- Bell, Mieth, Röer & Buchner 2021, "The metacognition of auditory distraction", Memory & Cognition,
  doi:10.3758/s13421-021-01200-2, PMC8763777 — **[full text skimmed; no habituation data]**.

Findings
- A sound sequence that ends in an unexpected way (a melody or sentence that suddenly turns into a repeated note or
  word) disrupted serial recall more than one that continued as expected, although the expected ending had more
  local acoustic change (four experiments, n = 59–98 each). When listeners could not build a model of the sequence,
  the effect reversed. So the disruptive ingredient is the broken expectation, not change as such.
- The extra disruption from the broken expectation **faded across trials even though every trial used a different
  melody or sentence** (trial × condition interactions in three of four experiments; about 10 points of recovery
  from the first to the eighth trial in one): listeners learned the *kind* of violation, not a specific sound.
  This is the one direct hint in this search that habituation of distraction can generalise across exemplars of a
  category, as long as the category stays the same.
- The same authors suggest that alarms should combine many local changes with unpredictable structure if they are to
  keep capturing attention. For training, the mirror image: events that keep their power need unpredictable kinds,
  timings and structures, not just new recordings of the same kind.
- A single voice change in an irrelevant stream (the classic "deviation effect") failed to appear in three new
  experiments (lab n = 31, online n = 101 and 70; Kattner 2022), and the authors call it possibly much less robust
  than assumed. Small deviants in a background stream are weak distractors; the large costs in §1.1 come from
  salient, abrupt sounds.

### 1.4 With continuous meaningful speech, recovery is fast: costs sit inside the event window

Sources
- Levy, Waxman, Okada, Ben-Abu & Zion-Golumbic 2026, "Bouncing back: transient, but not long-lasting, effects of
  background disturbances on speech processing", bioRxiv preprint (not peer reviewed), doi:10.64898/2026.07.13.738235,
  PMC13404649 — **[methods and results]** (first 100,000 of 198,000 characters).
- Levy, Libman Hackmon, Zvilichovsky, Korisky et al. 2025, "Selective attention and sensitivity to auditory
  disturbances in a virtually real classroom", eLife, doi:10.7554/eLife.103235 (preprint copy PMC11042341) — **not
  opened** (eLife page behind a script check; PMC copy hit the fetch service's rate limit twice; the eLife PDF
  needed an approval that did not come in time).
- Breuer, Schmitt, Leist, Fremerey, Raake, Klatte & Fels 2025, "The influence of complex classroom noise on auditory
  selective attention", Scientific Reports, doi:10.1038/s41598-025-18232-2, PMC12464317 — **[methods and results]**.

Findings
- 60 adults watched a 20-minute lecture video in 12 segments and answered three questions after each. In half the
  segments a different (young female) voice from behind-left said six short off-topic remarks (2.2 s each, opening
  with an interjection, every ~11.5 s), 3.5 dB louder than the lecture. Every remark produced an orienting response
  (ERPs; a skin-conductance rise peaking about 4 s after onset). Tracking of the lecture in the EEG fell *during* the
  remark and was back at the quiet level in the first epoch measured after it (from 1 s after its end).
  Comprehension did not change (84.9 % quiet vs 83.1 % disrupted, p = 0.26). Self-reported attention problems did not
  predict the responses.
- So with rich continuous speech, a distinct target voice, low memory load and loose scoring (gist questions after
  100 s), the listener "bounces back" within about a second and the meaning survives. This is the opposite end from
  §1.1 (location-only target, closed-set syllables, item-by-item recall), where costs lasted 1–2.5 s.
- Classroom noise with isolated whispers and calls (from 45° front-right and back-left, pauses up to 36 s between
  them) raised errors in an auditory attention-switching task from 13.4 % in silence to 19.2 % on trials with an
  isolated speech event, more than steady classroom noise did (16.1 %); 24 adults (Breuer 2025). Isolated,
  intelligible speech after a quiet stretch was the most disruptive element.
- Consequence for Earshot: the post-event cost will be small for easy targets and large for hard ones. It grows when
  (a) the target is told apart by place alone or by a similar voice, (b) the response needs every item (call-sign
  slots, digit strings, word lists) rather than gist, and (c) memory load is high (§1.1). Those are exactly the
  conditions Crowd and the memory exercises already create, so the event layer bites hardest there. In Conversation
  and natural-speech items the event mainly costs the words it overlaps.

## 2. Does an abrupt event reset stream segregation and target selection, and how does a listener re-lock?

### 2.1 Abrupt rises reset streaming; gradual changes and falls do not

Sources
- Rajasingam, Summers & Roberts 2021, "The dynamics of auditory stream segregation: Effects of sudden changes in
  frequency, level, or modulation", JASA 149(6):3769–3784, doi:10.1121/10.0005049 (Aston repository copy) —
  **[methods and results]**.
- Rogers & Bregman 1998 (Perception & Psychophysics), Anstis & Saida 1985, Cusack et al. 2004, Thompson, Carlyon &
  Cusack 2011 — **[secondary report: Rajasingam 2021]**. The McGill copy of Rogers &
  Bregman returned a hosting notice; not opened.

Findings (tone sequences, not speech)
- An abrupt 12-dB *rise* in level (59 → 71 dB(A)) removed about two-thirds of the segregation built up over the
  preceding sequence; an abrupt 12-dB *fall* had no effect (Rogers & Bregman, via Rajasingam). Rajasingam's own data
  agree: rising 12-dB transitions cut segregation by 12.6–14.8 points, falling ones by −0.2 to 5.7.
- Abrupt frequency jumps of 3, 6 and 12 semitones cut segregation by 9.3, 17.6 and 29.9 points (12 ST: near-total
  loss); gradual changes of the same size had little or no effect. Abrupt changes of side (lateralisation) cost half
  to all of the build-up.
- The impact peaked about 2–3 s after the transition, and segregation then rebuilt at about the rate of the original
  build-up, whose fast stage takes about 10 s (Anstis & Saida 1985, via Rajasingam). Build-up also decays within a
  few seconds of silence.
- Several authors explain the reset as an involuntary switch of attention (Cusack 2004; Thompson 2011, secondary).
- Consequence: the *onset* of an event and any abrupt *rise* in the scene's level are what cost; the event's end
  (a fall) costs little. An event that arrives gradually (a siren approaching from far away) should reset less than
  one that starts at full level (a horn, a crash), at the same peak level. That is a free difficulty lever
  (onset ramp: 5 ms vs 2–5 s fade-in) with a mechanism behind it. It needs checking with speech before it is used as a
  graded dial.

### 2.2 Re-locking onto the target talker: what speeds it

- **A distinctive voice** (§1.1): with different voices for target and distractor, the cost was confined to the next
  item; with only location to go on, it persisted for 1–2.5 s. R13 §1.3 adds that continuity of voice and place
  builds up over a sequence (Best 2008; Bressler 2014), so anything that breaks continuity (an event, a voice change,
  a silent gap) restarts that build-up.
- **A rising level of the target itself** would also count as an abrupt change. The talker's own reaction to the
  event (raising the voice: R13 §1.4 Lombard numbers) helps audibility but may itself act as a small reset; no study
  found on this.
- **Linguistic context**: not tested in the interrupter studies (syllables in a closed set). R2 §1.9 and R3 §6: a
  masked stretch in a sentence is often restored from context (phonemic restoration: filling gaps with noise 10 dB
  above the speech added about 9 points), and five sessions of interrupted-speech training gained 7–12 points that
  generalised across gap types and lasted about 3 months. Events that cover words are a close cousin of those gaps.
  Prediction for Earshot: sentence material will show smaller and shorter costs than isolated words or digits, and
  errors under the event will be *confident* restorations rather than blanks. Scoring should keep words under the
  event apart from words after it.
- **Time**: the studies give a range rather than a constant: about 0.6–1.3 s with a distinctive voice, 1–2.5 s on
  location alone (§1.1), about 1 s for natural scenes (§1.2), and up to 2–3 s peak with ~10 s rebuild for tone
  streaming (§2.1).

## 3. Can the cost be trained down, and would that carry over?

### 3.1 What habituates and what does not

- **Within a session, a salient interrupter did not lose its power by repetition.** One cat meow heard on all 48
  interrupted trials disrupted as much as 48 different sounds (§1.1; Liang 2025 JASA). This is the most direct
  evidence on the question, and it points away from simple sound-specific habituation over tens of repetitions.
  What did reduce the cost: predictable timing (fixed position vs random), and in one study a higher share of
  interrupted trials (50 % vs 25 % in 2022; the 2025 studies at 50 % still found large costs). Both are forms of
  *expectation*, not of familiarity with the sound.
- **Distraction by broken expectations fades with experience of the category** (§1.3; Röer 2014): across eight
  trials, each with a different sequence, the extra cost of an unexpected ending shrank. Listeners learned to expect
  the *kind* of break. Transfer of that habituation to a different kind of break was not tested.
- **Capture by one's own name faded within a session.** In Li et al. 2024 (below), hearing one's own name in
  restaurant chatter slowed responses by about 100 ms on average, and the slowing fell by about 30 ms per block of
  100 trials (10 names per block, six blocks); a time-compressed name showed no such decline.
- Consequence: two different things can shrink with practice, and they have different transfer prospects.
  (a) *Expectation* that events happen (base rate, rough timing): this transfers to any new event that fits the
  expectation, but it is also what makes the cost smaller in the trained setting only (a player who knows "an event
  comes in every trial" will brace for it). (b) *Recovery skill* (re-finding the target by voice, place and context
  faster): the interrupter studies show this differs between listening strategies (voice vs place, §1.1), which
  means it is a skill with room to train. Only (b) is the transfer target; (a) has to be held in check by keeping
  event rate, timing and kind unpredictable (§8).

Sources (new in this section)
- Li, Lee, Chiu, Loeb & Sanderson 2024, "Attention capture by own name decreases with speech compression", Cognitive
  Research: Principles and Implications 9:29, doi:10.1186/s41235-024-00555-9, PMC11089017 — **[methods and
  results]**. 37 and 71 Cantonese-speaking students; own, other or no name in restaurant chatter at about −5 dB
  while categorising visual words: own name slowed responses from 669 to 772 ms; every participant noticed their
  name; at 25 % duration (strong compression) the effect vanished.
- Röer & Cowan, "A preregistered replication and extension of the cocktail party phenomenon: one's name captures
  attention, unexpected words do not", J Exp Psychol Learn Mem Cogn, doi:10.1037/xlm0000874 (PubMed 32833466) —
  **[abstract only]**: 29 % noticed their own name in the ignored message of a shadowing task; those who did made
  more shadowing errors around it; low working-memory span went with more noticing and more errors; semantically
  unexpected words were rarely noticed and caused no errors.

### 3.2 Training studies

- **Adaptive distractor training in older adults** (Mishra, de Villers-Sidani, Merzenich & Gazzaley 2014, Neuron
  84(5):1091–1103, doi:10.1016/j.neuron.2014.10.034, PMC4264379 — **[methods and results]**). 16 trained vs 15
  no-contact controls (mean age 69), 12 home sessions of about 30 min over 4–6 weeks: detect a target tone among
  distractor tones that adaptively moved closer in frequency (±2 to ±0.1 octave) to keep performance near 85 %.
  Results: discrimination improved by 0.38 octave (d = 1.0), distractor false alarms fell by a third (d = 0.59),
  early cortical responses to distractors shrank, and an untrained working-memory span task improved (d = 1.3 within
  group; group × session p = 0.02); sustained attention and working memory under interference did not. A second
  group that trained *target* discrimination without the distractor progression did not show the neural or
  transfer effects. Caveats: small groups, no active control in the main comparison, no follow-up, and authors with
  commercial ties and a pending patent. Design lesson: the adaptive dimension was *distractor similarity*, and the
  benefit was attributed to suppressing distractors rather than enhancing targets.
- **Distraction control can be trained with transfer to an untrained distraction task** (Kattner 2021, "Transfer of
  working memory training to the inhibitory control of auditory distraction", Psychological Research 85:3152–3166,
  doi:10.1007/s00426-020-01468-0 — **[methods and results]**). 74 students, eight long sessions (about 80 min each) of
  adaptive dual n-back: the version that demanded *withholding* responses on n-back trials reduced (did not remove) the
  disruption of serial recall by irrelevant speech (Bayes factor 12.6 against the other groups); standard n-back and a
  passive control did not; no transfer to response inhibition, task switching or reasoning. The same text cites
  Kattner & Ellermeier 2020 (J Exp Psychol: Human Perception and Performance), where dichotic selective-attention
  training reduced the irrelevant-speech effect — **[secondary report: Kattner 2021]**; dose and generalisation not
  read. Attentional *capture* by unexpected sounds was not tested in either.
- **No training study was found in this run** that trained listeners to keep understanding speech through sudden
  events and tested transfer. Studies of startle and surprise training (pilots, police) are R19's topic. Gamers,
  ADHD and hearing-aid populations: not searched for this specific question (budget), see "Papers needed".
- What would make a reduction carry over, from the evidence above: (1) train the *recovery* skill (voice-, place- and
  context-based re-locking) rather than habituation to sounds; (2) vary event kinds, timings and rates so that no
  expectation can replace the skill (§1.3: distraction power survives when structure is unpredictable); (3) test on
  event kinds and scenes never trained (§6); (4) R9's portfolio logic applies: tag it as an attention-control bet,
  under-tested, with its own measure.

## 4. Real events: acoustics, levels and timing for synthesis

### 4.1 Sirens

Sources
- Wagner (NIST) 2000, NIJ Guide 500-00, "Guide to test methods, performance requirements, and installation practices
  for electronic sirens used on law enforcement vehicles", https://www.ojp.gov/pdffiles1/nij/181622.pdf —
  **[full text]**.
- California Code of Regulations, Title 13, §1028 (siren performance requirements), via law.cornell.edu —
  **[full text]**.
- Cirrus Research (with an ambulance service operations manager in Germany), undated web article on measured siren
  levels, https://cirrusresearch.com/?p=63697 — **[full text]**; frequency weighting of its numbers not stated.
- Wikipedia, "Siren (alarm)" — **[full text]**, used only for uncited structure (odd harmonics, two-tone intervals)
  and marked as such.

Findings
- **Modes (US electronic sirens).** Wail: a slow up-and-down sweep, 10–30 cycles per minute (2–6 s per cycle; GSA
  10–18). Yelp: the same sweep, fast, 150–250 cycles per minute (0.24–0.4 s per cycle). Other named modes (hi-lo,
  "hyper-yelp", "phaser", simulated air horn) have no test requirements. Fundamental sweep range: 650–2,000 Hz (SAE
  J1849), 500–2,000 Hz (GSA), 100–2,500 Hz (California). The California rule puts the on-axis maximum in the 1-kHz
  or 2-kHz octave band; in wail the level may not drop more than 10 dB below the requirement at the bottom of a
  cycle (so a real wail swells and fades by up to ~10 dB with its pitch).
- **Output at 3 m on axis:** 111–123 dB(A) depending on the standard (SAE J1849 at least 111 and at most 118;
  California Class A 120 required at 0°, 113 at 50°; Class B 5 dB lower). The guide notes that electronic sirens
  produce square-wave harmonics above the fundamental.
- **Measured in Germany (two-tone, DIN 14610 horns):** 1.5 m from the vehicle, average 109.5 dB and maximum 120.7 dB
  (electric horn); at 20 m, average 97.6 dB and peaks 109.4 dB; with the compressed-air horn added, 103.5 dB average
  and 119.5 dB peaks at 20 m. In the driver's cab, 83–86 dB average. (Weighting not stated.)
- **Inside cars.** Closed windows cut siren levels by 7.1–12.8 dB(A) (NIST guide); siren sounds are masked by
  traffic, radios, air conditioning, wind and rain.
- **Two-tone (hi-lo) frequencies:** no primary source opened. Wikipedia (uncited) says two-tone sirens often play a
  minor third. Not needed for Earshot: synthesise a *family* of two-tone patterns rather than one country's standard
  (also keeps clear of copying a specific regulated signal).
- **Doppler (our arithmetic, f' = f · c / (c ∓ v), c = 343 m/s):** at 30 km/h the pitch drops by about 0.84 semitone
  as the vehicle passes (+0.43 / −0.42); at 50 km/h about 1.4 semitones (+0.72 / −0.69); at 80 km/h about 2.25
  semitones (+1.16 / −1.09). The drop is not instant: the shift follows the cosine of the angle to the vehicle, so
  most of it (from +80 % to −80 %) happens while the vehicle covers ±1.33 times its lateral distance, about 1 s at 5 m
  and 2 s at 10 m for 50 km/h (0.6–3.2 s over 5–10 m and 30–80 km/h).
- **Distance (our arithmetic, free field):** −6 dB per doubling of distance from a point source; from 111–123 dB(A)
  at 3 m this gives about 91–103 dB(A) at 30 m and about 80–92 dB(A) at 100 m, before building screening, air
  absorption and ground effects (all of which lower it further, mostly at high frequencies). The German
  measurement fell only about 12 dB from 1.5 to 20 m, less than free field would predict (≈ 22 dB): street
  reflections and the horn's directivity keep a siren loud along a street.
- **Consequence (levels relative to speech).** Speech at 1 m is about 55–58 dB(A) at normal effort, 64 raised and 73
  loud, and talkers in real places level off near 67 dB(A) at 1 m once the background passes about 70 dB (§4.3). A
  siren passing at 20–30 m is therefore 30–45 dB *above* the speech: real conversation stops. The listening situation
  worth training is the siren *approaching from a distance* or passing at 100 m or more, or heard through a window:
  roughly −10 to +15 dB relative to the speech, rising over seconds. A siren at full close-range level is not a
  listening task but a pause, and should be rendered as such (§8).

### 4.2 Horns, alarms, impacts

Sources
- UN/ECE Regulation No 28 (audible warning devices), Official Journal of the EU 2011, via eur-lex.europa.eu —
  **[full text of the numeric sections]**.
- Dyballa, Hehrmann, Hamacher, Nogueira, Lenarz & Büchner 2015, "Evaluation of a transient noise reduction algorithm
  in cochlear implant users", Audiology Research 5(2):116, doi:10.4081/audiores.2015.116, PMC4698598 —
  **[methods and results]**.
- Keshavarzi, Reichenbach & Moore 2021, "Transient noise reduction using a deep recurrent neural network: effects on
  subjective speech intelligibility and listening comfort", Trends in Hearing 25, doi:10.1177/23312165211041475,
  PMC8642050 — **[methods and results]**.
- R. STAHL tone table for signalling devices — **[secondary report: search-result snippet only]**; the page body did
  not load in the fetcher.

Findings
- **Car horns** (UN/ECE R28): measured on the device at 2 m, at most 118 dB(A) for cars, with at least 105 dB(A)
  inside the 1,800–3,550 Hz band, and that band louder than anything above 3,550 Hz. Mounted on a car and measured
  7 m in front: 93–112 dB(A). A horn is therefore a harmonic-rich tone (or pair of tones) whose strongest energy lies
  at 1.8–3.5 kHz, right on top of the consonant region of speech. At 7–20 m it is roughly 30–50 dB above
  conversational speech: like a close siren, a real horn at that range drowns speech completely for its duration
  (typically short: a tap of a fraction of a second to a few seconds).
- **Alarms**: the search snippet of a signalling-device tone table lists an alternating two-tone of 800–1,000 Hz,
  0.5 s per tone, for fire alarms and level crossings. Beeping and sweeping alarm tones are simple to synthesise;
  no primary standard was opened.
- **Dishes and impacts** (Dyballa 2015): a recorded "dishes clinking" bed had transients of 100–300 ms at an average
  of about 5 per second with varying amplitude; hammering was 4 blows per second, each decaying with a 50-ms time
  constant. Scaled to a *peak* of 90 dB SPL, both had an RMS of about 70 dB SPL: a crest factor of about 20 dB. In
  Keshavarzi 2021 single transients (glasses tapped, keys dropped, bottles breaking, a desk bell, a door closing) were
  placed at a random point inside each sentence, with the speech RMS 10–15 dB *below* the transient's 5-ms peak-window
  RMS (speech-to-transient ratio −10 and −15 dB).
- **Consequence for the engine.** Impacts have crest factors near 20 dB, above the 15-dB cap that Earshot applies
  to beds (`CREST_DB`) and above the 19 dB from active level to the −1 dBFS ceiling. A crash rendered at a realistic
  peak would be flattened by the output limiter. Either the event's *peak* is set (not its RMS), at most about
  +15 dB re the speech's active level, or the limiter will set it, and its 80-ms release will then dip the speech
  that follows, which would contaminate any recovery measure (§6).

### 4.3 What talkers do when an event comes

Sources
- Pearsons, Bennett & Fidell 1977, "Speech levels in various noise environments", US EPA report EPA-600/1-77-025,
  https://www.nonoise.org/epa/Roll2/roll2doc16.pdf — **[full text]** (OCR copy; the report itself is inconsistent in
  places: threshold 45 or 48 dB, slope 0.5 or 0.6 dB/dB).
- Pearsons & Horonjeff 1982, "Measurement of speech levels in the presence of time varying background noise", NASA
  CR-3547 — **[abstract only]** (NTRS record).

Findings
- Speech level at 1 m (anechoic, dB(A), average of men, women, children): casual 52, normal 57, raised 64, loud 73,
  shout 85. Men are about 2 dB above women at low efforts and 5–7 dB at loud and shout.
- In real places, face-to-face talkers stay at about 55 dB(A) at 1 m until the background passes about 45–48 dB, then
  rise by about 0.5–0.6 dB per dB of background, reaching about 67 dB at a 70-dB background. Above 70 dB (trains,
  aircraft cabins) they stop getting louder and move closer instead: about 0.4–0.5 m. Typical speech-to-noise
  ratios: 5–14 dB at home, about 7 dB in department stores, 5–10 dB in hospitals, about −2 dB in trains and aircraft
  (75 dB speech against 77 dB ambient at about 0.4 m).
- During *time-varying* noise (aircraft flyovers), talkers reading aloud raised their voices by only about 3.5 dB for
  each 10 dB of extra background. So during an event the speech-to-noise ratio falls by roughly two-thirds of the
  event's rise (our arithmetic: 10 − 3.5 = 6.5 dB per 10 dB).
- No data were found on pausing. The 1977 report does not analyse it; the 1982 full report was not opened.
- Consequence for Earshot: an honest event has the target talker *partly* compensate: +0.35 dB per dB of event
  level above the bed, with a flat Lombard-like tilt (R13 §1.4: + ≈ 0.8 semitone F0, more 1–4 kHz energy), capped near
  the "loud" effort (+16 dB over normal). Above that, a realistic talker pauses or repeats; a talker who carries on
  unchanged through a 40-dB siren is not realistic and not a listening task. Both reactions (louder voice; pause and
  resume) are cheap to render: level and tilt are per-segment gains, and a pause is a gap inserted at a word boundary.

### 4.4 How often events happen

Sources
- Wunderli, Pieren, Habermacher, Vienneau, Cajochen, Probst-Hensch, Röösli & Brink 2016, "Intermittency ratio: a metric
  reflecting short-term temporal variations of transportation noise exposure", J Expo Sci Environ Epidemiol
  26(6):575–585, doi:10.1038/jes.2015.56, PMC5071543 — **[methods and results]** (equations were images, not read).
- Cartwright et al. 2019 (DCASE workshop) and 2020 (arXiv 2009.05188), SONYC Urban Sound Tagging datasets —
  **[full text]**; class prevalence exists only in figures, not in the text. The CACM 2019 overview of the
  same project failed to load.

Findings
- The share of sound energy that comes from distinct events (above the long-term level + 3 dB) is low next to busy
  roads and high near sparse roads and railways: a highway at 100 m with 3,200 vehicles an hour gave 12–19 %, the
  same highway with 315 vehicles an hour 62 %, a railway at 560 m at night 87 %, with single pass-bys about 20 dB above
  the background. Front façades are more "eventful" than back façades. So the same street can be a steady roar
  (where an event barely stands out) or a quiet scene with loud punctuations (where it stands out a lot): that ties
  in with §1.2, where salience depended on context.
- In the urban tagging datasets, "alert signals" (car horn, car alarm, siren, reverse beeper) are one of eight coarse
  classes heard in 10-s clips from 56 sensors in New York; how often they occur is only in figures.
- **Gap:** no source opened gives events per hour for restaurants, parties or transport interiors, or siren pass-bys
  per hour in a city. The Earshot schedule therefore rests on training logic (§3, §8), not on matching a real rate.
  A real scene is better described by "most minutes have none, some have several" than by a fixed rate.

## 5. Hearing safety and people for whom sudden sounds are aversive

### 5.1 Levels: what limits exist and what the engine can promise

Sources
- Bertin (for WHO and ITU), "Standards for safe listening devices: situation analysis" (Make Listening Safe), ITU
  workshop document, year not printed (cites 2015 meetings) — **[full text]**.
- R4 §6e (WHO–ITU H.870 weekly allowance, equal-energy rule, no calibration in a browser).

Findings
- Personal audio players sold in the EU (EN 50332-1:2013) must warn above 85 dB(A) and are capped at 100 dB(A) on the
  standard's programme-noise signal; EN 50332-2 sets how players and headphones are matched for that. No peak or
  impulse limit for consumer devices appears in the document; it quotes a manufacturer's warning that a single
  extremely loud sound (a gunshot) can damage hearing. Occupational peak limits were not opened in this run.
- What the app controls is only *relative* level: the mix's active level is −20 dBFS and its peaks are capped at −1
  dBFS, so an event's peak can be at most 19 dB above the mix's active level, whatever the player's volume. Our
  arithmetic, for a compliant player at its 100 dB(A) cap and *assuming* (not read in this run) that the standard's
  programme signal sits near −10 dBFS RMS: speech at −20 dBFS would then play near 90 dB(A), and a −1 dBFS peak near
  109 dB(A) for milliseconds. With a comfortable speech level (55–65 dB(A), §4.3), event peaks stay below about 84 dB,
  which is not a hearing risk.
- Dose (our arithmetic with R4 §6e's 1.6 Pa²h weekly allowance): an event 2 s long at 100 dB(A) uses about 0.14 % of the
  weekly allowance; 20 such events about 2.8 %. At 90 dB(A), a tenth of that. Events add little to a session's dose;
  the risk is the player raising the volume to hear quiet speech and then meeting a loud event.
- Consequences: (1) event level is set *relative to the speech* (RMS over the event at most +10 dB re the speech
  active level), with a hard peak cap (at most +15 dB over the mix's active level, i.e. −5 dBFS, leaving the limiter
  idle; §8.3); (2) a "loudness of
  sudden sounds" setting (Off / Soft / Full) whose Soft caps events at +3 dB re speech; (3) the volume check at the
  start of a session already sets comfort on speech; it should also play one sample event at the chosen cap, so the
  player meets the loudest sound of the mode before training, not during it.

### 5.2 Felt loudness without level: onset, approach and spectrum

Sources
- Neuhoff 2016, "Looming sounds are perceived as faster than receding sounds", Cognitive Research: Principles and
  Implications 1:15, doi:10.1186/s41235-016-0017-4, PMC5256440 — **[methods and results]** (77 and 200 online
  adults; simulated pass-bys of a 400-Hz square wave with Doppler, distance and head responses).
- Rajasingam 2021 (§2.1) and Rogers & Bregman 1998 (secondary) for onsets.

Findings
- Approaching sounds were judged faster than receding ones at the same speed (d = 0.47 close, 0.15 distant), and the
  looming bias is larger under cognitive load (McGuire 2016, secondary report in Neuhoff) and engages threat-related
  networks (Bach 2008, secondary). An approaching siren therefore carries urgency at a moderate level.
- An abrupt rise resets streaming; a gradual rise of the same size hardly does (§2.1). So "feels big" (approach,
  urgency) and "costs listening" (abrupt onset) are separable: approach for the calm-under-pressure side (R19),
  abrupt onsets for the re-locking side.
- Spectrum: horns put their strongest energy at 1.8–3.5 kHz (§4.2), where hearing is most sensitive, so they sound
  loud at modest levels. Rendering an event's energy in the 1–4 kHz region gives felt loudness without peak level, at
  the price of more energetic masking of consonants. (Loudness summation across bandwidth: textbook knowledge, not
  re-read in this run.)

### 5.3 People who find sudden sounds aversive

Sources
- Ren, Xu, Xiang, Pu, Liu, Xiao & Lai 2021, "Prevalence of hyperacusis in the general and special populations: a
  scoping review", Frontiers in Neurology 12:706555, doi:10.3389/fneur.2021.706555, PMC8446270 — **[methods and
  results]** (first 100,000 of 148,000 characters).
- Jakubovski, Müller, Kley, de Zwaan & Müller-Vahl 2022, "Prevalence and clinical correlates of misophonia symptoms
  in the general population of Germany", Frontiers in Psychiatry 13:1012424, doi:10.3389/fpsyt.2022.1012424,
  PMC9720274 — **[methods and results]**.

Findings
- Hyperacusis (reduced tolerance to sounds of average intensity): 0.2–17.2 % of the general population across 42
  studies (definitions differ widely), higher in women, and far higher with tinnitus, hearing disorders, autism and
  Williams syndrome. Sounds patients focus on include screams, whistles, thunder and rattling dishes.
- Misophonia: 5.0–5.9 % of 2,519 German adults by two questionnaire cut-offs, 2.2 % by both; triggers are mostly
  other people's eating, breathing and tapping sounds, not alarms or sirens.
- Consequences: (1) the event layer is opt-in, off by default, introduced with a sample at the capped level; (2)
  per-kind switches (at least: impacts and breaking glass; sirens and alarms; shouts and screams; eating and cutlery
  sounds), so a player can drop the kinds that hurt and keep the rest; (3) no screams in the default set; no mouth or
  eating sounds as events; (4) players with tinnitus or hyperacusis are told plainly that Soft exists and that Off
  loses nothing else in the app; (5) R19 covers trauma-linked triggers (war or air-raid sirens): a civil-defence wail
  is a poor default event for that reason, and vehicle sirens should be rendered distinct from it.

## 6. Measuring "keeping up through interruptions"

### 6.1 What to measure

Three costs with different causes, scored on different words of the same trial:
- **During**: words the event overlaps. Mostly energetic masking (a lower local SNR) plus capture. Predictable from
  the event's level and spectrum; largely not a skill.
- **After** (the recovery cost): words that start 0.25–1.5 s after the event's onset and that the event does not
  overlap. This is capture and re-locking (§1.1, §1.4, §2), the part training can target.
- **Before**: words heard before the event but reported after it. Liang 2022 found a moderate cost here (d ≈ 0.4–0.5
  on the item before, against 0.85–1.36 on the item after; memory disruption). Worth logging; smaller than the
  "after" cost, so not a per-player measure.

A recovery score must compare "after" words with *matched* words (same position, voice, SNR and scene) in trials
without an event, never with the same trial's earlier words (position effects in memory differ).

### 6.2 Paradigms to model on (without cloning a clinical test)

- The interrupter paradigm (§1.1): two streams, a target marked by place (or by voice), a short natural sound 125 ms
  before one target item on half the trials, report all target items. Open research paradigm, no clinical norms.
  Earshot can build it from its own matrix-style vocabulary and call signs, with its own voices and synthesised
  events.
- The continuous-lecture design (§1.4): long speech, events every ~10 s, questions after each segment. Good realism,
  but comprehension did not move in 60 adults: a far probe built this way will probably read "no change" whatever
  the training does. Use it as the far check of *harm* (no loss of gist), not as the gain meter.
- The Lab's Space probe already computes a within-person difference score (14 + 14 trials, working within-person
  SD 2.5 dB, js/lab/probes-11.js); a "Through" probe can reuse that machinery.

### 6.3 How many trials (our arithmetic; binomial noise only, so these are best cases)

Fixed level, one scored "after" word per trial, baseline 75 %, cost 15 points; change between two periods:

| Scored "after" words per period (and as many matched words) | SE of the cost | Smallest change detectable (80 % power, two-sided 5 %) |
|---|---|---|
| 48 | 9.4 points | 37 points |
| 150 | 5.3 points | 21 points |
| 300 | 3.8 points | 15 points |
| 600 | 2.7 points | 11 points |
| ≈ 670 | 2.5 points | 10 points |

Adaptive difference score in dB (two interleaved tracks, event vs none, assuming the Space probe's working SD of
2.5 dB per 14 + 14 run): 4 runs per period → smallest detectable change 4.9 dB; 8 runs → 3.5 dB; 12 runs → 2.9 dB.

How big is the cost in dB? Converting a 15–20 point drop with the slopes in js/engine/dials.js (about 4 %/dB against
talkers, 8–13 %/dB in steady noise) gives roughly 4–5 dB against talkers and 1.5–2.5 dB in noise (our arithmetic;
assumes the cost acts like an SNR shift, which is untested).

Consequences
- A stand-alone Lab probe can show a player's recovery cost halving only in the talker-masker regime, and only with
  about eight short runs per period: too many for a weekly check. Per-player, the recovery meter has to be built
  from **training data pooled over weeks**: with 30–40 event trials per session and 2–3 scored "after" words each,
  about 670 words accrue in 6–10 sessions.
- Pool with a per-player logistic model (word correct ~ local SNR + window [during / after / none] + event kind,
  player effects shrunk toward the group) and report the "after" effect in dB-equivalents (its coefficient divided
  by the SNR coefficient) with an interval. Show it only when the interval is narrow enough to say something, and
  say so plainly; until then show the count of events met, not a number.
- Make the measured cost large where possible: the cost is largest with place-only or same-voice targets and five-item
  load (§1.1). The Lab probe should use that regime (where gains have room to show) and a voice-distinct regime
  (where the cost is small, as a check that the skill carries over to the easy case).

### 6.4 Near, mid and far

- **Near (in-game):** the pooled recovery meter from training trials, trained event kinds and scenes.
- **Mid (Lab probe "Through", ~4.5 min, 28 trials):** Earshot's own sentences with call signs; event on half the
  trials at a random item; **held-out event kinds** never used in training (for example a dog bark, a bicycle bell,
  a door slam, a phone-like chirp) and a held-out scene; adaptive SNR on the "after" items, interleaved with an
  event-free track; difference score in dB, like Space. Alternate forms from the seed (new sentences, talkers, event
  tokens, timings). Two baseline runs before training (practice effects in difference scores are small but not
  zero: Space assumes c0 = 0.1 dB).
- **Far:** a diary item ("Keeping up with someone when something loud happens nearby", same 1–5 scale as the other
  diary items) and an event version of the Story probe scored on gist, as the "no harm" check (§6.2).
- **Expectation check:** the probe's event rate (50 %, random timing) should differ from the training rate, and
  probe events must never be announced, so that gains from *expecting* events are not counted as recovery skill.
- **Device check:** on a phone speaker, interaural cues vanish (R3), so place-marked targets fail; the probe must mark
  the target by voice on speakers and record the output route with every run. Device loudness processing (speaker
  limiters, Bluetooth DSP) could duck the speech after a loud event and fake a "recovery cost": not researched in
  this run; the engine's own limiter must stay idle (§5.1, §8.3).

## 7. What existing apps, products and simulations do with sudden events

Sources
- HearingTracker app directory, "Hearing and auditory training apps" (nine apps) — **[full text of the listing]**;
  Lace Pro (Neurotone AI) App Store page — **[full text]**.
- Hearing-device transient noise reduction: Dyballa 2015 and Keshavarzi 2021 (§4.2) **[methods and results]**;
  Korhonen et al. 2013, J Am Acad Audiol 24(9):845–858, doi:10.3766/jaaa.24.9.8 — **not opened** (publisher bot check).
- Virtual-reality classrooms: Levy 2025 (eLife) **not opened**; Breuer 2025 (§1.4) **[methods and results]**.

Findings
- **Training apps.** None of the nine listed training apps (speech in noise, word discrimination, memory,
  comprehension, music for implant users), and not the store page of Lace Pro, mentions sudden, intermittent or
  unexpected sounds; noise is described generically ("speech-in-noise practice"; "restaurants, parties, or crowded
  rooms"). Listings can hide features, so this is "not advertised", not proof of absence. Earshot 1.1's own beds cap
  transients at 15 dB above their RMS, so it does not train with events either.
- **Hearing devices treat events as something to remove.** Transient noise reduction in hearing aids and implants
  attenuates impulsive sounds (dishes, hammering, keys, breaking glass, a door). In 12 implant users it improved the
  speech threshold in hammering by 1.7 dB and in dish clatter by 0.4 dB without hurting speech in quiet, with no
  measurable gain in comfort (Dyballa 2015); in 20 listeners a neural-network version was preferred for comfort,
  with only slight intelligibility preference (Keshavarzi 2021). The devices therefore already absorb part of the
  energetic cost of impulsive events for their users; they do nothing for capture or re-locking, which is the part a
  trainer can address. Sirens and horns are tonal and long, and are not what these features target.
- **Virtual classrooms and attention tests** use background events as distractors to *assess* attention (ADHD
  research): Breuer 2025 used intermittent calls and whispers; the Levy 2025 classroom used "auditory disturbances"
  during a lecture (details not read). None of the sources found *trains* listeners through events.
- **Stress simulations and games** (police and military VR, aviation startle training) are R19's topic; nothing found
  in this run about speech understanding in those settings.
- **Game accessibility practice** (Xbox Accessibility Guideline 105, audio, learn.microsoft.com — **[full text]**):
  separate volume or mute controls per category (music, voice, gameplay effects, ambient effects, narration, chat) so
  that players can turn effects down until speech is heard; mono output; no guidance on sudden or startling sounds.
  Earshot's event layer should follow the same pattern: an "event loudness" control of its own (§5.1).
- Consequence: a trainer in which keeping track of speech *through* sirens, horns, crashes and calls is the task, with
  a measured recovery score, appears to be new. That is an opportunity and a warning: there is no tested template.

## 8. Design consequences for Earshot 1.2

### 8.1 What an event layer can and cannot train

- It **can** target capture and re-locking: finding the target voice again after an event, by voice, place and
  context (§1.1, §1.4, §2.2), and keeping hold of items already heard (§1.1, memory load). The interrupter studies
  show a large cost (d ≈ 1–1.6 on the next item) in exactly the conditions Crowd and the memory exercises create.
- It **cannot** train hearing *through* a sound that is 30–45 dB louder than the talker: real close sirens and horns
  stop conversation (§4.1–4.3). The masking during an event is physics; in-game, it is just a lower local SNR,
  which the SNR dials already train.
- With a distinct voice and meaningful running speech, listeners already bounce back within about a second and keep
  the gist (§1.4). The event layer should therefore score items, not gist, and its tips should teach the re-locking
  cue that the evidence favours: the target's *voice*.

### 8.2 Event set (all synthesised at render time unless stated; parameters are proposals)

| Kind | Recipe | Duration | Onset | Level re speech active level |
|---|---|---|---|---|
| Siren, wail | odd-harmonic tone sweeping between 500–800 and 1,300–2,000 Hz, 2–6 s per cycle (§4.1), level swelling up to 10 dB with pitch | 3–15 s | fade-in 1–5 s (approach) or ≤ 10 ms (siren switched on nearby) | −6 to +6 dB RMS |
| Siren, yelp | same, 0.24–0.4 s per cycle | 2–8 s | as above | −6 to +6 dB |
| Siren, two-tone | two alternating tones 400–1,000 Hz, a minor third to a fourth apart, 0.4–0.8 s each (our choice; no standard read) | 3–10 s | as above | −6 to +6 dB |
| Siren pass-by | any siren with a distance ramp (1/r from about 300 m to a 10–30 m closest approach) and a Doppler drop of 0.8–2.3 semitones spread over 0.6–3.2 s around the closest approach (30–80 km/h, §4.1) | 6–15 s | gradual | peak −3 to +10 dB |
| Horn | one or two harmonic tones, strongest harmonics in 1.8–3.5 kHz (§4.2); taps of 0.15–0.6 s (1–3 taps) or a 1–2 s blast | 0.15–2 s | ≤ 10 ms | 0 to +10 dB |
| Alarm | beeps 0.5–3 kHz, on/off 0.2–1 s; alternating 800/1,000 Hz at 0.5 s (§4.2) | 1–5 s | ≤ 10 ms | −3 to +6 dB |
| Impact | 1–6 transients of 100–300 ms (dishes) or single blows with a ~50-ms decay (§4.2): noise burst plus damped inharmonic resonances below 8 kHz | 0.1–1.5 s | instant | peak +10 to +15 dB, RMS ≤ +3 dB |
| Call or shout | a cast voice at raised to loud effort (+7 to +16 dB over normal, §4.3) with the Lombard tilt (R13 §1.4), from another place | 0.5–2.5 s | speech onset | −3 to +6 dB |
| Name called | a *non-target* call sign from the cast, raised effort | 0.4–1 s | speech onset | 0 to +6 dB |
| Cheer or laugh burst | many babble voices with a 0.3–1 s rise and a 1–3 s fall (from existing babble clips) | 1.5–4 s | 0.3–1 s | 0 to +6 dB |
| Scene jump | the bed itself rises abruptly by 6–12 dB for 2–5 s (a door opens to the street, music starts) | 2–5 s | ≤ 50 ms | bed +6 to +12 dB |

- Hold out at least three kinds (proposal: a dog bark, a bicycle bell, a phone-like chirp, recorded or synthesised)
  for the Lab probe only (§6.4).
- Synthesis costs no download; impacts are the hardest to make convincing at 16 kHz and need a listening check.
  Recorded events would need licence-clean sources (R6: MS-SNSD's CC0 classes include door shutting and airport
  announcements; ESC-50 is non-commercial and out).
- The "scene jump" is cheap (it reuses beds) and has the clearest mechanism (an abrupt rise resets streaming, §2.1).
- A name the *player* chose (from a pre-rendered list) as their in-game name would add self-relevance (§3.1: own-name
  capture is real; in one study it faded over a session). Under-tested with learned names; a possible new bet, not a
  first-release item. A variant worth considering for Missions: "if your call sign is called, switch to that talker"
  (responding to one's name is also a real skill).

### 8.3 Engine rules

- Events are their own stem (role `event`). The output level (`outDb`, −20 dBFS) is computed on the other stems
  only, so an event never pushes the speech down.
- Peak cap: event peak at most +15 dB over the mix's active level (−5 dBFS), so the −1 dBFS limiter stays idle; a
  render whose report shows limiter action (`limitDb` below −0.3 dB) while an event plays should lower the event,
  not the mix. Reason: the limiter's 80-ms release would dip the speech right after the event and fake a recovery
  cost (§4.2, §6.4).
- Events are deterministic from the trial seed (kind, token, timing, azimuth), so trials can be re-rendered and
  pooled for the recovery model.
- Keep event energy below 8 kHz (16-kHz audio); place events with the existing spatial renderer when headphones are
  on; on speakers, events and targets share the same place, and the target must be marked by voice.

### 8.4 Timing and placement

- No event in the first 0.5 s of target speech: the player must have locked on before there is anything to re-lock.
- Onset 100–300 ms before a scored word (capture, as in §1.1) on about two thirds of events; overlapping a scored word
  on one third (masking plus capture; in Repair, this is a natural "lost word" to restore from context).
- At least 1.5 s of target speech after the event's onset, so recovery can be scored.
- Place: anywhere from 45° to 180° away from the target (direction made no difference in 2022, §1.1); pass-by
  sirens move. Never from the target's own place (that would mask without testing re-locking).

### 8.5 How often and how unpredictable

- Share of trials with an event: drawn per set from 25 %, 40 % and 60 % (unpredictable rate; 25 % gave large costs,
  50 % large in 2025 and small in 2022, §1.1); about one set in five without events; double events allowed only at
  the top step.
- Timing jitter over the allowed window; kind drawn from the enabled set without repeating the last two kinds.
- Never announce events visually or by a sound cue during the stimulus (rules: timed stimuli stay clean; and an
  announcement would turn recovery into expectation, §3.1).

### 8.6 The talker's reaction (realism)

- Event rise above the bed under about +6 dB: the talker continues and raises the voice by 0.35 dB per dB of rise
  (§4.3) with the Lombard tilt (R13 §1.4).
- Larger rises: the talker pauses at the next word boundary for the loud part (capped at 4 s) and resumes. After a
  silent gap the build-up of streaming decays within seconds (§2.1), so resuming is itself a re-locking test.

### 8.7 A ladder for the default mode (proposal; step costs must be calibrated in tests/sim and playtests)

| Step | Name (working) | What changes |
|---|---|---|
| 0 | none | no events |
| 1 | Distant | gradual onsets (≥ 1 s), −6 to 0 dB, never overlapping scored words, sirens and cheers only |
| 2 | Sudden | abrupt onsets, 0 to +6 dB, 100–300 ms before a scored word, not overlapping it; horns, impacts, alarms |
| 3 | Overlap | as step 2, +3 to +10 dB, one third overlap a scored word; scene jumps |
| 4 | Mixed | all kinds incl. calls and names, random rate and timing, events from behind |
| 5 | Rush | two events in some trials, pass-by sirens with Doppler, the talker pauses and resumes |

- Exercises where events bite: Crowd (call-sign tracking among voices: the largest re-locking cost), Missions and
  Conversation (memory load), Repair (overlap events are natural lost words), Far (outdoor sirens at a distance).
  Echo: allowed (the room did not enlarge the event cost, §1.1), low priority. Not in Strange or Voices (talker
  learning; events add nothing there).
- Introduce the layer only after a player's base thresholds are stable (Edge), so that a drop can be attributed.

### 8.8 Feedback and transfer bets

- After the trial (never during): a timeline showing where the event fell and which words it hit, scored apart
  ("the horn covered *seven*; you caught the two words after it"), and a re-locking tip that names the cue: the
  target's voice (pitch, timbre), then place, then what the sentence was about.
- Transfer bet tags: **attention control** (re-locking by voice, the under-tested bet), **variability** (kinds,
  timings, rates, scenes), **explicit bridging** (tips that map to real moments: when a siren passes, keep
  listening for the talker's voice and watch their face; ask for the lost bit rather than guessing).
- Game stat without streaks: "events weathered" and the recovery meter once it is reliable (§6.3).

### 8.9 Risks

1. **Small trainable part for easy targets.** With distinct voices and meaningful speech the cost is short and
   comprehension holds (§1.4). The layer must live where re-locking is hard, or it measures masking only.
2. **Expectation passes for skill.** Costs shrink with predictable timing and higher event rates (§1.1), not with
   familiarity of the sound. In-app gains can be bracing; only the Lab probe with held-out kinds and a different rate
   can show skill.
3. **Measurement is expensive per player** (§6.3): hundreds of scored words per period. Without pooling, the meter
   reads "unclear" for months.
4. **Aversion, startle and safety.** Opt-in, Soft/Full, per-kind switches, a sample before training, no screams,
   no eating sounds, no civil-defence wail (§5); startle and stress design in R19.
5. **Device processing.** Speaker limiters and Bluetooth DSP may duck speech after a loud event (not researched);
   keep events moderate on speakers and log the output route.
6. **Realism.** Synthetic sirens and impacts can sound fake, and 16-kHz audio dulls crashes; fakeness lowers
   realism but not the attention mechanism (the interrupter studies used 250-ms clips).

## Papers needed

Ranked by how much a design decision leans on each. None of them blocks a first build: the assumptions are
the ones the design in §8 already uses.

1. **Levy, Libman Hackmon, Zvilichovsky, Korisky et al. 2025, "Selective attention and sensitivity to auditory
   disturbances in a virtually real classroom", eLife, doi:10.7554/eLife.103235** (open copies:
   https://elifesciences.org/articles/103235.pdf and the preprint PMC11042341). Needed: the kinds of disturbance
   (natural vs artificial), their level relative to the lecture, durations and rate; whether orienting responses
   (skin conductance, ERPs, gaze) habituated across events; group differences (adults with and without ADHD); whether
   responses to events predicted comprehension. Used for: event rate and kinds in long-speech modes (Conversation),
   and whether orienting fades with exposure. Assumption meanwhile: as in Levy 2026 (§1.4), each event draws an
   orienting response, speech tracking dips only during it, gist comprehension holds.
2. **Liang, Brown, Noyce & Shinn-Cunningham 2025, JASA 158(5):4048–4058, doi:10.1121/10.0039946 — its supplementary
   material** (raw percent correct by syllable position and experiment). Needed: absolute accuracies with and without
   events, to turn the costs (now Cohen's d) into points and dB-equivalents for the ladder in §8.7. Assumption
   meanwhile: 15–20 points on the next item at a 75–85 % baseline.
3. **Rogers & Bregman 1998, Perception & Psychophysics** (stream segregation reset by changes of location and
   loudness; cited through Rajasingam 2021). Needed: the procedure, the size and time course of the reset for abrupt
   vs gradual rises and falls, and the smallest rise that resets. Used for: the onset-ramp lever (§2.1, §8.2 "scene
   jump"). Assumption meanwhile: an abrupt 12-dB rise removes about two thirds of the build-up, a fall removes none,
   gradual changes little.
4. **Kattner & Ellermeier 2020, "Distraction at the cocktail party: attenuation of the irrelevant speech effect after a
   training of auditory selective attention", J Exp Psychol: Human Perception and Performance** (record
   psycnet.apa.org/record/2019-49308-001). Needed: training task and dose, effect sizes, and whether the reduction
   generalised to new distractor material or to capture by unexpected sounds. Used for: whether a selective-attention
   exercise can carry over to event recovery (§3.2). Assumption meanwhile: partial reduction, generalisation untested.
5. **Röer, Bell & Buchner 2014, "Evidence for habituation of the irrelevant-sound effect on serial recall", Memory &
   Cognition** (title as cited in Bell et al. 2021). Needed: rate of habituation with repeated distractors and
   recovery after a change (sound-specific or general). Used for: §3.1 and the "no repeats of the last two kinds"
   rule. Assumption meanwhile: habituation is specific to repeated material and recovers when it changes.
6. **"Acoustic and categorical deviation effects are produced by different mechanisms: evidence from additivity and
   habituation"** (UCLan repository, https://clok.uclan.ac.uk/41612/; blocked by a bot check). Needed: which kind of
   deviation habituates (acoustic vs meaningful) and how fast. Used for: whether meaningful events (names, calls)
   keep their power longer than acoustic ones. Assumption meanwhile: meaningful events keep it longer.
7. **Liang et al. 2026, Trends in Hearing, doi:10.1177/23312165261459421** (journal version of the talker-continuity
   preprint). Needed: final numbers per position. Assumption meanwhile: as in the preprint (§1.1).
8. **Korhonen et al. 2013, J Am Acad Audiol 24(9):845–858, doi:10.3766/jaaa.24.9.8** (transient noise reduction;
   publisher bot check). Needed: levels and timing of everyday transients, speech scores with transients in
   hearing-aid users. Assumption meanwhile: impact peaks about 20 dB above their RMS (Dyballa 2015).
9. **Pearsons & Horonjeff 1982, NASA CR-3547, full report.** Needed: how fast talkers adjust to a flyover and whether
   they pause. Assumption meanwhile: +0.35 dB per dB; the pause rule in §8.6 is our choice.
10. **A primary source for European two-tone sirens** (DIN 14610 or a measurement paper). Needed: tone frequencies,
    interval and timing. Assumption meanwhile: the synthetic family in §8.2.
11. **SONYC Urban Sound Tagging class prevalence** (figure data in Cartwright et al. 2019/2020). Needed: share of
    10-s street clips with sirens, horns or alarms. Assumption meanwhile: no attempt to match real rates (§4.4).

Also not researched (gaps, not papers): loudness processing in phone speakers and Bluetooth earbuds after loud
events (§6.4); event rates in restaurants, parties and transport interiors (§4.4); a speech-in-noise training study
that used sudden events (none found).

## Search log and access notes

Run 2026-12-10 16:54–17:25 UTC. Web searches (standard mode, 18 of the ~20 planned): salient events in natural
soundscapes; habituation of auditory distraction; adaptive distractor training in ageing; reset of stream
segregation by abrupt changes; own-name capture replication; US siren standards; two-tone sirens; horn regulation;
transient noise reduction in hearing devices; speech levels by vocal effort; urban sound tagging prevalence;
intermittency ratio; safe-listening limits for devices; hyperacusis and misophonia prevalence; looming sounds;
virtual classrooms with auditory distractors; auditory training apps; game audio accessibility. Google Scholar in the
cloud browser (four queries, results pages only; nothing downloaded): the interrupter studies; the virtual
classroom; distractor-suppression training transfer; the 2022 interrupter paper.

Could not open (also listed above where a design decision leans on them): pubs.aip.org pages (security check;
author copies used instead); the UCLan repository (bot check); Rogers & Bregman 1998 at McGill (hosting notice);
Thieme (bot check); eLife 103235 (script check; its PDF needed an approval that was not answered in time; PMC
preprint copy rate-limited twice by the fetch service); CACM SONYC overview (client error); HELLA pages and the
R. STAHL tone table (no tone data in the fetched text).


## Addendum (lead, 2026-12-10 22:06 UTC): Levy et al. 2025, eLife (doi:10.7554/eLife.103235)
Read: [full text, first 100,000 of about 238,000 characters of the article page: methods and results].
- Design: 49 adults analysed (24 with an AD(H)D diagnosis, 25 controls), 30 short lessons in a virtual classroom, 22
  with sound events and 8 quiet; four comprehension questions per lesson.
- Events: 110 different 300-ms sounds of two kinds, human non-verbal (coughs, throat clearing) and artificial (phone
  tones, synthetic "boing"); five per lesson, alternating kinds, 3–7 s apart (about 10–12 a minute), from the left or
  right, at roughly half the teacher's level (the paper's level figure is internally inconsistent; treat it as about
  −3 to −6 dB re speech).
- Results: comprehension about 88 % with no group difference; skin-conductance responses peaked 2–3 s after an event
  and were back about 1 s later; artificial sounds drew larger skin-conductance responses than human sounds; events
  did not reliably pull gaze away from the teacher; habituation across events was not analysed.
- For Earshot: (1) meaning-level comprehension survives brief events, so scoring stays at word level with tags
  (§8.8); (2) arousal peaks 2–3 s after an event, so the tension tap and the "after" window should cover at least 3 s
  from the onset; (3) artificial alert sounds (tones, alarms) arouse more than human sounds, so they belong on the
  higher intensity and novelty rungs; (4) coughs and throat clearing stay out (common misophonia triggers, §5).
