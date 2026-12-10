# R19 — Staying calm and listening under acoustic stress (Earshot 1.2)

Status: complete (2026-12-10 17:22 UTC). §1–§8, Papers needed, References.

## Summary
1. Acute anxiety costs speech perception moderately (phoneme recognition dz ≈ 0.57; spoken-word matching hits
   ηp² = .35 and about 70 ms slower; prosody .59 vs .65) and pushes listeners toward lexical guessing; mild social
   pressure moved only rated effort. Anxiety sharpens detection of sudden sounds, so a tense listener is more
   capturable. A demanding verbal task can damp anxiety: refocusing on the voice is both task and regulation. (§1)
2. Lab startle needs 100 dB-class abrupt bursts; Earshot can and should evoke only surprise and orienting.
   Habituation is stimulus specific, faster for weaker stimuli, partly undone by breaks: vary events, grade
   intensity, log the first event per session apart. (§2)
3. Not knowing when is the main source of sustained anxiety, and heightened anxiety under unpredictable threat is
   the marker of PTSD and panic (Grillon 2009 used loud sounds). Dose predictability last; keep safe periods absolute. (§2.3)
4. Stress inoculation: performance anxiety r = .51, state anxiety .37, performance under stress .30; behavioural
   practice beats imagery for performance. Pressure training: g = 0.67, one session already helps, and it works by
   acclimatising people to anxiety rather than removing it. Transfer to new stressors rests on one study; durable
   effects are unshown. (§3)
5. Brief regulation: reappraisal d = 0.23 (0.14 after bias correction) on performance, no physiological effect;
   slow breathing raises HRV only while it is done; affect labelling during exposure sped physiological recovery at
   follow-up without changing felt fear. Cues go before or after sets, never inside a stimulus. (§4)
6. Measurement: single-item ratings track state tension (r ≈ .6–.7; smallest change about 12/100); phone-camera
   pulse is accurate at rest but incompatible with play; a per-player event cost is a noisy difference score: a 10-point
   gain needs about 120 event sentences per period, a 20–25-point gain about 20–30. Use shrinkage and pooled data. (§5)
7. Safety: warnings alone raise dread and protect no one; real choice, specific description, control and a skill do.
   Exclude war-siren, explosion and gunfire sounds; opt-in only; never in the default trainer. (§6)
8. Fun: an inverted U between fear and enjoyment; choice, learnable rules with uncertain timing, control over the
   stressor, approach rather than escape, recovery windows, personal-gain composure marks. (§7)
9. Design: a graded, opt-in surprise layer with a briefing, refocus skill, a coping action that gives control (new
   bet), notice-then-return events, a forfeit-free pressure run, and held-out checks; framed as "keep hearing through
   surprises", not "stay calm". (§8)

Scope (brief docs/dev/briefs/v1.2/R19-calm-under-stress.md): acute stress and arousal and listening; the acoustic
startle reflex and its habituation; stress inoculation and pressure training and what makes it carry over; brief
in-the-moment regulation; measuring "staying calm" on a phone without sensors; safety, ethics and wording of a startle
or extreme-variation mode; how games make surprises fun; design consequences for a "calm under chaos" layer.
Not in scope (R18): masking and recovery of target speech around sudden events, real-scene event levels, siren
acoustics, peak-level hearing safety. Not in scope (R20): variability schedules and the variation audit.

Builds on: R5 (progression and game design), R8 (game features, §8 ranked mechanics, §9 anti-patterns). Cited as
"R5 §x", "R8 §x"; not repeated here.

Reading depth on every source: [full text], [abstract only], [secondary report: where], or
[general knowledge, not verified this session] (used only for framing, never for a number).

## 0. Search plan (shared budget; about 20 searches, each query used once)
1. Acute anxiety or stress and speech perception in noise (Mattys et al. 2013 and later).
2. Stress, arousal, listening effort; trait anxiety and noise sensitivity and speech in noise.
3. Startle habituation, generalisation and dishabituation; warning and prepulse effects.
4. Unpredictable versus predictable threat (sustained anxiety); startle in post-traumatic stress.
5. Stress inoculation and stress exposure training meta-analyses; generalisation to new stressors and tasks.
6. Pressure training in sport and police (meta-analysis); virtual-reality stress training (recent).
7. Arousal reappraisal (meta-analysis); slow breathing, cyclic sighing, breathwork meta-analyses; affect labelling.
8. Single-item arousal and tension measures; phone-camera heart rate; reliability of difference scores.
9. Content and trigger warnings (meta-analysis); sirens and trauma; hyperacusis, misophonia, tinnitus prevalence.
10. Recreational fear and enjoyment; biofeedback and emotion-regulation games; controllability of stressors.

## 1. Acute stress, arousal and listening (Q1)

### 1.1 Direct evidence on speech perception
- **Mattys, Seymour, Attwood & Munafò 2013**, Psychological Science 24(8):1606–1608, doi:10.1177/0956797612474323
  [secondary report: APS Observer summary; Easey et al. 2018; Chandrasekaran et al.]. Anxiety induced by breathing
  CO2-enriched air. The Observer describes phoneme judgements on a "gift"–"kift" continuum, with the anxious group
  discriminating the sounds less well; Chandrasekaran et al. describe a word-segmentation task in which anxious
  listeners relied more on lexical than on acoustic cues, read as weaker inhibition of lexical candidates and weaker
  attentional control. The title frames anxious listeners as distracted listeners. Easey et al. took dz = 0.57 for the
  CO2 vs air difference in phoneme recognition from it. Sample size and exact task not seen.
- **Easey, Catling, Kent et al. 2018**, Psychonomic Bulletin & Review 25:732–738, doi:10.3758/s13423-017-1413-6
  [full text]. 36 adults, within-subject, 20 min of 7.5 % CO2 vs air (anxiety confirmed by STAI, PANAS, blood
  pressure, heart rate). Task: does a spoken descriptor match a picture; speech clear or low-pass filtered at 1 kHz;
  50 trials per cell. Under CO2: fewer hits (ηp² = .35), more false alarms (2.2 vs 1.1, ηp² = .24), slower correct
  responses (908 vs 840 ms, ηp² = .15). Degradation had its own large effect; the anxiety × degradation interaction
  was not supported. Reading: state anxiety costs accuracy and about 70 ms of speed on simple spoken-word matching,
  added to (not multiplied by) the cost of a degraded signal.
- **Paulmann, Furnes, Bøkenes & Cozzolino 2016**, PLoS ONE 11(11):e0165022 [full text, university repository copy].
  Study 2: listeners stressed by evaluated mental arithmetic (stress 2.05 → 9.5 on a 15-point scale) recognised
  emotional prosody less well than unstressed listeners (.59 vs .65 correct, η² = .095; n = 20 vs 21; chance .14).
  Study 1: speakers under the same stress produced narrower pitch and intensity ranges, and their emotions were
  recognised less well (.57 vs .65). Side note for Earshot's talkers: stressed voices are flatter.
- **Carolan, Heinrich, Munro & Millman 2024**, Frontiers in Psychology 15:1171873 [full text]. Mild evaluative
  threat ("your data are unusable below a set score") with vocoded sentences, lab n = 37 and online n = 37: no effect on
  accuracy or response time in either setting; online, threat raised self-rated work (72.3 vs 69.6 RAU). Cites Picou &
  Ricketts 2014: threat raised rated effort in hard but not easy listening [secondary report: Carolan 2024].
- **Chandrasekaran, Van Engen, Xie, Beevers & Maddox**, Cognition & Emotion 29(5):900–909 (online 2014), PMC4317380
  [full text]. Listeners with raised depressive symptoms (22 vs 22 matched) did worse only with one competing talker at
  −5 dB SNR (β = 1.12, p < .05), not with 2- or 8-talker babble or speech-shaped noise; within the high group, symptom
  score correlated −.44 with one-talker accuracy. Reading: an affective state touched informational masking (ignoring
  an intelligible competitor), not energetic masking. Depression, not anxiety: an analogy only.
- **Francis, MacPherson, Chandrasekaran & Alvar 2016**, Frontiers in Psychology, PMC4772584 [full text]. 14 adults; at
  matched accuracy (about 90 %), two-talker babble at −8 dB gave larger skin-conductance responses than speech-shaped
  noise (0.246 vs 0.137 µS); pulse amplitude fell in both masked conditions; rated effort did not separate the maskers.
  Authors: autonomic responses may index selective-attention demand or a stress-like coping response, a different
  construct from rated effort.
- **Study at doi:10.3758/s13414-020-02195-9** (Attention, Perception & Psychophysics, 2021; title page not in the
  excerpt read) [full text, excerpt]. 35 adults, story comprehension in individually set speech-shaped noise vs
  accented speech. Noise sensitivity (NoiSeQ) predicted neither comprehension, rated effort nor physiology; a
  neuroticism-related personality component predicted larger heart-period decreases (F(1,22) = 7.01); rated effort
  did not correlate with comprehension.

### 1.2 What induced anxiety does to perception and attention more widely
- **Robinson, Vytal, Cornwell & Grillon 2013**, Frontiers in Human Neuroscience 7:203, doi:10.3389/fnhum.2013.00203
  [full text, review of threat-of-shock studies]. Induced anxiety enhances early sensory processing in every modality,
  hearing included: larger cortical mismatch responses to deviant sounds (Cornwell 2007) and a larger brainstem wave V
  (Baas 2006). Prepulse inhibition (sensory gating) is enhanced under acute threat but reduced in clinical anxiety.
  There is no convergent evidence that acute anxiety impairs attention control; some tasks improve. Working memory is
  disrupted, spatial more than verbal; verbal tasks are impaired at low but not high load, and a demanding verbal
  3-back reduced the physiological signs of anxiety (Vytal 2012, as reported). Model: acute anxiety is an adaptive
  harm-avoidance mode that privileges threat-relevant input at the cost of some functions such as short-term memory.
  It separates fear (phasic, to predictable threat) from anxiety (sustained, to unpredictable threat).

### 1.3 Reading for Earshot (Q1)
1. Direction and size: acute anxiety costs speech perception moderately (dz ≈ 0.57 for phoneme recognition; a drop
   in hits with ηp² = .35; about 70 ms slower; prosody .59 vs .65). Mild social pressure (a score threshold) did not
   move accuracy at all, only rated effort. A game layer will not create CO2-level anxiety; expect small costs from
   the stress itself and larger ones from the event's masking and capture (R18).
2. Stressed listeners lean on top-down guessing (lexical bias). In Earshot's terms: more confident wrong words that
   fit the context. Earshot's typed answers can score this on event trials and show it to the player (how 1.1's
   anti-guessing rules in R9 treat it was not checked in the code for this note).
3. Anxiety sharpens the detection of sudden or deviant sounds. A tense player is more capturable by a siren, not less,
   so the event costs more when the player is wound up. This is the cost the mode trains against.
4. A demanding verbal task can damp anxiety (Vytal 2012). Turning attention back to the voice is therefore both the
   task and a regulation strategy (attentional deployment). This supports a "back to the voice" cue (§4).
5. Individual differences found so far are weak and small-sample: neuroticism with larger cardiac responses; noise
   sensitivity with nothing measurable in one study; depressive symptoms with one-competitor masking. No direct study
   of trait anxiety and speech-in-noise thresholds was found in this pass.

## 2. Startle, orienting and habituation (Q2)

### 2.1 What the lab reflex is, and why Earshot will mostly evoke something else
- Startle probes in the studies read here are 102–108 dB white-noise bursts of 40–50 ms with an instantaneous rise
  (LaRowe 2006: 105 dB, 50 ms; Schmitz & Grillon 2012: 103 dB, 40 ms; Norrholm 2014: 108 dB; Bennett 2018: 102 dB).
  Threat studies use loud sounds as the aversive event itself (Grillon 2009: 3 s at 95 dB).
- Reading: Earshot must stay far below that class of stimulus (R18 sets the peak and loudness rules). What its events
  will evoke is orienting, surprise and some arousal, not the reflex as labs measure it. The mode should be framed
  and measured as "keeping on listening through surprises", not as startle training. [inference]

### 2.2 Habituation: the rules that matter for design
**Rankin et al. 2009**, Neurobiology of Learning and Memory 92(2):135–138, doi:10.1016/j.nlm.2008.09.012
[full text]. The revised list of habituation characteristics, with the consequence for Earshot:
- Stimulus specificity: habituation is largely specific to the repeated stimulus; a new stimulus tests generalisation.
  → Repeating one siren trains familiarity with that siren. To train a response that carries over, events must vary
  in type, onset, position and level, so that what is learned is the refocusing, not the sound (R20 for schedules).
- Intensity: weaker stimuli habituate faster; very intense stimuli may show no decrement. → Grade intensity upward
  (mild first), the same rule as stress inoculation (§3).
- Spontaneous recovery after a pause, and potentiation of habituation over repeated series (faster each time);
  long-term habituation can last days or weeks; frequent stimulation habituates faster but also recovers faster.
  → Spaced sessions build durable habituation; expect the first event of each session to cost most and log it
  apart ("first-event cost").
- Dishabituation by a different stimulus, and habituation of dishabituation (novelty loses power with repetition).
  → A large, refreshed pool of event types; novelty itself wears off, so add new events over seasons (R8 §8).

**LaRowe, Patrick, Curtin & Kline 2006**, Biological Psychology 72:257–264 [full text, lab copy]. Two samples of 48.
Startle habituation is a moderately stable trait: test-retest ICC .41 for the habituation slope and .68 for overall
magnitude. Faster habituation went with extraversion (r ≈ .26–.37, replicated) and lower constraint; negative
emotionality and neuroticism were unrelated. → Players will differ in how fast surprises stop costing them; per-player
baselines are needed, and a slow habituator is not a "worse" player.

**Norrholm et al. 2014**, Frontiers in Behavioral Neuroscience 8:361 [full text]. 77 adults, fear conditioning to a
tone: potentiated startle generalised to tones one octave from the conditioned tone, not to tones two or more octaves
away. → Learned reactions to a sound can be narrow; generalisation has to be built by variety, not assumed.

### 2.3 Predictability: the main source of sustained anxiety
- **Schmitz & Grillon 2012**, Nature Protocols 7(3):527–532 [full text]. The NPU test separates fear (phasic, to a
  cued, predictable threat) from anxiety (sustained, under threat that can come at any time). Anxiolytics reduce the
  second at doses that leave the first largely untouched. Panic disorder and PTSD show selectively greater
  anxiety-potentiated startle (unpredictable threat), not greater cued fear.
- **Grillon, Pine, Lissek, Rabin & Vythilingam 2009**, Biological Psychiatry 66(1):47–53 [full text]. 16 PTSD, 18 GAD,
  34 controls; aversive events were 3-s, 95 dB sounds. Startle between cues: PTSD 26.4 → 30.3 → 38.7 µV across
  neutral, predictable and unpredictable conditions (linear trend; U > N, p < .01); controls 16.8 → 20.9 → 17.6; GAD
  17.5 → 23.1 → 18.7. Cued fear did not differ between groups. Subjective ratings did not track startle.
- **Bennett, Dickmann & Larson 2018**, Psychophysiology 55(7):e13066 [full text]. 42 students. Not knowing when a
  certain shock would come (any time 2–10 s) gave the largest anticipatory startle (condition ηp² = .285), above a 50 %
  chance at a known time, above a certain shock at a known time (which did not differ from safe). Rated anxiety:
  both uncertain conditions equal and above certain, certain above safe (ηp² = .63). Little anxiety carried into the
  safe intervals. Trait anxiety and intolerance of uncertainty did not correlate with startle.

### 2.4 Reading for Earshot (Q2)
1. Sustained tension comes mostly from not knowing when. That gives a clean dose ladder for a "chaos" mode:
   (a) announced and placed ("an ambulance passes during sentence 3"); (b) announced, with timing unknown inside a
   marked window; (c) may or may not come in this set. Timing uncertainty is the strongest lever and goes last.
2. Unpredictable loud sounds are exactly the condition that separates people with PTSD or panic disorder from
   controls (Grillon 2009 used loud sounds). Keep safe periods explicit and absolute: no surprise event outside a mode
   the player chose, never in menus, tutorials, the default trainer, the Lab's untrained checks or the daily set
   unless the player opted in, and a visible "events on" marker while the mode runs.
3. Expect habituation to the trained sounds within and across sessions, a partial return after breaks, and narrow
   generalisation. Measure on held-out event sounds (R18 §6) before claiming anything general.
4. No human study was found in this pass that tests whether habituation to repeated loud events in a listening task
   carries over to new event sounds; R18 covers attentional-capture habituation.

## 3. Training under stress, and what makes it carry over (Q3)

### 3.1 Meta-analyses
- **Saunders, Driskell, Hall & Salas 1996**, The effect of stress inoculation training on anxiety and performance,
  US Army Research Institute Research Note 96-27 (DTIC ADA309082; a journal version appeared in J Occup Health Psychol
  1996 [general knowledge, not verified this session]) [full text, report version]. 37 studies, 70 tests, 1,837 people. Stress inoculation reduced performance anxiety
  (r = .509, k = 19) and state anxiety (r = .373, k = 40) and improved performance under stress (r = .296, k = 11).
  - Dose: more sessions, larger anxiety effects (r = .36 and .25), no relation with performance; the mean effects
    were reached at about 4–7 sessions; one session gave a small-to-moderate benefit.
  - Practice type: imagery gave larger anxiety effects (r = .613 vs .270), behavioural practice larger performance
    effects (r = .476 vs .157).
  - Field and lab did not differ. Attention-matched controls shrank the effects (r = .380 vs .588 for performance
    anxiety), so part of the benefit is getting any structured help.
  - Graduated practice could not be analysed: too few studies used it.
- **Low, Sandercock, Freeman, Winter, Butt & Maynard**, Pressure training for performance domains: a meta-analysis
  (Sport, Exercise, and Performance Psychology, 2021 [general knowledge; journal and year not in the copy read])
  [full text, repository copy]. 14 studies (10 sport, 4 police), 394 people. Practising the real skill under simulated
  pressure improved performance under pressure: g = 0.67 [0.41, 0.94] after removing one outlier (0.85 with it).
  No moderator was significant: one session g = 0.73, 2–5 sessions 0.72, more than 5 sessions 0.42 (k = 3, wide
  interval); novices 0.77, experienced 0.61. Pressure came from judgement (k = 8), rewards (6) and forfeits (4). In
  Oudejans & Pijpers 2009 the trained players were still anxious at post-test: the authors read the effect as getting
  used to performing while anxious, not as less anxiety. Recommendations: supportive pressure, regular and cheap,
  tied to the task itself; retention and transfer tests are missing in the field.
- Johnston & Cannon-Bowers 1996: of 37 stress-training studies, 67 % showed significant performance gains
  [secondary report: McClernon 2009].

### 3.2 Stress exposure training: the model and its one transfer test
- **Driskell & Johnston**, Stress exposure training, book chapter pp. 191–217 (Making Decisions Under Stress, 1998
  [general knowledge; the copy read does not name the volume]) [full text, chapter copy]. Three phases:
  (1) information about the stressors and how stress will feel and act; (2) skills (attention focus, overlearning,
  decision skills); (3) practice under conditions that come gradually closer to the real environment. Preparatory
  information lowered anxiety and errors (Inzana 1996; no numbers given); an overtrained group made 65 % fewer errors
  at an 8-week retest (Schendel & Hagman 1982); attention-focus training improved performance under noise stress
  (Singer 1991). Rules: add stress only after basic skill exists; grade from moderate to high; full fidelity is neither
  possible nor desirable, because excessive stress produces failure and a negative training experience.
- **Driskell, Johnston & Salas 2001**, Does stress training generalize to novel settings? Human Factors 43(1):99–110,
  doi:10.1518/001872001775992471 [abstract only; plus the secondary report in the chapter above]. Performance and
  rated stress were measured before training, after training for one stressor and task, and under a new stressor
  (noise versus time pressure) or a new task: the benefits held. No numbers seen. It is the only direct test found of
  stress training carried to a new stressor.
- **McClernon 2009**, Stress training efficacy in an aviation context, Int. Symposium on Aviation Psychology,
  521–526 [full text]. 20 novices, simulated flight under a cold-pressor stressor: the stress-trained group flew
  better (total performance F(1,18) = 4.87, p = .040) with lower skin conductance and rated stress. Cites Friedland &
  Keinan 1992: task first, then stress exposure, then practice under stress gave the best result [secondary report];
  warns that graded intensity can leave trainees expecting less than the real stressor.
- **Vianez et al. 2025**, Computers in Human Behavior Reports 19:100734, doi:10.1016/j.chbr.2025.100734 [full text].
  13 military VR stress-management studies: short-term drops in state anxiety, heart rate and cortisol (for example
  cortisol d = 0.99 and state anxiety d = 0.89, Winslow 2015; state anxiety 42.3 → 38.5, Maciolek 2014). Only one study
  followed up beyond the training, and it found no group differences after deployment. Controlled breathing inside VR
  lowered breathing rate from 16.3 to 8.5 per minute (Kluge 2023). A Delphi panel of 30 agreed on unpredictable
  elements, varied environments, repeated scenarios, a safe place to learn from mistakes and immediate detailed
  feedback.
- **Brunyé & Giles 2023**, Frontiers in Virtual Reality 4:951435 [full text, partial]. 18 soldiers, mild threat of
  shock in VR: heart rate 90.9 vs 86.7 bpm; recognition memory fell (.58 vs .68) while shoot/don't-shoot accuracy rose
  (.71 vs .61). Stress helps some functions and harms others; memory was the one harmed (compare §1.2).

### 3.3 What carries over: a graded synthesis
| Condition | Evidence | Strength |
|---|---|---|
| Practise the real skill under pressure, not only imagine it | r = .476 vs .157 for performance (Saunders); g = 0.67 (Low) | strong |
| Performance under pressure improves while felt anxiety stays | Oudejans & Pijpers via Low; SIT performance effect smaller than anxiety effect | moderate |
| A single session already helps; anxiety effects grow to about 4–7 sessions | Saunders; Low | moderate |
| Skill first, then stress, then graded from moderate to high | Driskell & Johnston; Friedland & Keinan; Delphi consensus; untested in meta-analyses | moderate (consensus, sparse data) |
| Coping skills practised during exposure (attention focus, breathing) | SET model; Singer 1991; Kluge 2023; only one pressure study combined them | moderate |
| Preparatory information on what will happen and how it feels | Inzana 1996 via the chapter | moderate |
| Variety of stressors and scenarios | Driskell 2001 (one study, numbers unseen); Delphi | weak to moderate |
| Durable effects beyond weeks | one follow-up, no lasting group difference | weak |
| Real-world transfer | essentially untested | none |

### 3.4 Reading for Earshot (Q3)
1. Train the listening skill inside the pressure, not a separate calm skill beside it: the event arrives while the
   player is following the target voice, and the score is what they heard through it.
2. Success is "kept hearing", not "felt calm". Pressure training works by acclimatising people to performing while
   aroused; promising calm would mislead. The main measure is performance recovery (§5), with felt tension secondary.
3. Dose ladder: open the mode only after the player has a stable level in the default trainer; start mild and
   announced (§2.4); raise intensity and unpredictability by rungs, keeping each rung winnable (§7 on failure).
4. Pressure without forfeits. Pressure studies used judgement, rewards and forfeits; Earshot's anti-patterns (R8 §9)
   rule out lives and points lost on errors. Options that stay inside R8: a single counted attempt at a pressure set
   (a "one-shot" like a free throw at the end of practice, retry tomorrow, nothing lost), a ghost run one step ahead
   (R8 §8.5), a set target the player chooses before starting. Tag the one-shot idea as a new bet.
5. Variety across event types, scenes and timings is the condition most likely to carry over, and the weakest-tested.
   Hold some event types out for the check (R18 §6, R20 §6).

## 4. Brief in-the-moment regulation (Q4)

### 4.1 Sources
- **Bosshard & Gomez 2024**, Scientific Reports 14:7923, doi:10.1038/s41598-024-58408-w [full text]. 35 randomised
  studies (44 effects, N = 5,638, no clinical samples). Arousal reappraisal and stress-is-enhancing mindset improved
  task performance: d = 0.23 [0.14, 0.33]; after trim-and-fill for publication bias d = 0.14 [0.04, 0.24]; prediction
  interval −0.18 to 0.65. Reappraisal alone d = 0.22 (k = 33); cognitive written tasks 0.20, public performance 0.34;
  mixed packages 0.45 (k = 5). A typical instruction is a short written text: the bodily signs of stress are a
  resource that can help you do well. The authors warn against calling it a silver bullet.
- **Liu, Ein, Gervasio & Vickers 2019**, PLoS ONE 14(2):e0212854 [full text]. Single-session reappraisal: subjective
  responsivity SMD 0.43 (0.20 after trim-and-fill), driven by anxiety (0.77, k = 4); no physiological effect (−0.08);
  benefit only with active stressors such as speeches (0.56), none with passive ones (−0.23). Earshot's events hit a
  player who is acting (listening and answering): the active category.
- **Balban et al. 2023**, Cell Reports Medicine, PMC9873947 [full text]. Remote randomised trial, 108 enrolled, 5 min a
  day for 28 days. All breathing groups gained positive affect within sessions; only cyclic sighing (two inhales,
  then a long exhale) beat mindfulness on positive affect; state anxiety fell by about 2–4 points in every group with
  no group differences; resting breathing rate fell more with breathwork; heart rate and HRV did not change. No
  inactive control; one author advised the wearable maker that supplied the sensors.
- **Magnon, Dutheil & Vallet 2021**, Scientific Reports 11:19267, PMC8481564 [full text]. 47 adults (25 young, 22
  older), one 5-min session (4 s in and 4 s out, then 4 s in and 6 s out), no control group: state anxiety 26.95 →
  23.44 (STAI); high-frequency HRV power rose (η²G = .27); RMSSD did not change.
- **You, Laborde, Zammit, Iskra, Borges & Dosseville 2021**, Int J Environ Res Public Health 18(23):12478, PMC8656666
  [full text]. 59 young adults, within-subject: 6 breaths a minute (4 s in, 6 s out) for 5, 10, 15 or 20 min against
  a documentary. RMSSD rose during breathing at every duration (d ≈ 1.1–1.3) with no difference between 5 and 20 min,
  and fell back to baseline as soon as the breathing stopped. Breathing rate afterwards was lower after longer
  sessions (14.2 per min after 5 min, 11.1 after 20; control about 17). Anxiety not measured.
- **Vianez et al. 2025** (§3.2): breathing practised inside VR lowered breathing rate 16.3 → 8.5 per min (Kluge
  2023); tactical breathing with VR stress training went with fewer cortisol spikes (Stetz 2007, 2008) [secondary
  report: Vianez 2025].
- **Niles, Craske, Lieberman & Hur 2015**, Behaviour Research and Therapy 68:27–36, doi:10.1016/j.brat.2015.03.004
  [full text, eScholarship copy]. 100 adults with public-speaking fear; two sessions of ten one-minute speeches; before
  each speech the labelling group picked emotion words from a short list, controls did a shape-matching filler. No
  group difference in self-reported fear. At the one-week follow-up, labelling gave steeper recovery of heart rate
  (d = .33) and of skin-conductance responses (d = 1.0); more anxiety words chosen → lower anticipatory skin
  conductance, but smaller drops in self-reported fear.
- **Kircanski, Lieberman & Craske 2012**, Psychological Science, doi:10.1177/0956797612443830 [secondary report: Niles
  2015]. Spider-fearful adults: labelling feelings during exposure gave lower skin conductance and closer approach at
  a one-week retest than reappraisal or exposure alone; those who used the most fear words improved most.
- Attention focus: attention-focus training improved performance under noise stress (Singer et al. 1991) [secondary
  report: Driskell & Johnston chapter]; a demanding verbal task damped the physiological signs of anxiety (Vytal 2012)
  [secondary report: Robinson 2013].
- **Niles & Craske 2019**, Cognitive Therapy and Research 43:419–426, doi:10.1007/s10608-018-9954-1 [full text,
  excerpt]. 95 adults with public-speaking fear and 15 controls labelled negative pictures: labelling lowered rated
  distress in the non-anxious group but not in the anxious group (no effect sizes in the excerpt). Labelling may help
  anxious players least.
- **Driskell & Mullen 1995**, ARI Research Note 95-38 (DTIC ADA297385) [full text]. Summary of meta-analyses for
  training under stress: relaxation training reliably lowers subjective anxiety, but data on task performance are
  lacking; overlearning's retention benefit fades after about 5–6 weeks (refreshers every 3–4 weeks suggested).
- Not read: the breathwork meta-analysis by Fincham et al. 2023 (Scientific Reports); its publisher page failed.

### 4.2 Speed, size and fit
| Technique | How fast | What it changes, and how much | Where it fits in Earshot |
|---|---|---|---|
| Arousal reappraisal (a framing read once) | seconds, before the task | performance d ≈ 0.14–0.23; felt anxiety with active stressors | intro of the mode and the first event of a session; no time inside trials |
| Slow breathing, 6 per min (4 s in, 6 s out) | HRV rises during the practice and is gone when it stops; felt anxiety after 5 min | HRV d ≈ 1.1–1.3 during; STAI −3.5 after 5 min (no control) | optional 1–2 min reset before or after a set; not between trials |
| Cyclic sigh (two inhales, long exhale) | one cycle takes seconds [inference]; studied as 5 min a day | positive affect over days (vs mindfulness); no HRV change | an optional single sigh on a pause screen is untested: offer, do not promise |
| Affect labelling (one tap or word) | seconds | physiological recovery over sessions; not felt fear | the one-tap "how did that feel?" after an event: a label and a measure at once |
| Refocusing on the target ("back to the voice") | immediate | performance under noise stress (size unknown); load can damp anxiety | it is the task; stated before the set, never shown during a stimulus |

### 4.3 Can the cues sit inside a listening game without spoiling training?
1. Timed stimuli stay clean (R5 §5.1, R8 §9): nothing may appear or sound during a trial. Cues go before a set
   (reappraisal plus the refocus plan), after an event trial (one-tap label), or between sets (breathing reset).
2. The heart-rate benefit of slow breathing lasts only while it is done (You 2021), so a breath between trials will
   not raise the next trial's score. Its value is a practised skill and a felt reset. Do not sell it as a hearing boost.
3. Reappraisal works through how the player reads their own arousal while performing, so it costs no trial time. Its
   performance effect is small and inflated by publication bias; it is cheap, so use it and claim little.
4. Labelling is the best fit: seconds, after the event, and it yields the self-report data §5 needs. Sample it (for
   example once per set) to avoid rating fatigue.
5. The strongest in-the-moment strategy is the task itself: stay with the voice (attentional deployment). State it as
   a plan before the set ("if something loud happens, keep following the voice; the sentence keeps going").
6. No study found tests any of these techniques on speech understanding in noise; tag the calm layer's regulation
   cues as a new, under-tested bet.

## 5. Measuring "staying calm" without sensors (Q5)

### 5.1 Single-item self-reports
- **Williams, Morlock & Feltner 2010**, Health and Quality of Life Outcomes 8:57, doi:10.1186/1477-7525-8-57 [full
  text]. A one-item 100-mm anxiety scale in 167 adults with generalised anxiety: r = .60 with a clinician scale and
  .74 with a questionnaire; at-home test-retest ICC .50–.61; responsive to change within 24 h (Guyatt statistics
  above 0.70); smallest important change about 12–13 points of 100 (estimates 2.8–26.6).
- **Lavedán Santamaría et al. 2022**, Int J Environ Res Public Health 19:7053 (journal inferred from the DOI)
  [full text]. 185 students: a 0–10 anxiety scale correlated .686 with STAI state anxiety and .417 with trait
  anxiety; reliable at the extremes, uncertain in the middle (5–7).
- Reading: a single tap on a short scale tracks state tension well enough for within-person averages over many
  events, not for one reading. Ratings are open to demand effects (players know the mode is "about calm"), and in two
  studies above self-report and physiology disagreed (Grillon 2009; Niles 2015). Use it as a secondary measure.

### 5.2 Phone-camera heart rate
- **Yan et al. 2017**, JMIR mHealth uHealth 5(3):e33, doi:10.2196/mhealth.7275 [full text]. 40 adults, 20-s readings
  with a phone app vs ECG. At rest, fingertip and face were both accurate (limits of agreement about −2 to +2 bpm).
  After exercise, face readings widened to −6.4 to +8.4 bpm (fingertip −3.8 to +4.3); motion and lost finger contact
  caused the errors; lighting was standardised; skin tones were a narrow mid range.
- **Mather, Hayes, Mair & Sculthorpe 2024**, Frontiers in Digital Health 6:1326511 [full text]. Scoping review of 10
  contact (fingertip) studies: r = .98–1.0 with ECG at rest under controlled conditions; only one study met validation
  guidelines; lighting and skin tone poorly reported; HRV needs higher sampling and was not assessed.
- Size of the signal to detect: mild threat raised heart rate by about 4 bpm (90.9 vs 86.7, Brunyé & Giles 2023);
  a demanding VR police scenario by about 16 (89 → 105, Muñoz et al. 2024, PMC11409899 [full text]).
- Reading: a fingertip reading needs the finger on the lens and the hand still, which conflicts with answering; a face
  reading needs the front camera running during play, steady light and little motion, and puts a camera feed on a
  listening app. The few-bpm change a game event causes is inside the error of a 20-s reading. Not worth building in
  1.2; at most an optional before/after-set "pulse check" kept on the device, off by default. [inference]

### 5.3 Performance-based measures, and why one player's "event cost" is hard to read
- **Hedge, Powell & Sumner 2018**, The reliability paradox, PMC5990556 (Behavior Research Methods 50:1166–1186
  [general knowledge, not verified this session]) [full text]. Classic robust effects (Stroop, flanker) gave
  test-retest ICCs of .40–.66 for the difference score even with 720 trials, while their component mean RTs reached
  .62–.77; difference scores carry 3–4 times less between-person variance than their parts. Reliabilities across 7
  tasks ranged 0 to .82.
- **Rouder, Kumar & Haaf 2023**, Psychonomic Bulletin & Review 30(6):2049–2066, doi:10.3758/s13423-023-02293-3,
  PMC10728261 [full text]. Across 24 inhibition tasks, trial noise is about 8 times the true spread between people; 50–100 trials
  per condition is clearly not enough; about 800 per condition for a 10-ms standard error per person. Hierarchical
  models give honest uncertainty.
- Rough power for one player (my calculation, binomial, scored words treated as independent, so a lower bound; z =
  2.5): with 80 % of words correct without an event, detecting a drop in event cost from 20 to 10 points needs about
  480 scored words per cell per period (about 120 event sentences at 4 keywords); a drop from 25 to 5 points needs
  about 120 words (29 sentences); from 30 to 5 about 76 words (19 sentences); a 5-point change needs about 2,000.
  So one person's gain is visible within weeks only if the event cost starts large and shrinks a lot; small gains
  need pooled data.

### 5.4 Reading for Earshot (Q5): a measurement set for the calm layer
1. Primary: event cost on the target words, measured as R18 §6 specifies (words at set delays after event onset vs
   matched words without an event), fitted per player with shrinkage (a hierarchical or Bayesian estimate with a band),
   and claimed only when the band clears zero. Show "first-event cost" (first event of a session) apart: it is the
   largest and the most likely to move (spontaneous recovery, §2.2).
2. Held-out events: a share of event types and scenes never used in training, kept for the Lab check, so that a gain
   cannot be habituation to the trained sounds.
3. Secondary, behavioural: answer time on event trials relative to the player's own non-event trials; the rate of
   confident context-fitting wrong words on event trials (the lexical-guessing signature of anxious listening, §1.1),
   which Earshot's typed answers can score. Tag the second as a new measure.
4. Secondary, felt: a one-tap tension rating after a sampled event trial (also the labelling cue, §4.3), averaged over
   a week; report the change only when it exceeds about 12 points of 100.
5. Safety signal, not a score: sets abandoned after an event, events muted, the mode switched off. A rise means the
   dose is too high for that player (§6).
6. Pool: the community export carries event-trial counts and costs so that small group-level effects, which no
   single player can see, become visible across players (R4 for the export format).

## 6. Safety, ethics and wording (Q6)

### 6.1 Who could be harmed
- People with PTSD or panic disorder: their marker is heightened sustained anxiety under unpredictable threat, with
  normal responses to cued threat (Schmitz & Grillon 2012; Grillon 2009, whose threat was loud sounds; §2.3).
- People who live with real alarms, or did: in 991 Ukrainian civilians, a region had about 123 air-raid alarms in 10
  weeks and 16.6 % screened positive for probable PTSD; perceived threat explained more symptoms than objective
  exposure (Kurapov, Schabus, Kahveci, Wilhelm & Blechert 2024, Eur J Psychotraumatol 15(1):2381371, PMC11295682
  [full text]). In 307 adults sampled daily, a day with one air-raid alarm raised anxiety (B = 4.67, β = .18), more
  than two explosions raised it most (β = .51), and habituation buffered only mildly (Stieger, Lewetz, Paschenko &
  Kurapov 2023, Front Psychiatry 14:1244335 [full text]). In Israel in 2014, siren periods went with more unusual
  perceptual experiences (OR 1.32; 1.25 after adjustment, weak), declining over the conflict (Westh, Gelkopf,
  Bloomfield & Greene 2024, Int J Stress Manag 31(1):56–65 [full text]). Earshot's players are international:
  assume some of them hear real sirens now.
- People for whom sound itself is the problem: hyperacusis, misophonia, tinnitus (prevalence and level rules: R18 §5;
  not searched here).
- Highly anxious players benefit less: in the stress-inoculation meta-analysis the performance-anxiety effect was
  r = .459 in high-anxious samples (k = 16) against .752 in normal-anxiety samples (k = 3) (Saunders 1996, §3.1).

### 6.2 What warnings do and do not do
- **Bridgland, Jones & Bellet**, A meta-analysis of the efficacy of trigger warnings, content warnings, and content
  notes, Clinical Psychological Science 12(4):751–771 (online 2023), doi:10.1177/21677026231186625 [abstract only, plus
  secondary report: APS news release]. 12 studies: warnings did not change distress after the material (9 studies) or
  comprehension (3), did not reduce engagement (5), and reliably raised anticipatory anxiety (5). Warnings flag
  distress without teaching how to handle it.
- Reading: a warning alone protects no one and adds dread. What protects is a real choice made with accurate
  information (what sounds, how loud relative to the voice, how often), control at every moment (mute events, lower
  them, stop), and a skill for the moment (§4). The description before opting in is for informed choice, not a
  shield; inside the mode, announced events are a dose step (§2.4), not a warning.

### 6.3 What games already do
- **Xbox Accessibility Guideline 123** (mental health best practices) [full text, archived page]: free pre-purchase
  descriptions of distressing content; launch notices that need a deliberate press to pass and link to support;
  in-game warnings that can be toggled and name the specific content; skips that work even after a scene starts and
  never block progress; settings that remove or change content (an arachnophobia mode that changes only visuals).
  It says nothing about sudden loud sounds or startle: a gap.
- Dead Space: optional content warnings, off by default, as a short pop-up or a blur over the visuals while audio
  continues (EA accessibility article [full text]). Alan Wake 2 added an option to reduce jump scares after player
  complaints; other horror games offer safe modes without being hunted (PC Gamer article [full text; it does not say
  what the option changes]).
- Reading: games treat startle content as opt-out at best; none of the guidance read covers audio. Earshot can do
  better: the event layer is opt-in, described in sound terms, previewable, adjustable per event type and stoppable
  at any time.

### 6.4 Rules for an event ("chaos") mode
1. Opt-in only, from a clear description and a short low-level preview; off by default; never in the default trainer,
   tutorials, menus, the Lab's untrained checks (except a held-out event check the player chooses), or shared daily
   challenges unless the challenge says so on its card.
2. The event pool excludes civil-defence or air-raid siren patterns, explosions, gunfire, screams, crashes with injury
   cues, aircraft or drone dives and rocket-alert tones. Use everyday events (an ambulance passing, a horn, a dropped
   tray, a cheer, a door slam, a coffee grinder); R18 sets their acoustics and levels. For emergency-vehicle sirens,
   prefer two-tone and yelp patterns over slow wails, which come closest to civil-defence sirens [inference].
3. Per-category switches (sirens, horns, crashes and drops, crowd roars), an intensity setting, and a stop control
   that is always on screen and silences the event at once (a static control is not decoration).
4. Escalate only after success; step down automatically when the safety signals of §5.4 rise; cap events per set.
5. The mode gives extra marks but gates nothing: no level, venue or feature requires it (XAG 123: skips never block
   progress).
6. One plain line in the description: if sudden loud sounds are hard for you (after a war, an accident or a loud
   injury, or with hyperacusis, misophonia or tinnitus), leave this mode off; Earshot trains everything else without
   it. Ask no health questions and store none.

### 6.5 Wording
- Say: "a listening game with surprises", "practise keeping hold of the voice when something loud happens", "you
  will probably still feel the jolt; the aim is to keep hearing through it" (pressure training acclimatises rather
  than calms, §3.1), "our bet: practising with surprises helps you find the voice again faster in real ones; the Lab
  check shows your own answer". (No outcome is promised; the bet and the measure are named.)
- Do not say: therapy, treatment, exposure therapy, desensitising, curing anxiety, trauma healing, "builds
  resilience", "lowers stress" as a promise, or anything implying the mode helps with PTSD, panic, hyperacusis,
  misophonia or tinnitus.
- Breathing and labelling cues are offered as optional tools (§4), with the evidence and its limits stated in the
  guide, not as cures.

## 7. Making surprises fun rather than aversive (Q7)

### 7.1 Sources
- **Andersen et al. 2020** (Schjoedt and Clasen among the authors), Playing with fear: a field study in recreational
  horror, Psychological Science 31(12):1497–1510, PMC7734554 [full text]. 92 visitors in a haunted house with heart
  rate monitors. At three jump-scare spots, fear and enjoyment had an inverted-U relation (quadratic β = −0.05,
  p = .014): a "sweet spot" of fear where enjoyment peaks. Fear went with large, sustained heart-rate deviations;
  enjoyment with small, moment-to-moment ones (inverted U for small-scale variability, p = .009). Internally motivated
  visitors enjoyed more (β = 1.27); women reported more fear and less enjoyment. Authors' account: enjoyment comes
  from "just right" deviations from what the body expects, in a setting with no real risk.
- **Wols, Lichtwarck-Aschoff, Schoneveld & Granic 2018**, doi:10.1007/s10862-018-9684-4 (J Psychopathol Behav Assess
  [general knowledge, not verified this session]) [full text]. MindLight, a game for anxious 8–12-year-olds: a dark
  house where the player approaches scary events and lights them up; a forehead EEG makes the light brighter when the
  child is calm; escape options exist (hiding, ceiling lights). 43 coded children, six 1-hour sessions: more
  exploration predicted lower anxiety at 3 months (β = −.33); more hiding and light-switching predicted higher
  (β = .28, .29); the relaxation signal and the number of scares defeated predicted nothing. Earlier trials: six
  sessions about as effective as a CBT programme [secondary report: Wols 2018].
- **Maier & Seligman 2016**, Psychological Review 123(4):349–367, PMC4920136 [full text, first part] and **Baratta,
  Seligman & Maier 2023**, Frontiers in Psychiatry 14:1170417 [full text, first part]. Passivity and anxiety are the
  default response to prolonged aversive events; detecting control over the stressor switches them off. In rats,
  physically identical shocks that the animal can end protect against later uncontrollable stress a week later and in
  a different setting ("behavioural immunisation"), into adulthood when learned in adolescence, but not in female
  rats in the standard paradigm. Human evidence is thin: controllable snake trials lowered anticipatory anxiety and
  raised ventromedial prefrontal activity (Kerr 2012) [secondary report: Maier & Seligman 2016].
- Games (§6.3): opt-out jump-scare settings exist in some horror games; none of the guidance read covers audio.
- Biofeedback horror and calm games such as Nevermind or heart-rate games for children exist [general knowledge, not
  verified this session]; Earshot has no sensors (§5.2), so it cannot use them.

### 7.2 Principles, with their basis
1. **A sweet spot, per player.** Enjoyment peaks at moderate fear and falls beyond it (Andersen 2020). Adapt event
   intensity per player, like the other dials, and step down on the safety signals (§5.4).
2. **Choice makes it play.** Voluntary, internally motivated visitors enjoyed fear more (Andersen 2020); the
   pressure-training review recommends pressure inside a supportive setting (Low 2021). The mode is chosen, never
   imposed (§6.4).
3. **Learnable rules, uncertain timing.** Sustained dread comes from not knowing when (Bennett 2018). Make the
   rules fully learnable (which events can happen, what to do, how scoring treats event words) and let only the
   timing vary, inside a marked window. This is the gap between suspense (the player knows something is coming) and
   surprise (a jolt); a scene can use both [general knowledge, not verified this session].
4. **Control is the active ingredient.** A stressor the player can do something about protects; one they cannot,
   harms (Maier & Seligman 2016; Baratta 2023; human evidence thin). Give the player a real coping action whose
   effect is contingent on using it, ideally one that is also a real-life strategy (§8.3).
5. **Approach, not escape, is what predicts benefit** (Wols 2018). Keep stop and mute controls for consent (§6.4),
   but make the rewarded move "kept going with the voice", and let a hard moment lead to a lower intensity rather
   than an exit.
6. **Recovery windows.** After an event, give a quiet stretch before the next demand; R18 sets the timing. Never
   stack a new event onto an unrecovered one at low rungs.
7. **Reward composure, not bravado.** Marks for words caught during and right after events, judged against the
   player's own baseline (personal-gain marks, R8 §8.2), so a slow habituator (§2.2) earns them too.
8. **Success experiences.** Excessive stress produces failure and a negative training experience (Driskell &
   Johnston); each rung must be winnable before the next opens.

## 8. Design consequences for Earshot 1.2 (Q8)

Starting values below are proposals for the lead to set with R18 (event acoustics, timing, levels, recovery measure)
and R20 (variation schedule); each is marked with its basis.

### 8.1 What the layer contains (built on the three phases of stress exposure training, §3.2)
1. **Briefing, once, about 20 seconds** (information phase; Driskell & Johnston). What will happen; that a jolt is
   normal and will probably still come after practice (§3.1); the plan ("keep following the voice: the sentence keeps
   going"); one line of arousal reappraisal ("the jolt is your body getting ready; use it", §4.1); how to stop.
2. **Skills** (skills phase): refocusing on the target voice is the core skill and is the task itself; an optional
   1–2 minute paced-breathing reset (6 per min, 4 s in, 6 s out) offered between sets, never between trials; a one-tap
   label after a sampled event trial (§4.3).
3. **Graded practice** (application phase): the existing venues and tasks, with everyday events added on a ladder
   (§8.2), opened only after the player has a confirmed level in that venue family (R8 §8.1), because stress added
   before basic skill can interfere with learning (Driskell & Johnston; Friedland & Keinan via McClernon).

### 8.2 Dose ladder (adaptive per player, like the other dials)
| Axis | Low rung | High rung | Basis |
|---|---|---|---|
| Predictability | announced and placed ("during sentence 3") | announced window, timing unknown; then may or may not come | §2.3: timing uncertainty is the strongest source of sustained anxiety (Bennett 2018) |
| Intensity | mild, ramped onset | stronger, abrupt onset, within R18's caps | §2.2: weak stimuli habituate, intense may not (Rankin 2009); grade moderate to high (SET) |
| Overlap with target | event between key words | event over key words, then right after | R18 sets timings; recovery window after each event (§7.2) |
| Density | 1 event in a short set | several per set, never stacked at low rungs | §7.2 recovery windows; R18 maximum |
| Novelty | familiar everyday events | new types; some types held out for checks | §2.2 stimulus specificity; dishabituation wears off |
- Up a rung after success at the current one (accuracy through events near the player's normal target); down a rung
  when safety signals rise (§5.4). Never up on two axes at once at low rungs. [design]
- Dose over time: one session already helps and anxiety effects grow to about 4–7 sessions (Saunders 1996; Low 2021).
  A natural unit is a block of about 6–8 surprise sessions over 2–4 weeks, then a held-out check in the Lab. [design
  from those numbers]
- First event of each session: not in the first trial; logged apart as "first-event cost" (spontaneous recovery,
  §2.2).
- Event trials stay out of the main ability estimate, or are modelled separately, so that a surprise set cannot
  lower a player's level (R8 §9 no demotion; R18/R20 to decide the model).

### 8.3 New bet: a coping action that gives control
- Basis: control over a stressor is the active ingredient for resilience in animals, with thin human support
  (§7.1); approach predicts benefit in an anxiety game (Wols 2018); explicit bridging to real tasks is in the owner's
  transfer portfolio.
- Proposal: after an event masks part of a sentence, the player may use one real-life repair action, such as asking
  for the missed phrase again (a conversational repair; how it relates to 1.1's Repair exercise is for the lead to
  decide) or "leaning in" (a small level gain for the rest of the sentence, limited per set). The action is contingent (it works only when used), costs a
  little score (a repaired word counts less than a clean one), and mirrors what people do in a loud bar. Trials with
  the action are logged and excluded from the cost measure, or modelled. Tag: controllability plus bridging; new and
  untested for listening.

### 8.4 "Notice, then return", never "ignore"
- Orienting to sudden sounds is adaptive, and anxiety sharpens it (§1.2). Real sirens and alarms are warnings people
  must not learn to ignore; alarm fatigue is a known safety problem [general knowledge, not verified this session].
- So the trained skill is "notice it, then return to the voice". Add a rare relevant event whose correct response is
  to tap and switch: best a name or call sign the player was told to listen for, called from elsewhere in the scene
  (Crowd already uses call signs; hearing one's name is the everyday case), rather than an alarm tone, which could
  itself distress. The score
  rewards noticing it. This keeps orienting to what matters intact while training the return. Tag: new, untested.

### 8.5 Rewards and the game layer
- Personal-gain composure marks: words caught during and in the two seconds after events, judged against the
  player's own baseline (R8 §8.2); totals, never "in a row" counters (R8 §9; error runs raise quitting).
- A pressure run without forfeits (pressure training, §3.4): one counted attempt at a surprise set with a target the
  player chose, retry tomorrow, nothing lost; optional ghost of the player's own best run (R8 §8.5). Tag: pressure
  training (sport and police g = 0.67), new for listening.
- Seasonal refresh of the event pool (novelty decays: R8 §5.1; dishabituation wears off: §2.2).
- The Chimera invitation fits the end of a surprise block or a first composure mark, never inside a set.

### 8.6 What it measures (§5.4) and how it is shown
- Primary: event cost on target words with a shrinkage estimate and band; first-event cost; recovery timing as R18
  defines it. Secondary: answer time on event trials; context-guess rate on event trials (new measure, §1.3); a weekly
  average of the one-tap tension rating. Safety: abandons, mutes, mode switched off.
- Shown as: "through surprises you caught X of Y words (your normal: Z %)", with a band, and a claim only when the band
  clears zero. Small gains go to the pooled export, where the community can see what one player cannot.
- Lab: a held-out surprise check every block (event types and scenes never trained), alternate forms per R18 §6.

### 8.7 Transfer tags (owner's portfolio rule)
| Component | Transfer mechanism it bets on | Evidence status |
|---|---|---|
| Surprise sets in varied venues | variability; attention control (re-locking onto the target) | partly tested (R9, R18); new for sudden events |
| Coping action (repair, lean in) | explicit bridging; controllability | new, untested in listening |
| Notice-then-return rule events | attention control with orienting kept intact | new |
| Reappraisal line and labelling tap | general emotion-regulation strategy | tested outside listening (d ≈ 0.14–0.23; physiology mixed) |
| Pressure run | pressure training (acclimatisation) | g = 0.67 in sport and police; new for listening |

### 8.8 Risks
1. Harm to players with PTSD, war exposure, panic, hyperacusis, misophonia or tinnitus: opt-in, exclusions, controls,
   step-down, wording (§6.4–6.5).
2. Stimulus-specific habituation instead of a general skill: variety, held-out events, Lab check (§2.2).
3. Measurement: an individual's event cost is a noisy difference score (§5.3): shrinkage, pooling, no overclaiming.
4. Contamination of the main level by event trials: keep them out or model them (§8.2).
5. Hearing safety: the jolt must come from surprise and onset, not from level (R18 §5).
6. Fun: too strong and it feels hostile (sweet spot, §7.2); too mild and it is noise. Adapt per player; playtest.
7. Training people to ignore real warnings: the notice-then-return rule (§8.4).
8. Rating fatigue and demand effects on the tension tap: sample it; treat it as secondary.
9. Overclaiming calm: the evidence supports keeping performance under pressure more than feeling calm (§3.1).

### 8.9 What argues against the idea as first stated
- "Training to stay calm" has weaker support than training to perform while aroused: pressure training worked while
  players stayed anxious (Low 2021); reappraisal's effect on physiology is nil (Liu 2019); breathing's heart-rate
  effect ends when the breathing stops (You 2021).
- A phone game at safe levels creates little stress: mild evaluative threat did not change listening accuracy
  (Carolan 2024). The arousal of a real ambulance on a street will be larger; transfer to that moment is untested.
- A true startle needs 100 dB-class abrupt bursts (§2.1): not possible or acceptable on phones. What can be trained
  is re-orienting after surprise.
- Unpredictable loud events are the exact condition that separates PTSD and panic from controls (§2.3), and some
  community members hear real sirens now (§6.1).
- Durable effects are unshown: the one military VR follow-up found no lasting difference (§3.2).
- On balance the idea is a defensible new bet if it is opt-in, framed as "keep hearing through surprises", graded,
  given a coping action, and checked on held-out events.

## Papers needed
Ranked by how much a design decision leans on each. None blocks the design: each has an assumption in use.
1. **Driskell, Johnston & Salas 2001**, Does stress training generalize to novel settings? Human Factors 43(1):99–110,
   doi:10.1518/001872001775992471. Need: sample, task, the stressors (noise, time pressure), how training was graded,
   and effect sizes for the new-stressor and new-task conditions. Meanwhile: benefits held under a new stressor and a
   new task (abstract), size unknown; treated as weak support for variety as the route to transfer (§3.3).
2. **Mattys, Seymour, Attwood & Munafò 2013**, Psychological Science 24(8):1606–1608, doi:10.1177/0956797612474323.
   Need: sample, CO2 dose, the exact task, and the lexical versus acoustic reliance result with numbers. Meanwhile:
   anxiety lowered phoneme recognition (dz = 0.57) and raised lexical reliance (secondary reports); this backs the
   context-guess measure (§5.4, §8.6).
3. **Friedland & Keinan 1992** (stress training sequence; full reference not seen, cited by McClernon 2009). Need:
   procedure, groups and results for the order "task skill, then stress exposure, then practice under stress".
   Meanwhile: that order was best (secondary report); backs the unlock rule (§8.1).
4. **Kircanski, Lieberman & Craske 2012**, Psychological Science, doi:10.1177/0956797612443830. Need: sample, how often
   and when labels were spoken, effect sizes at one week against reappraisal and exposure alone. Meanwhile: labelling
   during exposure lowered skin conductance and increased approach (secondary report); backs the labelling tap (§4.3).
5. **Bridgland, Jones & Bellet 2024**, Clinical Psychological Science 12(4):751–771, doi:10.1177/21677026231186625.
   Need: pooled effect sizes for anticipatory affect, distress and avoidance, and results for people with trauma
   histories. Meanwhile: warnings raise anticipatory anxiety and do not reduce distress; backs §6.2.
6. **Vytal et al. 2012** (load and anxiety, as cited by Robinson 2013; full reference not seen). Need: task, sample, startle potentiation by load, numbers. Meanwhile: a demanding verbal 3-back damped the
   physiological signs of anxiety (secondary report); backs "back to the voice" as regulation (§1.3, §4.3).
7. **Kerr et al. 2012** (controllable snake exposure, fMRI; cited by Maier & Seligman 2016). Need: behavioural numbers
   for anticipatory anxiety with and without control. Meanwhile: control lowered anticipatory anxiety; backs the coping
   action (§8.3).
8. **Oudejans & Pijpers 2009** and **Nieuwenhuys & Oudejans 2011** (training with mild anxiety; police shooting under
   pressure). Need: designs, anxiety levels, test under high anxiety, retention. Meanwhile: performance under pressure
   improves while anxiety stays (via Low); backs the "keep hearing, not feel calm" framing (§3.4).
9. **Picou & Ricketts 2014** (evaluative threat and listening effort). Need: design and numbers. Meanwhile: threat raised
   rated effort in hard listening only (secondary report); minor.
10. **Fincham et al. 2023**, breathwork meta-analysis, Scientific Reports. Need: pooled effects on stress and anxiety,
    slow versus fast breathing, session count. Meanwhile: §4 relies on Balban 2023, Magnon 2021 and You 2021; minor.

## References
Reading depth in brackets. PMC numbers point to PubMed Central copies.
- Andersen et al. 2020. Playing with fear: a field study in recreational horror. Psychol Sci 31(12):1497–1510.
  PMC7734554. [full text]
- Baratta, Seligman & Maier 2023. From helplessness to controllability: toward a neuroscience of resilience. Front
  Psychiatry 14:1170417. [full text, first part]
- Bennett, Dickmann & Larson 2018. If or when? Uncertainty's role in anxious anticipation. Psychophysiology
  55(7):e13066. doi:10.1111/psyp.13066. PMC6013348. [full text]
- Bosshard & Gomez 2024. Effectiveness of stress arousal reappraisal and stress-is-enhancing mindset interventions on
  task performance outcomes: a meta-analysis of randomized controlled trials. Sci Rep 14:7923.
  doi:10.1038/s41598-024-58408-w. PMC10994935. [full text]
- Bridgland, Jones & Bellet 2024. A meta-analysis of the efficacy of trigger warnings, content warnings, and content
  notes. Clin Psychol Sci 12(4):751–771. doi:10.1177/21677026231186625. [abstract only; secondary report: APS news]
- Brunyé & Giles 2023. Methods for eliciting and measuring behavioral and physiological consequences of stress and
  uncertainty in virtual reality. Front Virtual Real 4:951435. doi:10.3389/frvir.2023.951435. [full text, partial]
- Carolan, Heinrich, Munro & Millman 2024. Divergent effects of listening demands and evaluative threat on listening
  effort in online and laboratory settings. Front Psychol 15:1171873. doi:10.3389/fpsyg.2024.1171873. [full text]
- Chandrasekaran, Van Engen, Xie, Beevers & Maddox. Influence of depressive symptoms on speech perception in adverse
  listening conditions. Cogn Emot 29(5):900–909 (online 2014). PMC4317380. [full text]
- Driskell & Johnston. Stress exposure training. Book chapter, pp. 191–217 (Making Decisions Under Stress, 1998
  [general knowledge, not verified this session]). [full text, chapter copy]
- Driskell, Johnston & Salas 2001. Does stress training generalize to novel settings? Human Factors 43(1):99–110.
  doi:10.1518/001872001775992471. [abstract only]
- Driskell & Mullen 1995. Simulation and training for stress environments: a meta-analytic and experimental
  evaluation. ARI Research Note 95-38 (DTIC ADA297385). [full text]
- Easey, Catling, Kent et al. 2018. State anxiety and information processing: a 7.5 % carbon dioxide challenge study.
  Psychon Bull Rev 25:732–738. doi:10.3758/s13423-017-1413-6. [full text]
- EA Accessibility. Accessibility and player choice in Dead Space (web article). [full text]
- Francis, MacPherson, Chandrasekaran & Alvar 2016. Autonomic nervous system responses during perception of masked
  speech may reflect constructs other than subjective listening effort. Front Psychol. PMC4772584. [full text]
- Grillon, Pine, Lissek, Rabin & Vythilingam 2009. Increased anxiety during anticipation of unpredictable aversive
  stimuli in posttraumatic stress disorder but not in generalized anxiety disorder. Biol Psychiatry 66(1):47–53.
  PMC2696581. [full text]
- Hedge, Powell & Sumner 2018. The reliability paradox: why robust cognitive tasks do not produce reliable individual
  differences. PMC5990556. [full text]
- Kurapov, Schabus, Kahveci, Wilhelm & Blechert 2024. Explaining post-traumatic stress symptoms and sleep disturbance
  in Ukrainian civilians: perceived threat versus objective war exposure. Eur J Psychotraumatol 15(1):2381371.
  doi:10.1080/20008066.2024.2381371. PMC11295682. [full text]
- LaRowe, Patrick, Curtin & Kline 2006. Personality correlates of startle habituation. Biol Psychol 72:257–264.
  [full text, lab copy]
- Lavedán Santamaría, Masot, Canet Velez, Botigué, Cemeli Sánchez & Roca 2022. Diagnostic concordance between the
  Visual Analogue Anxiety Scale (VAS-A) and the State-Trait Anxiety Inventory (STAI) in nursing students during the
  COVID-19 pandemic. Int J Environ Res Public Health 19:7053 (journal inferred from the DOI). [full text]
- Liu, Ein, Gervasio & Vickers 2019. PLoS ONE 14(2):e0212854 (single-session reappraisal meta-analysis). PMC6392321.
  [full text]
- Low, Sandercock, Freeman, Winter, Butt & Maynard. Pressure training for performance domains: a meta-analysis
  (Sport, Exercise, and Performance Psychology, 2021 [general knowledge, not verified this session]). [full text,
  university repository copy]
- Magnon, Dutheil & Vallet 2021. Benefits from one session of deep and slow breathing on vagal tone and anxiety in
  young and older adults. Sci Rep 11:19267. PMC8481564. [full text]
- Maier & Seligman 2016. Learned helplessness at fifty: insights from neuroscience. Psychol Rev 123(4):349–367.
  PMC4920136. [full text, first part]
- Mather, Hayes, Mair & Sculthorpe 2024. Validity of resting heart rate derived from contact-based smartphone
  photoplethysmography compared with electrocardiography: a scoping review. Front Digit Health 6:1326511. [full text]
- Mattys, Seymour, Attwood & Munafò 2013. Effects of acute anxiety induction on speech perception: are anxious
  listeners distracted listeners? Psychol Sci 24(8):1606–1608. doi:10.1177/0956797612474323. [secondary report: APS
  Observer; Easey et al. 2018; Chandrasekaran et al.]
- McClernon 2009. Stress training efficacy in an aviation context. Int Symp Aviation Psychology, 521–526. [full text]
- Microsoft. Xbox Accessibility Guideline 123: mental health best practices (archived web page). [full text]
- Muñoz, Lavoie & Pope 2024. Psychophysiological insights and user perspectives: enhancing police de-escalation skills
  through full-body VR training. Front Psychol, doi:10.3389/fpsyg.2024.1390677. PMC11409899. [full text]
- Niles & Craske 2019. Incidental emotion regulation deficits in public speaking anxiety. Cogn Ther Res 43:419–426.
  doi:10.1007/s10608-018-9954-1. [full text, excerpt]
- Niles, Craske, Lieberman & Hur 2015. Affect labeling enhances exposure effectiveness for public speaking anxiety.
  Behav Res Ther 68:27–36. doi:10.1016/j.brat.2015.03.004. [full text]
- Norrholm et al. 2014. Generalization of fear-potentiated startle in the presence of auditory cues: a parametric
  analysis. Front Behav Neurosci 8:361. [full text]
- Paulmann, Furnes, Bøkenes & Cozzolino 2016. How psychological stress affects emotional prosody. PLoS ONE
  11(11):e0165022. [full text, university repository copy]
- PC Gamer. Article on Alan Wake 2's jump-scare option (web article). [full text]
- Rankin et al. 2009. Habituation revisited: an updated and revised description of the behavioral characteristics of
  habituation. Neurobiol Learn Mem 92(2):135–138. doi:10.1016/j.nlm.2008.09.012. PMC2754195. [full text]
- Robinson, Vytal, Cornwell & Grillon 2013. The impact of anxiety upon cognition: perspectives from human threat of
  shock studies. Front Hum Neurosci 7:203. doi:10.3389/fnhum.2013.00203. [full text]
- Rouder, Kumar & Haaf 2023. Why many studies of individual differences with inhibition tasks may not localize
  correlations. Psychon Bull Rev 30(6):2049–2066. doi:10.3758/s13423-023-02293-3. PMC10728261. [full text]
- Saunders, Driskell, Hall & Salas 1996. The effect of stress inoculation training on anxiety and performance. ARI
  Research Note 96-27 (DTIC ADA309082). [full text]
- Schmitz & Grillon 2012. Assessing fear and anxiety in humans using the threat of predictable and unpredictable
  aversive events (the NPU-threat test). Nat Protoc 7(3):527–532. PMC3446242. [full text]
- Stieger, Lewetz, Paschenko & Kurapov 2023. Examining terror management theory in Ukraine: impact of air-raid alarms
  and explosions on mental health, somatic symptoms, and well-being. Front Psychiatry 14:1244335. [full text]
- Study at doi:10.3758/s13414-020-02195-9 (Atten Percept Psychophys 2021; listener traits and effort; title page not
  in the excerpt). [full text, excerpt]
- Vianez et al. 2025. Military stress management training using virtual reality: a systematic review and Delphi
  method. Comput Hum Behav Rep 19:100734. doi:10.1016/j.chbr.2025.100734. [full text]
- Westh, Gelkopf, Bloomfield & Greene 2024. Does armed conflict exposure predict psychotic experiences in the general
  population? An experience sampling study. Int J Stress Manag 31(1):56–65. [full text]
- Williams, Morlock & Feltner 2010. Psychometric evaluation of a visual analog scale for the assessment of anxiety.
  Health Qual Life Outcomes 8:57. doi:10.1186/1477-7525-8-57. [full text]
- Wols, Lichtwarck-Aschoff, Schoneveld & Granic 2018. In-game play behaviours during an applied video game for anxiety
  prevention predict successful intervention outcomes. doi:10.1007/s10862-018-9684-4. [full text]
- Yan et al. 2017. Resting and postexercise heart rate detection from fingertip and facial photoplethysmography using a
  smartphone camera: a validation study. JMIR mHealth uHealth 5(3):e33. doi:10.2196/mhealth.7275. [full text]
- You, Laborde, Zammit, Iskra, Borges & Dosseville 2021. Single slow-paced breathing session at six cycles per minute:
  investigation of dose-response relationship on cardiac vagal activity. Int J Environ Res Public Health
  18(23):12478. PMC8656666. [full text]
- Cited only through other sources [secondary report, where named in the text]: Baas 2006; Cornwell 2007; Friedland &
  Keinan 1992; Inzana 1996; Johnston & Cannon-Bowers 1996; Kerr 2012; Kircanski 2012; Kluge 2023; Maciolek 2014;
  Oudejans & Pijpers 2009; Picou & Ricketts 2014; Schendel & Hagman 1982; Singer 1991; Stetz 2007, 2008; Vytal 2012;
  Winslow 2015.

## Method and budget
22 web searches (standard mode) and about 57 page fetches, all of search-result links or links on fetched pages
except one built publisher link (it failed); two server redirects were followed. No downloads, no sign-ins, no forms.

