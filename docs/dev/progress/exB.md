# Progress: exercise views B — Echo, Seek, Voices, Missions (resumable notes; newest at the bottom; UTC)

## 2026-11-26 19:12 UTC — plan (intent, written before the code)
Owned: js/ex/echo.js, js/ex/seek.js, js/ex/voices.js, js/ex/voices-own.js, js/ex/missions.js, tests/e2e/ex_b_*.py,
this file. Copy for Home/map = the decision-board wording the owner approved (trains + bet).

Module shape: as exA (CONTRACTS §11 + exA's optional hooks): `ES.ex[id] = { id, name, short, card, bet, betNew,
view, feedback, tips, strategies, helpData(), helpBody(el), openHelp(opts), tutorial:{steps}, venues (getter),
prepare?, review?, tutorialTrial?, custom? }`. Shared helpers: exA's `ES.ex._kit` (js/ex/strategies.js), touched
inside functions only (alphabetical load order puts echo/missions/seek before strategies.js). My strategy cards
are pushed into `ES.ex.strategies.cards` at load and on `app:ready` (pick() reads that array).

- Echo (keyword): prepare → prompt "listen once, answer from memory after a short pause", picture (the caller in a
  café/party), replays [message alone, again in the noise]; review → per-slot lines (binding errors = 'context'
  foils: "was in the message, but answers another question"), the message text (static), auto replay in the noise
  on a miss. The pause: SHIM until trialView supports `question.delayMs` — the target voice id `echo-msg-d<s>` lets
  CSS (`:has()`) hide the answer panel and status while the sound plays and for the delay after it; a capture
  key handler swallows digit keys during the hold. Switches off when `ES.ui.trialView.supports.delay` is true.
- Seek (custom view in Play; drives ES.engine.flow itself): field = top-down square scene (−1…1, 10 m per unit),
  lab grid, scale bar, "you" cursor with the found-radius ring. Grab yourself (pointer down near you) and drag;
  live scene (ES.audio.live) follows; release after moving = the answer point; sound stops; word question
  (ES.ui.answerPanel); then reveal (target red + radius, decoys blue with words, your path) + replays (voice
  alone, up close in the noise). Keyboard: arrows walk (Shift = bigger steps), Enter answers here. With decoys a
  preview of the target voice (another clip by it, SHIM until the engine sends meta.preview) plays first. Head-
  turn view (spec live.headTurn): a turn knob on your ring (drag to turn; releasing the knob does not answer),
  Q/E or [ ] keys; feedback names where the voice sat relative to your nose. First-ever Seek: guided practice
  scenes (easy forced dials, plain score, not in the set, Try again ×3). Integration SHIMs (requests filed): the
  view sets `set.sc` to its flow context and calls ES.ui.session.record (no double learner update; log entry via
  flow.end), stops sound on Pause/Help clicks, hidden tab and route changes; returns a {pause, resume, abort,
  state} handle for when play.js adopts it.
- Voices (keyword; engine tasks meet/who/find): meet → name + blurb shown, up to 3 clips of the voice, "tap the
  name"; who → pitch hint after a miss and the picked voice for comparison; find → the crowd drawn, intrusion
  line. Tutorial: meet, meet, who (own tutorialTrial with ctx.task/met); voices met in the tutorial are noted
  (learner.state.cast SHIM + hook `cast:met`).
- Voices from your life (voices-own.js, screen 'voices-own'): consent line + name, record (getUserMedia only when
  allowed; ≤ 20 s) or import a file; decoded, trimmed, resampled to 16 kHz mono WAV (original file metadata not
  kept), stored in IndexedDB `earshot-own` (memory only where storage is blocked, with a message); list, play,
  delete, delete all; never exported. "Find your friend" practice: two short crowds of cast voices, one with the
  friend's recording; which one? 2-down/1-up on the friend's level; level kept in IndexedDB.
- Missions (screen 'missions' + custom view): 8 missions from the notes (R3 §3, §5, §6, §7, §10, §11), one per
  ISO week (same for everyone), swappable; 20-second check-in (tried? followed 0–10, did it help?) → store
  `missions` {v, weeks:{wk:{id, at, done, rating, helped}}} + ES.lab.logEvent(source 'mission'); share line with
  the Chimera link; Home card (FALLBACK insert until the shell appends ES.ex.missions.homeCard()).

Tests: tests/e2e/ex_b_common.py (page = index script list + my files + fixtures + alias, like exA),
ex_b_tutorial.py (fresh profile per exercise within 120 s of simulated play), ex_b_layout.py (360×640 light/dark,
390×844, 1366×768), ex_b_own.py (import on file://, sandboxed srcdoc). All runs via tools/with-browser.sh.

## 2026-11-26 19:58 UTC — modules built, first test rounds
Done (commits da2c548, ea610c8 + working tree): js/ex/echo.js, voices.js, seek.js + seek-scene.js (split to keep files
≤ ~400 lines; lead asked to count it as exB's), missions.js, voices-own.js. Replies used: the shell (19:18) supports
question.delayMs (Echo's own hold shim removed), adopts a custom view's handle (pause/resume/abort/state) and gives
api.flow/record/level/progress (Seek's DOM shims removed); Settings opens voices-own and wipes it; Home appends
ES.ex.missions.homeCard(); the game (19:16) put Play buttons on "Also here" rows; the engine sends audio.live.found,
spatial, seed and meta.preview, and learner.noteMet (Voices uses it when present).
Decisions (cheap to change):
- Echo: a miss auto-replays the message in the noise with its words on screen; the feedback explains only what the
  marked keys cannot (binding errors = 'context' foils, sound-alikes); names in name slots are capitalised; on
  screens ≤ 720 px tall three-question trials use 44 px keys and the picture steps aside in feedback (and in the
  tutorial, whose caption takes room) — the overlap check in ex_b_common.fits found the clipping.
- Seek: grab your own dot (52 px radius) and drag; release after ≥ 0.8 m of movement answers; scene levels shifted
  −8 dB with nothing louder than at 1 m (the live scene has no ceiling); the found ring around you shows the
  scorer's radius (1.15 × target size); a preview of the target voice plays when there are decoys; head-turn view:
  a knob on your ring, feedback = share of the search with the voice 15–70° to one side (one ear toward it);
  first Seek ever: one guided practice scene (not counted, Try again ×3).
- Voices: meet trials play up to three clips of the new voice with its name and role; a 'who' miss auto-plays the
  right voice then the picked one, with a pitch line from voices.f0; the tutorial meets two voices, then 'who'.
- Voices from your life: name + consent tick required; record (≤ 20 s) only where the permissions policy allows
  the microphone, else a plain message; import any decodable file; stored as trimmed 16 kHz mono WAV (no file name
  or metadata); memory-only with a message where IndexedDB is blocked; practice = 2-interval "which crowd had X",
  2-down/1-up from +6 dB, level stored per voice in IndexedDB; never in exports (test checks the backup JSON).
- Missions: 8 missions (R3 §3, §5, §6, §7, §10, §11), same for everyone per ISO week, swappable before check-in;
  check-in = tried? / followed 0–10 / helped?; diary event once per week (v = 1 + round(0.4 × rating)).
Tests (tools/with-browser.sh): ex_b_tutorial.py [--miss] [--real] (Echo 21.6 s, Voices 30.2 s, Seek 10.7 s to
playing correctly, fixture world), ex_b_layout.py (136/136 at 360×640 light/dark, 390×844, 1366×768 dark),
ex_b_own.py (21/21 incl. sandboxed srcdoc), ex_b_map.py (venue "Also here" sets).
Open: index.html lacks js/ex/missions.js and voices-own.js until build-index reruns (asked); my test pages add them.

## 2026-11-26 20:18 UTC — fix round 1 (docs/dev/reviews/FIX-ROUND-1.md)
- H2 (Seek) · fixed: begin() unlocks the audio context inside the grab or key gesture and starts the live scene only
  once the context runs; a release when no sound was playing (never started, stopped mid-search by a context change,
  or the context not running at release) is not scored: the same scene starts over with "The sound didn't play, so
  that search does not count"; ES.audio.ctx.onState stops a running scene when the context leaves 'running'; the
  preview and the replays say when they did not play. Test: tests/e2e/ex_b_sound.py 12/12 (4 fail on the previous code).
- C08 · fixed: "That bet is untested as far as we found." (no check-in claim). A measure would need hearings-until-
  known per cast voice (game.cast; suggested to the game in requests.md).
- C09 · fixed: Echo's why, tip and cards: context restores words in everyday sentences; names and numbers get no help.
- C17 · fixed: Seek's why uses the review's rewrite. C32 · fixed: card "turn the listener on screen"; "self-set
  thresholds improved by about 3 dB" (also in the turn30 mission). C23 · fixed: the ~10-minute voice and the
  pitch-and-size result reworded in Voices (tip, why, cards) and the newvoice mission. C37 · fixed: the card offers
  recording only when the voices-own screen is in the build ("stays on your device").
- SHIMs removed: Seek uses meta.preview only and the engine's spatial/seed; the Voices tutorial uses
  learner.noteMet; Echo's hold and Seek's DOM shims were already gone.
- M7 (pause replays) · not applicable to Seek: the voice repeats by design and a pause only stops the scene.
- index.html regenerated locally with node tools/build-index.mjs before the browser runs (left for the shell to commit).
- Runs after the fixes: ex_b_tutorial 58/58, ex_b_layout --quick 62/62, ex_b_own 21/21, ex_b_map 15/15, ex_b_sound 12/12.

## 2026-11-27 00:14 UTC — fix round 2 (docs/dev/reviews/FIX-ROUND-2.md)
- FRESH-B C2 (Seek scoring) · fixed: the tutorial, the help and every search prompt state the rule ("stop with the
  voice inside your ring (within N m), then tap its word; a scene counts when both are right"); the ring around your
  dot is drawn stronger; feedback marks the two parts separately ("Found ✓ · Named ✕", data-found/data-named); a
  location miss says how far the voice was and what radius counts; Results adds "Found the spot in a of n · named
  the word in b of n · both in c" (results:news). Tutorial captions say the practice scene starts over (three tries).
- ST-12 · fixed: a meeting never plays a call-sign phrase (manifest tag callsign); it plays the voice's intro, then
  one sentence or phrase (Node check: 38 cast voices, 0 call-sign clips, 4–13 s) and offers only the new name.
- P10 · fixed: Seek card and the turn30 mission say "could follow the talker with the noise about 3 dB louder".
- A3 · fixed: Home's mission link is a secondary button (≥ 44 px; layout test checks it).
- A7 · fixed: in short portrait screens Echo's picture stays in the tutorial; in feedback (3 questions or tutorial)
  it gives way to the words, which sit right above the marked keys (no empty band; fits() now flags bands).
- A1 · checked at 640×360 with the shell's working-tree landscape rules: Echo and Voices fit in every state; Seek
  gets a wider room (two equal columns) and keeps its reveal beside the feedback. ex_b_layout now runs 640×360.
- Voices tutorial · the meet steps say how to learn a voice (pitch, pace, voice quality; hear it again after the
  name); meet prompts say how long to listen ("Listen for about N s, then tap the name").
- Echo tutorial · each step plays a new message (practice steps never repeat the example's; Try again draws anew);
  tested in ex_b_tutorial ("every tutorial step plays a new message").
- Seek "finger" · device-neutral: "press on your dot (marked “you”) and drag"; keyboard line kept in the tutorial.
- Voices repeats · not reproduced on current data (40 simulated players × 3 sets: no voice met twice, no unmet voice
  offered). "You now know N voices" under "New voice" lines is game copy (js/game/record.js): request to game.
- Voices answer position · no bias: 1,785 two-name who trials 886/899 (χ² 0.09, df 1); four names 76/79/90/100
  (χ² 4.18, df 3). The tutorial's who step puts the answer second on purpose (practice answers in new keys).
- Runs: ex_b_tutorial 61/61 (also --miss 68/68, --real echo 18/18), ex_b_layout --quick 99/99, ex_b_map 15/15,
  ex_b_own 21/21, ex_b_sound 12/12; unit 220/220.

## 2026-12-03 14:59 UTC — 1.0.1 M0 (builder m0-app; contract M0.3, M0.5)
- Replays (M0.5): Echo and Voices put "Again, with the words" first (Echo's "Again, in the noise" and quiet Voices'
  "<name> again" were that sound); Voices who keeps the compare replays after it (auto [0, picked]); Voices find:
  with-words, then the voice alone (auto [1, 0]: "Hear <name> alone, then the crowd again with the words.").
- Claims (M0.3): the Voices bet and Help say "across a cast of up to six" (a player meets at most the cast dial's
  largest size; number from the engine's maxMet()); Help hides the clip-length dial and the tutorial's closing caption
  drops "the clips shorter" while the build has no single-word clips; the "Pitch and size together" card cites Darwin
  2003 directly (R10 §2).
- Runs: `--only=ex_b`: ex_b_tutorial 61/61 (one earlier run timed out on a key click while the 2-core box also ran
  the simulation; passed on re-run), ex_b_layout --quick 99/99, ex_b_map 15/15, ex_b_own 21/21, ex_b_sound 12/12.

## 2026-12-03 17:50 UTC — m12-ui: Echo and Seek for 1.1 (builder m12-ui, brief docs/dev/briefs/m12-ui.md)
- Echo: Help says the noise is a fresh mix for every message (babble, a synthetic noise, a café or party recording)
  and has rows for D9's Loudness moves (up to 15 dB; 6 dB while the message is faster than normal) and Uneven pace
  (up to ±35 %; ±20 % while faster), from js/engine/dials.js LIMITS; the wait now runs to 20 s (B5), and the shell's
  trial view no longer cuts waits at 15 s. The cards are added through ES.ex.strategies.add (now present).
- Seek: its own flow.start also gets the planner's role, check and family (B1).
- Tests: tests/e2e/ex_b_layout.py expects '1 s → 20 s', 'none → 15 dB' and 'none → ±35 %' in Echo's Help
  (m2-items 17:13). Runs (shared tree after the M3 merge): ex_b_tutorial 61/61, ex_b_layout --quick 99/99,
  ex_b_map 15/15, ex_b_own 21/21, ex_b_sound 12/12.

## 2026-12-03 19:12 UTC — m6-seek: Seek Trace (plan D8; brief docs/dev/briefs/m6-seek.md)
What changed (CONTRACTS-v1.1 §10 D8; R10 §4, Whitton 2017):
- Trace board, the new main game (js/ex/seek-trace.js): put a finger on the start ring and slide; the live scene plays a
  voice in a crowd at the board's ceiling on the hidden path and fainter away from it; the board ends at the path's end,
  at its time limit (25 s + 3 s per m, 45–150 s) or on "Show the path"; then the reveal (path, its 1.5-m clear band, your
  trail) and what the ratchet does next. Nothing on screen moves while the sound plays except your finger dot and trail;
  no progress or timer shows. Lifting pauses (sound fades, clock stops); a touch at the trail's end goes on; a touch
  elsewhere does not. Keys: arrows (Shift ×3), the first one starts. No sound → the clock never starts; the sound stopping
  pauses the board. Playtest builds log frame and input timing per board (frames, where 'seek-trace', with `input`).
- Engine (js/engine/items/seek.js, ES.engine.items.seek.trace; make() unchanged): paths with 0–6 corners (segments
  4.2–8 m, turns 50–125°, parts that do not meet ≥ 4.2 m apart; 0 failures in 14,000 draws); the clarity law (ceiling on
  the path, −15 dB by 3 m, logarithmic with d0 0.4 m; from the 9th board about a third of boards are 'muffle': low-pass
  8 kHz → 550 Hz and −6 dB); the tracker (error time-weighted, capped at 5 m a sample; progress within 1.5 m in steps
  ≤ 2 m, so a jump ahead does not count; finished within 0.8 m of the end; paused time excluded); the ratchet (start
  +9 dB and 1 corner; −2 dB per finished board while above +3 dB, then −1 dB, floor −20 dB; a corner every 4 finished
  boards up to 6); ours: a catch (3 unfinished in a row → +2 dB, top +12 dB), a stall rule (10 boards without a new
  lowest level → the next 3 boards have one corner fewer, or a 4.5-m band on one-corner paths, and the player is told
  why), a yardstick board as the 3rd board and every 8th after (+6 dB, 3 corners, level cue; the clean meter); the
  record learner.state.trace.seek (clean/load/save, merges by `at`), meter() (median error of the last 5 boards,
  yardstick first and now), board() (a talker's playlist ≤ 40 s / 16 clips against a seated crowd of 3–6 talkers reading
  their own clip lists, 24-s loop, the player's pack phase), spec() (the trial row: focus 'ceil', level = ceiling).
- Live scene (js/audio/live.js): target playlists, bed kind 'seats', bed.loopSec, the balanced mix (constant total power,
  target centred; mix(snrDb, lpHz)), mute(), prepare(), start() again after stop(). Search scenes build identical
  samples: 5 configurations (babble, pink, ssn + hrtf, rev, mod) compared with the 1.0 code through a stub context.
- Module (js/ex/seek.js): two games. A mixed set traces first (n − ⌊n/3⌋ boards); each finished board earns one of ⌊n/3⌋
  search scenes and unearned slots become boards (tracing bought time for the sub-games in the study). Search only:
  plan.board 'search', venue pins, focus, hints, overnight/fresh/check sets, Free mode's hand-set dials; plan.board
  'trace' traces only. The practice line before the first board ever (0 corners, +12 dB, 3 tries); the search practice
  before the first search ever. One board = one trial of today's amount (dose.note). Results: "Trace: finished b of n
  boards · on average x m from the path · next: …" plus the Search line; the stall reason when it happens. set:done copies
  the record into the log entry (`trace: {b, f, err, y, ceil, k, st}`), adds Seek time for Seek weeks, raises a milestone
  at 0, −3 … −18 dB. Help: both games, the ratchet's numbers from the code, the meter now, the study (median 35 h in
  30–60-minute sittings over eight weeks; ≈ 25 % / 1.5 dB in sentences vs ≈ 4 %; not single words; gone two months
  after; tracing gains predicted gains) and that 1.0's Seek copied only its search part. Seek weeks (opt-in): 1 h, 2 h or
  3.5 h a week (the study's goal), "Start a Seek sitting" (6, 9 or 12 sets, about 20/30/40 min), weekly totals only.
  M.meter() for the game, M.homeCard() for Home (null unless Seek weeks are on). Tutorial: 4 captions for both games.
Tests: `node tests/unit/run.mjs seek-trace` 11/11 (paths, near(), the law, the tracker, the ratchet with catch, stall
and yardsticks, the record, boards on the fixture world, a simulated tracer settling near its threshold, the live
helpers); all units 373/374 (the failure: game-m0's in-progress six-voice test). Browser: tests/e2e/ex_b_trace.py 39/39
(practice, the law at 2 m, the balanced mix, the ratchet, the trial record and today's amount, touch with lift and
resume, the earned search scene, Results, the log entry, playtest frames, Help, Seek weeks, desktop keys, "Show the
path", fits at 360×640 and 1366×768); ex_b_tutorial 59/59 and seek --miss 27/27 (Seek's part now traces), ex_b_sound
12/12 and ex_b_map 15/15 (Search-only sets), ex_b_layout --quick 99/99, ex_b_own 21/21; audio suite 94/95 (the
failure: render-live's 30-ms timing check at 30.9 ms under load 3.3; the live scene checks pass). Measured (real data,
http, 4× CPU throttling): the first board's 84 clips prepare in 0.9 s while its prompt shows; the sound starts 40–100 ms
after the touch.
Open: requests 18:53 (shell: commit index.html with seek-trace.js, run_all STANDALONE ex_b_trace.py, Home card, learner
merge rule `trace`; m4-engine: learner CLEAN `trace`, Seek's plateau counting n − trace.b; game: Seek's meter) and 19:12
(m4-ui: the fixture pack gate). A fresh-agent two-minute test of Seek is the lead's M6 check. Decisions for the lead's
DECISIONS.md: the law (15 dB by 3 m, d0 0.4 m), the ratchet steps, the catch and stall rules, yardstick 3rd and every
8th, ⌊n/3⌋ earned search scenes, the balanced mix, the 24-s seated bed, a board = one trial of the day's amount.

## 2026-12-03 19:24 UTC — m4-ui: views for M4 (brief docs/dev/briefs/m4-ui.md)
- Voices: prompts say "type" in typed rounds ("Who is talking? Type the name.", "…and type the word … said").
- Echo typed rounds use one labelled line per question (question.typeLayout 'each', the shell's answer box).
- ex_b_common.answer waits until the answers have been open ~650 ms (a faster tap is set aside, M4 A7).

## 2026-12-03 20:25 UTC — fix-1 (brief docs/dev/briefs/fix-1.md; js/ex/** for this task)
- Seek Trace: the finger is mapped through the field's transform as it is at each move (js/ex/seek-trace.js
  pointermove), not the one taken when the finger came down: the status line shrinks from two lines to one as the sound
  starts and the page centres its content, so the board moved about 9 px and the dot sat about 0.6 m off the finger
  (ex_b_trace's "2 m off the path" check read 2.4–2.6 m, on HEAD too). Polish left: keep the status line's height
  steady so the board does not move at all at the start.
- Seek weeks: a sitting's minutes come from the planner's budget (setTrials × secPerTrial, now 6 × 45 s): 6, 9 or 12
  sets ≈ 25, 40 or 55 min (was 20/30/40 at 3.5 min a set), within the study's 30–60-minute sittings.
- Voices: a comment brought up to D5 (the cast texts already read maxMet(): the whole cast).
- tests/e2e/ex_b_common.py: the fixture world's packs count as loaded (requests 19:12 UTC), so the D1 gate never waits
  for audio/pack-core.js; answer() waits ~500 ms (R8 floor 400 ms). ex_b_trace.py joins run_all's ex_b group.
- Runs: ex_b_tutorial, ex_b_layout --quick, ex_b_map, ex_b_own, ex_b_sound pass; ex_b_trace 44/44 after the fix.
- 2026-12-03 21:05 UTC — Seek weeks' Home card: the line under the "Seek weeks" heading drops its own "Seek weeks:" prefix.

## 2026-12-03 23:59 UTC — fix-2 (brief docs/dev/briefs/fix-2.md; lead's list E)
- Seek (11b625b): js/ex/seek-scene.js prepares a scene while it is on screen (a grab starts the sound at once); the
  "Up close, in the noise" replay plays a real babble of the crowd's talkers in its style. tests/e2e/ex_b_crowd.py
  (new, 17/17; 4x CPU): prepare 510 ms cold (1.0: 214), later median 144 ms, start ≤ 25 ms once prepared.
- Voices (a703ce5): own-voices practice bar splits "level" (gives way) from its value (kept whole).
- Runs: ex_b_tutorial, ex_b_own, ex_b_trace 44/44, ex_b_layout --quick, ex_b_map, ex_b_sound pass.

## 2026-12-04 02:36 UTC — fix3-ui (brief docs/dev/briefs/fix3-ui.md)
- Seek: tutorial with a marked example (ES.ex._seekTrace.example: the voice on the path, 2.5 m off, back on; picture
  and words change only in silences), how a board ends, finger/mouse/keys wording; Trace: "Hear the voice alone
  (optional)" with a playing state, a 1-s-step time bar while tracing, "1 corner: the path turns once", status not a
  live region (announced before and after the sound), a press on the dot takes over from the keys, keyboard pause
  text, honest results (share of time in the band), practice not counted (api.practice) and "Start the set" after an
  unfinished practice. Engine (js/engine/items/seek.js): loaded packs only (clipOk via data.packOk), progress only
  inside the band (ride/back rules), practice line 5–7.5 m in 40 s, R14 search scenes (cohort decoys, cue answers,
  crossed preview). Echo: "Which name did you hear?", sound-alike wording. Voices: the first two voices ≥ 40 Hz apart.
  voices-own: 44 px consent row.
- Measured: Echo's first scored trial 35.8 s (machine); Seek's first scored board 21.2 s after the tutorial opens
  (immediate taps, the practice traced in 7 s).

## 2026-12-04 09:26 UTC — fix4-ui (brief docs/dev/briefs/fix4-ui.md)
- Seek (FRESH-C 2, 4, 12): the board's button reads "Give up and show the path" (aria: counts as not finished, or
  practice: not counted); Help opens on the game on screen (Trace, the main game, when none is: goal, Trace part,
  tips, bet, then Search's dials and why; Search first during a Search scene); Trace boards and Search scenes enter
  'feedback' before they are recorded, so the bar and heading show the board just played, not the next one.
- 10:02 UTC — fix4-ui, lead's items from docs/dev/reviews/RV11b-code.md: H1b js/ex/voices.js clipBy and meetClips
  draw through ES.engine.items.data.drawableOf (packs that are in now), so a meet trial's introduction and the "Compare"
  replays never start a pack load between trials (a first-day meet keeps the engine's own clip and adds only loaded
  ones); L2b js/ex/voices-own.js maskerPool the same. tests/unit/ex-voices-packs (2; with the old code: 59 clips
  outside the gate's packs on a first day); tests/e2e/shell_packs.py part fresh_sets (each exercise in a fresh page,
  Voices also on a first day).
