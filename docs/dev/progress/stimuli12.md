# Progress — stimuli12 (Earshot 1.2, M3 content; brief docs/dev/briefs/v1.2/stimuli12.md; times UTC)

## 2026-12-10 22:46 UTC — tasks 1–7 under way
- Task 1, event speech (B1): tools/audio/content_events.py (16 call signs x 3 wordings x 8 voices = 384 callouts;
  10 shout lines x 8 voices; check(): no word an exercise scores or offers, no alarm wording) and
  tools/audio/render_events.py (raised effort: Kokoro x0.9, WORLD re-synthesis with F0 +3 st, movement x1.25,
  +5 dB at 1.5-4 kHz, less aperiodicity; recogniser on the 16-kbps MP3; retry pass with the tail cut and word gaps).
  Kinds 'callout' and 'shout', pack 'events' (exercises ['events'], stage later); ids and fields told to audio12 and
  engine12 in requests.md (22:43). Render running under the lock (../stimwork/render.lock), then a retry pass.
- Task 2, held-out tables (D3): tools/audio/heldout.py writes data/heldout.js from the staged manifest (beds by
  scene, at most one per category; rooms by measured room, never the only room of a size; maskerKinds = other-language
  crowds; eventKinds horn/alarm/impact/crowd-burst, Lab-only bark/bell/chirp, never siren/callout/shout/jump);
  validate.py checks it; build_all step 'heldout' in the pack group.
- Task 3, other-language crowds (D1): tools/audio/content_babble_lang.py (24 original sentences in each of Spanish,
  French, Italian, Portuguese, Hindi; six talkers per language, three of each sex, Kokoro voices of other languages
  only) and tools/audio/crowds.py (render to the 'langsent' db, never packed; mix six talker streams in one synthetic
  room per language into a 60-s loop). Queued after the events (chain ../stimwork/s12/chain1.sh).
- Task 4, music (D1): librosa/data on GitHub (raw.githubusercontent.com), licences read per file; kept Vibe Ace and the
  Sugar Plum Fairy arrangement (Kevin MacLeod, CC BY 3.0), Brahms Hungarian Dance 5 (US Army Strings, public domain),
  a ChoraleBricks wind chorale (CC BY 4.0), a jazz trumpet loop (CC BY 3.0); rejected four NC or contradictory ones.
  tools/audio/music.py: 4 beds (quiet ends cut, level ridden, looped; 58.5, 60, 40.5, 30 s). No clean piece with
  vocals was reachable: host request in requests.md (ccmixter.org).
- Task 5, scenes (D1): tools/audio/scenes.py: 7 scenes (jazz bar, pub, wine bar, restaurant, beer hall, terrace:
  category 'bar'; house party: 'party'), each from CC0 babble no 1.1 bed uses (every file in one scene only), music,
  synthesised clatter and synthetic rooms; `lv` and `mix` level statistics per scene.
- Task 6, rooms (D2): blocked on hosts (requests.md 22:18 and 22:22: speech.fit.vutbr.cz for BUT ReverbDB, CC BY
  4.0); the synthesis fallback waits for the owner's answer, as the lead said.
- Task 7, Conversation (B-04): 64 new exchanges conv-070 … conv-133 (content_conversation12.py; 96 questions;
  check() clean; no near-match with a Lab probe sentence, probe_near.scan); queued after the crowds
  (../stimwork/s12/chain2.sh). Pack 'conversation2' (layout.CONV2_FROM) so the budget can split by pack.
- Task 8 prepared: tools/audio/asr_recheck.py (padded second pass on every shipped training speech clip, Whisper on
  the flips, fragile = both miss, strict re-takes; render_phrases `strict`).

## 2026-12-11 00:29 UTC — publish 1 committed (186aaa3)
- Published: pack 'events' (387 clips: 313 callouts, 74 shouts; 1.092 MB of MP3), 'music' (4 beds), 'scenes'
  (7 beds), data/heldout.js; manifest 2,840 clips; validate 0 errors (31 warnings: Repair length ratios, beds under
  60 s); unit tests engine-packs and engine-follow pass after the new bed packs were tagged like 'beds' (crowd, echo,
  far; Conversation reads beds through the engine's TARGETS). data/phon.js unchanged (registry keeps the published
  file when the vocab and cast names are unchanged: the rebuild was killed twice for memory on the busy machine).
- Conversation: 60 of 64 new exchanges voiced in pass 1; conv-073, 075, 094, 110 re-texted after recogniser misses
  ("Thai one" heard as "Taiwan", "cola", "backup"); 18 questions re-worded where the answer was the stock answer to
  its question alone (R17 amended: e.g. "changed the bulb", "extra cheese", "the belt snapped", "glasses for
  reading"), their turns re-voiced in the same voices in pass 2. Every new question is PENDING (practice) until the
  lead's isolated readers (sheets from tools/audio/conv_blind.py, ../stimwork/s12/conv-blind).
- Running (all under the lock): crowds (5 languages), Conversation pass 2, event retry pass.
- Rooms: the lead's rule: synthesised fallback (tools/audio/synth_rooms.py, pyroomacoustics) at 03:00 UTC if the
  owner has not opened speech.fit.vutbr.cz; one test response checked (living room, 2.5 m: T_mid 0.41 s).

## 2026-12-11 01:43 UTC — publish 2 committed (0a5d992)
- Other-language crowds (Spanish, French, Italian, Portuguese, Hindi: 60-s loops, pack 'crowds' in every build),
  Conversation pass 2 (133 exchanges voiced; 64 new in the web-only pack 'conversation2', all new questions practice
  until the readers), events in six voices (B-06), the B-06 cut as decided at 01:06 (single file 31.29 MB measured with
  shell12's wiring; held-out groups only from packs every build carries). Event retry pass done (01:19): every dropped
  item of the six shipped voices retried once; 259 callouts and 58 shouts ship, every call sign 3 + 3 voices.
- Stopped by the usage limit at about 02:15 UTC (blind-reader verdict being applied, uncommitted).

## 2026-12-17 15:20 UTC — resumed after the restart: verdict, options, rooms, B-11
- Verdict (046b48a): 44 practice, 90 scored; 22 unsaid options re-chosen so no option-geometry responder beats chance
  in any talker class (engine-conv's shortcut test, all 24 bins); fresh sheets for the final check (032a26a,
  ../stimwork/s12/conv-blind-final). registry keys data/phon.js on what phon reads, so no rebuild for option changes.
  Two engine-conv tests fail on the new data by expectation (first-day pack, 84-trial horizon): told in requests.md.
- Rooms fallback (owner silent): synth_rooms.py rewritten for occupied reverberation times (Sabine absorption, ISM 3 +
  ray tracing); 20 responses, T_mid 0.44-2.91 s; pack 'rooms2' web-only; validate and report keep them apart from the
  measured rooms; LICENSES-ASSETS.md and credits.
- B-11: pad pass complete (2,559 clips, 130 flips), Whisper on the flips, 91 fragile; 67 + 11 strict new takes, 5
  fragile callouts set aside, the rest kept and listed in ../stimwork/b11.json.
- Not built: music with vocals (no reachable clean source; the procedural fallback with TTS vocals is open).
