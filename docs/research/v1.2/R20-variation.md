# R20 — More variation and extreme variation (research note for Earshot 1.2)

Status: complete (started 2026-12-10 16:51 UTC, finished 17:21 UTC). Gaps: "Papers needed".

Summary
1. Beyond a small floor, more talkers add little (2 vs 6 talkers equal in a 342-learner classroom study); what still
   pays is variety along the dimensions real places vary, and its payoff may be faster learning of the next new
   condition rather than better first trials (§1).
2. Uncertainty is learnable within its kind (≈ 6 dB less tonal informational masking after 4,500 randomised trials;
   strategies fitted to a scene's switching rate within ≈ 10 trials), but it is costly: with 3–4 talkers half of a
   ≈ 20-point cost comes with the first small chance of a switch, and with four talkers no adaptation appeared (§2).
3. Every change of scene resets aids that build over 1–3 s (noise schema ≈ 0.9 s, attentional buildup ≈ 2 s, room
   calibration 0.5–3 s); Earshot's trials start voices 0.35–0.9 s after the noise and nothing in the background ever
   changes inside a trial (§3, §4).
4. Ranked gaps: masker lead time, changes inside a trial, masker language and kind, settled vs first-seconds
   listening, varied trial templates, held-out measured rooms (§4.3).
5. Extreme variation as the default is not supported (random schedules' benefit not significant in applied
   settings; never-repeating "differential learning" premature; action-game variety does not reach hearing); as a
   weekly challenge, an opt-in mode and a Lab check it is well placed (§5).
6. Measure carry-over with per-player withheld instances counterbalanced across players, learning-rate slopes on
   never-heard conditions, and recovery curves after changes (§6). Plan V1–V8 with schedule and guard rails: §8.

Brief: docs/dev/briefs/v1.2/R20-variation.md; shared rules: docs/dev/briefs/v1.2/research-common.md.
Builds on R9 §2.1 and §3 (variability framework, HVPT meta-analyses, 1.1 dosing rules), R3 §1, §10, §14 and R13; it
does not repeat them and cites them as "R9 §3.5" and so on. Sudden events (sirens, crashes) belong to R18 and staying
calm to R19; this note touches them only where variation and transfer meet them (§5).
Reading-depth tag on every source: [full text], [abstract only], [secondary report: where]. Numbers come only from
what was read. All wording is our own. Paths are repository-relative.

Contents: §0 method and search log · §1 when variability helps or hurts (since R9) · §2 stimulus uncertainty and
informational masking: can listeners learn to cope? · §3 scenes that change within a trial · §4 audit of Earshot 1.1
and ranked gaps · §5 an "extreme variation" mode · §6 measuring carry-over with held-out conditions · §7 new bets
2022–2026 and recent apps · §8 design consequences for 1.2 · Papers needed · References.

## 0. Method and search log
Code read on branch `build` at 9c719f5: js/engine/dials.js, js/engine/stage.js (header and the breadth rule),
js/engine/controller.js (header, Variety mode), js/engine/planner.js (header), js/engine/items/{common,data,crowd,far,
strange,conversation,seek}.js (variety and noise code), js/audio/render.js (levels), js/lab/{probes,probes-more,
probes-11,materials}.js (held-out material), docs/dev/STIMULI.md (inventory), docs/dev/PLAN-v1.1.md §D.
Searches: listed at the end of this section as they run (budget about 20, shared with R18 and R19).

- S1 (16:58 UTC) informational masking, uncertainty, training → Jones, Moore, Shub & Amitay 2014 [full text, City
  University repository accepted manuscript]; other hits were PubMed Central pages without titles (not opened).
- S2 dynamic multitalker scenes → Brungart & Simpson 2007 (the PDF came through as binary to the page fetcher; read
  later in the Zenodo PDF viewer through the cloud browser, no download) [full text]; an RWTH Aachen PDF came
  through empty.
- S3 speech-on-speech training, untrained maskers → Smith, Holt & Dick 2024 [full text] (cross-sectional, not
  training); the JASA-EL 2022 training record already in R3 §1 [abstract only, NSF PAR]; Mepham et al. 2025 (JSLHR,
  White Rose .docx) came through as binary → Papers needed.
- S4 staged / low-vs-high variability schedules → Nagle, Bruun & Zárate-Sández 2025 [full text, Cambridge OA];
  Bradlow, Bassard & Paller 2023 [full text, NSF PAR accepted manuscript].
- S5 contextual interference meta-analyses → Scientific Reports 2024 retention meta-analysis [full text, Springer
  OA; author names not in the text seen]; Frontiers in Psychology 2024 transfer meta-analysis [abstract only,
  PubMed]; an Educational Psychology Review 2025 hit failed to load.
- S6 "learning to learn" → Kattner et al. 2017 [full text, author-hosted PDF].
- S7 buildup of intelligibility / scene continuity → Best et al. 2018 [full text, CMU lab PDF].
- S8 ecological validity → Keidser et al. 2020 [full text, PubMed Central PDF copy].
- S9 everyday SNR dynamics → Hicks & McDermott 2024 [full text, MIT lab PDF, first 57 %]; the ARTE scene-database
  paper (Zenodo) came through as binary.
- S10 moving sources → Pastore & Yost 2017 [full text, Frontiers]; Allen, Carlile & Alais 2008 and Davis, Grantham &
  Gifford 2016 [secondary report: Pastore & Yost 2017].
- S11 varied vs single masker training → Zhang, Schlaghecken, Harte & Roberts 2021 [full text, Frontiers].
- S12 audiovisual / speechreading training → Schmitt, Meyer & Giroud 2023 [full text, npj Science of Learning].
- S13 rhythm → Smith, Shen, Williams, Kidd & McAuley 2024 [full text, Springer OA]; te Rietmolen, Strijkers &
  Morillon 2025 [full text, PubMed Central].
- S14 attention training → Kim, Emory & Choi 2021 [full text, Frontiers]; an eLife reviewed preprint (112403) needed
  JavaScript and was not read.
- S15 auditory-training apps → Koh, Choi, Lee & Kim 2026 [full text, JMIR Formative Research]; Huang, Stawarz, Zhao
  et al. 2025 [full text of the first 57 %, Cardiff ORCA accepted manuscript].
- S16 context-use training → only cross-sectional work (Carter, Apoux & Healy 2022 [full text, PubMed Central]); ASHA
  pages refused (cookie wall). No context-training trial found (R3 §14 item 11 stands).
- S17 masker onset delay → Schneider, Rabaglia, Avivi-Reich, Krieger, Arnott & Alain 2022 [full text, PubMed
  Central]; Ben-David et al. 2012 and Ezzatian et al. 2012 [secondary report: Schneider et al. 2022].
- S18 extreme variation in motor learning ("differential learning") → Tassignon et al. 2021 [full text of the first
  half, PubMed Central].
- S19 action video games and hearing → Stewart, Martinez, Perdew, Green & Moore 2020 [full text, PubMed Central].
Searches used: 19 of about 20 (16:58–17:09 UTC). Kept within the budget shared with R18 and R19.

## 1. When more variability helps and when it hurts (since R9)

R9 §3 established the frame: four kinds of variability (numerosity, heterogeneity, situational, scheduling); variation
on task-irrelevant dimensions helps early, variation on the cue being learned hurts novices; the transfer it buys
runs along the varied dimension; and seven dosing rules (R9 §3.5) that 1.1 implemented as the breadth dial and the
blocked → runs → random stages (§4.1). New evidence read for this note:

### 1.1 More talkers beyond a small floor adds little
- **Nagle, Bruun & Zárate-Sández 2025**, Applied Psycholinguistics 46:e14, doi:10.1017/S0142716425000141 [full text,
  Cambridge open access]. Classroom HVPT of the Spanish /p/–/b/ contrast, sections randomised; 342 analysable learners,
  185 completed all six sessions (≈ 16 min each, 120 trials, talkers blocked). Two talkers and six talkers were equally
  effective: between-group d = 0.06 at posttest and −0.11 at delay on trained material; against controls, new-talker
  d = 0.42 (two talkers) and 0.31 (six), new-word d = 0.78 and 0.69. Not pre-registered (materials on OSF); pretest
  near ceiling (57 % above 90 %). The authors' reading: an easy boundary shift needs only some talker variety;
  larger sets may matter for harder learning. Staging (blocked then interleaved) was not tested.
- **Bradlow, Bassard & Paller 2023**, JASA 154(3):1601–1613, doi:10.1121/10.0020914 [full text, NSF PAR accepted
  manuscript] (cited in R9 §3.3 through R2; numbers now read). 195 listeners plus 27 controls; one session of 60
  sentences at 0 dB in speech-shaped noise; four second-language talkers in a round robin. Multi-talker training lifted
  new talkers by 6.8 points on average, single-talker by 4.3, but neither consistently; some single talkers
  generalised and some three-talker sets did not; transfer was asymmetric. The least intelligible talker (training
  accuracy near 50 %, against > 75 % for the others) was the least useful trainer. Global acoustic distance did not
  predict transfer; only the difference in F0 variation did (r = 0.67).
- Reading for Earshot: with 55 synthetic and 33 natural training talkers (§4.1), talker **count** is not a gap.
  What matters is which talkers (heterogeneity, natural vs synthetic) and that training stays intelligible enough to
  learn from (R9 §3.4: the adaptation floor, 1.1's p ≥ 0.65 plan floor).

### 1.2 Variety may speed the learning of the next new thing rather than lift the first trial
- **Kattner, Cochrane, Cox, Gorman & Green 2017**, Current Biology 27:840–846, doi:10.1016/j.cub.2017.01.046
  [full text, author-hosted PDF]. Visual tasks only. After 6,400 trials spread over four different perceptual tasks
  that shared a structure (timing, a boundary at the centre of a uniform distribution), a fifth task was learned
  faster than by untrained people, while its first-trial threshold was the same (rate: t(13.7) = 6.9, p < 0.001;
  first trial p = 0.32). The same number of trials on **one** task gave a smaller rate gain (multi- vs single-task
  rate t(13.7) = 5.2, p < 0.001). A final task that broke the learned structure (mask before stimulus) started
  **worse** after single-task training. Analysing the new task as one block hid the effect (first 50 trials) or made
  it look like immediate transfer (first 400 trials); a time-resolved model was needed.
- Reading for Earshot: the most plausible payoff of wide variation is "learning to learn": adapting faster to the
  next new voice, room or noise. It is not visible in a score on the first trials and needs a slope measure on a
  condition never trained (§6). The Lab's New voice check already logs an adaptation slope over 16 sentences
  (js/lab/probes-more.js). Structure that training made reliable and the world then breaks (Kattner's timing
  violation) is a risk for any fixed trial template: Earshot's trial timing (cue, short lead-in, target) is such a
  structure (§4.3, gap G6).

### 1.3 Random schedules: strong in the lab, weak in applied settings
Contextual interference (CI) is the motor-learning name for the benefit of random over blocked practice, the theory
under an "every trial different" mode.
- **"High contextual interference improves retention in motor learning: systematic review and meta-analysis"**,
  Scientific Reports 2024, doi:10.1038/s41598-024-65753-3 [full text, Springer open access; the author list was not
  in the text seen]. 54 studies, 2,068 participants; delayed retention SMD = 0.63 (0.43 without outliers);
  **laboratory 0.92 vs applied 0.23 (n.s.)**; young participants 0.02, adults 0.63, older adults 1.45 (all older-adult
  studies in labs, so age and setting are confounded); I² ≈ 90 %; 3 of 54 studies of moderate or high quality; no
  bias test; conflicts with a 2023 meta-analysis (Ammar et al.) that found no CI benefit in applied practice (not
  read).
- **Companion transfer meta-analysis**, Frontiers in Psychology 15:1377122, 2024, doi:10.3389/fpsyg.2024.1377122
  [abstract only, PubMed]. 34 studies: transfer SMD = 0.55 overall, laboratory 0.75, applied 0.34 (n.s.); adults
  0.54, older adults 1.28, young 0.12.
- Reading for Earshot: random-order benefits are largest for simple laboratory tasks and shrink for complex,
  real-world skills, where blocked early practice holds up. This argues against making "every trial different" the
  default and for 1.1's staging (blocked → runs → random). It does not argue against a random mode for players who
  already hold the skills (the CI literature's "skilled learners" question was not analysed in either review).

### 1.4 When variation helps and when it hurts: the evidence in one table (R9 rows not repeated)
| Situation | Direction | Source (read level in §1–§3) |
|---|---|---|
| More talkers beyond about two to six, easy contrast | no added benefit | Nagle 2025; Uchihara 2025 (R9 §3.2) |
| Varied talkers, sentences in noise, new talkers | +2.5 points on average, inconsistent | Bradlow 2023 |
| Training material near 50 % intelligible | little learning, little transfer | Bradlow 2023; R9 §3.4 |
| Varied tasks with a shared structure | faster learning of a new task; first trials unchanged | Kattner 2017 |
| Random vs blocked order, laboratory | retention and transfer SMD ≈ 0.75–0.92 | CI meta-analyses 2024 |
| Random vs blocked order, applied settings | SMD 0.23–0.34, not significant | CI meta-analyses 2024 |
| A randomised (uncertain) masker, trained for thousands of trials | IM falls by about 6 dB through better listening weights | Jones 2014 (§2) |
| A recurring background (new samples, same statistics) | better detection; schema kept across interruptions | Hicks & McDermott 2024 (§2) |

## 2. Stimulus uncertainty and informational masking: can listeners learn to cope?

### 2.1 What was read
- **Jones, Moore, Shub & Amitay 2014**, JASA 135(3):EL128–EL133, doi:10.1121/1.4865267 [full text, City University
  repository accepted manuscript]. Eight normal-hearing adults detected a 1-kHz tone in a 30-component multitone masker
  whose frequencies, phases and amplitudes were redrawn on **every presentation** (a notch kept energetic masking low).
  Five daily sessions, 4,500 trials, feedback. Masking fell from 44.3 to 38.0 dB (≈ 6.4 dB; six of eight listeners
  improved; no learning in quiet). The gain came from more efficient listening weights (the target band weighted
  more, distracting bands less), not lower internal noise: a simulation that changed only the weights gave −7.2 dB
  against −6.7 dB observed. Some listeners had not levelled off after 4,500 trials. No transfer or retention test.
- **Brungart & Simpson 2007**, Perception & Psychophysics 69(1):79–91, doi:10.3758/BF03194455, "Cocktail party
  listening in a dynamic multitalker environment" [full text, read in the Zenodo PDF viewer through the cloud
  browser; pp. 79–81 and 83–90]. Nine experienced listeners, 12,240 trials each over about three months; CRM phrases
  from 2, 3 or 4 male talkers over headphones (generic HRTFs), all at equal level (≈ 75 dB SPL). After each trial
  the target phrase moved to another location with probability p (0, 1/8 or 1/6, 1/4 or 1/3, 1/2 or 2/3, 1).
  - Overall: ≈ 92 / 72 / 62 % correct with 2 / 3 / 4 talkers. With 3–4 talkers, accuracy fell by ≈ 20 points from
    p = 0 to p = 1, and **half of that drop came with the first small amount of uncertainty** (p = 1/8 or 1/6).
  - After a switch: worst on the first trial, a fast recovery over 3–4 trials (+15 points with 3 talkers, +10 with
    4, +3 with 2), then a slow rise until ≈ 30 consecutive trials at the same place.
  - Negative priming: the longer the target had stayed put, the worse the first trial after a switch (with 4 talkers
    the cost stopped growing after ≈ 4 stay trials).
  - Strategy follows the statistics: in blocks with frequent switches, the trial after a switch was answered better
    (listeners spread attention); the strategy settled within ≈ 8–10 trials of a new block. With **four** talkers no
    such adaptation appeared; the authors suggest a limit for scenes with more than three talkers.
  - Talker identity: the same target voice throughout was best; shuffling which talker stood where on every trial
    beat fixed positions, which the authors explain by listeners wrongly tying the target to the talker at the
    target place when positions were fixed. The size of the jump in azimuth did not matter (2-s phrases left time
    to re-orient).
- **Best, Swaminathan, Kopčo, Roverud & Shinn-Cunningham 2018**, Trends in Hearing 22:1–11,
  doi:10.1177/2331216518807519 [full text, CMU lab PDF]. Five simultaneous digit streams from five directions (±30°,
  ±15°, 0°), the target marked visually; 8 normal-hearing and 8 hearing-impaired young adults. Accuracy rose over the
  first two to three digits (about two seconds) of a stream, through fewer masker confusions; a target that stayed
  where it was on the previous trial gave better scores and little buildup, while a switch brought the buildup back;
  the advantage survived the silent gap between trials. The authors read this as attention refining onto a stable
  target, which a change of the scene resets.
- **Hicks & McDermott 2024**, PNAS 121(47):e2408995121, doi:10.1073/pnas.2408995121 [full text, MIT lab PDF; first
  57 % read, Methods cut]. Natural sounds (no speech) in synthetic real-world noise textures: detection, recognition
  and localisation improved with the time the noise had played before the target, levelling off at about 0.9 s
  (elbows 905–962 ms). The benefit survived a 0.5–1.5-s interruption by silence or white noise (against simple
  adaptation), was larger with naturalistic, non-stationary backgrounds (stationary noise: elbow 319 ms earlier,
  benefit 0.10 d′ smaller), and a background whose statistics recurred across trials (new samples each time) was
  heard through better, even when it came back only on every other trial. The authors call the stored model of the
  background a "noise schema".
- **Smith, Holt & Dick 2024**, Cognitive Research: Principles and Implications 9:35,
  doi:10.1186/s41235-024-00562-w [full text, open access]. Not a training study. One bilingual talker produced both
  target and masker; a masker in the other language raised CRM scores by 45–54 points (one competing talker, −6 to
  +6 dB). The release works at the level of language, not voice.
- Already in R3 §1: training with feedback in English, Dutch or white-noise maskers removed English listeners'
  advantage for Dutch maskers (JASA Express Letters 2022, 2(8), "Perceptual learning alters effects of foreign
  language backgrounds in speech-in-speech recognition") [abstract only, NSF PAR record 10589344]; babble training is
  specific to the trained masker language (Van Engen 2012); informational-masking susceptibility differs by ≈ 15 dB
  among normal-hearing adults (Swaminathan 2015).

### 2.2 Answers
1. **Can listeners learn to cope with uncertainty?** Yes, within the trained kind of uncertainty: thousands of trials
   with a masker redrawn every time cut tonal informational masking by ≈ 6 dB through better listening weights
   (Jones 2014); listeners fit their strategy to how often a scene changes within ≈ 8–10 trials, though not with four
   talkers, and a stable target location keeps paying for ≈ 30 trials (Brungart & Simpson 2007); training removes the
   gap between an intelligible and a foreign masker (JASA-EL 2022). No study we found trained
   speech listening under deliberately extreme masker uncertainty and then tested untrained masker types, voices
   and layouts (the gap R3 §1 and §14 item 8 named is still open).
2. **Is extreme trial-to-trial variation the better training condition?** The evidence splits by what is varied.
   Randomising the masker's **samples** is what made Jones's listeners learn weights rather than memorise a masker,
   and Earshot already does it (fresh noise every trial, R9 §1.2). Randomising the **kind of scene** every trial
   removes two aids that real listeners get once they have been somewhere for a second or more: the noise schema
   (≈ 0.9 s; Hicks & McDermott 2024) and attentional buildup on a stable target (≈ 2 s; Best 2018). Both persist
   across short gaps, so a run of trials in one scene inherits them and a scene change resets them. So extreme
   variation trains **first-seconds listening** (walking into a new place, a talker who just turned up, a sudden
   change), and consistent runs train **settled listening** (the rest of the evening). Real loud places contain both;
   Earshot's trials today are mostly first-seconds listening with short noise lead-ins (§4.2 G1). Uncertainty about
   where the target will be is expensive: with 3–4 talkers, half of a ≈ 20-point cost arrives with the first small
   chance of a switch, and listeners respond by spreading attention (Brungart & Simpson 2007); since overall accuracy
   still fell, the spread is paid for on trials where nothing changed (our reading). Neither research line shows that extreme variation alone builds a more general skill;
   the CI evidence (§1.3) says random schedules lose much of their edge on complex, applied skills.
3. **Design consequence.** Treat "how long the scene has been running" and "whether the scene just changed" as dials
   of their own (noise lead time 0.3 → 3 s; scene held for a run vs changed between trials vs changed within the
   trial), rather than only turning variety up. Score words by their position after a change, so the app can show the
   player a recovery curve (§6).

## 3. Scenes that change within a trial

### 3.1 What was read (new here; R13 covers a target voice that changes as it speaks)
- **Moving sources.** Pastore & Yost 2017, Frontiers in Psychology 8:2238, doi:10.3389/fpsyg.2017.02238 [full text].
  15 listeners; a female target word among 2 or 4 male maskers on a loudspeaker ring (RT60 ≈ 0.1 s). Relative to all
  sources together, release from masking was 4.8 / 4.2 dB with the target ahead and maskers at ±45° (two / four
  maskers), 1.9 / 3.1 dB with the target **moving** between ±20° at 53°/s, and 1.9 / 1.7 dB with it **static** at 20°;
  moving vs static did not differ, and listeners varied. Motion was audible (84 % direction judgements) but gave no
  pop-out. Cited there [secondary report: Pastore & Yost 2017]: Allen, Carlile & Alais 2008 (JASA) found ≈ 12 dB of
  release for maskers kept at ±30°, ≈ 11 dB when they moved **away** before the keywords and 3.6 dB when they moved
  **into** the target's position, so the layout during the keywords is what counts; Davis, Grantham & Gifford 2016
  found a small advantage for moving sentences at 0 dB.
- **Scene continuity and its reset.** Best et al. 2018 (§2.1): accuracy builds over ≈ 2 s on a stable target and
  the buildup returns after a location switch. Hicks & McDermott 2024 (§2.1): a background model builds over ≈ 0.9 s,
  survives interruptions, and recurring statistics help.
- **Level swings in the background.** Marrufo-Pérez et al. 2020 (R13 §2 [abstract only]): steady noise before a word
  helps, and the help disappears when the preceding noise jumps in level every 50 ms. R3 §10: room calibration takes
  ≈ 0.5–3 s; going from a more reverberant context to a drier target hurt more than the reverse (Brandewie & Zahorik,
  as reported by Vlahou et al. 2021).
- **Talker changes between turns.** Lin & Carlile 2015 (R3 §5): a location switch between turns costs ≈ 10 points;
  Earshot 1.1's Conversation already trains this (js/engine/items/conversation.js).
- **Ecological inventory.** Keidser, Naylor, Brungart … Smeds 2020, Ear and Hearing 41(Suppl 1):5S–19S,
  doi:10.1097/AUD.0000000000000944 [full text, PubMed Central PDF copy]. A consensus paper; the dimensions it says
  laboratory tests usually lack include moving sources realistic for the scene, Lombard speech, speed variation,
  disfluencies and emotion in the talkers, familiar talkers, audiovisual cues, free head and body movement,
  conversational interaction and vocal effort, task demands (multiple tasks, predictability, distractors) and the
  listener's motivation and state. It gives no numbers and notes that realism is not good in itself: the method should
  follow the question.

### 3.2 What learning research shows for dynamic against steady scenes
No training study we found compared practice in dynamic scenes (moving sources, level swings, talkers joining) with
practice in steady scenes and tested both. The nearest facts:
1. Masker **type** training is specific and its spill-over fades: three 30-min sessions of sentences in 8-talker
   babble lifted babble by +15.3 RAU over controls, car noise by +9.8 and rain by +6.3; at 8–18 weeks the babble gain
   held while the car and rain gains were back at baseline (Zhang, Schlaghecken, Harte & Roberts 2021, Frontiers in
   Neuroscience 15:646137, doi:10.3389/fnins.2021.646137 [full text]; 12 + 12 young adults, no feedback, fixed SNRs).
   So a background type that is never trained gets only a short-lived share of the gain.
2. Dip-listening learning in fluctuating maskers is fast and does not cross masker conditions (Lie et al. 2024,
   R4 §2a); steady-noise practice gives none of it.
3. Each change in a scene costs for a moment (buildup ≈ 2 s, schema ≈ 1 s, room ≈ 0.5–3 s, talker switch ≈ 10 points)
   and the cost is recovered with continuity. Whether practice shortens recovery is untested (R3 §14 item 10; R18 owns
   sudden events).
Reading: dynamic scenes are where everyday difficulty concentrates (the first second after any change), they are
cheap to render, and their cost is measurable per word. That makes "recovery after a change" a trainable target and
a candidate measure, but every claim that practising it carries over is a bet (§7).

## 4. Audit of Earshot 1.1 (written first, from the code; the gap ranking in §4.3 uses §1–§3)

### 4.1 Every dimension that varies today, its range and its schedule
Two schedulers act on top of the dials. (a) **Difficulty**: each exercise's dials adapt every trial (Edge mode: one
focus dial at p ≈ 0.72, the others at a comfort margin; js/engine/controller.js). (b) **Variety** ("breadth", 0–1
per exercise; js/engine/stage.js): starts at 0.2, rises 0.1 at the first set of a training day when the exercise's
level is flat or improving, at least two training days have passed and the measured switch cost is ≤ 0.05; falls 0.1
when accuracy over the last 20 edge trials is < 0.55 or the switch cost is > 0.10. Confusable conditions go blocked →
runs (5–8 trials, labelled) → random, each stage after ≥ 2 training days; a set raises difficulty or variety, never
both. **Variety mode** (controller.js) plays breadth 1 with uniform focus and every condition in the random stage. The
session planner (js/engine/planner.js) interleaves exercises **by set** (about 3-minute sets, 5 per 15-minute
session), so scene types switch between sets, not between trials.

| Exercise | Dimension | Range in 1.1 | How it is scheduled |
|---|---|---|---|
| all rendered trials | overall output level | fixed: every mix is normalised to −20 dBFS active level (js/audio/render.js) | never varies; only relative levels vary |
| all rendered trials | lead-in before the first voice | +0 to 0.3 s | drawn per trial (items/common.js leadIn) |
| all rendered trials | the voice's own movement (floor) | ≈ 1.5 dB level drift, pace m = 0.1 | always on in training, off in probes (dials.js live.FLOOR) |
| Crowd | level difference / target-to-masker ratio | one other voice: 12 → 0 dB, which voice is louder drawn 50/50; 2–3 others: down to 0 dB, each ±4 dB around it | adaptive dial (cont.) + per-trial roving of the level rank |
| Crowd | other talkers | 1, 2, 3 | ordinal dial, "distinct" (mix freely) |
| Crowd | voice similarity | other sex → same sex 2–6 st apart → similar pitch → near-twin (±1 st resample) | ordinal dial, "confusable" (blocked → runs → random) |
| Crowd | spatial separation (headphones) | 90° → 0° in 8 steps; scene rotated ±30° at breadth ≥ 0.5 | ordinal dial, confusable |
| Crowd | cue | call sign; voice preview (20 % at breadth ≥ 0.5); location (15 % with headphones, ≥ 15°, breadth ≥ 0.4) | per trial by breadth |
| Crowd | timing | other talkers' onsets ±0.25·breadth s; call sign 0.5–1.0 s late on 10 % of random-stage trials | per trial |
| Crowd | background bed | 10 dB under the other voices; kinds: babble (breadth < 0.3) → + café, hum (< 0.6) → + party, street; bed babble 6 talkers, 4/6/8 at breadth ≥ 0.6 | per trial; level static within the trial |
| Crowd | room | dry; a small room (RT60 0.3–0.5 s, 1.5 m) on 30 % of trials at breadth ≥ 0.6 | per trial |
| Crowd, Far, Echo, Conversation | live voices (D9) | swell 0–15 dB peak-to-trough (shapes drift, trail, dip, lean); pace m 0–0.75 (Echo, Conversation ≤ 0.35); every voice of a mix alike | ordinal dials entering after week 1 (stage.js); m ≥ 0.5 a "stress test" |
| Far | distance | 1–30 m, 11 steps (direct-to-reverberant ratio) | adaptive ladder |
| Far | reverberation | RT60 0.3–3.0 s, 9 steps; 4 size words | ordinal dial, "distinct" |
| Far | room identity | synthetic rooms (seeds 1–9999) and 20 measured responses of 7 rooms (booth, office, meeting room, stairwell, lecture room, church hall; one database); room kept unless a switch, p(switch) = 0.8·breadth; measured on 0.2 + 0.2·breadth of new rooms | per trial by breadth |
| Far | room noise | −6 to +30 dB speech-to-noise; a fresh mix per trial (below) | adaptive dial |
| Far | direction (headphones) | ±30° at breadth ≥ 0.4 | per trial |
| Far | room cue | ≥ 1 s of the same talker in the same room before the target | every trial |
| Crowd, Far, Echo, Conversation | noise mix (items/data.js noiseMix) | live babble from training voices (6 talkers; 4–8 at breadth ≥ 0.6) + one synthetic noise (speech-shaped, speech-modulated, or reversed-speech babble) + a recorded bed at a 10–30 % share on ≈ 45 % of trials, from the least-heard offset; one spectral tilt within ±3 dB/octave; babble/synthetic split 35–65 % | per trial |
| recorded beds | kinds and count | 36 training beds of 60 s: station 8, hum 9 (kitchens, living rooms, offices, a hallway), street 6, babble 5, café 4, hall (cafeteria) 3, party 1 (synthetic); 14 recorded scene types; no music, no labelled foreign-language babble | least-heard stretch first (items/beds.js) |
| Strange | degradation family | 7 families: accent (3 tiers, + babble, + room), fast (1.3–3.0×, + phone line), whisper (+ noise, + room), phone line (band 300–3400 → 700–2200 Hz, + noise, + rate), muffled (low-pass 3 kHz → 550 Hz, + babble), vocoded (16 → 4 bands, + babble), uneven pace (m 0.2–0.75, + babble) | one family per trial; new families blocked first; ladders adaptive |
| Strange | natural voices | LibriVox readers on 20 % of non-accent trials at breadth ≥ 0.4 | per trial by breadth |
| Repair | lost word, context, interruption, gap fill | gap 30–100 %; context high/mid/low; gating 4 Hz/75 % → 1.5 Hz/50 %; fill: noise +6/0/−6 dB, silence, fade, two words lost, babble +6 dB | ordinal dials |
| Echo | message | speech-to-noise −8 to +20 dB; 2–5 details; rate 1.0–1.6×; wait 1–20 s; café noise (+ party at breadth ≥ 0.4) | adaptive dials |
| Seek | live scene | voice-to-bed −12 to +15 dB up close; 0–4 decoys; target size; 1–4 s between calls; the listener moves (head-turn view with headphones) | adaptive dials; played live, not rendered |
| Voices | recognising a voice | 2–6 voices; similarity mixed → similar pitch; −6 to +30 dB; sentence → phrase → word | adaptive dials |
| Conversation | following turns | party noise −10 to +25 dB; 2 or 3 talkers; turn gaps 0.5–0.9 s → overlaps up to 0.5 s; similarity; talkers 25–45° apart with headphones; a room (RT60 0.4–0.7 s) on 25 % of trials at breadth ≥ 0.6 | adaptive dials; per trial by breadth |
| talkers (inventory) | voices | training: 35 Kokoro and 20 Piper (LibriTTS) synthetic voices, 33 LibriVox readers (51 clips); 38-voice cast; probe set held apart (8 AudioMNIST, 8 CREMA-D, 8 LibriVox, 8 Piper, 2 Kokoro) | breadth truncates a per-player voice order |

What changes **inside** a trial today: the live-voice swell and pace (all voices alike), Conversation's turn changes
and overlaps, Repair's gating and lost words, Crowd's late call sign, the natural fluctuation of babble and modulated
noise, and the listener's own movement in Seek. What never changes inside a trial: the background level, the number
of talkers, where any source is, the room, the overall level, and the talker's vocal effort.

### 4.2 What real loud places vary that Earshot 1.1 does not
Sources: §2–§3, Keidser et al. 2020 (§3.1), R3 §1–§10, R13 §3 (real-world ranges), and the inventory in §4.1.

| # | Dimension in real places | Earshot 1.1 | Evidence that it matters |
|---|---|---|---|
| G1 | Competing talkers and noise were already going before your talker starts (masker lead time of seconds) | competing voices start with the target (Crowd: ± 0.25·breadth s jitter); the first voice starts 0.35–0.6 s after the noise plus a 0–0.3 s lead-in (items/common.js leadIn; Far plays its ≥ 1 s room cue first) | segregation from speech takes longer than from noise (Ezzatian 2012); thresholds fell roughly exponentially as the masker led by 0.1 → 1.1 s (Ben-David 2012 via Schneider 2022); the SNRs Schneider et al. took from those functions to equate 0.1-s and 0.6-s leads differ by 1.0 dB (young, babble), 2.0 dB (young, noise), 2.0 dB (older, babble) and 2.4 dB (older, noise); a noise model builds over ≈ 0.9 s (Hicks & McDermott 2024) |
| G2 | The scene changes while someone talks: a talker joins or leaves, people walk past, the room gets louder for a moment (laughter, cheers, music up), a door opens | nothing in the background changes inside a trial (§4.1) | each change resets buildup (≈ 2 s; Best 2018), the noise schema (≈ 1 s) and room calibration (≈ 0.5–3 s; R3 §10); the layout **during the keywords** sets the masking (Allen 2008 via Pastore & Yost 2017); level swings remove the adaptation aid (Marrufo-Pérez 2020, R13 §2); sudden events: R18 |
| G3 | You stay in one place for an hour (settled listening) and also walk into new places (first-seconds listening) | every trial redraws bed offset, mix, voices; room kept with p = 1 − 0.8·breadth in Far only; scene kind changes every trial | recurring background statistics are heard through better (Hicks & McDermott 2024); continuity carries buildup across gaps (Best 2018); listeners fit their strategy to a scene's switching statistics within ≈ 8–10 trials and keep improving at a stable location for ≈ 30 trials (Brungart & Simpson 2007) |
| G4 | Masker language and kind: other languages, music (with and without singing), clatter, crowds of 10–100 people | babble only from English training voices, reversed speech, speech-shaped and modulated noise; 36 beds in 7 kinds (party: 1 synthetic bed; no music) | a masker in another language released 45–54 points (Smith, Holt & Dick 2024); masker training is language-specific (Van Engen 2012, R3 §1) and type-specific, and gains on untrained noise types faded within weeks (Zhang 2021) |
| G5 | Where the talker is and how that changes: talkers to the side or behind, a talker who moves, maskers near and far, maskers in the room's reverberation | headphones only: separation 0–90°, scene rotation ±30°, Far ±30°; Crowd's maskers dry unless a small room on 30 % of trials; nothing moves | spatial release 7–9 dB for two maskers at ±90° (R3 §3); motion itself adds little, the momentary layout matters (Pastore & Yost 2017) |
| G6 | No fixed trial template: nobody announces the call sign, the important word comes anywhere, the question comes after | a fixed structure per exercise (cue, short lead-in, target; question known in advance in Crowd) | a learned temporal structure that the world then breaks costs performance (Kattner 2017, visual); uncertainty about who and where costs 10–40 points (Kidd 2005, R3 §1) |
| G7 | Overall level and vocal effort: quiet cafés to loud bars (noise 40 → 74 dB(A), speech 60 → 74 dB(A)); talkers raise level ≈ 0.44 dB per dB of noise and F0 by 0.8–2.1 st (Lombard) | every mix normalised to −20 dBFS; no Lombard speech (the D9 swell moves level, not effort) | R13 §3 (Wu 2018 [abstract], Graetzer 2017); level roving of words over 30 dB costs nothing in itself (Sommers 1994, R13 §3), so the value is mainly in effort-related changes of the voice |
| G8 | Talkers: natural, conversational, casual and emotional speech, disfluencies; children and older talkers | target speech mostly synthetic (55 synthetic training voices; 33 LibriVox readers with 51 clips); read style; no age labels (R0 D2) | synthetic-speech learning is its own skill (R9 §2.4); Keidser 2020 lists disfluencies, emotion and speed variation |
| G9 | Seeing the talker | audio only | speechreading training improved audiovisual, not audio-only, comprehension in noise (Schmitt 2023, non-randomised) |
| G10 | Rooms of the loud places themselves (restaurants, bars, canteens, stations) | 20 measured responses from one database (booth, office, meeting room, stairwell, lecture room, church hall) plus synthetic rooms | multi-room training transfers to new rooms (Vlahou 2019, R3 §10); no measured room is held out for the Lab (§6) |
| G11 | Turning the head toward the talker | Seek's head-turn view only (headphones) | 1–3 dB from a ≈ 30° turn (R3 §3, Grange & Culling); head-tracked audio-motor practice: feasibility only (Koh 2026, single-arm, n = 11) |

### 4.3 Gaps ranked
Scored on three goals (loud places; far away or echoey; unfamiliar talkers), the strength of the evidence that the
dimension changes real understanding, and the build cost in Earshot's engine. Ranks are our judgement.

| Rank | Gap | Loud places | Far / echo | Unfamiliar talkers | Evidence | Build cost |
|---|---|---|---|---|---|---|
| 1 | G1 masker lead time and competing talkers already talking | high | medium | low | medium (masker-lead studies; noise schemas) | very low (timing in generators) |
| 2 | G2 changes inside a trial (talker joins, walk-past, level swell of the crowd) | high | medium | low | medium for the cost of a change; none yet for training it | medium (renderer: gain and position envelopes per part and bed) |
| 3 | G4 masker language and kind (other-language babble, music, more party and bar beds) | high | low | low | medium-high (specificity of masker learning; LRM size) | medium (licences, ≈ 0.1 MB per minute of bed at the beds pack's ≈ 1.46 kB/s) |
| 4 | G3 settled vs first-seconds listening (scene runs, then switches) | high | high (room runs) | medium | medium | low (planner and generator memory) |
| 5 | G6 trial templates that vary (no announced cue, retro-cue, key word anywhere) | high | medium | medium | medium | low |
| 6 | G10 more measured rooms, one set held out | low | high | low | medium (Vlahou 2019) | low-medium (≈ 16 kB per second of response, R9 V5) |
| 7 | G8 natural and conversational talkers | medium | medium | high | medium (R9 §2.4) | medium-high (corpus and licence work) |
| 8 | G5 moving sources and maskers in the room (headphones) | medium | medium | low | low-medium | medium-high (time-varying HRTF) |
| 9 | G7 Lombard effort and overall level | medium | low | medium | low-medium | medium (effort is a property of the recording; the level part is limited by device volume and safety, R18) |
| 10 | G11 turning the phone or head toward the talker | medium | medium | low | low (feasibility only) | high |
| 11 | G9 seeing the talker | high | low | medium | medium (but no audio-only transfer seen) | very high (video, licences, bytes) |

## 5. An "extreme variation" mode

### 5.1 What it could contain
Ingredients, each with what it would train (the event sounds themselves are R18's; calm and consent are R19's):
- **Between trials ("venue hopping")**: a different scene kind every trial (bed kind, room, masker language, talker
  count), a different talker, a different level rank, a different exercise template. Trains first-seconds listening
  and fast re-orientation.
- **Within a trial ("the scene moves")**: the crowd swells for a moment, a talker joins or leaves, a masker walks past,
  the target turns away (D9 swell already does this in Far), the room changes between cue and target, a sudden event
  (R18). Trains holding on to a voice through a change and recovering after it.
- **Structure**: no announced call sign, the question revealed only after the audio (retro-cue), the key word
  anywhere. Trains monitoring several voices (divided attention) instead of a fixed template.

### 5.2 What research says about its value against the default (training at the edge)
For it:
- Variety across tasks that share a structure sped up the learning of a new task (Kattner 2017); if that holds for
  listening, the payoff of wide variation is faster adaptation to the next new voice, room or noise.
- Uncertainty is learnable within its kind: listeners re-weight towards the target (Jones 2014) and fit their strategy
  to how often a scene changes within ≈ 10 trials (Brungart & Simpson 2007).
- Roving what does not matter prevents false associations: shuffling which talker stood where on every trial gave
  better switching than fixed positions (Brungart & Simpson 2007).
- Random practice schedules help retention and transfer in laboratory motor learning (SMD 0.75–0.92; §1.3), and
  never-repeating "differential learning" reported acquisition SMD 0.26 and retention 0.61 against other methods
  (Tassignon et al. 2021, Frontiers in Psychology 12:533033, doi:10.3389/fpsyg.2021.533033 [full text of the first
  half, PubMed Central]: 27 studies, 897 participants, I² ≈ 77–79 %, high risk of bias, many studies from the method's
  originator; the authors call conclusions premature).
Against it as the default:
- In applied settings, random-schedule benefits were small and not significant (SMD 0.23–0.34; §1.3).
- Extreme uncertainty is expensive: ≈ 20 points with 3–4 talkers, half of it from the first small chance of a change;
  with four talkers listeners did not adapt at all (Brungart & Simpson 2007). Each change also discards the noise
  schema (≈ 0.9 s) and attentional buildup (≈ 2 s) (§2). Material near 50 % intelligible teaches little (Bradlow 2023),
  and variability costs novices most (R9 §3.4).
- Variety and excitement without task-relevant listening do not carry over to hearing: action-game players were no
  better at sentences in noise or spatial speech tests (Stewart, Martinez, Perdew, Green & Moore 2020, Scientific
  Reports, doi:10.1038/s41598-020-71235-z [full text, PubMed Central]: 80 young adults, BKB-SiN p = 0.80,
  BF10 = 0.10; LiSN-S all n.s.; cross-sectional). The authors suggest a game would need rich, task-relevant auditory
  demands to transfer, which supports keeping every change in an extreme mode a listening problem, never decoration.
- No study trained listening with extreme variation and tested untrained conditions; every transfer claim is a bet.
Net: the default should stay at the edge of ability with staged variety (1.1), and extreme variation should be an
addition with its own purpose, not a replacement.

### 5.3 Where it fits best
| Place | Role | Why | Settings |
|---|---|---|---|
| Weekly challenge ("a wild night out", seeded, the same for everyone) | fun, surprise, community comparison | short exposure suits a challenge; everyone plays the identical sequence, so results compare; a natural moment to share a result card | 3–5 min; only change kinds the player has met; switch probability ≈ 1/2; difficulty eased so that predicted p ≈ 0.8; scored against the player's own edge; never moves training thresholds (own context key) |
| Opt-in mode for players whose levels have held | training first-seconds listening and recovery | the CI and variability evidence favours wide variation for learners who already hold the skills; Brungart & Simpson show that strategy adaptation needs ≈ 10 trials per regime | unlock after each exercise has passed its blocked stage; keep one switch probability for a whole set (≥ 20 trials) and vary it between sets; at most three competing talkers when changes are on; floor p ≥ 0.65 as now |
| Lab check ("a place you have never been") | measuring generalisation and learning rate | held-out scenes give the cleanest test of the "learning to learn" bet (Kattner 2017) | fixed forms, held-out content only, no feedback; first-trial accuracy and adaptation slope over 16 trials (§6) |
All three can share one generator; the difference is the content pool, the seed and whether the result moves the
learner record.

### 5.4 Guard rails
1. Each change kind is first met alone, in blocked runs, then mixed (R9 §3.5 rule 2; stage.js).
2. Changes never coincide with the first trials of a new difficulty step (1.1: variety or difficulty rises, never both).
3. The words scored on a trial are logged with their time since the last change; the learner either excludes words
   within ≈ 1 s after a change from threshold updates or models them with a change offset (as levelRank is modelled).
4. No more than three competing talkers while changes are on (no adaptation with four: Brungart & Simpson 2007).
5. Run lengths drawn at random (geometric, from the switch probability), so that long stable runs do not build the
   expectation that makes the next switch costlier (negative priming, Brungart & Simpson 2007).
6. Nothing decorative moves while a stimulus plays (standing rule); event loudness, warnings and opt-outs per R18/R19.
7. Progress shown with its variety level (R9 §3.5 rule 7), so a lower score under change never reads as decline.

## 6. Measuring carry-over with held-out conditions

### 6.1 What the Lab holds out today (js/lab/*.js, docs/dev/STIMULI.md)
Held-out **instances**: probe voices (8 AudioMNIST, 8 CREMA-D, 8 LibriVox, 8 Piper, 2 Kokoro), probe sentences, a
synthetic hall (seeds ≥ 10000), one separate café recording, held-out readers and actors for the open-set check.
Held-out **kinds**: only one, the tone vocoder of New voice. Not held out: any masker kind or language (the probe
café and babble are kinds that training uses), any measured room (all 20 responses train Far), any dynamic scene (none
exists), any change kind.

### 6.2 Proposals
1. **Per-player hold-out, counterbalanced across players.** From each varied dimension, the player's seed withholds a
   share from training for good: for example 2 of 14 recorded scene types, 1 of the measured rooms (after a second
   room set arrives), 1 masker language, 1 change kind. The Lab tests trained and withheld instances in matched forms.
   Each player gets a trained-minus-withheld comparison of their own; because different players withhold different
   instances, pooled exports separate "this instance is hard" from "this instance was not trained". The generators
   already take avoid lists for voices (items/data.js voicePool); the same mechanism extends to beds and rooms.
2. **Learning-rate measures, not only first-trial scores.** On a never-heard condition, log accuracy over its first
   16 trials and fit a time-resolved model (a logistic in trial index), as Kattner et al. 2017 showed a single block
   can hide or mislabel the effect. The New voice check already logs a slope over 16 sentences (probes-more.js);
   add a "new place" form with a withheld scene type and room.
3. **Recovery after a change.** Score words in bins of time since the last change (0–0.5, 0.5–1, 1–2, > 2 s) against
   matched words without a change; report a per-player recovery curve and its change over weeks. The buildup (≈ 2 s;
   Best 2018) and schema (≈ 0.9 s; Hicks & McDermott 2024) set the bins.
4. **Keep probes fixed** (not roved; R9 §3.5 rule 6), practice runs first (R4, 1.1 E5), alternate forms.
5. **How much a player needs** (our arithmetic on R4's figures): an adaptive threshold run has a within-person SD
   σ_w ≈ 0.4–0.7 dB in steady noise (R4); assume ≈ 1 dB in babble and changing scenes. A gain is post minus pre; the
   difference between the gain on withheld and on trained material, each averaged over k runs per time point, has a
   standard error of 2σ_w/√k: ≈ 1.4 dB with k = 2, 1.0 dB with k = 4, 0.7 dB with k = 8 (σ_w = 1 dB). A 2-dB
   transfer gap is therefore visible for one player only with about four runs per condition per check-in; below that,
   show the player a trend across six or more check-ins and leave the transfer verdict to pooled data.

## 7. New bets 2022–2026 and what recent apps do

### 7.1 Candidates (evidence read for this note; earlier notes cited)
| Bet | Evidence | In Earshot 1.1 | Verdict |
|---|---|---|---|
| **Change and recovery**: train holding on through scene changes, with the switch probability as a dial and recovery scored per word | costs and recovery times of changes are well measured (Brungart & Simpson 2007; Best 2018; Hicks & McDermott 2024; Ben-David 2012 via Schneider 2022); listeners adapt their strategy to change statistics; no study trained it | Conversation's talker switches; D9 voice movement; nothing in the background changes | **pick** (new, cheap, measurable) |
| **Learning to learn**: structured novelty (a steady stream of never-heard voices, rooms and scenes) with adaptation rate as the outcome | visual tasks: variety sped learning of a new task without changing its first trials (Kattner 2017); R3 §14 item 4 ("learning to familiarise fast") is the listening version, untested | breadth widens pools; New voice logs a slope | **pick** (new; mostly a measurement and scheduling change) |
| **Masker coverage**: other-language babble, music, more party and bar scenes | masker learning is type- and language-specific and spill-over fades (Van Engen 2012; Zhang 2021); a foreign-language masker releases 45–54 points (Smith 2024); training removed that release (JASA-EL 2022) | English babble, reversed speech, synthetic noises, 7 bed kinds | **pick** (content; R9 §3.6 V2/V3 extended) |
| **Turn toward the talker** with phone orientation (DeviceOrientation) steering a headphone scene | AR audio-motor game with head tracking: d = 0.58–1.20 on matrix sentences, held at 8 weeks, single arm, n = 11 (Koh 2026); placebo-controlled audiomotor gain (Whitton 2017, R3 §9); reaching training improved localisation (Valzolgher 2023, R3 §9) | Seek's head-turn view | **later** (plausible, costly, permissions on phones) |
| **Seeing the talker** | speechreading training improved audiovisual but not audio-only comprehension in noise (Schmitt, Meyer & Giroud 2023, npj Science of Learning 8:32, doi:10.1038/s41539-023-00179-6 [full text]; 32 + 30 adults 47–83, not randomised, ≈ 5 h) | none | **bridge only** (a real-life mission "watch the face"; video is out of scope) |
| Rhythmic tapping before listening | tapping at ≈ 1.5–2 Hz for 5 s before a sentence made comprehension in noise slightly more efficient; single sessions, small effects (te Rietmolen, Strijkers & Morillon 2025, Proc R Soc B, doi:10.1098/rspb.2025.0354 [full text, PubMed Central]); disrupted target rhythm costs (Smith, Shen, Williams, Kidd & McAuley 2024, APP 86:627–642, doi:10.3758/s13414-023-02815-0 [full text]) | the D9 pace dial disrupts rhythm | skip as training; the pace dial already uses the finding |
| Attention neurofeedback | EEG-decoded attention feedback, 4 × 1 h: within-group gain in words in babble, 10 + 10 adults, no effect sizes (Kim, Emory & Choi 2021, Frontiers in Human Neuroscience 15:676992, doi:10.3389/fnhum.2021.676992 [full text]); its behavioural-feedback control did not improve | Crowd and Conversation train attention behaviourally | skip (needs EEG) |
| Context-use training | still no trial found (R3 §14 item 11; cross-sectional only, e.g. Carter, Apoux & Healy 2022 [full text]) | Repair's context dial | keep as is |
| Action-game style variety | no auditory or speech-in-noise advantage in players (Stewart 2020) | — | evidence against generic variety |

### 7.2 Recent apps and games
- **ARIA** (Koh, Choi, Lee & Kim 2026, JMIR Formative Research 10:e91260, doi:10.2196/91260 [full text]): an iPhone
  augmented-reality game with head-tracked earbuds; two target noise bursts in babble, locate and classify them while
  moving; six levels raise difficulty from 0 to −6 dB and from **static to moving sources**; mood, fatigue and sleep
  check before each session; weekly no-feedback check-ins; 11 adults aged 50–65, 20 sessions of 20–25 min; matrix
  sentence gains d = 0.58–1.20, kept at 8 weeks; no control group; usability 70/100; 81 % described it as homework.
- **A music-discrimination training prototype** (Huang, Stawarz, Zhao, Yang, Xie, Song & Liu 2025, International
  Journal of Human-Computer Studies 203:103570, doi:10.1016/j.ijhcs.2025.103570 [first 57 % of the accepted
  manuscript, Cardiff ORCA]): story, map, badges, duels; the survey's main complaint about existing training apps was
  **monotony** (half of 12 app users); no outcome data.
- LACE and Amptify are named as at-home platforms in Koh 2026 [secondary report; not examined here]; R5 and R8 hold
  the earlier app survey.
- None of the apps read varies the scene inside a trial, schedules scene changes as a dial, or holds conditions out
  for measurement. Earshot 1.1 already varies more dimensions than any of them; 1.2 can go further on dynamics and on
  measuring transfer.

### 7.3 The most promising (ranked)
1. Change and recovery (scene changes inside and between trials, the switch-probability dial, recovery scoring).
2. Masker lead time ("they were already talking") as a roved and logged dimension; the cheapest realism gain.
3. Learning to learn: structured novelty plus held-out adaptation-rate measures in the Lab.
4. Masker coverage: other languages, music, more party and bar scenes, with per-player held-out kinds.
5. Later: phone-orientation steering in headphone scenes (an opt-in experiment, after a feasibility check).

## 8. Design consequences: a variation plan for 1.2

### 8.1 Dimensions to add
| ID | What | Parameters (first values; ours unless cited) | Exercises | Cost |
|---|---|---|---|---|
| V1 | **Masker lead**: competing voices and the bed were already going | lead L ∈ {0.3, 0.6, 1, 2, 3} s before the first target word, drawn per trial (mean ≈ 1 s to limit trial time); logged as a trial feature; the model learns its offset (prior ≈ 1–2 dB easier from 0.1 to 0.6 s; Ben-David 2012 via Schneider 2022) | Crowd, Conversation, Echo, Far, Strange, Repair | 0 bytes; Crowd needs masker material long enough to start earlier (chain phrases or babble clips) |
| V2 | **The crowd swells**: the bed and maskers rise for a moment | +4 to +10 dB for 0.5–2 s, onset 0.3–1.5 s before a scored word; ramps 50–300 ms; at most one per trial | Crowd, Far, Echo, Conversation | renderer gain envelope on beds (parts already have one for D9 swell) |
| V3 | **A talker joins** | a new competing voice starts 0.5–1.5 s into the target sentence, at the level of the others | Crowd, Conversation | low (an extra part with a late onset) |
| V4 | **Someone walks past** (headphones) | a masker's azimuth sweeps ≤ 30°/s across or toward the target direction; logged layout at each scored word (Allen 2008 via Pastore & Yost 2017: the layout during keywords sets the release) | Crowd, Conversation | medium-high (time-varying HRIR, crossfaded blocks) |
| V5 | **Scene runs and switches**: the switch-probability dial | per trial, the scene (bed kind, room, masker set) changes with probability p ∈ {0, 1/8, 1/4, 1/2, 1} (Brungart & Simpson's ladder); p constant within a set; run lengths therefore random; "trials since change" logged | all rendered exercises; Variety mode and the weekly | low (generator memory, as Far's lastRoom) |
| V6 | **Masker kind and language** | other-language babble (multilingual synthetic voices reading public-domain text in their own languages, licence check per R6), instrumental and vocal music beds (CC0 / CC BY), ≥ 6 party and bar scenes | Crowd, Far, Echo, Conversation | ≈ 0.09 MB per minute of bed at the beds pack's rate (2.89 MB for 1,982 s; STIMULI.md) |
| V7 | **Templates that vary** | Crowd retro-cue (who to report revealed after the audio) on a share of trials; no-call-sign trials (preview voice only); key word at any position | Crowd, Conversation | low |
| V8 | **More measured rooms**, a second database, with a per-player held-out room | ≈ 20 responses (≈ 16 kB per second of response, R9 V5) | Far, Lab | low-medium |

### 8.2 Schedule
- **First week**: V1 only, as a roved irrelevant dimension (R9 §3.5 rule 1), so lead time is never a cue to learn.
- **Change kinds (V2–V4) and V7 enter like D9's live kinds** (stage.js): after an exercise's level has held for ≥ 2
  training days, one new kind per training day, blocked → runs (5–8 trials, named on screen) → random, each stage
  after ≥ 2 training days; variety or difficulty rises in a set, never both; the primary dial eases by the predicted
  cost of the change.
- **V5 switch probability** starts at 1/8 once the scene kinds involved are known, rises one step at the first set of a
  training day while the measured switch cost is ≤ 0.05 and falls when it exceeds 0.10 (1.1's thresholds); held
  constant within a set (strategy adaptation takes ≈ 10 trials).
- **V6 content** joins through the breadth dial, new kinds blocked first; each player's withheld kinds never train.
- **Weekly "wild night"** and the opt-in mode use every kind the player has met, p ≈ 1/2, eased to p ≈ 0.8 predicted.

### 8.3 Guard rails
The seven in §5.4, plus: the adaptation floor (p ≥ 0.65 planned) applies with the change cost included; the plateau
detector reads the variety-adjusted edge; per-kind opt-outs for players who find swells or walk-pasts unpleasant
(R19); the Lab never contains a change kind the player is training on, except in the recovery check, which uses
withheld instances.

### 8.4 Risks
- **Specificity**: practice with our synthetic swells and joins may teach those patterns, not real ones; only the
  held-out checks (§6) can say. Claims stay at "studies found" (standing wording rule).
- **Lower in-app accuracy** while changes enter, which players may read as decline (R9 §3.4); show the variety level.
- **Longer trials**: with a mean lead of ≈ 1 s against today's ≈ 0.35–0.9 s, V1 adds about 0.4–0.6 s to an average
  trial with maskers (≈ 6–9 % of a Crowd trial at 7 s, dials.js secPerTrial); this trades against dose.
- **Negative priming and strategy fit**: long stable runs make switches costlier; random run lengths and fixed p per
  set address this, but the right p ladder for a game is unknown.
- **Four-talker limit**: no strategy adaptation with four talkers (Brungart & Simpson 2007); keep changes to ≤ 3.
- **Renderer cost** for V4 on mid-range phones (time-varying convolution); profile before committing.
- **Extreme mode as default** would fight the evidence (§5.2); keep it opt-in, weekly and in the Lab.

## Papers needed
Ranked by how much a 1.2 design decision leans on each. All parameters that depend on them sit in §8.1 (V1–V4) as
first values, so they can be corrected in one place.

1. **Ben-David, Tse & Schneider 2012**, "Does it take older adults longer than younger adults to perceptually
   segregate a speech target from a background masker?", Hearing Research 290:55–63, doi:10.1016/j.heares.2012.04.022
   [secondary report only: Schneider et al. 2022]. Needed: thresholds at each masker lead (0.1, 0.225, 0.35, 0.6,
   1.1 s) for babble and speech-spectrum noise, young and older listeners; the fitted time course; word material and
   levels. Used for: V1's lead values and the model's prior for the lead effect. Assumption meanwhile: 1.0–2.4 dB
   easier from 0.1 to 0.6 s, little change beyond ≈ 1.1 s.
2. **Ezzatian, Li, Pichora-Fuller & Schneider 2012**, "The effect of energetic and informational masking on the
   time-course of stream segregation: Evidence that streaming depends on vocal fine structure cues", Language and
   Cognitive Processes 27:1056–1088, doi:10.1080/01690965.2011.591934 [secondary report only]. Needed: how long
   segregation from a two-talker speech masker takes compared with noise, by word position, and the conditions.
   Used for: whether V1 matters more for speech maskers (Crowd, Conversation) than for noise. Assumption: yes, in
   direction only.
3. **Rajasingam, Summers & Roberts 2021**, "The dynamics of auditory stream segregation: Effects of sudden changes in
   frequency, level, or modulation", JASA 149:3769–3784, doi:10.1121/10.0005049 [not read; reference seen in
   Schneider et al. 2022]. Needed: the size of a sudden level or modulation change that resets segregation and how
   fast segregation rebuilds. Used for: V2's step sizes and ramps. Assumption: V2's +4 to +10 dB and 50–300 ms ramps
   are placeholders to be tuned on the switch cost the app measures.
4. **Allen, Carlile & Alais 2008** (JASA; moving maskers around a static CRM target) [secondary report: Pastore & Yost
   2017; exact citation not seen]. Needed: trajectories, speeds, timing relative to keywords, release per condition.
   Used for: V4. Assumption: release follows the layout at keyword time (≈ 12 dB kept apart, ≈ 11 dB moved away before
   the keywords, 3.6 dB moved into the target's place).
5. **Mepham et al. 2025**, JSLHR, "Adaptation to linguistic interference" (White Rose eprint 222454; the .docx came
   through as binary). Needed: how fast listeners adapt to an intelligible masker within a session, and whether the
   adaptation carries to a new masker language or talker. Used for: V6 dosing (blocked runs per new masker language).
   Assumption: adaptation is masker-specific (Van Engen 2012, R3 §1).
6. **The ARTE database paper** ("Ambisonic Recordings of Typical Environments", with technical details; Zenodo record
   3386569; the PDF came through as binary, so authors, year and journal were not seen). Needed: levels and reverberation of its real scenes (café, dinner party, food
   court and others). Used for: V6 bed levels and V8 room choice. Assumption: R13 §3's everyday SNRs (Wu 2018; Smeds
   2015).
7. **Ammar et al. 2023** meta-analysis of contextual interference in applied sport practice (named as conflicting in
   the Scientific Reports 2024 meta-analysis; full reference not seen). Needed: pooled applied-setting effects. Used for:
   §5.2's case against a random-only default. Assumption: no reliable benefit in applied settings (consistent with
   the two 2024 meta-analyses).
8. **Marrufo-Pérez, Sturla-Carreto, Eustaquio-Martín & Lopez-Poveda 2020**, J Neurosci 40(34):6613–6623,
   doi:10.1523/JNEUROSCI.0469-20.2020 (R13 [abstract only]). Needed: the fluctuation rates and depths that removed the
   adaptation benefit. Used for: V2 ramps. Assumption: fast level jumps (every 50 ms) remove it; slow swells may not.

## References (read level for each; earlier notes cited by section in the text)
- Ben-David, Tse & Schneider 2012 — [secondary report: Schneider et al. 2022]; see Papers needed.
- Best, Swaminathan, Kopčo, Roverud & Shinn-Cunningham 2018, Trends in Hearing 22:1–11,
  doi:10.1177/2331216518807519 — [full text, CMU lab PDF].
- Bradlow, Bassard & Paller 2023, JASA 154(3):1601–1613, doi:10.1121/10.0020914 — [full text, NSF PAR manuscript].
- Brungart & Simpson 2007, Perception & Psychophysics 69(1):79–91, doi:10.3758/BF03194455 — [full text, Zenodo PDF
  viewer via the cloud browser; pp. 79–81, 83–90].
- Carter, Apoux & Healy 2022, JSLHR 65(9):3548–3565, doi:10.1044/2022_JSLHR-22-00075 — [full text, PubMed Central;
  checked for design only].
- Ezzatian, Li, Pichora-Fuller & Schneider 2012 — [secondary report: Schneider et al. 2022]; see Papers needed.
- Hicks & McDermott 2024, PNAS 121(47):e2408995121, doi:10.1073/pnas.2408995121 — [full text, MIT lab PDF; first
  57 %].
- Huang, Stawarz, Zhao, Yang, Xie, Song & Liu 2025, International Journal of Human-Computer Studies 203:103570,
  doi:10.1016/j.ijhcs.2025.103570 — [full text of the first 57 %, Cardiff ORCA].
- Jones, Moore, Shub & Amitay 2014, JASA 135(3):EL128–EL133, doi:10.1121/1.4865267 — [full text, City University
  repository accepted manuscript].
- Kattner, Cochrane, Cox, Gorman & Green 2017, Current Biology 27:840–846, doi:10.1016/j.cub.2017.01.046 — [full
  text, author-hosted PDF].
- Keidser, Naylor, Brungart, Caduff, Campos, Carlile, Carpenter, Grimm, Hohmann, Holube, Launer, Lunner, Mehra,
  Rapport, Slaney & Smeds 2020, Ear and Hearing 41(Suppl 1):5S–19S, doi:10.1097/AUD.0000000000000944 — [full text,
  PubMed Central PDF copy; DOI checked on PubMed].
- Kim, Emory & Choi 2021, Frontiers in Human Neuroscience 15:676992, doi:10.3389/fnhum.2021.676992 — [full text].
- Koh, Choi, Lee & Kim 2026, JMIR Formative Research 10:e91260, doi:10.2196/91260 — [full text].
- Nagle, Bruun & Zárate-Sández 2025, Applied Psycholinguistics 46:e14, doi:10.1017/S0142716425000141 — [full text,
  Cambridge open access].
- Pastore & Yost 2017, Frontiers in Psychology 8:2238, doi:10.3389/fpsyg.2017.02238 — [full text]; Allen, Carlile &
  Alais 2008 and Davis, Grantham & Gifford 2016 — [secondary report: Pastore & Yost 2017].
- "Perceptual learning alters effects of foreign language backgrounds in speech-in-speech recognition", JASA Express
  Letters 2(8), 2022 — [abstract only, NSF PAR record 10589344] (also R3 §1).
- Schmitt, Meyer & Giroud 2023, npj Science of Learning 8:32, doi:10.1038/s41539-023-00179-6 — [full text].
- Schneider, Rabaglia, Avivi-Reich, Krieger, Arnott & Alain 2022, Frontiers in Psychology, article 935475,
  doi:10.3389/fpsyg.2022.935475 — [full text, PubMed Central].
- Scientific Reports 2024, "High contextual interference improves retention in motor learning: systematic review and
  meta-analysis", doi:10.1038/s41598-024-65753-3 — [full text, Springer open access; authors not in the text seen].
- Frontiers in Psychology 2024, 15:1377122, "The effect of contextual interference on transfer in motor learning — a
  systematic review and meta-analysis", doi:10.3389/fpsyg.2024.1377122 — [abstract only, PubMed 39205981].
- Smith, Holt & Dick 2024, Cognitive Research: Principles and Implications 9:35, doi:10.1186/s41235-024-00562-w —
  [full text].
- Smith, Shen, Williams, Kidd & McAuley 2024, Attention, Perception & Psychophysics 86:627–642,
  doi:10.3758/s13414-023-02815-0 — [full text, Springer open access].
- Stewart, Martinez, Perdew, Green & Moore 2020, Scientific Reports, doi:10.1038/s41598-020-71235-z — [full text,
  PubMed Central].
- Tassignon, Verschueren, Baeyens, Benjaminse, Gokeler, Serrien & Clijsen 2021, Frontiers in Psychology 12:533033,
  doi:10.3389/fpsyg.2021.533033 — [full text of the first half, PubMed Central].
- te Rietmolen, Strijkers & Morillon 2025, Proceedings of the Royal Society B, doi:10.1098/rspb.2025.0354 — [full
  text, PubMed Central].
- Zhang, Schlaghecken, Harte & Roberts 2021, Frontiers in Neuroscience 15:646137, doi:10.3389/fnins.2021.646137 —
  [full text].

Finished: see the status line.
