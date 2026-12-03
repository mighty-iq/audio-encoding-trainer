#!/usr/bin/env python3
"""Render the player guide to docs/Earshot-Guide.pdf and check it.

    tools/with-browser.sh python3 tools/build-pdf.py [--png DIR] [--force] [--pages-url URL] [--repo-url URL]
    python3 tools/build-pdf.py --facts          (only check the guide's numbers against the code; no browser)

1. Opens docs/guide/guide.html in headless Chromium (Playwright) with print media, waits for its fonts and images,
   and checks the layout: missing images, internal links without a target, elements wider than the page.
2. Pass 1 prints the PDF; the page of every link target (the PDF's named destinations, one per #id the guide links
   to) fills the contents and the "page N" references; pass 2 prints again, and passes repeat (at most 4) until no
   number moves.
3. Checks the PDF: every external URL of the guide is a clickable link annotation, internal links are destinations,
   no link points at a file:// address, only Archivo and JetBrains Mono are embedded (a fallback font means a glyph
   the subsets lack), the page count is in PAGES_OK. Then writes the metadata with pikepdf (document info and XMP):
   title, author "the Chimera community", subject, keywords, creator, UTC dates; nothing else names anyone.
4. --png DIR rasterises every page (pdftoppm, 60 dpi) for looking at the layout.
5. FACTS: the numbers the guide states, each tied to the code line it comes from; --facts prints file:line for each
   and fails when a pattern no longer matches (the code changed: update the guide and the pattern together).
--pages-url / --repo-url fill the guide's "where to play" links (left as plain words when not given, so no
address is printed by accident). Runs Chromium: hold a browser slot (tools/with-browser.sh). MIT licence."""
import os
ORIG_TZ = os.environ.get('TZ', '')   # kept only to search the PDF for it (privacy_scan); never printed
os.environ['TZ'] = 'UTC'   # the container keeps a private time zone; dates in the PDF are UTC
import datetime
import json
import pathlib
import re
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
HTML = ROOT / 'docs' / 'guide' / 'guide.html'
PDF = ROOT / 'docs' / 'Earshot-Guide.pdf'
PAGES_OK = (24, 48)
FONTS_OK = ('Archivo', 'JetBrainsMono')
META = {
    'title': 'Earshot — player guide',
    'author': 'the Chimera community',
    'subject': 'What Earshot trains, how to train with it, how it measures carry-over, and the research behind each choice.',
    'keywords': 'Earshot, listening, speech in noise, cocktail party, perceptual learning, auditory training, Chimera',
    'creator': 'tools/build-pdf.py (Chromium via Playwright)',
}

# (what the guide says, file, regex that must match the code). --facts prints the file:line of each.
FACTS = [
    ('edge trials aim at about 72 % right', 'js/engine/dials.js', r"target: 0\.72"),
    ('anchors about 90 %, warm-ups about 85 %, floor 65 %', 'js/engine/dials.js', r"anchor: 0\.9, warm: 0\.85, floor: 0\.65"),
    ('Crowd: the voice you follow vs the others +12 dB down to its delivery limit (0 dB), starts at +8 dB', 'js/engine/dials.js', r"cont\('tmr', 'The voice you follow vs the others', 'dB', -15, 12, 0\.5, -1, \{ start: 8"),
    ('Crowd: 1 to 3 other voices', 'js/engine/dials.js', r"\[1, 2, 3\], \['1 other voice', '2 other voices', '3 other voices'\]"),
    ('Crowd: similarity other sex .. near-twin', 'js/engine/dials.js', r"\['other sex', 'same sex', 'same sex, similar pitch', 'near-twin voice'\]"),
    ('Crowd: separation 90 deg .. same place, headphones only', 'js/engine/dials.js', r"\[90, 45, 30, 20, 15, 10, 5, 0\].*\n.*requires: 'headphones'"),
    ('Far: distance 1 to 30 m in 11 steps', 'js/engine/dials.js', r"\[1, 1\.5, 2, 3, 4, 6, 8, 11, 16, 22, 30\]"),
    ('Far: echo 0.3 to 3.0 s', 'js/engine/dials.js', r"\[0\.3, 0\.45, 0\.6, 0\.8, 1\.0, 1\.3, 1\.7, 2\.2, 3\.0\]"),
    ('Far: room noise -6 to +30 dB, starts at +24 dB', 'js/engine/dials.js', r"cont\('noise', 'Room noise \(speech vs noise\)', 'dB', -6, 30, 1, -1, \{ start: 24"),
    ('Strange: other-language model voices, an easier voice in quiet .. the hardest at -3 dB', 'js/engine/dials.js', r"'an easier accented voice, quiet', 'an easier accented voice, \+10 dB', 'a harder accented voice, \+10 dB', 'a harder accented voice, \+6 dB',\s*\n\s*'the hardest accented voices, \+6 dB', 'the hardest accented voices, \+3 dB', 'the hardest accented voices, 0 dB', 'the hardest accented voices, −3 dB',"),
    ('Strange: accent tiers = how hard a speech recogniser found the voice; other-language models reading English', 'js/engine/dials.js', r"tiers rank how hard a voice is to understand \(recogniser accuracy at 0 dB\), not how strong its accent is;\s*\n\s*// the voices are other-language models reading English"),
    ('Strange: prompt names a voice from another-language model reading English; synthetic voices labelled', 'js/ex/strange.js', r"var label = m\.synthetic === true \? 'synthetic voice'"),
    ('Strange: phone 300-3400 Hz clear .. 700-2200 Hz +3 dB', 'js/engine/dials.js', r"\{ lo: 300, hi: 3400, snr: null \}.*\n.*\{ lo: 700, hi: 2200, snr: 3 \}"),
    ('Repair: word lost 30 .. 100 %', 'js/engine/dials.js', r"ord\('gap', 'Word lost', '%', \[0\.3, 0\.45, 0\.6, 0\.75, 0\.9, 1\.0\]"),
    ('Repair: sentence kept whole .. 50 %', 'js/engine/dials.js', r"\['whole sentence', '75 % kept', '65 % kept', '55 % kept', '50 % kept'\]"),
    ('Echo: speech vs noise -8 .. +20 dB, starts +15', 'js/engine/dials.js', r"cont\('snr', 'Speech vs noise', 'dB', -8, 20, 0\.5, -1, \{ start: 15"),
    ('Seek: voice vs noise up close -12 .. +15 dB; 0 .. 4 decoys; pause 1 .. 4 s', 'js/engine/dials.js', r"cont\('snr', 'Voice vs noise \(up close\)', 'dB', -12, 15[\s\S]*\['none', '1 decoy', '2 decoys', '3 decoys', '4 decoys'\][\s\S]*\['1 s', '1\.5 s', '2\.2 s', '3 s', '4 s'\]"),
    ('Voices: 2 .. 6 voices; mixed .. similar pitch; -6 .. +30 dB (clip length not listed: hidden while no single-word clips)', 'js/engine/dials.js', r"\['2 voices', '3 voices', '4 voices', '5 voices', '6 voices'\][\s\S]*\['mixed', 'same sex', 'same sex, similar pitch'\][\s\S]*cont\('snr', 'Speech vs noise', 'dB', -6, 30"),
    ('set lengths: Crowd 24, Far 20, Strange 20, Repair 22, Echo 10, Seek 6, Voices 22', 'js/engine/dials.js', r"crowd: \{[^}]*setTrials: 24[\s\S]*far: \{[^}]*setTrials: 20[\s\S]*strange: \{[^}]*setTrials: 20[\s\S]*repair: \{[^}]*setTrials: 22[\s\S]*echo: \{[^}]*setTrials: 10[\s\S]*seek: \{[^}]*setTrials: 6[\s\S]*voices: \{[^}]*setTrials: 22"),
    ('default exercise weights, relative (Table 4), Conversation 12', 'js/engine/planner.js', r"var W = \{ crowd: 0\.20, repair: 0\.12, seek: 0\.08, far: 0\.22, strange: 0\.18, echo: 0\.12, voices: 0\.08, conversation: 0\.12 \};"),
    ('Conversation weighs as much as Repair and Echo and joins from a player\'s second day', 'js/engine/planner.js', r"weighs\s*\n?\s*as much as Repair and Echo, and joins from a player's second day"),
    ('sleep note from the fourth session of a day', 'js/engine/planner.js', r"if \(today >= 3\) notes\.push"),
    ('fresh ears after 2 or more days away', 'js/engine/planner.js', r"if \(away < 2\) return null"),
    ('session lengths 10, 15, 20, 30 min', 'js/ui/screens/settings.js', r"var LENGTHS = \[10, 15, 20, 30\]"),
    ('mode texts (Edge, Path, Variety, Focus 60 %, Free)', 'js/ui/screens/settings.js', r"\['focus', 'Focus', 'Spends 60 % of the time on your hardest situation\.'"),
    ('weekly ring: 4 or 5 sessions a week is a good rhythm', 'js/ui/widgets.js', r"RING_SEGMENTS = 5, GOOD_RHYTHM = \[4, 5\]"),
    ('anchor every 4th-5th trial and after two misses in a row', 'js/engine/controller.js', r"\(set\.sinceAnchor \|\| 0\) >= \(set\.anchorGap \|\| 4\) \|\| \(set\.misses \|\| 0\) >= 2"),
    ('focus dial chosen by learning progress, 20 % exploration', 'js/engine/controller.js', r"if \(cands\.length === 1 \|\| rng\.next\(\) < 0\.2\) return"),
    ('Path: 5 in a row fully right or 80 % of the last 15; back one step after 15 trials under 50 %', 'js/engine/path.js', r"ps\.run >= 5 \|\| \(ps\.hist\.length >= 15 && mean >= 0\.8\)[\s\S]*ps\.n >= 15 && mean < 0\.5"),
    ('plateau: at most one change every 3 sessions', 'js/engine/plateau.js', r"all\.length - pl\.at < 3\) return null"),
    ('headphone check: 6 rounds, pass at 5', 'js/lab/hpcheck.js', r"N: 6, PASS: 5"),
    ('Matrix: 20 sentences, about 3 min, run SD 0.6 dB', 'js/lab/probes.js', r"id: 'matrix', name: 'Matrix', distance: 'near–mid', reach: 'close to training', minutes: 3, core: true, proc: 'matrix-1', n: 20,\s*\n\s*unit: 'dB', better: -1, sigmaW: 0\.6"),
    ('Digits: 24 triplets, 2.5 min, run SD 0.9 dB, 2 dB steps', 'js/lab/probes.js', r"id: 'digits', name: 'Digits', distance: 'mid', reach: 'a step from training', minutes: 2\.5, core: true, proc: 'digits-1', n: 24,\s*\n\s*unit: 'dB', better: -1, sigmaW: 0\.9"),
    ('Two voices: 24 trials, 2.5 min, run SD 1.8 dB', 'js/lab/probes.js', r"id: 'twovoices', name: 'Two voices', distance: 'mid', reach: 'a step from training', minutes: 2\.5, core: true, proc: 'twovoices-1', n: 24,\s*\n\s*unit: 'dB', better: -1, sigmaW: 1\.8"),
    ('Rooms: 12 sentences, 2 min', 'js/lab/probes-more.js', r"id: 'rooms', name: 'Rooms', distance: 'mid', reach: 'a step from training', minutes: 2, core: false, proc: 'rooms-1', n: 12"),
    ('New voice: 16 sentences, 2.5 min', 'js/lab/probes-more.js', r"id: 'newvoice', name: 'New voice', distance: 'mid', reach: 'a step from training', minutes: 2\.5, core: false, proc: 'newvoice-1', n: 16"),
    ('Story: one passage at +3 dB, 2 min, far from training', 'js/lab/probes-more.js', r"id: 'story', name: 'Story', distance: 'far', reach: 'far from training', minutes: 2, core: false, proc: 'story-1', n: 1, snr: 3"),
    ('Story: a short story (about 40 seconds) in a busy restaurant, then five questions', 'js/lab/probes-more.js', r"short: 'A short story \(about 40 seconds\) in a busy restaurant, then five questions\.'"),
    ('Diary: five items, 1 min', 'js/lab/probes-more.js', r"id: 'diary', name: 'Diary', distance: 'far', reach: 'everyday life', minutes: 1"),
    ('no verdict before a measured run 5 days after the baseline', 'js/lab/stats.js', r"minDays = o\.minDays != null \? o\.minDays : 5"),
    ('twelve venues on three lines', 'js/game/data.js', r"Night out: twelve venues"),
    ('weekly night out: four stops, six trials each', 'js/game/weekly.js', r"four stops\s*\n?\s*\(Crowd, Far, Strange voices, Repair\) in a seeded order, each at a seeded venue, six trials per stop"),
    ('a cast card turns known after 3 identifications', 'js/game/cast.js', r"KNOWN_AT = 3"),
    ('milestones from at least 6 updates of a dial', 'js/game/milestones.js', r"var MIN_N = 6;"),
    ('own voices: up to 20 s, 16 kHz mono, IndexedDB on the device', 'js/ex/voices-own.js', r"var DB = 'earshot-own', SR = 16000, MAX_S = 20"),
    ('app version 1.1.0', 'js/core/ns.js', r"ES\.VERSION = '1\.1\.0'"),
    ('Far rooms: small 5 m to a hall 38 m long; the talker fits the room', 'js/engine/dials.js', r"small 5 m, medium 10 m, large 22 m, hall 38 m long"),
    ('Crowd cue types widen with variety: call sign, voice preview, location; onset jitter', 'js/engine/items/crowd.js', r"cue types \(call sign, voice preview, location\) and onset jitter"),
    ('Echo: two or three questions after a pause', 'js/engine/items/echo.js', r"a pause, then 2–3 questions"),
    ('Seek: a field 20 m across (10 m per unit, -1..1)', 'js/ex/seek-scene.js', r"var M_PER_UNIT = 10"),
    ('tutorial: caption, worked example with labelled foils, practice; wrong practice answer gets a new try; ends with the Chimera link', 'js/ui/tutorial.js', r"A wrong practice answer offers \"Try again\" with a new trial of the same step"),
    ('overnight check: first session of a calendar day only', 'js/engine/planner.js', r"only the first session of a calendar day opens with it"),
    ('diary: five items, 1 (very hard) to 5 (very easy)', 'js/lab/probes-more.js', r"var SCALE = \['very hard', 'hard', 'mixed', 'easy', 'very easy'\]"),
    ('missions: eight, same for everyone per ISO week, swappable, 20-second check-in (tried, 0-10, helped)', 'js/ex/missions.js', r"one real-world listening task a week and a 20-second check-in\s*\n\s*\(did you try it, how much of the talk you followed 0–10, did the trick help\)"),
    ('three venues open from the start: cafe, lecture hall, phone line', 'js/game/venues.js', r"Three venues are open from the start"),
    ('weekly night out: first complete run is the card; weekly trials never teach the learner', 'js/game/weekly.js', r"The first complete run of a week is that week's card; later runs are practice[\s\S]*Weekly trials never teach the learner"),
    ('pool file: random id, relative days, no name/device/locale/time zone unless ticked, UTC export date', 'js/lab/export.js', r"pooled\(opts\): the community format: a random pooling id, no name unless opts\.nickname"),
    ('backups: own-voice recordings never included; damaged files refused whole', 'js/lab/export.js', r"own-voice\s+recordings live in IndexedDB and are never included[\s\S]*a file with any damaged value is refused whole"),
    ('the first three items of a new condition are warm-ups that do not move its level', 'js/engine/learner.js', r"var newCond = c\.n < 3 && !\(trial\.meta && trial\.meta\.task === 'meet'\); // first items of a condition"),
    ('Voices: a wrong "who" answer plays the right voice, then the picked one', 'docs/dev/DECISIONS.md', r"a 'who' miss auto-plays the right voice then the picked one"),
    ('own voices: name and consent tick; record where allowed, or import a file', 'docs/dev/DECISIONS.md', r"Voices from your life: name \+ consent tick required; record \(≤ 20 s\) only where the permissions policy allows the microphone"),
    # fix round 2
    ('first sessions: up to three exercises not yet played open a sitting in Edge, Path and Variety', 'js/engine/planner.js', r"intro = avail\.filter\(function \(ex\) \{ return !pl\[ex\]; \}\)[^\n]*\.slice\(0, maxEx\);"),
    ('a session counts once it has an answered trial', 'js/engine/planner.js', r"Sessions that count: at least one answered trial"),
    ('foils from answers the player\'s own voice pool can reach', 'docs/dev/progress/engine.md', r"ST-03 fixed: foils from the reachable answers \(X\.reach/slotDist\) in Crowd, Far, Strange, Repair, Seek, Voices,\s*\n\s*Echo"),
    ('tutorial: a Skip button in the header', 'js/ui/tutorial.js', r"'data-skip-tutorial': ''[^\n]*'Skip'\);"),
    ('Far: then tap what you heard in the second phrase', 'js/ex/far.js', r"then tap what you heard in the second"),
    ('Seek: found within 1.15 x target size (10 m per unit): 0.22 -> 2.5 m, 0.08 -> 0.9 m', 'js/engine/dials.js', r"ord\('size', 'Target size', '', \[0\.22, 0\.17, 0\.13, 0\.1, 0\.08\]"),
    ('Seek: the scorer counts a stop within 1.15 x the target radius', 'js/engine/score.js', r"ok = Math\.sqrt\(dx \* dx \+ dy \* dy\) <= sl\.answer\.r \* 1\.15;"),
    ('Voices meet: intro plus one more clip, then tap the name (one key)', 'js/ex/voices.js', r"Two at most, so an introduction lasts about 4–8 s\.[\s\S]*' Listen for about ' \+ Math\.max\(2, Math\.round\(t\.audio\.dur \|\| 0\)\) \+ ' s, then tap the name\.'"),
    ('Lab: likely range = where the true change lies, 90 % sure', 'js/lab/screen-report.js', r"The likely range is where the true change lies, 90\\u00a0% sure\."),
    ('Lab: verdict names (A clear gain, Likely a gain, Not yet clear, Below your baseline)', 'js/lab/screen-report.js', r"var HEAD = \{ clear: 'A clear gain', likely: 'Likely a gain', unclear: 'Not yet clear', lower: 'Below your baseline',"),
    ('Lab: a run shows give or take', 'js/lab/runner.js', r"' give or take '"),
    ('Lab: Focus uses our starting guesses, not norms', 'js/lab/screen-lab.js', r"The starting guesses are ours, not norms\."),
    ('game: careful side Z = 1.28 (one-sided 90 % bound)', 'js/game/core.js', r"var Z = 1\.28;\s*// careful side: the one-sided 90 % bound of an estimate"),
    ('game: claims never beyond the hardest level tested', 'js/game/core.js', r"var careful = e\.m - d\.dir \* Z \* e\.s, capped = d\.dir \* \(careful - t\) > 0;"),
    ('map: earshot careful and never beyond the hardest level heard; "not yet" below reach; "m+" at the top', 'js/game/venues.js', r"function outOfReach\(\) \{ return 'not yet'; \}\s*\n\s*function topOfScale\(ex, d, hard\) \{\s*\n\s*var t = K\(\)\.levelText\(ex, d, hard\);\s*\n\s*if \(d\.unit === 'm'\) return t \+ '\+';"),
    ('map: earshot read at 72 % right', 'js/game/venues.js', r"the engine's model predicts 72 % right"),
    ('venue marks: bar +3 dB opens house party, house party +3 dB opens club', 'js/game/data.js', r"id: 'party', name: 'House party'[\s\S]*?opens: \{ from: 'bar', at: 3 \} \},\s*\n\s*\{ id: 'club', name: 'Club'[\s\S]*?opens: \{ from: 'party', at: 3 \} \}"),
    ('map: where to find each exercise', 'js/game/screen-map.js', r"el\('h2', null, 'Where to find each exercise'\)"),
    ('results: at most two milestones, the rest in Progress', 'js/game/ui.js', r"ms\.slice\(0, 2\)\.forEach[\s\S]*' more milestone'"),
    ('level-up lines only for levels the player was tested at', 'js/game/milestones.js', r"if \(t === null \|\| d\.dir \* \(shown - t\) > 1e-9\) return;"),
    ('PWA: install, offline, whole-version updates between sets; in-app browsers notice; never in the single file', 'js/core/pwa.js', r"single-file build inlines every script, so it never registers there[\s\S]*Updates are taken as whole versions[\s\S]*It never appears during a set"),
    ('PWA: in-app browsers Facebook, Instagram, TikTok, Snapchat, LINE, X, Discord; dismissal kept per device', 'js/core/pwa.js', r"\['Facebook',[\s\S]*\['Instagram',[\s\S]*\['TikTok',[\s\S]*\['Snapchat',[\s\S]*\['LINE',[\s\S]*\['X',[\s\S]*\['Discord',"),
    ('PWA: looks for a new version at most every 30 min', 'js/core/pwa.js', r"var CHECK_MS = 30 \* 60 \* 1000;"),
    # shell round 2
    ('Home lists Exercises: all of them by name, play a set or see how it works', 'js/ui/screens/home.js', r"\['exercises', 'Exercises', '\{n\} by name: play a set of one, or see how it works'\]"),
    ('Home counts the Exercises list ("All nine" with nine rows)', 'js/ui/screens/home.js', r"return n \? 'All ' \+ \(COUNT\[n\] \|\| String\(n\)\) : 'Every exercise';"),
    ('Exercises: Play a set in your mode, its tutorial first the first time; How it works', 'js/ui/screens/exercises.js', r"Play a set of one here; the first time, its two-minute tutorial comes first\. Your mode stays as it is\."),
    ('Exercises: nine rows incl. Conversation, Missions opens its own screen (fix-2)', 'js/ui/screens/exercises.js', r"var ORDER = \[[^\]]*'conversation'[^\]]*'missions'\];"),
    ('Free: every runnable exercise (Seek included)', 'js/ui/screens/settings-free.js', r"return \(E\(\)\.exercises \|\| \[\]\)\.filter\(function \(id\) \{ return I\.runnable\(id\)"),
    ('Path: stage and step in the bar', 'js/ui/screens/play.js', r"title\.textContent = place\.stage;[\s\S]*'Path step ' \+ place\.pos \+ ' of ' \+ place\.of"),
    ('Path: a step back has no penalty; last step: the path is complete, Switch to Edge', 'js/ui/screens/results.js', r"The path went back a step to firm it up\. No penalty[\s\S]*the path is complete\.[\s\S]*'Switch to Edge'"),
    ('Results: multi-answer sets count answers; trials fully and partly right on the line below', 'js/ui/screens/results.js', r"' answers right'\][\s\S]*' trials fully right' \+ \(T\.partial \? ', ' \+ T\.partial \+ ' partly right' : ''\)"),
    ('Results: a partly right trial gets a half-shaded mark', 'css/screens.css', r"\.glyph-row li\.is-partial \{ background: linear-gradient\(135deg, var\(--ok-wash\) 50%, var\(--surface-2\) 50%\); \}"),
    ('a set passed over with its reason (sounds, interruptions, ended before the first answer); the session goes on', 'js/ui/screens/results.js', r"ended: 'You ended it before the first answer, so nothing was counted\.',\s*\n\s*sounds: 'Its sounds could not be prepared on this device, so it was passed over\.[\s\S]*voided: 'Its trials were interrupted too often, so it was passed over\."),
    ('only sessions with an answered trial are logged', 'js/ui/session.js', r"One definition of a session \(round 2\): it holds at least one answered trial\. Only such sessions are logged;"),
    ('tutorial: a step whose sound cannot be prepared gets two tries', 'js/ui/tutorial.js', r"unplayable: a new trial, at most twice per step"),
    ('one invitation card per screen', 'js/core/chimera.js', r"a screen never\s*\n\s*shows more than one card\."),
    ('Focus: Settings shows its target with Choose; without one it trains like Edge; Home says so', 'js/ui/screens/settings.js', r"'No target yet: choose one, or run a Lab check-in\. Until then Focus trains like Edge\.'[\s\S]*'Focus aims at'[\s\S]*ES\.ui\.button\('Choose'"),
    ('Home: Focus has no target yet', 'js/ui/screens/home.js', r"'Focus has no target yet: '"),
    ('downloads: one helper for backups, Lab exports and the weekly card; viewer prompt or a normal download; Copy', 'js/core/download.js', r"the one way Earshot saves a file: backups, Lab exports \(JSON, CSV, pool file\) and the weekly\s*\n\s*card \(PNG\)[\s\S]*if nothing appeared, use Copy instead"),
    ('screen reader: a heading per trial; announces when to answer, the verdict and the feedback', 'js/ui/trialview.js', r"live region carries what a screen reader needs: when to answer, the verdict and the feedback, problems\."),
    ('screen reader: an sr-only h1 per trial', 'js/ui/screens/play.js', r"h1 = U\.el\('h1', \{ class: 'sr-only' \}\)"),
    ('sideways phones: trials and feedback fit without scrolling (640x360, 740x360)', 'docs/dev/progress/shell.md', r"shell_layout now holds 640×360 and 740×360 to the no-scroll rule"),
    # final check (docs/dev/reviews/FINAL-CHECK.md)
    ('FC-01: a rest cuts the draw weight to a fifth while rest > 0', 'js/engine/planner.js', r"if \(pl && pl\.rest > 0\) base \*= 0\.2;"),
    ('FC-01: the rest is counted down once per planned session', 'js/engine/planner.js', r"if \(pl\.rest > 0\) pl\.rest--;"),
    ('FC-02: Focus without a target plans and trains exactly like Edge', 'js/engine/planner.js', r"if \(mode === 'focus' && !E\.controller\.hasTarget\(opts\.lab, opts\.headphones === undefined \? undefined : !!opts\.headphones\)\) mode = 'edge';"),
    ('FC-02: Focus without a target picks trials like Edge', 'js/engine/controller.js', r"if \(mode === 'focus' && !hasTarget\(ctx\.lab, !!ctx\.headphones\)\) mode = 'edge';"),
    ('FC-04: the overnight re-test covers the first three trials', 'js/engine/controller.js', r"if \(set\.kind === 'overnight' && set\.hint && \(set\.i \|\| 0\) < 3"),
    ('FC-04: the overnight result is a plain count that counts toward the trend', 'js/game/returns.js', r"' right' \+ at \+ '\. It counts toward your trend\.'"),
    ('FC-04: at the hardest level of your last training day', 'js/game/returns.js', r"at = ' at the hardest level of your last training day'"),
    ('FC-05: a floored dial gets the focus now and then, at its easiest level', 'js/engine/controller.js', r"a dial whose estimate says even its easiest level is beyond the edge gets the focus now and then \(12 %; at its\s*\n\s*// easiest level, the others eased\)"),
    ('FC-06: Free on Strange voices: no dial to set, it picks its kind of voice', 'js/ui/screens/settings-free.js', r"' picks its kind of voice or level for you here; there is no dial to set\.'"),
    ('FC-07: Run SD is the literature value for the card; the trend adds a day-to-day term', 'docs/dev/progress/lab.md', r"extra day-to-day SD \(σx\) 0\.3 / 0\.4 / 0\.8 dB[\s\S]*Literature σw for the displayed 2\.77 × σ / √k: Matrix 0\.6, Digits 0\.9, Two voices 1\.8\."),
    ('FC-07: simulated Matrix run SD about 0.5 dB (0.51 true, 0.53 reported)', 'docs/dev/progress/lab.md', r"reported run SD 0\.53 vs true 0\.51 dB"),
    ('FC-10: Variety on almost every trial', 'js/ui/screens/settings.js', r"\['variety', 'Variety', 'A new talker, room or voice type on almost every trial\.'"),
    ('Strange voices bet on the Exercises card', 'js/ex/strange.js', r"card: \{ bet: 'variety that trains adapting to new voices' \}"),
    # stimuli round 2 (docs/dev/STIMULI.md is generated by tools/audio/report.py)
    ('AudioMNIST: 8 talkers, Digits check-in only', 'docs/dev/STIMULI.md', r"\| audiomnist \| probe \| 8 \| 80 \|"),
    ('CREMA-D: 8 actors, Two voices only; 81 clips, every one of the 12 texts with at least 4 actors', 'docs/dev/STIMULI.md', r"\| cremad \| probe \| 8 \| 81 \|"),
    ('CREMA-D: every text keeps at least 4 actors', 'docs/dev/STIMULI.md', r"81 stay, and\s*\n\s*every one of the 12 texts keeps at least 4 actors for Two voices\."),
    ('cast cards show the voice label (US English, a voice from a French model reading English) and synthetic or recorded', 'js/game/cast.js', r"accent: String\(vo\.label \|\| vo\.accent \|\| ''\)\.replace\(/\\s\*\\\(synthetic\\\)\\s\*/i, ''\)\.trim\(\), synthetic: !!SYNTH\[vo\.src\]"),
    ('cast card facts: synthetic or recorded voice, the label, pitch', 'js/game/screen-cast.js', r"var facts = \[c\.synthetic \? 'synthetic voice' : 'recorded voice', c\.accent, G\.cast\.pitchText\(c\.f0\)\]"),
    ('sideways phones: Echo, Voices and Seek at 640x360 (Seek keeps its reveal beside the feedback)', 'docs/dev/progress/exB.md', r"A1 · checked at 640×360 with the shell's working-tree landscape rules: Echo and Voices fit in every state; Seek\s*\n\s*gets a wider room \(two equal columns\) and keeps its reveal beside the feedback\."),
    ('Matrix words share no word or verb lemma with the British English matrix test', 'LICENSES-ASSETS.md', r"they share no word and no verb lemma with it"),
    # 1.0.1 (M0: docs/dev/CONTRACTS-v1.1.md section 2; app facts in docs/dev/requests.md, 2026-12-03 14:15 and 14:58 UTC)
    ('options appear only when the sound has ended (Echo: after its pause); replays never hide them', 'js/ui/trialview.js', r"until the trial's sound has ended \(and for Echo's question\.delayMs after it\); replays never hide them again\."),
    ('options held out of sight, space kept, until the sound ends', 'js/ui/trialview.js', r"answerBox\.classList\.add\('is-held'\);"),
    ('after a miss the with-words replay plays by itself (first unless the exercise orders it); Next stops it', 'js/ui/trialview.js', r"if \(ww >= 0 && auto\.indexOf\(ww\) < 0\) auto\.unshift\(ww\);"),
    ('after a miss the words come first, the same sound about a second later', 'js/ui/trialview.js', r"var WORDS_LEAD_MS = 1000;"),
    ('Next stays available and stops the replays', 'js/ui/trialview.js', r"WORDS_LEAD_MS; Next stays available and stops it\."),
    ('keyword trials: first replay "Again, with the words" = the same mix, words shown', 'js/engine/items/common.js', r"function withWords\(audio\) \{ return \{ label: WITH_WORDS, audio: audio, showText: true \}; \}"),
    ('Crowd: keys = again with the words, the voice you follow alone', 'js/engine/items/crowd.js', r"replays: \[C\.withWords\(audio\), \{ label: 'The voice you follow, alone', audio: alone \}\]"),
    ('Crowd: after a miss the with-words replay', 'js/ex/crowd.js', r"words: null, auto: result\.correct \? \[\] : \[0\] \}"),
    ('Far: keys = again with the words, up close', 'js/engine/items/far.js', r"replays: \[C\.withWords\(audio\), \{ label: 'Up close', audio: near \}\]"),
    ('Far: after a miss the with-words replay', 'js/ex/far.js', r"words: words, auto: result\.correct \? \[\] : \[0\] \}"),
    ('Repair: keys = again with the words, the whole sentence', 'js/engine/items/repair.js', r"replays: \[C\.withWords\(audio\), \{ label: 'The whole sentence', audio: clear \}\]"),
    ('Repair: after a miss the whole sentence first, then the broken one with its words', 'js/ex/repair.js', r"words: marked\(t\), auto: result\.correct \? \[\] : \[1, 0\] \}"),
    ('Strange: the with-words replay after every answer', 'js/ex/strange.js', r"words: words\(t\), auto: \[0\] \}"),
    ('Echo: after a miss the message again with its words', 'js/ex/echo.js', r"words: words, auto: result\.correct \? \[\] : \[0\] \}"),
    ('Voices who: after a miss the voice with its words, then the picked voice', 'js/ex/voices.js', r"auto: pi >= 0 \? \[0, pi\] : \[0\] \}"),
    ('near-twin: resampled 1.06 (-1.0 st) or 0.94 (+1.1 st), direction drawn per trial', 'js/engine/items/data.js', r"resampled by 1\.06 \(longer and lower, −1\.0\s+semitone\) or 0\.94 \(shorter and higher, \+1\.1 semitones\)\. The first twin's direction is drawn per trial"),
    ('near-twin direction: drawn from a fork of the trial seed', 'js/engine/items/data.js', r"return \(k % 2 === 0\) === up \? 0\.94 : 1\.06;"),
    ('venue scale ends at the delivery limit and reads "(top)"', 'js/game/venues.js', r"if \(lim !== null && d\.dir \* \(lim - hard\) < 0\) \{ hard = lim; top = true; \}"),
    ('Repair: every lost word in this build is the last word', 'js/engine/items/repair.js', r"1\.0 material, where every lost word is the last one"),
    ('Voices bet: getting quicker across the cast a player can meet (the whole, growing cast)', 'js/ex/voices.js', r"getting quicker at it across a cast of up to ' \+ castWord\(\)"),
    ('Voices: Help hides clip length while the build has no single-word clips', 'js/ex/voices.js', r"length: lengthVaries\(\) \? 'How much of the voice you hear: a sentence, a few words or one word\.' : false"),
    ('Rooms check-in: speech-shaped noise per run in a hall never trained', 'js/lab/probes-more.js', r"beds: \[\{ kind: 'ssn', from: 'target', db: def\.noiseDb, room: true \}\]"),
    # research numbers behind the 1.0.1 corrections (notes read in full; R10 and R12)
    ('Brungart 2001: same sex about 20, same talker about 40 points below other sex', 'docs/research/v1.1/R10-papers-read.md', r"Confirms the similarity gaps \(≈ 20 and ≈ 40 points vs a different-sex masker at negative TMRs"),
    ('Brungart 2001: no further fall below 0 dB; listeners followed the quieter voice', 'docs/research/v1.1/R10-papers-read.md', r"then plateau from 0 to −12 dB well above chance[\s\S]{0,300}attended to the quieter one"),
    ('Whitton 2017: goal 28 h, sittings of 30-60 min, median 35 h', 'docs/research/v1.1/R10-papers-read.md', r"goal 3\.5 h a week for 8 weeks \(= 28 h\); a session counted only if 30–60 min long[\s\S]{0,80}Achieved median 35 h"),
    ('Whitton 2017: about 25 % on sentences (+28.5/+21.7 %), about 1.5 dB; placebo n.s.', 'docs/research/v1.1/R10-papers-read.md', r"\+28\.5 % \(low context\) and \+21\.7 % \(high context\)[\s\S]{0,260}≈ 1\.5 dB of SRT — vs \+4\.7 % and \+4\.0 % \(n\.s\.\)"),
    ('Whitton 2017: gone at the 2-month follow-up; single words did not improve', 'docs/research/v1.1/R10-papers-read.md', r"the transfer was gone\*\*\.\s*\n- Isolated words did not improve"),
    ('Whitton 2017: side games incl. a search by ear; gain tracked tracing error', 'docs/research/v1.1/R10-papers-read.md', r"Tracing accuracy bought time for two sub-games: find an invisible target spot[\s\S]*reduction of in-game tracing error \(R = 0\.60\)"),
    ('Whitton 2017 vs Seek: a far smaller dose', 'docs/research/v1.1/R10-papers-read.md', r"Seek gets ≈ 3 minutes in a\s+sitting, roughly 15–20× less audiomotor play per week than the study"),
    ('Wright 2015: 40 written + 40 heard a day = 80 written', 'docs/research/v1.1/R12-papers-fetched.md', r"40 transcribed \+ 40 heard per day did\s+as well as 80 transcribed"),
    ('Wright 2010: 360 + 360 matched 900 a day; exposure 4 h later nothing', 'docs/research/v1.1/R12-papers-fetched.md', r"matched 900 target trials a day\*\*[\s\S]*Exposure 4 hours after practice gave nothing"),
    ('Felty 2009: frozen 57.7 % vs fresh 48.0 % (about 10 points), within one sitting', 'docs/research/v1.1/R10-papers-read.md', r"Mean accuracy 57\.7 % \(frozen\) vs 48\.0 % \(random\)[\s\S]*learned within one sitting and\s+lifts word scores by ≈ 10 points"),
    ('Cameron & Dillon 2011: nine children, about 12 weeks, in-game gain about twice the test gain', 'docs/research/v1.1/R10-papers-read.md', r"Sample: 9 children[\s\S]*≈ 12 weeks[\s\S]*in-game gains\s+were about twice the test gains"),
    ('Oberfeld 2016: one talker ahead, two others; attention predicted, memory span n.s.', 'docs/research/v1.1/R12-papers-fetched.md', r"talker straight ahead with two competing talkers at 25° left and right[\s\S]*auditory selective attention β = −0\.35[\s\S]*working memory span β = 0\.19 \(p = \.09"),
    # ---- 1.1 (CONTRACTS-v1.1; progress notes of 2026-12-03); each row: what the 1.1 guide says, where the code says it
    # chapter 1
    ('audit of 1.0: by week 4, 77-99 % of Far, Strange, Repair and Echo trials replay a heard item', 'docs/research/v1.1/R0-internal-audit.md', r"by week 4, 77–99 % of Far, Strange, Repair and Echo trials replay an item already\s*\n\s*heard"),
    ('audit of 1.0: the rhyme alone singles out the answer in 88-100 % of slots (unique share)', 'docs/research/v1.1/R0-internal-audit.md', r"\| Crowd \| 0\.88 \(76 %\) \| 0\.82 \(66 %\) \| 0\.95 \(90 %\)[\s\S]*\| Far \| 0\.85 \(71 %\) \| 0\.80 \(60 %\) \| 0\.94 \(88 %\)[\s\S]*\| Strange \| 0\.93 \(85 %\) \| 0\.77 \(59 %\) \| 1\.00 \(99 %\)[\s\S]*\| Repair \| 0\.90 \(82 %\) \| 0\.88 \(76 %\) \| 1\.00 \(100 %\)"),
    ('1.0 pools: Far 37 sentences, Echo 56 messages', 'docs/research/v1.1/R0-internal-audit.md', r"Far has 37 sentences \(14 at\s*\n\s*breadth 0\.2\), Echo 56 messages"),
    ('1.0 pool: Repair 156 sentences', 'docs/dev/PLAN-v1.1.md', r"Repair 156 → ≥ 300"),
    ('1.1 pools: Far 163, Echo 161, Repair 318 (about two to four times larger)', 'docs/dev/STIMULI.md', r"\| repair \| 324 \| 318 \|[\s\S]*\| echo \| 175 \| 161 \|[\s\S]*\| far \| 170 \| 163 \|"),
    ('Lin & Carlile 2015: a switch of place cost about 10 points, doubled confusions, 7-9 points on questions, spread over the sentence', 'docs/research/R3-cocktail-party-distance-mechanisms.md', r"A location switch cut word recall by ~10\.7 points[\s\S]{0,120}doubled masker confusions \(9\.2% → 18\.8%\) and cost 7–9 points\s*\n\s*on comprehension questions\. The cost was spread evenly across words"),
    ('Agus 2010: a noise met a few times recognised again after 16.5 days on average', 'docs/research/v1.1/R11-papers-fetched.md', r"Learned noises\s*\n?\s*were recognised again after a mean of 16\.5 days"),
    ('Wright & Sabin 2007: 360 trials a day no learning, 900 learned, even at equal totals', 'docs/research/v1.1/R10-papers-read.md', r"900/day improved \(15\.9 → 9\.9 Hz over 6 days\); 360/day did not[\s\S]{0,140}the number of\s*\n?\s*trials \*\*per day\*\* mattered"),
    ('Yund & Woods 2010: a repeated sentence list gained 2.7 dB from item learning, unique lists 0.3 dB', 'js/lab/ledger.js', r"a repeated sentence list gained 2\.7 dB from item\s*\n\s*learning, unique lists 0\.3 dB"),
    ('McAuley 2020: the target uneven cost 11 points (57 -> 46 %), the background uneven helped 11; alone about 99 % clear', 'docs/research/v1.1/R13-changing-voices.md', r"Alone, even m = 0\.75 sentences stayed ≈ 99 % intelligible[\s\S]{0,200}cut accuracy from 57 % to 46 %[\s\S]{0,80}altering the \*background\* instead raised it\s*\n?\s*from 46 % to 57 %"),
    # chapter 2
    ('a first session loads about 3.5 MB on Pages', 'docs/dev/progress/shell.md', r"3\.45 MB on the wire"),
    ('Loading sounds card with Try again or Skip this set', 'js/ui/packgate.js', r"'Skip this set'[\s\S]*'Try again'"),
    ('the rest of the packs fetched in the background after a session, never in a set', 'docs/dev/progress/shell.md', r"fetches\s*\n?\s*the rest on \{type:'fill'\}, which js/core/pwa\.js sends after a logged session or 15 s into a later visit of a player\s*\n\s*who has trained, never in a set"),
    ('first day: Far, Crowd, Strange, Seek and Voices; Repair and Echo from day 2', 'docs/dev/DECISIONS.md', r"only Far, Crowd, Strange, Seek and Voices, whose material is in the 'first' packs; Repair and Echo start on day 2"),
    ('tutorials never type or show the extra keys', 'docs/dev/progress/exA.md', r"tutorials never type or show the extra keys"),
    ('Seek sittings of 6, 9 or 12 sets (about 25, 40 or 55 min at 45 s a slot)', 'js/ex/seek.js', r"var SITTING = \{ 60: 6, 120: 9, 210: 12 \};"),
    ('a Seek slot is budgeted at 45 s; a set has 6 slots', 'js/engine/dials.js', r"seek: \{ gamma: 0\.155, slots: 2, primary: 'snr', setTrials: 6, secPerTrial: 45 \}"),
    # chapter 3: a sitting and today's amount
    ('default session 15 min', 'js/engine/planner.js', r"var minutes = opts\.minutes \|\| opts\.sessionMin \|\| 15"),
    ('at most 3 exercises a sitting; 60 for the main exercise, 40 others; Strange 80 with at least 40 answered; blocks of 8', 'js/engine/dose.js', r"var DOSE = \{ edge: 60, other: 40, accent: 80, accentScoredMin: 40, block: 8, maxEx: 3, keepDays: 40 \};"),
    ('listen-only items count for Strange voices (accent work)', 'js/engine/dose.js', r"var KIND = \{ strange: 'accent' \};"),
    ('an Echo or Conversation trial counts 2 items, a Seek trial 3 (Conversation: fix-2)', 'js/engine/dose.js', r"var UNIT = \{ echo: 2, seek: 3, conversation: 2 \};"),
    ('two rules under test: blocked-first or serial-first, 40 or 80 a day, assigned once', 'js/engine/dose.js', r"var ARMS = \{ schedule: \['blocked-first', 'serial-first'\], amount: \[40, 80\] \};"),
    ('arm 80: 80 for every exercise of the day; Strange keeps 40 answered + 40 heard', 'js/engine/dose.js', r"base = role === 'edge' \? Math\.max\(DOSE\.edge, arm\) : arm, k = kindOf\(ex\);[\s\S]{0,140}scored = Math\.max\(DOSE\.accentScoredMin, Math\.round\(base / 2\)\); total = Math\.max\(DOSE\.accent, base\)"),
    ('heard items count only on a day with scored practice of that exercise', 'js/engine/dose.js', r"Heard items count only on a day with scored practice of that exercise\."),
    ('sets alternate A B A B; unfinished exercises of the day come first', 'js/engine/planner.js', r"Exercises already started today and not yet at their amount come\s*\n\s*first \(the day's amount may span two sittings\)[\s\S]{0,300}\(A B A B\)"),
    ('the draw favours exercises not trained lately', 'js/engine/planner.js', r"w\[ex\] \* \(1 \+ 0\.25 \* daysSince\(lr, ex, now\)\)"),
    ('Today card: "Today\'s amount reached", never minutes', 'js/ui/today.js', r"marks \"Today's amount reached\"; it never counts minutes"),
    ('listen-only block: Next or End set stops it early', 'js/ui/listen.js', r"Next \(or End set\) stops it early"),
    ('plateau lever anchors: 40 trials and listen-only blocks in the next 3 sets (not accent work)', 'js/engine/plateau.js', r"if \(b\.kind === 'anchors'\) \{ pl\.anchorBoost = 40; if \(E\.dose && E\.dose\.kindOf\(ex\) !== 'accent'\) pl\.listenN = 3; \}"),
    ('Wright 2015: 40 written a day no better than control on a new talker', 'docs/research/v1.1/R12-papers-fetched.md', r"Exposure-Only and Practice \+ Silence \(40 transcribed per day\) were no better than the control"),
    ('Wright 2010: back to back works, a 15-minute gap weakens, 4 h abolishes', 'docs/research/v1.1/R12-papers-fetched.md', r"a 15-minute gap already weakens it; 4 hours abolishes it"),
    ('Reynard 2022: 4 to 39 hours played, gain unrelated to the amount', 'docs/research/v1.1/R12-papers-fetched.md', r"Playing time 4\.4 to 39 hours[\s\S]{0,140}\*\*Gain was unrelated to the amount\s*\n?\s*played\*\*"),
    # chapter 3: the edge
    ('format and movement costs in the model: six options and typed answers as learned offsets', 'js/engine/answers.js', r"zPrior: \{ six: 0\.15, type: 0\.5 \}"),
    ('word offsets from the render report shift the primary dial', 'docs/dev/progress/engine.md', r"word offsets from the render report shift the primary dial"),
    # chapter 3: stages
    ('stages: 2 training days of 40 trials; runs 5-8; switch cost 0.05 to widen, 0.10 to go back; reviews 12 % for 4 days; breadth step 0.1', 'js/engine/stage.js', r"var GATE = \{ days: 2, dayTrials: 40, runMin: 5, runMax: 8, swMax: 0\.05, swBack: 0\.10, swPrior: 0\.03, swN0: 40, swMinN: 8, swBackN: 20,\s*\n\s*flatTol: 0\.3, liveDays: 7, reviewShare: 0\.12, reviewDays: 4, breadthStep: 0\.1 \};"),
    ('a stage starts at the first set of a new day; runs not judged on day 1', 'js/engine/stage.js', r"only at the first set of a new day[\s\S]{0,200}the runs stage is not judged on its first day"),
    ('random mixing only when the level is flat or improving and the switch cost small', 'js/engine/stage.js', r"Widening\s*\n\s*\(runs → random, content variety\) happens only when the exercise's level is flat or improving and the switch cost\s*\n\s*is ≤ 0\.05; random falls back to runs when the switch cost exceeds 0\.10"),
    ('no random mix after a day that taught a new condition', 'js/engine/stage.js', r"A day that taught a new condition of an exercise plays no random-stage set of it afterwards\."),
    ('difficulty or variety rises, never both in one set', 'js/engine/stage.js', r"Difficulty or variety rises, never both\s*\n\s*in one set"),
    ('Crowd with headphones: the spatial dial in focus for whole sets while blocked (2 days)', 'js/engine/stage.js', r"Crowd with\s*\n\s*headphones holds the spatial dial as the focus for whole sets, without scene rotation, while its headphone\s*\n\s*context is in the blocked stage"),
    ('Strange: new target voices one per set, mixed after 2 training days', 'js/engine/stage.js', r"New target voices in Strange voices come one\s*\n\s*per set at first \(a talker block; Zhang, Cheng & Zhang 2021\), mixed within sets after ≥ 2 training days"),
    ('condition label above the prompt; "k of n in a row"; a new condition shown 1 s before the sound', 'js/ui/trialcue.js', r"run\.n \+ ' of ' \+ run\.len \+ ' in a row'[\s\S]*LEAD_MS = 1000|LEAD_MS = 1000[\s\S]*run\.n \+ ' of ' \+ run\.len \+ ' in a row'"),
    ('mastered after 2 days and a night; reviews in about 12 % of new runs over 4 training days, marked review', 'docs/dev/progress/engine.md', r"it then\s*\n?\s*comes back as 5–8-trial review runs in about 12 % of new runs on its next 4 training days"),
    ('variety (breadth) widens one step per training day by readiness', 'docs/dev/progress/engine.md', r"breadth moves one step per\s*\n?\s*training day by readiness"),
    ('Kuai/Zhang: runs of 3 no learning, 5 and 8 learned', 'docs/research/v1.1/R11-papers-fetched.md', r"k = 3 PPR 0\.95 ± 0\.07 \(n\.s\.\); k = 5 0\.81 ± 0\.06 \(p = \.029\); k = 8 0\.74 ± 0\.03"),
    ('Zhang 2008: a letter tag restored learning in random order; Kuai 2005: a stimulus pre-cue did not', 'docs/research/v1.1/R11-papers-fetched.md', r"Random roving with a pre-cue \(a copy of the coming reference shown 1 s before\): 0\.88 ± 0\.10 in both tasks,\s*\n\s*n\.s\.[\s\S]*Four roved contrasts each preceded by a letter tag A–D[\s\S]{0,140}learning restored"),
    ('Zhang 2008: a random run right after practice erased the gain; after 8 h no harm', 'docs/research/v1.1/R11-papers-fetched.md', r"at 0 h delay PPR 0\.94 \(learning\s*\n?\s*almost wiped out\); 4 h 0\.87 \(reduced, p = \.034\); 8 h 0\.81"),
    ('Nahum 2010: blocked full use; random partial after 7 days; alternation = random on day 1; overall learning equal', 'docs/research/v1.1/R10-papers-read.md', r"\*\*predictable alternation was no better than random on day 1\*\*[\s\S]*random mixing did not slow the general\s*\n\s*learning[\s\S]*random 5\.0 → 6\.1 dB \(still below the others on day 7\)"),
    ('Zhang, Cheng & Zhang 2021: block talkers first; benefit in generalisation and retention (abstract + moderators)', 'docs/research/v1.1/R11-papers-fetched.md', r"\| 8 \| Zhang, Cheng & Zhang 2021 \| author lab PDF \(page images\) \| abstract \+ moderator results \| correct: block talkers first; benefit is in generalisation/retention \|"),
    ('Wright, Wilson & Sabin 2010: untrained condition after 4 days, not 2; trained within 2', 'docs/research/v1.1/R7-progression.md', r"The trained\s*\n\s*condition improved equally in all groups and within 2 days\. Generalisation to an untrained frequency: absent\s*\n\s*after 2 days \(p = \.58; about half the listeners\), present after 4"),
    # chapter 3: answering
    ('answer formats: Crowd, Far, Strange, Repair 4 -> 6; Repair and Echo end typed', 'js/engine/answers.js', r"var STEPS = \{ crowd: \['tap', 'six'\], far: \['tap', 'six'\], strange: \['tap', 'six'\], repair: \['tap', 'six', 'type'\], echo: \['tap', 'type'\], seek: \['tap'\], voices: \['tap'\]"),
    ('Type it rounds in Crowd, Far, Strange and Voices, every 4th eligible set', 'js/engine/answers.js', r"var TYPE_IT = \{ crowd: 1, far: 1, strange: 1, voices: 1 \};[\s\S]{0,10}|typeItEvery: 4"),
    ('formats enter after the first week once the level held for 2 training days', 'js/engine/answers.js', r"firstWeekDays: 7, heldDays: 2, dayTrials: 40"),
    ('six options = three sound-alike pairs', 'js/engine/items/common.js', r"six options: a third pair when the first two are pairs"),
    ('foils from the player\'s own confusions, then phoneme neighbours', 'docs/dev/progress/engine.md', r"a word's partner comes from the player's\s*\n\s*own confusions \(learner\.state\.conf: answer → words picked for it\), then phoneme neighbours"),
    ('Clopper 2006: six real-error options 67 %, open set 45-47 %, twelve random words 92 %', 'docs/research/v1.1/R11-papers-fetched.md', r"open-set was 45–47 % throughout[\s\S]*\| 3 \| 12 \| random words from the set \| 92 \|[\s\S]*\| 4 \| 6 \| 5 of the open-set-error foils \| 67 \|"),
    ('typed scoring: any order; typos that make no real word, homophones, number words, plurals count; another real word is wrong', 'js/engine/typed.js', r"Per keyword, in\s*\n\s*any order[\s\S]{0,200}a non-word typo within an edit\s*\n\s*distance scaled to the word's length counts, a different real word is wrong \(\"waiter\" for \"water\"\), homophones,\s*\n\s*number words and digits count, plurals and singulars count"),
    ('typed: a list of guesses gains nothing', 'js/engine/typed.js', r"so typing a list of guesses gains nothing"),
    ('Bosker 2021: fuzzy scoring tracked human scorers at r about 0.92', 'js/engine/typed.js', r"Bosker 2021: fuzzy matching tracked human scores at\s*\n\s*r ≈ 0\.92"),
    ('Settings: Answer by tapping', 'js/ui/screens/settings.js', r"toggle\('Answer by tapping'"),
    ('Not there: Crowd and Far, 3.5 %, at most one a set, never in a tutorial or the first week', 'js/engine/answers.js', r"catchP: 0\.035, catchEx: \{ crowd: 1, far: 1 \}, catchMax: 1, catchFrom: 3"),
    ('Not there never in a tutorial or the first week; never moves a threshold; false alarms kept', 'js/engine/answers.js', r"never in a tutorial or the first week[\s\S]{0,260}They never move a threshold;\s*\n?\s*each player's false-alarm rate is kept"),
    ('the Not there key on every trial of eligible Crowd and Far sets after the first week', 'js/engine/flow.js', r"if \(A\.P\.catchEx\[sc\.ex\] && A\.eligible\(sc\) && A\.firstWeekOver\(sc\.lr, sc\.lr\.clock\(\)\)\) q\.notThere = true;"),
    ('Crowd: the call sign 0.5-1 s late in 10 % of trials once runs are random', 'js/engine/answers.js', r"lateP: 0\.1, lateMin: 0\.5, lateMax: 1\.0"),
    ('Not there in simulation: about 1 % of Crowd and Far trials (far 1.5 %, crowd 0.7 %)', 'docs/dev/progress/engine.md', r"\"not there\" 0\.47 % of\s*\n?\s*scored trials for daily players over 21 days \(far 1\.5 %, crowd 0\.7 %\)"),
    ('I didn\'t catch it: Crowd and Far, the voice 3 dB louder, a miss without a guess', 'js/engine/flow.js', r"if \(A\.P\.catchEx\[sc\.ex\]\) q\.again = \{ label: 'I didn’t catch it', audio: A\.againAudio\(spec\), db: A\.P\.againDb \};"),
    ('fast taps: 400 ms floor, 1st percentile of the last 200 right answers', 'js/engine/answers.js', r"typeItEvery: 4, againDb: 3, fastFloor: 400, fastPct: 0\.01, fastKeep: 200"),
    ('"That was fast — did you hear it?" at most once a session', 'js/ui/session-info.js', r"\"That was fast — did you hear it\?\" is said at most once a session"),
    ('a tip between sets when one kind of miss dominates; plateau reasons from the profile', 'js/engine/answers.js', r"a tip between sets when one kind dominates the set's misses, and the\s*\n\s*plateau card's reason"),
    # chapter 3: fresh sound and live voices
    ('noise mix: live babble, one synthetic noise (ssn, mod, rev), a recording, one tilt within ±3 dB/oct', 'js/engine/items/data.js', r"one trial's noise is a mix of live babble, a synthetic noise drawn among speech-shaped noise \('ssn'\),\s*\n\s*speech-like modulated noise \('mod'\) and reversed-speech babble \('rev'\), and a recorded ambience at a lower share\s*\n\s*from an offset drawn here, all with one spectral tilt drawn within ±3 dB per octave"),
    ('babble of 4, 6 or 8 talkers', 'js/engine/items/data.js', r"function bedTalkers\(rng, breadth\) \{ return breadth >= 0\.6 \? 4 \+ 2 \* Math\.floor\(rng\.next\(\) \* 3\) : 6; \}"),
    ('Far: a recording on about 45 % of trials, the least-heard stretch', 'js/engine/items/far.js', r"R7: a recording on about 45 % of trials, the least-heard stretch for this player"),
    ('Conversation: party or café recording on 45 % of trials', 'docs/dev/progress/engine.md', r"a party or café recording on 45 %"),
    ('recorded stretch not played once it reached 3 hearings over three calendar weeks', 'js/engine/items/beds.js', r"CAP: a stretch whose three-week count already\s*\n\s*// reaches CAP somewhere is not played \(live babble and synthetic noise stand in\)"),
    ('bed cap = 3', 'js/engine/items/beds.js', r"CAP: 3"),
    ('simulated daily player: most-heard half-second 4 in any 14 days', 'docs/dev/progress/engine.md', r"the most-heard half-second in any 14-day\s*\n?\s*window is 4 for daily players"),
    ('R4: below 0 dB the quietest-voice responder won 86-100 %', 'docs/dev/DECISIONS.md', r"the quietest-voice responder won 86–100 %"),
    ('always-on floor: about ±1.5 dB and m 0.1 on every voice of every training trial', 'js/engine/dials.js', r"FLOOR: \{ db: 1\.5, m: 0\.1 \}"),
    ('no movement at all on yardstick sets (and not in Lab probes)', 'js/engine/items/common.js', r"off on yardstick sets \(setting\.yardstick or ctx\.yardstick\) and when setting\.live === false: nothing moves"),
    ('live kinds enter after the first week once the level held for 2 training days, or by the plateau lever; one at a time', 'js/engine/stage.js', r"a kind enters an exercise once the exercise's level has held for ≥ 2 training days after the\s*\n\s*// player's first week, or when the plateau lever unlocked it"),
    ('Loudness moves 0-15 dB (Crowd, Far, Echo); Uneven pace to ±75 % in Crowd, ±35 % in Echo', 'js/engine/dials.js', r"var SWELL = \[0, 3, 6, 9, 12, 15\], PACE = \[0, 0\.2, 0\.35, 0\.5, 0\.65, 0\.75\];[\s\S]*var LIVE = \{ crowd: \[swellDial\(6\), paceDial\(6\)\], far: \[swellDial\(6\)\], echo: \[swellDial\(6\), paceDial\(3\)\] \};"),
    ('pace ±50 % and beyond labelled stress tests', 'js/engine/dials.js', r"\['none', '±20 %', '±35 %', '±50 % \(stress test\)', '±65 % \(stress test\)', '±75 % \(stress test\)'\]"),
    ('Far: loudness moves on the direct sound only', 'js/engine/dials.js', r"Far on the direct sound"),
    ('Conversation: Loudness moves to 15 dB, Uneven pace to ±35 %', 'js/engine/items/conversation.js', r"ord\('swell', 'Loudness moves', 'dB', \[0, 3, 6, 9, 12, 15\][\s\S]{0,200}ord\('pace', 'Uneven pace', '%', \[0, 0\.2, 0\.35\]"),
    ('Melody (lilt) off in this version: liltOk false', 'js/audio/render-native.js', r"if \(N\.liltOk == null\) N\.liltOk = false;"),
    ('a live kind that joins gets a set of its own; the other settings ease', 'js/engine/plateau.js', r"It gets a set of its own first, and the other settings ease to pay for it\."),
    ('Sommers 1994: level roved over 30 dB identified as well as fixed', 'docs/research/v1.1/R13-changing-voices.md', r"word lists whose level changed from word to\s*\n\s*word across a 30-dB range were identified as well as fixed-level lists"),
    ('Sommers 1994: the same talkers\' slow-to-fast span about m 0.4 (stress tests beyond)', 'docs/research/v1.1/R13-changing-voices.md', r"slow-to-fast span is a factor of 2\.4, which corresponds to m ≈ 0\.4"),
    # chapter 3: modes, days, dose, plateaus
    ('Path: a stage left only after its last step passed on two different days; reviewed after', 'js/engine/path.js', r"leaving a stage \(venue\) needs its last step passed on two different days"),
    ('Focus: the target is the main exercise about every other day (about 60 % of sets)', 'js/engine/planner.js', r"the exercise behind the weakest probe is the day's main exercise on about every other day"),
    ('Focus: about 60 % of the target exercise\'s trials push the dial', 'js/engine/controller.js', r"if \(mode === 'focus' && rng\.next\(\) < 0\.6\)"),
    ('overnight: a full set when the exercise is trained today, else a 6-trial check outside the amount', 'js/engine/planner.js', r"if \(!inDay\) \{ ls\.trials = 6; ls\.check = true; ls\.role = 'check'; delete ls\.listen; \}"),
    ('overnight check: a voice not in that set', 'js/engine/planner.js', r"now with a voice that was not in that set\."),
    ('Path skips the overnight check; Free skips it and fresh ears', 'js/engine/planner.js', r"if \(mode === 'free' && opts\.exId\) \{[\s\S]*ctx\.night && mode !== 'path'"),
    ('week card shows the player\'s plan once set', 'js/ui/widgets.js', r"'Your plan: ' \+ U\.plural\(p, 'session'\)"),
    ('season end: two sittings a week; Lab re-check 28-42 days after the last sitting', 'js/game/season.js', r"var P = \{ days: 42, recheckFrom: 28, recheckTo: 42, keepPerWeek: 2, goalMarks: 3, goalFamilies: 4 \};"),
    ('plateau 1.1: 6 sessions (up to 10 for 160 trials), 3 checks in a row, no best in 3 sessions', 'js/engine/plateau.js', r"var DEFAULTS11 = \{ window: 6, persist: 3, minTrials: 160, setsMin: 10, maxWindow: 10, pbSessions: 3 \};"),
    ('plateau: band 0.15 dB a session, 80 % bound', 'js/engine/plateau.js', r"var DEFAULTS = \{ window: 10, band: 0\.15"),
    ('plateau: earliest call at the 8th session (window 6 + 2 earlier windows)', 'js/engine/plateau.js', r"if \(all\.length < win \+ 1\) return null;[\s\S]*for \(var pi = 1; pi < persist; pi\+\+\)"),
    ('plateau: at most one card a session', 'js/engine/plateau.js', r"1\.1: at most one plateau card per session, across exercises \(B4\)"),
    ('plateau 1.1 order: dose, stage, material, anchors, strategy, sleep, rest, focus', 'js/engine/plateau.js', r"var ORDER11 = \['dose', 'stage', 'material', 'anchors', 'strategy', 'sleep', 'rest', 'focus'\];"),
    ('plateau dose lever: under the amount on half of the last 4 days; full block for 5 sessions', 'js/engine/plateau.js', r"dose: days\.length >= 2 && under\.length \* 2 >= days\.length[\s\S]*Its next 5 sessions give it the full block[\s\S]*if \(b\.kind === 'dose'\) pl\.doseN = 5;"),
    ('plateau stage lever: random with cost > 0.05 -> runs; blocked 4 days -> runs', 'js/engine/plateau.js', r"\(rec\.s === 'random' && sw\.s > S\.GATE\.swMax\) \|\| \(rec\.s === 'blocked' && rec\.days >= 4\)"),
    ('plateau rest: 3 sessions, never the Focus target', 'js/engine/plateau.js', r"rest: target !== ex,[\s\S]*if \(b\.kind === 'rest'\) pl\.rest = 3;"),
    ('plateau: a lever tried in this stall waits until the others had their turn', 'js/engine/plateau.js', r"the first lever that applies and has not been tried in this stall"),
    ('plateau simulation 1.1: 40 % detected, 2.5 % false alarms', 'docs/dev/DECISIONS.md', r"simulated, 40 % of flat stretches detected with 2\.5 % false alarms"),
    ('plateau simulation after fix-1: detection 32-39 %, false alarms 2.2-3.1 %', 'docs/dev/progress/engine.md', r"plateau detection 32 vs 39 % of 71 stalled pairs and false alarms\s*\n?\s*3\.1 vs 2\.2 %"),
    # chapter 4: exercises
    ('Crowd: delivered never below 0 dB, any number of other voices (R4)', 'js/engine/dials.js', r"'crowd\.tmr': \{ at: function \(\) \{ return 0; \}, any: function \(\) \{ return 0; \} \}"),
    ('Crowd: one other voice -> the louder drawn per trial; more -> others ±4 dB around the plan', 'js/engine/dials.js', r"one other voice: \|level difference\| 12 → 0 dB, louder voice drawn per trial \(A1\); more: the ratio down to 0 dB\s*\n\s*// \(R4\), the others spread ±4 dB around it"),
    ('Crowd: the same-sex step 2-6 semitones apart', 'js/engine/dials.js', r"level 1 = same sex 2–6 semitones apart \(B10"),
    ('Darwin 2003: 1 st barely, 2 st about +12, 12 st about +24 points', 'docs/research/v1.1/R10-papers-read.md', r"0 st 0\.49, 1 st ≈ 0\.51 \(barely detectable\), 2 st ≈ 0\.60 \(\+12 points\)[\s\S]{0,120}12 st ≈ 0\.74 \(\+24\)"),
    ('Far: measured rooms on 20-40 % of new rooms (rising with variety)', 'docs/dev/progress/engine.md', r"Far draws a measured room \(kind rir\) on\s*\n?\s*20 % \+ 20 % × variety of new rooms"),
    ('measured rooms: 20 responses of a booth, office, meeting room, lecture room, stairwell and church hall, 0.6-15 m', 'LICENSES-ASSETS.md', r"20 room impulse responses measured in a studio booth, an office, a meeting room, a lecture room, a stairwell and a church hall at 0\.6-15 m"),
    ('Strange: accent ladder ends with two room steps', 'js/engine/dials.js', r"'the hardest accented voices, 0 dB', 'the hardest accented voices, −3 dB',\s*\n\s*'the hardest accented voices in a room, 0 dB', 'the hardest accented voices in a room, −3 dB'\]"),
    ('Strange: fast 1.3x to 3x, then 2.6x and 3x on a thin phone line', 'js/engine/dials.js', r"\['1\.3×', '1\.5×', '1\.7×', '1\.9×', '2\.1×', '2\.3×', '2\.6×', '3×', '2\.6× on a thin phone line', '3× on a thin phone line'\]"),
    ('Strange: whisper in quiet .. 0 dB, then in a room +3 and 0 dB', 'js/engine/dials.js', r"\['in quiet', 'in noise, \+15 dB', 'in noise, \+10 dB', 'in noise, \+6 dB', 'in noise, \+3 dB', 'in noise, 0 dB', 'in noise in a room, \+3 dB', 'in noise in a room, 0 dB'\]"),
    ('Strange: phone line steps incl. talking a little fast, talking fast', 'js/engine/dials.js', r"\['clear line', 'light hiss', 'thin line', 'thinner line', 'crackly line', 'bad line', 'bad line, talking a little fast', 'bad line, talking fast'\]"),
    ('Strange: muffled 3 kHz .. 550 Hz, then 700 and 550 Hz in babble', 'js/engine/dials.js', r"\['3 kHz', '2\.2 kHz', '1\.6 kHz', '1\.2 kHz', '900 Hz', '700 Hz', '550 Hz', '700 Hz in babble, \+6 dB', '550 Hz in babble, \+6 dB'\]"),
    ('Strange: vocoded 16 .. 4 bands, then 6 and 5 bands in babble', 'js/engine/dials.js', r"\['16 bands', '12 bands', '10 bands', '8 bands', '6 bands', '5 bands', '4 bands', '6 bands in babble, \+10 dB', '5 bands in babble, \+10 dB'\]"),
    ('Strange: an uneven talker, ±20 % quiet .. ±75 % at -3 dB, stress tests from ±50 %', 'js/engine/dials.js', r"ord\('uneven', 'An uneven talker', '', \[\{ m: 0\.2, snr: null \}, \{ m: 0\.2, snr: 10 \}, \{ m: 0\.35, snr: 10 \}, \{ m: 0\.35, snr: 6 \}, \{ m: 0\.35, snr: 3 \},\s*\n\s*\{ m: 0\.35, snr: 0 \}, \{ m: 0\.5, snr: 0 \}, \{ m: 0\.65, snr: 0 \}, \{ m: 0\.75, snr: -3 \}\]"),
    ('Strange: LibriVox sentences on 20 % of non-accent trials from variety 0.4', 'docs/dev/DECISIONS.md', r"LibriVox sentences are Strange targets on 20 % of non-accent trials from variety 0\.4"),
    ('Repair: fill ladder past silence: fading out (12 dB), 2 words lost, babble +6 dB', 'js/engine/dials.js', r"\['loud noise', 'noise', 'soft noise', 'silence', 'fading out', 'fading out, 2 words lost', 'fading out, 2 words lost, babble'\]"),
    ('Repair: fading 12 dB, second word lost, babble at +6 dB (values)', 'js/engine/dials.js', r"\{ fill: 'silence', fade: 12 \}, \{ fill: 'silence', fade: 12, lost2: true \}, \{ fill: 'silence', fade: 12, lost2: true, snr: 6 \}"),
    ('Repair: only the key (last) word is asked when two are lost', 'js/engine/items/repair.js', r"the sentence is lost too \(less context to repair from; it is not asked\)"),
    ('Echo: wait 1 .. 20 s', 'js/engine/dials.js', r"\['2 details', '3 details', '4 details', '5 details'\][\s\S]*\['normal', '1\.15×', '1\.3×', '1\.45×', '1\.6×'\][\s\S]*\['1 s', '3 s', '6 s', '10 s', '15 s', '20 s'\]"),
    ('Echo: while faster than normal, swell to 6 dB and pace to ±20 %', 'js/engine/dials.js', r"Echo's live dials while its rate dial is above normal: swell up to 6 dB, pace up to ±20 %"),
    ('Echo and Conversation typed: one line per question (Conversation: fix-2)', 'js/engine/flow.js', r"var EACH = \{ echo: 1, conversation: 1 \};"),
    ('Conversation ends typed (top step; fix-2)', 'js/engine/answers.js', r"conversation: \['tap', 'type'\]"),
    ('Conversation: speech vs the party -10 .. +25 dB, start +15', 'js/engine/items/conversation.js', r"\{ id: 'snr', label: 'Speech vs the party', unit: 'dB', kind: 'cont', min: -10, max: 25, step: 0\.5, dir: -1, start: 15"),
    ('Conversation: 2 or 3 voices; turn-taking steps; similarity (similar pitch with two only)', 'js/engine/items/conversation.js', r"ord\('talkers', 'Voices talking', 'voices', \[2, 3\][\s\S]*\['clear pauses', 'short pauses', 'quick replies', 'some overlap', 'frequent overlap', 'overlaps up to 0\.5 s'\][\s\S]*\['mixed voices', 'same-sex voices', 'same sex, similar pitch'\]"),
    ('Conversation: similar pitch only with two voices', 'js/engine/items/conversation.js', r"'conversation\.similar': \{ at: function \(dl\) \{ return Math\.round\(\+\(\(dl && dl\.talkers\) \|\| 0\)\) >= 1 \? 1 : null; \}"),
    ('Conversation: 10 talks a set', 'js/engine/items/conversation.js', r"var META = \{ gamma: 0\.33, slots: 2, primary: 'snr', setTrials: 10, secPerTrial: 20"),
    ('Conversation: Voice 1 speaks first; the top step types two answers', 'js/ex/conversation.js', r"Voice 1 is whoever speaks first\. At the top step you type the answers to two questions instead\."),
    ('Conversation: wrong picks labelled; after a miss the words one turn a line', 'js/ex/conversation.js', r"what a wrong pick\s*\n\s*was \(said, but no answer to this question; a sound-alike; another voice\), the conversation's words line by line,\s*\n\s*and after a miss the conversation again with its words"),
    ('Conversation: headphones ±25-45°; a room on 25 % from variety 0.6', 'docs/dev/progress/engine.md', r"a room on 25 %\s*\n?\s*of trials from variety 0\.6; talkers placed ±25–45° with headphones"),
    ('Conversation: least heard first; sometimes heard from the second turn', 'docs/dev/progress/engine.md', r"A3 least-heard-first: per player and class a fresh order each pass[\s\S]*two-talker classes play a\s*\n?\s*share overheard from the second turn"),
    ('Conversation: 69 exchanges (40 two-talker, 29 three-talker) by 22 + 20 synthetic voices', 'docs/dev/progress/stimuli.md', r"69 original exchanges \(40 two-talker, 29 three-talker;[\s\S]{0,120}voiced by 22 cast Kokoro English voices and the 20 Piper LibriTTS voices"),
    ('Conversation: options only answers of the class or said words', 'docs/dev/progress/engine.md', r"only answers of the same class, drawn as often as they are asked[\s\S]{0,200}one context foil = a said word that answers no question\s*\n?\s*asked here"),
    ('Conversation: who-said-it balanced against talk length (R13)', 'docs/dev/CONTRACTS-v1.1.md', r"R13 \(2026-12-03 21:48 UTC; answers m6-conv\) Conversation's \"Who said it\?\" must not be answerable by \"whoever talked\s*\n\s*longest\""),
    ('Seek Trace law: 15 dB fainter by 3 m; muffle boards fade 6 dB', 'js/engine/items/seek.js', r"LAW: \{ span: 15, d0: 0\.4, sat: 3, mSpan: 6, lpTop: 8000, lpLow: 550 \}"),
    ('Seek Trace: muffle boards from the 9th, about a third', 'js/engine/items/seek.js', r"MUFFLE: \{ from: 8, share: 1 / 3 \}"),
    ('Seek Trace ratchet: +9 start, -2 dB above +3 then -1, floor -20; corner every 4 up to 6; catch 3 -> +2 (top +12); stall 10 -> ease 3', 'js/engine/items/seek.js', r"R: \{ start: 9, top: 12, floor: -20, stepHi: 2, stepLo: 1, hiAbove: 3, catchAfter: 3, catchUp: 2, cornerEvery: 4, maxCorners: 6, stall: 10, ease: 3 \}"),
    ('Seek Trace yardstick board: +6 dB, 3 corners, the 3rd and every 8th after', 'js/engine/items/seek.js', r"YARD: \{ ceil: 6, corners: 3, first: 2, every: 8 \}"),
    ('Seek: a mixed set earns up to a third of its slots as search scenes', 'js/ex/seek.js', r"mode === 'trace' \? 0 : Math\.floor\(nAll / 3\)"),
    ('Seek search: stop with the voice inside the ring around your dot, then tap its word', 'js/ex/seek.js', r"stop with it inside the ring around your dot, then tap its word\."),
    ('Seek weeks: 1 h, 2 h or 3.5 h a week (the study\'s goal)', 'js/ex/seek.js', r"\[\[60, '1 h a week'\], \[120, '2 h a week'\], \[210, '3\.5 h a week \(the study’s goal\)'\]\]"),
    ('Seek weeks: weekly totals only', 'js/ex/seek.js', r"Weekly totals only: a short week loses nothing\."),
    ('one Trace board counts as one Seek trial of today\'s amount', 'docs/dev/DECISIONS.md', r"One Trace board counts as one Seek trial of today's amount"),
    ('Voices: every cast voice says the same four lines; 38 cast voices', 'docs/dev/STIMULI.md', r"Shared Voices lines: 4 lines; 38 of 38 cast voices say all of them"),
    ('Voices: the cast grows (30 hearings of every met voice, one new voice a set)', 'docs/dev/DECISIONS.md', r"once every met voice has been heard 30 times a set may meet one new voice"),
    ('Voices: a player may meet the whole cast', 'js/engine/items/voices.js', r"function maxMet\(\) \{ return castVoices\(\)\.length; \}"),
    ('Holmes 2018: familiar voices 10-17 points, benefit without recognition', 'docs/research/v1.1/R11-papers-fetched.md', r"about 17 points unshifted, about 10–13 points when f0, formants or both were\s*\n\s*shifted[\s\S]{0,400}yet the intelligibility benefit remained"),
    # chapter 5: the Lab
    ('Open sentences: 10 sentences, about 3 min, a step from training', 'js/lab/probes-11.js', r"id: 'open', name: 'Open sentences', distance: 'mid', reach: 'a step from training', minutes: 3, core: false, proc: 'open-1', n: 10"),
    ('Open sentences: real people never trained with, among other voices; typed', 'js/lab/probes-11.js', r"short: 'Sentences read by real people you never train with, among other voices\. You type what you hear\.'"),
    ('Open sentences: four other talkers, levels drawn anew each trial', 'js/lab/probes-11.js', r"practiceRuns: 2, drift: 0\.1, rtPerUnit: 50, crowd: 4, jitterDb: 6"),
    ('Space: 28 trials (14 + 14), about 4.5 min, headphones', 'js/lab/probes-11.js', r"id: 'space', name: 'Space', distance: 'mid', reach: 'a step from training', minutes: 4\.5, core: false, proc: 'space-1', n: 28, perCond: 14[\s\S]{0,200}needs: 'headphones'"),
    ('Space: the same voice three times; two at your sides; higher is better', 'js/lab/probes-11.js', r"short: 'The same voice three times at once: all straight ahead, or two of them at your sides\. Needs headphones\.'"),
    ('Two voices weekly form: one held-out voice, that week\'s six sentences never heard before; on with the shipped material', 'js/lab/probes-11.js', r"E2 Two voices, weekly form \(proc twovoices-2\): one held-out reader per run and that week's six sentences, never\s*\n\s*heard before"),
    ('Two voices weekly: maskers two other voices of the same sex', 'js/lab/probes-11.js', r"W\.bySex\[sex\]\.filter\(function \(v\) \{ return v !== target; \}\)\)\.slice\(0, 2\)"),
    ('practice runs: Matrix and Two voices 2, Digits, Rooms, New voice, Story 1, Diary 0', 'js/lab/probes-11.js', r"matrix: \{ practiceRuns: 2, drift: 0\.05, rtPerUnit: 50 \},\s*\n\s*digits: \{ practiceRuns: 1, drift: 0, rtPerUnit: 50 \},\s*\n\s*twovoices: \{ practiceRuns: 2, drift: 0\.1, rtPerUnit: 50 \},\s*\n\s*rooms: \{ practiceRuns: 1, drift: 0\.05"),
    ('Space: one practice run', 'js/lab/probes-11.js', r"practiceRuns: 1, drift: 0, rtPerUnit: null, needs: 'headphones'"),
    ('baseline: six blocks', 'js/lab/schedule.js', r"var BLOCKS = \[\s*\n\s*\[\['matrix', 1\], \['digits', 1\]\],\s*\n\s*\[\['matrix', 2\], \['digits', 2\], \['twovoices', 1\]\],\s*\n\s*\[\['matrix', 3\], \['digits', 3\], \['twovoices', 2\]\],\s*\n\s*\[\['matrix', 4\], \['twovoices', 3\], \['open', 1\]\],\s*\n\s*\[\['twovoices', 4\], \['open', 2\], \['rooms', 1\], \['diary', 1\]\],\s*\n\s*\[\['open', 3\], \['rooms', 2\], \['newvoice', 1\], \['story', 1\]\]\s*\n\s*\];"),
    ('weekly: Matrix and Two voices; rotation Digits, Rooms, New voice, Story, Open, Space; Matrix twice for the first 8', 'js/lab/schedule.js', r"var ROTATION = \['digits', 'rooms', 'newvoice', 'story', 'open', 'space'\];\s*\n\s*var EVERY_WEEK = \['matrix', 'twovoices'\];\s*\n\s*var DOUBLE_WEEKS = 8;"),
    ('weekly check-in about 8-12 min after 6.5 days; the one that waited longest; retention after 14 days', 'js/lab/schedule.js', r"Weekly check-in \(≈ 8–12 min\) once ≥ 6\.5 days have passed[\s\S]*the one\s*\n\s*that has waited longest[\s\S]*After 14 days or more away, the next check-in is a retention check"),
    ('two Matrix runs: clear by the fourth check-in about 7 in 10 vs 5 in 10', 'js/lab/screen-report.js', r"about 7 in 10 times by the fourth check-in, against 5"),
    ('two Matrix runs simulation: 72-76 % vs 49 % (1.1 schedule)', 'docs/dev/progress/lab.md', r"\| matrix, default \(twice until clear\) \| 1\.5 dB ramp / exp / step \| 72 / 76 / 76 %[\s\S]*\| matrix, one run per check-in \| 1\.5 dB ramp \| 49 %"),
    ('Lab items: a sentence never given twice; Matrix sentences and digit triplets not repeated', 'js/lab/ledger.js', r"sentence probes never give a player a sentence twice[\s\S]*avoid\(\) is the set of codes a\s*\n\s*new run must not repeat"),
    ('Lab items: pool used up -> oldest first, counted as reused', 'docs/dev/progress/lab.md', r"pool used up → oldest first, counted as\s*\n?\s*reused"),
    ('Lab packs load while the check-in intro shows; Loading sounds after Start', 'docs/dev/progress/lab.md', r"start loading quietly when a check-in's intro shows"),
    ('verdict with drift allowance: clear = gain - allowance >= sdc and lo90 > allowance', 'js/lab/stats.js', r"if \(t\.gain - a >= t\.sdc && t\.lo90 > a\) return 'clear';\s*\n\s*if \(t\.gain <= -t\.sdc && t\.hi90 < 0\) return 'lower';\s*\n\s*if \(pr >= 0\.9\) return 'likely';"),
    ('drift allowance: Matrix and Rooms 0.05, Two voices and Open 0.1 per measured check-in day', 'js/lab/stats.js', r"var allow = Math\.max\(0, \+o\.drift \|\| 0\) \* Object\.keys\(days\)\.length;"),
    ('Yund & Woods: unique sentence lists drift about 0.1-0.2 dB a session', 'js/lab/probes-11.js', r"unique\s*\n?\s*sentence lists drift ≈ 0\.1–0\.2 dB a session, Yund & Woods 2010"),
    ('Smits 2013 (abstract): one practice list', 'docs/research/v1.1/R11-papers-fetched.md', r"\| 3 \| Smits et al\. 2013 \|[^\n]*abstract only[^\n]*one practice list \|"),
    ('answer speed: fully right trials, adjusted per dB, same device only, never merged', 'js/lab/ledger.js', r"median RT1 of fully\s*\n\s*correct trials adjusted to one reference difficulty[\s\S]{0,400}so only runs made on\s*\n\s*the device of the latest run count"),
    ('Oberfeld 2016: self-reported hearing did not track the lab score (r = 0.12)', 'docs/research/v1.1/R12-papers-fetched.md', r"Self-reported everyday speech hearing did not track the lab speech score \(r = 0\.12\)"),
    ('Space difference scores barely move on retest (Cameron & Dillon)', 'docs/dev/DECISIONS.md', r"a difference score cancels practice \(0\.1 dB mean retest change, R10 §3\)"),
    # chapter 6: the game
    ('marks: measuring week 7 days; steps 1.5 dB or half a level; z 1.28; two days within 21; PB 2 dB or a level', 'js/game/marks.js', r"var P = \{ measureDays: 7, startN: 50, minN: 6, stepDb: 1\.5, stepOrd: 0\.5, z: 1\.28, passes: 2, gapDays: 1, newTrials: 1, windowDays: 21, bandBase: 1, graceDays: 7,\s*\n\s*pbDb: 2, pbOrd: 1, pbMain: 1, venueDb: 3 \};"),
    ('the level = confirmed marks of five kinds; never lost; "Your start is measured"', 'docs/dev/progress/game.md', r"the Earshot level = confirmed marks of five kinds: rungs of the dial\s*\n\s*ladders in real units[\s\S]*yardstick gains \(10 points\), venue masteries\s*\n\s*and encores, Seek's Trace ceilings and yardstick boards[\s\S]*\(\"Your start is measured\"\)\. Marks are never lost\."),
    ('the ± band widens with weeks away beyond a grace week; never lowers the number', 'js/game/marks.js', r"Its ± band is Glicko-style: a break widens it, it never lowers\s*\n\s*the number"),
    ('the level never from time or trials played', 'docs/dev/CONTRACTS-v1.1.md', r"never from time or trials played"),
    ('calibration: no overclaim; steps beyond the start median 0-1 in 12 weeks; stalled PBs 5-6.6 % of sessions', 'docs/dev/progress/game.md', r"for 0 % of players[\s\S]*sessions with a best: stalled 6\.5–6\.6 % \(40 stalled × 42 days: 5\.0 %\)[\s\S]*steps beyond the start are rare in 12 weeks \(median 0–1\)"),
    ('meters: start beside today\'s careful level; bar to the next rung or step', 'docs/dev/progress/game.md', r"Meters \(Progress\): per exercise, its start \(careful\) beside today's careful level, a bar to the nearer of the next\s*\n\s*rung and the next step"),
    ('"How sure did your answers feel" in about one session in three', 'docs/dev/progress/game.md', r"\"How sure did your answers feel\?\" after a set in\s*\n?\s*about one session in three"),
    ('"How sure did your answers feel in that set?"', 'js/game/ui.js', r"'How sure did your answers feel in that set\?'"),
    ('yardsticks: every 14 days, tier at 55 %, up after two runs at 85 %, 10-point marks', 'js/game/yardstick.js', r"var P = \{ every: 14, dueDays: 13, tierP: 0\.55, upP: 0\.85, step: 0\.10, minSlots: 12 \};"),
    ('yardsticks for Crowd, Far, Strange (phone line), Repair, Echo, Conversation', 'js/game/yardstick.js', r"var TIERS = \{\s*\n\s*crowd: [^\n]*\n\s*far: [^\n]*\n\s*strange: \[\{ phone: 2 \}, \{ phone: 4 \}, \{ phone: 6 \}\],\s*\n\s*repair: [^\n]*\n\s*echo: [^\n]*\n(?:\s*//[^\n]*\n)?\s*conversation: "),
    ('yardstick sets two to three minutes: 6-14 trials at the planner\'s 7-20 s a trial', 'js/game/yardstick.js', r"var TRIALS = \{ crowd: 12, far: 12, strange: 12, repair: 14, echo: 6, conversation: 8 \};"),
    ('yardsticks: a Home card; never count toward the day\'s amount', 'docs/dev/CONTRACTS-v1.1.md', r"Home offers a due yardstick as\s*\n?\s*its own card, like a Lab check-in; a reload during one restarts it; they never count toward the day's amount"),
    ('seasons: 42 days; goals from three; card; nothing resets', 'js/game/season.js', r"lasts DAYS days of the calendar\. The player picks one goal from three \(a family to grow, the next venue to open,\s*\n\s*marks in several families\)[\s\S]{0,200}nothing resets or expires"),
    ('Rodrigues 2022: pull faded after about 4 weeks, partly recovered weeks 6-10, 14 weeks', 'docs/research/v1.1/R8-game-features.md', r"the effect held or grew for ~4 weeks, then declined[\s\S]{0,200}partly recovered between weeks 6 and 10"),
    ('weekly plan 1-7 sittings; cumulative counts; gift after a week below the plan', 'js/game/rhythm.js', r"The plan: sittings a week \(1–7\), set by the player[\s\S]*Welcome back: after a calendar week below the plan \(without a plan: a week with no sitting\)"),
    ('recap: "5 rooms, 9 voices, 4 kinds of noise"', 'js/game/recap.js', r"\"Last week: 5 rooms, 9 voices, 4 kinds of noise\""),
    ('daily minute: seed = UTC date, identical for everyone, 7-8 trials, never teaches the learner', 'js/game/daily.js', r"One seeded challenge per day, the seed being the UTC date[\s\S]{0,200}a fixed easy → hard ramp of 7–8 trials[\s\S]{0,300}Trials never teach the learner \(learn:false\)"),
    ('daily card: ticks/crosses, score, code, Chimera link; first complete run; no streak', 'js/game/daily.js', r"The first complete run of a day is that day's card; later runs are practice\. No streak[\s\S]*Share text and image carry ✓/✕ per trial \(no answers\), the score, a code a friend can paste, and the Chimera link"),
    ('ghost: own best run one step further, or a friend\'s code; shown only after the set', 'js/game/daily.js', r"your own best run of the\s*\n\s*same exercise, one step further \(its first miss turned into a hit\), or a friend's run of the same day pasted\s*\n\s*as a code, shown as it is\. The race is shown only after the set, never during a stimulus\."),
    ('Feltz 2012: moderate gap best (inverted U)', 'docs/research/v1.1/R8-game-features.md', r"moderate gap best \(\+51\.4 s vs \+22\.5 low,\s*\n\s*\+26\.9 high; inverted U"),
    ('crew card: codes added together, no ranking', 'js/game/daily.js', r"Crew card \(C6\): friends' codes of the same day or week added together with yours: trials right together and the\s*\n\s*rungs at least one of you cleared\. No ranking"),
    ('the cafe lists a Conversation set: two people talking at the next table', 'js/game/data.js', r"\{ ex: 'conversation', pin: \{ talkers: 0, overlap: 1, similar: 0 \}, dial: 'snr', label: 'Two people talking at the next table' \}"),
    ('Many voices venues are all Crowd (stop at 0 dB)', 'js/game/data.js', r"id: 'concert'[\s\S]{0,200}head: \{ ex: 'crowd', pin: \{ talkers: 2, similar: 2, space: 6 \}, dial: 'tmr' \}"),
    ('venue earshot: careful side first; only a careful earshot at the floor reads (top)', 'js/game/venues.js', r"moved to its careful side first, so a player short of the\s*\n\s*// floor sees their own level; only a careful earshot at or past the floor reads as the top"),
    ('encores: venue at its top on two days -> mastered; encore with closer voices or a harsher room', 'js/game/recap.js', r"a venue whose careful earshot reaches the top of its scale on two days is mastered \(a mark\); an\s*\n\s*encore of it opens \(closer voices, a harsher room\) with its own mastery mark"),
    ('surprise firsts: after the measuring week, a step beyond the start, at most one a session, never random', 'js/game/recap.js', r"Surprise firsts: the first right answer at a level of a dial harder than every right answer before, at least one\s*\n\s*mark step beyond the dial's start, after the exercise's measuring week, at most one a session; informational,\s*\n\s*never a prize to chase, never random"),
    ('milestones: Tuning in at 3, Equal footing at 0; text "about 7 times in 10 with ..."', 'js/game/milestones.js', r"3: 'Tuning in', 0: 'Equal footing'[\s\S]*'You follow a voice about 7 times in 10 with '"),
    ('Results: answers set aside as too fast are out of the counts and said', 'js/ui/screens/results.js', r"' faster than you can hear, so ' \+ \(T\.aside === 1 \? 'it was' : 'they were'\) \+ ' set aside, not scor"),
    ('invitations at personal bests, marks, season ends and exports, never during a set', 'docs/dev/CONTRACTS-v1.1.md', r"Chimera invitations at\s*\n?\s*personal bests, marks, season ends and exports only, never during a set\."),
    # chapter 7: data
    ('a 1.0 save loads in 1.1 without loss', 'docs/dev/CONTRACTS-v1.1.md', r"Saves stay compatible: a 1\.0 save loads in 1\.1 without loss"),
    ('trial rows (v2): condition, stage, masker mix, level rank, answer mode, rt, the B7 arm', 'js/engine/migrate.js', r"var ROW_V2 = ROW_V1\.concat\(\['cond', 'stage', 'planned', 'clip', 'voice', 'maskers', 'maskerWords', 'masker', 'bed', 'bedOffset', 'levelRank', 'f0gap',\s*\n\s*'mode', 'arm', 'sw', 'review', 'answered', 'options', 'catch', 'aside', 'rt', 'src', 'kinds'\]\);"),
    ('pooled export: devices as d1, d2 (codes never exported); B7 assignment', 'docs/dev/progress/lab.md', r"dev as d1, d2 … \(codes never exported\)[\s\S]{0,400}assign \{schedule, amount\} from the learner \(B7\)"),
    ('pooled export leaves out own-voice rows and clips', 'docs/dev/progress/lab.md', r"voices-own rows, own clips and ids the app does not ship left\s*\n?\s*out"),
    ('share codes: day or week, ticks per trial, a hash of the build', 'js/game/daily.js', r"Codes: \"ESD-20261203-10110110-k3f9\" \(daily\) and \"ESW-2026W49-<24 marks>-k3f9\" \(weekly\), the last part a hash of\s*\n\s*the build identity"),
    ('share cards save through the one download helper', 'js/game/share.js', r"return ES\.core\.download\.save\(name, blob, 'image/png'"),
    # chapter 8: credits
    ('LibriVox: 42 readers; 8 held out with 68 sentences for Open sentences', 'docs/dev/STIMULI.md', r"42 LibriVox readers in\s*\n?\s*all \(10 from 1\.0\); 24 new training readers with 42 open-set sentences; 8 held-out readers \(4 f, 4 m\) with 68"),
    ('Piper: eight more speakers held out for the weekly Two voices sentences', 'LICENSES-ASSETS.md', r"from 1\.1 also eight other speakers, held out from training, for the Lab's weekly Two-voices sentences"),
    ('CREMA-D actors as the other talkers of Open sentences', 'js/lab/probes-11.js', r"read into the talk of four held-out actors \(two of the reader's sex, two\s*\n\s*of the other\)"),
    ('DEMAND: 60-s loops of ten scenes; restaurant for Story only', 'LICENSES-ASSETS.md', r"From 1\.1, 60-second loops from non-overlapping stretches of the café \(SCAFE\), cafeteria \(PCAFETER\), traffic \(STRAFFIC\), square \(SPSQUARE\), station \(PSTATION\), metro \(TMETRO\), bus \(TBUS\), living-room \(DLIVING\), office \(OOFFICE\) and kitchen \(DKITCHEN\)[\s\S]{0,120}restaurant scene \(PRESTO\) for the Story probe only"),
    ('Freesound: three 60-s babble loops and the babble under the party beat', 'LICENSES-ASSETS.md', r"Crowd babble: from 1\.1, three 60-second loops from two longer clips, and one clip under the party beat"),
    ('AIR via OpenSLR 28: Apache-2.0 package, AIR itself MIT', 'LICENSES-ASSETS.md', r"Apache License 2\.0 \(the package's licence file in that folder\); AIR itself is published under the MIT licence"),
    ('SCOWL (with WordNet 1.6) and wordfreq 3.1.1 at build time', 'LICENSES-ASSETS.md', r"SCOWL \(Spell Checker Oriented Word Lists\) by Kevin Atkinson, as packaged for hunspell en_US[\s\S]*wordfreq 3\.1\.1 \(Robyn Speer;[^\n]*\| code Apache-2\.0; data CC BY-SA 4\.0 \|"),
    ('data/phon.js ships, from CMUdict, SCOWL and wordfreq, CC BY-SA 4.0 with their notices', 'LICENSES-ASSETS.md', r"`data/phon\.js` \(1\.1\) is generated from the three word sources above by `tools/audio/phon\.py`[\s\S]{0,400}It is offered\s*\n\s*under CC BY-SA 4\.0 together with the CMU, SCOWL and WordNet notices below"),
]


def facts(report=True):
    bad = 0
    out = []
    for what, path, rx in FACTS:
        f = ROOT / path
        txt = f.read_text(encoding='utf8') if f.exists() else ''
        m = re.search(rx, txt)
        if m:
            line = txt.count('\n', 0, m.start()) + 1
            end = txt.count('\n', 0, m.end()) + 1
            out.append((what, f'{path}:{line}' + (f'-{end}' if end != line else ''), 'ok'))
        else:
            bad += 1
            out.append((what, path, 'CHANGED'))
    if report:
        for what, where, st in out:
            print(f'{st:8} {where:34} {what}')
    return bad, out


# ---------------------------------------------------------------- browser side
CHECKS = """() => {
  const out = { missing: [], badLinks: [], wide: [], urls: [], ids: [] };
  for (const i of document.images) if (!i.complete || !i.naturalWidth) out.missing.push(i.getAttribute('src'));
  const ids = new Set(Array.from(document.querySelectorAll('[id]')).map(e => e.id));
  for (const a of document.querySelectorAll('a[href]')) {
    const h = a.getAttribute('href');
    if (h.startsWith('#')) { if (!ids.has(h.slice(1))) out.badLinks.push(h); else out.ids.push(h.slice(1)); }
    else if (/^https:\\/\\//.test(h)) out.urls.push(h);
    else out.badLinks.push(h);
  }
  const W = document.body.getBoundingClientRect().right + 0.75;
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect();
    if (r.width && r.right > W && !e.closest('.cover')) {
      const t = (e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 50);
      out.wide.push(e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '') + ' "' + t + '" +' + Math.round((r.right - W) * 25.4 / 96 * 10) / 10 + 'mm');
    }
  }
  out.urls = Array.from(new Set(out.urls)); out.ids = Array.from(new Set(out.ids)); out.badLinks = Array.from(new Set(out.badLinks));
  out.wide = out.wide.slice(0, 12);
  return out;
}"""

FILL = """(pages) => {
  let changed = 0;
  for (const el of document.querySelectorAll('[data-for]')) {
    const v = pages[el.getAttribute('data-for')];
    const t = v ? String(v) : '00';
    if (el.textContent !== t) { el.textContent = t; changed++; }
  }
  return changed;
}"""

URLS = """([pages, repo]) => {
  for (const el of document.querySelectorAll('[data-url]')) {
    const u = el.getAttribute('data-url') === 'pages' ? pages : repo;
    if (!u) continue;
    const a = document.createElement('a'); a.href = u; a.className = 'ext'; a.textContent = u.replace(/^https:\\/\\//, '');
    el.replaceWith(a);
  }
}"""


def dest_pages(path):
    """{id: page number} from the PDF's named destinations (Chromium writes one per #id the document links to)."""
    from pypdf import PdfReader
    r = PdfReader(str(path))
    out = {}
    for name, dest in r.named_destinations.items():
        try:
            out[name.lstrip('/')] = r.get_destination_page_number(dest) + 1
        except Exception:
            pass
    return out, len(r.pages)


def render(page, path):
    page.pdf(path=str(path), prefer_css_page_size=True, print_background=True, outline=True, tagged=True,
             display_header_footer=False)


def check_pdf(path, urls):
    from pypdf import PdfReader
    r = PdfReader(str(path))
    found, internal, files = {}, 0, []
    for i, pg in enumerate(r.pages):
        for a in pg.get('/Annots') or []:
            o = a.get_object()
            if o.get('/Subtype') != '/Link':
                continue
            act = o.get('/A')
            act = act.get_object() if act is not None else None
            uri = act.get('/URI') if act is not None else None
            if uri:
                found.setdefault(str(uri), []).append(i + 1)
                if str(uri).startswith('file:'):
                    files.append(str(uri))
            elif o.get('/Dest') is not None or (act is not None and act.get('/S') == '/GoTo'):
                internal += 1
    norm = lambda u: u.rstrip('/')  # noqa: E731
    have = {norm(u) for u in found}
    missing = sorted({u for u in urls if norm(u) not in have})
    return len(r.pages), found, internal, missing, files


def privacy_scan(path):
    """Search the PDF for what must never be published: file:// links, home or temp paths, the container's time zone,
    and the private strings of tools/privacy_check.py (.privacy.local or PRIVACY_STRINGS). Looks in the decompressed
    objects (qpdf --qdf) and in the visible text (pdftotext), whose glyphs are not plain bytes in the file."""
    import tempfile
    found = []
    slash = '/'   # the folder names are joined at run time so that this file holds no home-folder path itself
    pats = [('a file:// link', 'file:' + slash * 2), ('a home path', slash + 'home' + slash), ('a root path', slash + 'root' + slash),
            ('a temp path', slash + 'tmp' + slash)]
    try:
        sys.path.insert(0, str(ROOT / 'tools'))
        import privacy_check
        cfg = privacy_check.load_config()
        pats += [('a private string (value not shown)', v) for v in cfg.get('strings', []) if len(v) >= 3]
    except Exception as e:  # the check still runs on the fixed patterns
        print('privacy_check config not loaded:', e)
    tz = ORIG_TZ.lstrip(':').strip()
    if tz and tz.upper() not in ('UTC', 'GMT', 'ETC/UTC', 'ETC/GMT', 'UCT', 'UNIVERSAL', 'ZULU'):
        pats.append(('the container time zone (value not shown)', tz))
        city = tz.split('/')[-1].replace('_', ' ')
        if len(city) >= 4 and city != tz:
            pats.append(('the container time zone city (value not shown)', city))
    with tempfile.TemporaryDirectory() as d:
        qdf = pathlib.Path(d) / 'q.pdf'
        subprocess.run(['qpdf', '--qdf', '--object-streams=disable', str(path), str(qdf)], check=False)
        raw = qdf.read_bytes() if qdf.exists() else path.read_bytes()
        txt = subprocess.run(['pdftotext', '-enc', 'UTF-8', str(path), '-'], capture_output=True, text=True).stdout
    for what, pat in pats:
        if pat.encode('utf8') in raw or pat.lower() in txt.lower():
            found.append(what)
    return sorted(set(found))


def sparse_pages(path, minimum=400):
    """Pages (not the cover or the back page) carrying under `minimum` characters of text: usually a few lines that
    spilled over from the page before, which a fixed-page section (an exercise) should not do."""
    from pypdf import PdfReader
    r = PdfReader(str(path))
    out = []
    for i, pg in enumerate(r.pages):
        if i == 0 or i == len(r.pages) - 1:
            continue
        txt = ' '.join((pg.extract_text() or '').split())
        if len(txt) < minimum:
            out.append((i + 1, len(txt), txt[:70]))
    return out


def fonts_of(path):
    res = subprocess.run(['pdffonts', str(path)], capture_output=True, text=True)
    names = []
    for line in res.stdout.splitlines()[2:]:
        if line.strip():
            names.append(line.split()[0])
    bad = [n for n in names if not any(ok in n for ok in FONTS_OK)]
    return names, bad


def check_meta(path):
    """Read the metadata back: the author, UTC dates in the document info and the XMP, and no other name."""
    import pikepdf
    bad = []
    with pikepdf.open(str(path)) as pdf:
        info = {str(k): str(v) for k, v in pdf.docinfo.items()}
        if info.get('/Author') != META['author']:
            bad.append('author is ' + repr(info.get('/Author')))
        if info.get('/Title') != META['title']:
            bad.append('title is ' + repr(info.get('/Title')))
        for k in ('/CreationDate', '/ModDate'):
            if not re.fullmatch(r"D:\d{14}\+00'00'", info.get(k, '')):
                bad.append(k + ' is not UTC: ' + info.get(k, ''))
        xmp = pdf.Root.Metadata.read_bytes().decode('utf8', 'replace') if '/Metadata' in pdf.Root else ''
        for d in re.findall(r'<xmp:\w+Date[^>]*>([^<]*)<', xmp):
            if not d.endswith('+00:00'):
                bad.append('XMP date not UTC: ' + d)
        if '<rdf:li>' + META['author'] + '</rdf:li>' not in xmp:
            bad.append('XMP creator is not the Chimera community')
        names = set(re.findall(r'<rdf:li>([^<]*)</rdf:li>', xmp)) - {META['author']}
        if names:
            bad.append('XMP lists other names: ' + ', '.join(sorted(names)))
    return bad


def write_meta(path, when):
    import pikepdf
    stamp = when.strftime("D:%Y%m%d%H%M%S+00'00'")
    iso = when.strftime('%Y-%m-%dT%H:%M:%S+00:00')
    with pikepdf.open(str(path), allow_overwriting_input=True) as pdf:
        info = pdf.docinfo
        for k in list(info.keys()):
            del info[k]
        info['/Title'] = META['title']
        info['/Author'] = META['author']
        info['/Subject'] = META['subject']
        info['/Keywords'] = META['keywords']
        info['/Creator'] = META['creator']
        info['/Producer'] = 'Chromium (Skia/PDF) and pikepdf'
        info['/CreationDate'] = stamp
        info['/ModDate'] = stamp
        with pdf.open_metadata(set_pikepdf_as_editor=False, update_docinfo=False) as xmp:
            for key in list(xmp.keys()):
                del xmp[key]
            xmp['dc:title'] = META['title']
            xmp['dc:creator'] = [META['author']]
            xmp['dc:description'] = META['subject']
            xmp['dc:rights'] = 'Text and figures: CC BY-SA 4.0, the Chimera community (https://discord.gg/chmr)'
            xmp['pdf:Keywords'] = META['keywords']
            xmp['pdf:Producer'] = 'Chromium (Skia/PDF) and pikepdf'
            xmp['xmp:CreatorTool'] = META['creator']
            xmp['xmp:CreateDate'] = iso
            xmp['xmp:ModifyDate'] = iso
            xmp['xmp:MetadataDate'] = iso
        pdf.Root.Lang = pikepdf.String('en')
        pdf.save(str(path))


def main(args):
    if '--facts' in args:
        bad, _ = facts()
        return 1 if bad else 0
    from playwright.sync_api import sync_playwright
    sys.path.insert(0, str(ROOT / 'tests' / 'e2e'))
    import harness as H
    png_dir = args[args.index('--png') + 1] if '--png' in args else None
    force = '--force' in args
    pages_url = args[args.index('--pages-url') + 1] if '--pages-url' in args else ''
    repo_url = args[args.index('--repo-url') + 1] if '--repo-url' in args else ''
    bad, _ = facts(report=False)
    if bad:
        facts()
        print(f'{bad} number(s) in the guide no longer match the code: fix the guide and FACTS together')
        if not force:
            return 1
    tmp = ROOT / 'tests' / 'out' / 'guide'
    tmp.mkdir(parents=True, exist_ok=True)
    with H.browser_lock(), sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(timezone_id='UTC', locale='en-GB')
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.goto(HTML.as_uri())
        page.emulate_media(media='print')
        page.evaluate('document.fonts.ready.then(() => true)')
        page.wait_for_function("() => Array.from(document.images).every(i => i.complete)", timeout=30000)
        page.evaluate(URLS, [pages_url, repo_url])
        page.wait_for_timeout(200)
        chk = page.evaluate(CHECKS)
        if chk['missing']:
            print('MISSING IMAGES:', chk['missing'])
        if chk['badLinks']:
            print('LINKS WITHOUT A TARGET (or not https):', chk['badLinks'])
        for w in chk['wide']:
            print('WIDER THAN THE PAGE:', w)
        if (chk['missing'] or chk['badLinks'] or chk['wide']) and not force:
            b.close()
            print('not written: fix the problems above (or pass --force)')
            return 1
        pages, passes, n = {}, 0, 0
        for passes in range(1, 5):
            page.evaluate(FILL, pages)
            out = tmp / f'pass{passes}.pdf'
            render(page, out)
            new, n = dest_pages(out)
            moved = {k: (pages.get(k), v) for k, v in new.items() if pages.get(k) != v}
            pages = new
            if passes > 1 and not moved:
                break
        absent = [i for i in chk['ids'] if i not in pages]
        shutil.copyfile(out, PDF)
        b.close()
    when = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
    write_meta(PDF, when)
    n, found, internal, missing, files = check_pdf(PDF, chk['urls'])
    names, badfonts = fonts_of(PDF)
    print(f'{PDF.relative_to(ROOT)}: {n} pages, {PDF.stat().st_size / 1024:.0f} KiB, {passes} passes')
    print(f'links: {len(chk["urls"])} external URLs, {sum(len(v) for v in found.values())} URI annotations, {internal} internal links')
    print('fonts:', ', '.join(sorted(set(n.split('+')[-1] for n in names))))
    problems = 0
    if absent:
        print('TARGETS WITHOUT A DESTINATION:', absent)
        problems += 1
    if missing:
        print('NOT CLICKABLE:', missing)
        problems += 1
    if files:
        print('FILE LINKS:', files)
        problems += 1
    if badfonts:
        print('FALLBACK FONTS EMBEDDED (a glyph the subsets lack):', badfonts)
        problems += 1
    for what in privacy_scan(PDF):
        print('PRIVACY: the PDF contains', what)
        problems += 1
    meta_bad = check_meta(PDF)
    for m in meta_bad:
        print('METADATA:', m)
        problems += 1
    for pg, nch, head in sparse_pages(PDF):
        print(f'NEARLY EMPTY PAGE {pg} ({nch} characters): {head}')
        problems += 1
    if not PAGES_OK[0] <= n <= PAGES_OK[1]:
        print(f'PAGE COUNT {n} is outside {PAGES_OK}')
        problems += 1
    if errs:
        print('page errors:', errs[:5])
        problems += 1
    if png_dir:
        d = pathlib.Path(png_dir)
        d.mkdir(parents=True, exist_ok=True)
        for old in d.glob('page-*.png'):
            old.unlink()
        subprocess.run(['pdftoppm', '-r', '60', '-png', str(PDF), str(d / 'page')], check=True)
        print(f'pages rasterised to {d}')
    (tmp / 'pages.json').write_text(json.dumps(pages, indent=1, sort_keys=True))
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
