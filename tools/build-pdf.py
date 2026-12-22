#!/usr/bin/env python3
"""Render the player guide to docs/Earshot-Guide.pdf and check it.

    tools/with-browser.sh python3 tools/build-pdf.py [--png DIR] [--force] [--code DIR] [--pages-url URL] [--repo-url URL]
        [--guide-url URL]
    python3 tools/build-pdf.py --facts [--code DIR]   (only check the guide's numbers against the code; no browser)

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
   --code DIR reads the code from DIR instead (a worktree of the commit the guide documents).
--pages-url / --repo-url / --guide-url fill the guide's "where to play", source and "this guide" links (left as plain
words when not given, so no address is printed by accident). Runs Chromium: hold a browser slot
(tools/with-browser.sh). MIT licence."""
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
PAGES_OK = (24, 56)   # 1.2: a new chapter (scenes that move, surprises) and the Lab's and game's 1.2 parts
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
    ('app version 1.2.1', 'js/core/ns.js', r"ES\.VERSION = '1\.2\.1'"),
    ('install: the way in is Settings > Earshot as an app', 'js/ui/screens/settings.js', r"U\.el\('strong', null, 'Earshot as an app'\)"),
    ('install: one offer after two finished sessions', 'js/core/install.js', r"MIN_SESSIONS = 2[,;]"),
    ('install: the offer is marked as it shows, so it never comes again', 'js/core/install.js', r"onShow: function \(\) \{ return !offered\(\) && mark\(\); \}"),
    ('install: the button says Install Earshot', 'js/ui/screens/install.js', r"ES\.ui\.button\('Install Earshot'"),
    ('install: the three dots; Install app, Install or Add to Home screen in the browser menu', 'js/ui/screens/install.js', r"menu \(the three dots\) and choose ', b\('Install app'\), ', ', b\('Install'\), ' or ', b\('Add to Home screen'\)"),
    ('install: iPhone steps: Share, Add to Home Screen, Open as Web App on, Add', 'js/ui/screens/install.js', r"b\('Share'\)[\s\S]*b\('Add to Home Screen'\)[\s\S]*'If you see ', b\('Open as Web App'\), ', leave it on\. Then tap ', b\('Add'\)"),
    ('install: on an iPhone the app keeps its own progress; Export on the page, Import in the app', 'js/ui/screens/install.js', r"'Export backup'[\s\S]*Settings › Your data › Import backup"),
    ('install: voices recorded by the player do not move', 'js/ui/screens/install.js', r"Voices you recorded yourself do not move\."),
    ('install: a session left in the middle does not move', 'js/ui/screens/install.js', r"a backup carries what is done, not a set in the middle"),
    ('install: the page says when every sound is saved', 'js/ui/screens/install.js', r"Every sound is saved on this device\."),
    ('install: the link opens the page also through an older version', 'js/core/router.js', r"wantsApp\(win\.location\) \? 'install'"),
    ('data: where both trained the same thing, the newer level counts with half of the other side\'s answers', 'js/core/store-import.js', r"num\(n\) \* 2 >= num\(other\)[\s\S]*d > 0 \? counts\(a\.n, b\.n\) : !counts\(b\.n, a\.n\)"),
    ('data: a stage or an answer step reached on either device stays reached', 'js/core/store-import.js', r"low\.back\) > num\(far\.back\) \? low : far[\s\S]*num\(x\.s\) > num\(y\.s\) \? x : y"),
    ('data: Settings names the section Your data', 'js/ui/screens/settings-data.js', r"'Your data'"),
    ('install: Safari can delete what a website saved after 7 days without a visit', 'docs/research/v1.2/R21-install-on-phone.md', r"goes after 7 days without the player using the site"),
    ('install: an installed app saves its sounds unasked', 'js/core/pwa.js', r"trainedBefore\(\) \|\| installedApp\(\)"),
    ('updates start the next time Earshot opens or on Update now', 'js/core/pwa.js', r"It starts the next time you open Earshot\.', now: 'Update now'"),
    ('Back pauses a set', 'js/ui/screens/play.js', r"onBack: function \(\) \{ if \(!cur\) return false; openPause\(\); return true; \}"),
    ('Far rooms: small 5 m to a hall 38 m long; the talker fits the room', 'js/engine/dials.js', r"small 5 m, medium 10 m, large 22 m, hall 38 m long"),
    ('Crowd cue types widen with variety: call sign, voice preview, location; onset jitter', 'js/engine/items/crowd.js', r"cue types \(call sign, voice preview, location\) and onset jitter"),
    ('Echo: two or three questions after a pause', 'js/engine/items/echo.js', r"a pause, then 2–3 questions"),
    ('Seek: a field 20 m across (10 m per unit, -1..1)', 'js/ex/seek-scene.js', r"var M_PER_UNIT = 10"),
    ('tutorial: caption, worked example with labelled foils, practice; a partly right answer moves on, a miss offers "Try a new one" (words not just shown), up to 3 tries; ends with the Chimera link', 'js/ui/tutorial.js', r"Ends with the Chimera link\.[\s\S]{0,900}A wrong practice answer offers \"Try a new one\" \(a new trial of the same step, never one whose words\s*\n\s*were shown[\s\S]{0,80}up to step\.tries \(default 3\) tries; a partly right answer moves on"),
    ('overnight check: first session of a calendar day only', 'js/engine/planner.js', r"only the first session of a calendar day opens with it"),
    ('diary: five items, 1 (very hard) to 5 (very easy)', 'js/lab/probes-more.js', r"var SCALE = \['very hard', 'hard', 'mixed', 'easy', 'very easy'\]"),
    ('missions: one a week, same for everyone per ISO week, swappable, 20-second check-in (tried, 0-10, helped)', 'js/ex/missions.js', r"one real-world listening task a week and a 20-second check-in\s*\n\s*\(did you try it, how much of the talk you followed 0–10, did the trick help\)"),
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
    ('PWA: install, offline, whole-version updates between sessions; in-app browsers notice; never in the single file', 'js/core/pwa.js', r"single-file build inlines every script, so it never registers there[\s\S]*Updates are taken as whole versions[\s\S]*they show only while between\(\) holds \(no session under way or waiting"),
    ('PWA: in-app browsers Facebook, Instagram, TikTok, Snapchat, LINE, X, Discord; dismissal kept per device', 'js/core/pwa.js', r"\['Facebook',[\s\S]*\['Instagram',[\s\S]*\['TikTok',[\s\S]*\['Snapchat',[\s\S]*\['LINE',[\s\S]*\['X',[\s\S]*\['Discord',"),
    ('PWA: looks for a new version at most every 30 min', 'js/core/pwa.js', r"var CHECK_MS = 30 \* 60 \* 1000;"),
    # shell round 2
    ('Home lists Exercises: all of them by name, play a set or see how it works', 'js/ui/screens/home.js', r"\['exercises', 'Exercises', '\{n\} by name: play a set of one, or see how it works'\]"),
    ('Exercises lists all nine (eight exercises and Missions)', 'js/ui/screens/exercises.js', r"var ORDER = \['crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices', 'conversation', 'missions'\];"),
    ('Exercises: Play a set of one in your mode, its tutorial first the first time; How it works', 'js/ui/screens/exercises.js', r"\"Play a set\" \(a one-exercise session in the player's mode; its tutorial first if never played\) and \"How it\s*\n\s*works\"[\s\S]*'Each stays at the edge of your hearing; a first set starts with a short tutorial\.'"),
    ('Exercises: nine rows incl. Conversation, Missions opens its own screen (fix-2)', 'js/ui/screens/exercises.js', r"var ORDER = \[[^\]]*'conversation'[^\]]*'missions'\];"),
    ('Free: every runnable exercise (Seek included)', 'js/ui/screens/settings-free.js', r"return \(E\(\)\.exercises \|\| \[\]\)\.filter\(function \(id\) \{ return I\.runnable\(id\)"),
    ('Path: stage and step in the bar', 'js/ui/screens/play.js', r"title\.textContent = place\.stage;[\s\S]*'Path step ' \+ place\.pos \+ ' of ' \+ place\.of"),
    ('Path: a step back has no penalty; last step: the path is complete, Switch to Edge', 'js/ui/screens/results.js', r"The path went back a step to firm it up\. No penalty[\s\S]*the path is complete\.[\s\S]*'Switch to Edge'"),
    ('Results: multi-answer sets count answers; trials fully and partly right on the line below', 'js/ui/screens/results.js', r"' answers right'\][\s\S]*' trials fully right' \+ \(T\.partial \? ', ' \+ T\.partial \+ ' partly right' : ''\)"),
    ('Results: a partly right trial gets a half-shaded mark', 'css/screens.css', r"\.glyph-row li\.is-partial \{ background: linear-gradient\(135deg, var\(--ok-wash\) 50%, var\(--surface-2\) 50%\); \}"),
    ('a set passed over with its reason (sounds, interruptions, ended before the first answer); the session goes on', 'js/ui/screens/results.js', r"ended: 'You ended it before the first answer, so nothing was counted\.',\s*\n\s*sounds: 'Its sounds could not be loaded or prepared \(a connection, or this device\), so it was passed over\. Nothing was counted\.',\s*\n\s*voided: 'Its trials were interrupted too often, so it was passed over\."),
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
    ('FC-05: a floored dial gets the focus now and then, at its easiest level', 'js/engine/controller.js', r"if \(floored\.length && \(!ok\.length \|\| rng\.next\(\) < 0\.12\)\) ok = floored;"),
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
    ('Repair: R14 frames put the lost word before the end in 92 of 312 sentences; late at low variety, anywhere from variety 0.4', 'js/engine/items/repair.js', r"the R14 frames \(fix round 3\) put it before the end in 92 of 312\s*\n\s*sentences \(23 frames\), so at low variety the position filter below keeps the gap late and from 0\.4 the clue can\s*\n\s*come after it"),
    ('Repair card: Rebuild them from what came before and after (words after the gap in this build)', 'js/ex/repair.js', r"return 'Words vanish under bursts of noise\. Rebuild them from what came before' \+ \(later\(\) \? ' and after\.' : '\.'\);"),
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
    ('Lin & Carlile 2015: a switch of place cost about 10 points, doubled confusions, 7-9 points on questions, spread over the sentence', 'docs/research/R3-cocktail-party-distance-mechanisms.md', r"A location switch cut word recall by ~10\.7 points[\s\S]{0,120}doubled masker confusions \(9\.2% → 18\.8%\) and cost 7–9 points\s*\n\s*on comprehension questions\. The cost was spread evenly across words"),
    ('Agus 2010: a noise met a few times recognised again after 16.5 days on average', 'docs/research/v1.1/R11-papers-fetched.md', r"Learned noises\s*\n?\s*were recognised again after a mean of 16\.5 days"),
    ('Wright & Sabin 2007: 360 trials a day no learning, 900 learned, even at equal totals', 'docs/research/v1.1/R10-papers-read.md', r"900/day improved \(15\.9 → 9\.9 Hz over 6 days\); 360/day did not[\s\S]{0,140}the number of\s*\n?\s*trials \*\*per day\*\* mattered"),
    ('Yund & Woods 2010: a repeated sentence list gained 2.7 dB from item learning, unique lists 0.3 dB', 'js/lab/ledger.js', r"a repeated sentence list gained 2\.7 dB from item\s*\n\s*learning, unique lists 0\.3 dB"),
    ('McAuley 2020: the target uneven cost 11 points (57 -> 46 %), the background uneven helped 11; alone about 99 % clear', 'docs/research/v1.1/R13-changing-voices.md', r"Alone, even m = 0\.75 sentences stayed ≈ 99 % intelligible[\s\S]{0,200}cut accuracy from 57 % to 46 %[\s\S]{0,80}altering the \*background\* instead raised it\s*\n?\s*from 46 % to 57 %"),
    # chapter 2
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
    ('listen-only block: Skip the rest ends it early', 'js/ui/listen.js', r"ES\.ui\.button\('Skip the rest'"),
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
    ('fix round 4: a format plays only where the easiest plan with it clears the floor + 0.05; else the step below; 3 such sets in a row step the ladder back', 'js/engine/answers.js', r"a format is played only where the plan can still reach the adaptation floor with\s*\n\s*it \(every dial at its easiest level ≥ 0\.65 \+ roomMargin\); else the set plays the step below, and after backAfter\s*\n\s*such sets in a row the ladder steps back[\s\S]{0,6000}roomMargin: 0\.05, backAfter: 3, midMargin: 0\.02"),
    ('fix round 4: typed trials planned 0.71-0.75 in every exercise in the Edge sims', 'js/engine/answers.js', r"planned\s*\n?\s*0\.71–0\.75 in every exercise, 0\.1–0\.3 % below the floor"),
    ('fix round 4: a set whose easiest plan falls under the floor mid-set plays the step below from that trial on', 'js/engine/flow.js', r"a typed or six-option set whose easiest plan has fallen below the floor \+ midMargin\s*\n\s*since it started \(the learned offset or the estimates moved\) plays the step below from this trial on"),
    ('floor: below 0.65 (switch cost included) the dials ease to their easiest; only then is a trial planned there; about 0.5 % of trials', 'js/engine/controller.js', r"a plan below p = 0\.65 \(the switch cost\s*\n\s*included\) eases the other dials, then the focus dial, to their easiest levels; only where even those are predicted\s*\n\s*below it is a trial planned there[\s\S]{0,200}about 0\.5 % of trials in the Edge sims"),
    ('fix round 4, Far: after a miss at 2 m or more the echo line states the trial\'s own direct-to-echo ratio', 'js/ex/far.js', r"if \(drr <= -6\) return at \+ 'the echo is much louder than the voice itself, by about '[\s\S]{0,9000}if \(!result\.correct && dist >= 2\) lines\.push\(echoLine\(t, dist, r\)\);"),
    ('fix round 4, Repair: a first day plays call-sign phrases (a name, a word and a number); sentences from the next day of training', 'js/ex/repair.js', r"A voice says a name, a word and a number, and the word is lost under a burst of noise or a gap\.[\s\S]{0,9000}From your next day of training, whole sentences take their place\."),
    ('fix round 4, Repair: every option fits the sentence, also at the six-option step', 'js/ex/repair.js', r"Every option fits the sentence, also at the six-option step"),
    ('fix round 4, Seek: Give up and show the path ends the board as not finished', 'js/ex/seek-trace.js', r"'Give up and show the path', 'ghost', 'tr-give', function \(\) \{ if \(tr\.activeMs\(now\(\)\) > 0\) finish\('gave up'\); \}"),
    ('Echo asks one fewer question than the message holds, at most 3 (the easiest message: 2 details, 1 question)', 'js/engine/items/echo.js', r"var asked = C\.sample\(rng, chosen\.map\(function \(f, i\) \{ return i; \}\), Math\.min\(3, Math\.max\(1, chosen\.length - 1\)\)\);"),
    ('fix round 4: Echo had no typed trials in the Edge sims (its easiest typed plan is below the bar)', 'docs/dev/progress/engine.md', r"Echo 75\.4/83\.3 % → no typed trials"),
    ('fix round 4: Path mode plays Conversation, which has no path, at the edge', 'js/ui/screens/settings.js', r"Conversation, which has no Path, plays at your edge\."),
    ('fix round 4: a set that cannot be made says why by cause (sounds, an error in the app, no sounds in this version)', 'js/ui/screens/results.js', r"error: 'Earshot could not make its trials \(an error in the app, not your connection or device\)[\s\S]{0,200}material: 'This version of Earshot has no sounds for this set yet \(not your connection or device\)"),
    ('week card: a session counts once one of its sets is played at least halfway; fixed sets do not count', 'js/ui/widgets.js', r"A session counts once one of its sets is played at least halfway \(fixed sets such as the Daily minute do not count here\)\."),
    ('a set ended with fewer than half its trials answered is partial and counts no sitting', 'js/ui/session.js', r"ended early with fewer than half its trials answered, or after too many replacements"),
    ('room gift: one of 6 measured rooms, never one given before', 'js/game/rhythm.js', r"the 20 responses are 6 rooms at several distances, so a\s+gift is a room, never one given before under another distance"),
    ('Lab cards: the voice\'s level against the noise (Matrix, Digits), against the other voices (Two voices, Open sentences); lower is better', 'js/lab/probes.js', r"The voice’s level against the noise when you catch half the words\. Lower \(more negative\) is better\.[\s\S]*The voice’s level against the noise when you get half of the triplets fully right\. Lower \(more negative\) is better\.[\s\S]*Your voice’s level against the two other voices when you still follow it\. Lower \(more negative\) is better\."),
    ('Lab card, Open sentences: the reader\'s level against the other voices; lower is better', 'js/lab/probes-11.js', r"The reader’s level against the other voices when you still catch half the key words of a sentence\. Lower \(more negative\) is better\."),
    ('Credits: AIR\'s own MIT notice beside the Apache one', 'js/ui/screens/credits.js', r"T\.air \? notice\('Aachen Impulse Response database \(MIT\)', T\.air\) : null"),
    ('tutorial Skip asks first', 'js/ui/tutorial.js', r"title: 'Skip the tutorial\?'"),
    ('fix round 4: six options add two more rhymes of the family, or two more Repair endings that fit the sentence', 'js/engine/items/common.js', r"the six-option step's first extra options are\s*\n\s*// the set's own extras \(vocab\.sixExtra: two more rhymes of the family, or a Repair frame's candidates that did not\s*\n\s*// ship, which fit the sentence\)"),
    ('typed step back: it can step up again by the usual rule (level held, two training days on the step below)', 'js/engine/answers.js', r"it can step up again by the usual rule: the level held, two training days on the step below"),
    ("options: the other voices' words first, then the crossed set (the cue's other answers); six adds pool words, a same-length pair where it can", 'js/engine/items/common.js', r"R14: the other voices' words first \(B9\), then the cue's other answers, then \(six options, or a cue set smaller than\s*\n\s*// n\) pool words: a further same-length pair that is no option's sound-alike, else single pool words"),
    ("outside a crossed set: sound-alikes from the player's own confusions, then phoneme neighbours", 'js/engine/items/common.js', r"a word's sound-alike partners come from real confusions first — this\s*\n\s*// player's own \(answer heard as that word\), then phoneme neighbours \(data/phon\.js\), then the vocabulary's\s*\n\s*// neighbours"),
    ('Clopper 2006: six real-error options 67 %, open set 45-47 %, twelve random words 92 %', 'docs/research/v1.1/R11-papers-fetched.md', r"open-set was 45–47 % throughout[\s\S]*\| 3 \| 12 \| random words from the set \| 92 \|[\s\S]*\| 4 \| 6 \| 5 of the open-set-error foils \| 67 \|"),
    ('typed scoring: any order; plurals, homophones, numbers and times in any common form ("1945", "6:30pm" = "half past six") and non-word slips count; another real word is wrong', 'js/engine/typed.js', r"Per\s*\n\s*keyword, in any order[\s\S]{0,400}a homophone, the same number\s*\n\s*or time in any common form \(\"1945\" = \"nineteen forty five\"; \"6:30pm\" = \"half past six\"\)[\s\S]{0,600}A different real word is wrong"),
    ('typed R15: one guess per slot; another option, pool word, another voice\'s word or another number in the line scores wrong with "two answers: pick one"; other words free', 'js/engine/typed.js', r"R15: one guess per slot\. A slot counts only when the line holds no other candidate for it: another option, a word of\s*\n\s*the slot's reachable pool \(slot\.pool, set by items/common\.js\), another voice's word \(foils 'masker'\), another number\s*\n\s*or time in a number or time slot, or a real sound-alike of the keyword\. Such a slot is wrong, kind 'hedge', note\s*\n\s*\"two answers: pick one\"\. Harmless extras stay free"),
    ('committing to one answer scored about half (fix round 4: 0.475-0.529; hedging in 1.2: engine12 row below)', 'docs/dev/progress/engine.md', r"tests/sim/answers\.mjs: two candidates typed\s+0–0\.102 vs committing 0\.475–0\.529"),
    ('Bosker 2021: fuzzy scoring tracked human scorers at r about 0.92', 'js/engine/typed.js', r"Bosker 2021: fuzzy matching tracked human\s*\n\s*scores at r ≈ 0\.92"),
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
    ('a recorded stretch plays only while its count plus every hearing the trial can add stays within 4 a fortnight', 'js/engine/items/beds.js', r"a stretch plays only when its count plus every hearing the trial can still add stays\s*\n\s*within LIMIT"),
    ('bed limit 4 hearings a fortnight; recorded share 45 %', 'js/engine/items/beds.js', r"var P = \{ STEP: 0\.5, WEEK: 7 \* 86400000, PREFER: 1, LIMIT: 4, CAP: 3, SHARE: 0\.45, MAXC: 35 \};"),
    ('simulated daily players: most-heard half-second 4 a fortnight', 'docs/dev/reviews/RV11b-science.md', r"most-heard half-second 4 a fortnight \(every player\)"),
    ('36 training beds (recordings)', 'docs/dev/STIMULI.md', r"36 training beds,\s*\n?\s*2,162 s"),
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
    ('overnight check: voices that were not in that set (not Voices or Conversation)', 'js/engine/planner.js', r"var NEW_VOICES = \{ crowd: 1, far: 1, strange: 1, repair: 1, echo: 1, seek: 1 \};[\s\S]*'\. The first three trials check it again after a night\\'s sleep' \+ \(NEW_VOICES\[best\.ex\] \? ', with voices that were not in that set\.'"),
    ('Path skips the overnight check; Free skips it and fresh ears', 'js/engine/planner.js', r"if \(mode === 'free' && opts\.exId\) \{[\s\S]*ctx\.night && mode !== 'path'"),
    ('week card shows the player\'s plan once set', 'js/ui/widgets.js', r"'Your plan: ' \+ U\.plural\(p, 'session'\)"),
    ('season end: two sittings a week; Lab re-check 28-42 days after the last sitting; goals 12 days, 4 exercises, 3 firsts', 'js/game/season.js', r"var P = \{ days: 42, recheckFrom: 28, recheckTo: 42, keepPerWeek: 2, goalDays: 12, goalExercises: 4, goalFirsts: 3 \};"),
    ('plateau 1.1: 6 sessions (up to 10 for 160 trials), 3 checks in a row, no best in 3 sessions', 'js/engine/plateau.js', r"var DEFAULTS11 = \{ window: 6, persist: 3, minTrials: 160, setsMin: 10, maxWindow: 10, pbSessions: 3 \};"),
    ('plateau: band 0.15 dB a session, 80 % bound', 'js/engine/plateau.js', r"var DEFAULTS = \{ window: 10, band: 0\.15"),
    ('plateau: earliest call at the 8th session (window 6 + 2 earlier windows)', 'js/engine/plateau.js', r"if \(all\.length < win \+ 1\) return null;[\s\S]*for \(var pi = 1; pi < persist; pi\+\+\)"),
    ('plateau: at most one card a session', 'js/engine/plateau.js', r"1\.1: at most one plateau card per session, across exercises \(B4\)"),
    ('plateau 1.1 order: dose, stage, material, anchors, strategy, sleep, rest, focus', 'js/engine/plateau.js', r"var ORDER11 = \['dose', 'stage', 'material', 'anchors', 'strategy', 'sleep', 'rest', 'focus'\];"),
    ('plateau dose lever: under the amount on half of the last 4 days; its next 5 sessions put it first with time for its full amount', 'js/engine/plateau.js', r"dose: days\.length >= 2 && under\.length \* 2 >= days\.length[\s\S]*Its next 5 sessions put it first and keep time for its full daily amount[\s\S]*if \(b\.kind === 'dose'\) pl\.doseN = 5;"),
    ('plateau stage lever: random with cost > 0.05 -> runs; blocked 4 days -> runs', 'js/engine/plateau.js', r"\(rec\.s === 'random' && sw\.s > S\.GATE\.swMax\) \|\| \(rec\.s === 'blocked' && rec\.days >= 4\)"),
    ('plateau rest: 3 sessions, never the Focus target', 'js/engine/plateau.js', r"rest: target !== ex,[\s\S]*if \(b\.kind === 'rest'\) pl\.rest = 3;"),
    ('plateau: a lever tried in this stall waits until the others had their turn', 'js/engine/plateau.js', r"the first lever that applies and has not been tried in this stall"),
    ('plateau simulation of 1.2 with the calibrated plan (fixP12, Edge 40 learners, six runs): about a third of true stalls caught (0.29-0.42), false alarms at most 5 of about 110 improving learners; the guide says about a third, under 5 %', 'docs/dev/requests.md', r"about a third of true stalls get a card \(0\.29–0\.42 over six runs; false alarms 0–5 of about 110 improving trends\)"),
    ('plateau: no card in a fresh-ears sitting nor across a break of more than 14 days', 'js/engine/plateau.js', r"RV11-play P16: no card in a fresh-ears sitting[\s\S]{0,1200}> 14 \* 86400000\) return null;"),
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
    ('Conversation: Voice 1 speaks first; the top step types the answers', 'js/ex/conversation.js', r"Voice 1 is whoever speaks first\. At the top step you type your answers to the questions instead\."),
    ('Conversation: wrong picks labelled; after a miss the words one turn a line', 'js/ex/conversation.js', r"what a wrong pick\s*\n\s*was \(said, but no answer to this question; a sound-alike; another voice\), the conversation's words line by line,\s*\n\s*and after a miss the conversation again with its words"),
    ('Conversation: headphones ±25-45°; a room on 25 % from variety 0.6', 'docs/dev/progress/engine.md', r"a room on 25 %\s*\n?\s*of trials from variety 0\.6; talkers placed ±25–45° with headphones"),
    ('Conversation: least heard first per class; heard whole, from the second turn or without the last', 'js/engine/items/conversation-pick.js', r"per player and talker class the exchanges come least-heard-first[\s\S]{0,700}the whole exchange, or joined at its second turn, or left before its last turn"),
    ('Conversation, offline file: the 69 exchanges of 1.1 (single-file check)', 'docs/dev/STIMULI.md', r"every kept clip's pack present \(2,759 clips\), 69 exchanges, the 20 measured rooms"),
    ('Conversation: 62 scored exchanges with 121 questions, 3 for the tutorial, 4 heard only', 'docs/dev/progress/engine.md', r"4 exchanges with nothing\s*\n\s*else \(conv-014, -059, -067, -068\) are practice only and play in listen-only blocks of their class, first\. Now 62\s*\n\s*scored exchanges, 121 scored questions, 27 practice questions, 3 tutorial exchanges"),
    ('Conversation: written wrong options that answer the question plausibly, said ones first; questions blind readers answered are practice only, never asked', 'js/engine/items/conversation-pick.js', r"every question carries at least three written wrong options that\s*\n\s*answer it plausibly[\s\S]{0,1200}questions that blind readers answered from the question and options alone carry\s*\n\s*`practice: true` and are never asked"),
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
    ('weekly: Matrix and Two voices; rotation Digits, Rooms, New voice, Story, Open, Space, New places, Story through surprises; Matrix twice for the first 8', 'js/lab/schedule.js', r"var ROTATION = \['digits', 'rooms', 'newvoice', 'story', 'open', 'space', 'newplace', 'storyev'\];\s*\n\s*var EVERY_WEEK = \['matrix', 'twovoices'\];\s*\n\s*var DOUBLE_WEEKS = 8;"),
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
    ('level: measuring week 7 days; careful side z 2 (98 %); two passes on different days within 21, the second on new trials (renew 1); PB 2 dB or a level', 'js/game/marks.js', r"var P = \{ measureDays: 7, startN: 50, minN: 6, stepDb: 1\.5, stepOrd: 0\.5, z: 1\.28, zw: 2, renew: 1, passes: 2, gapDays: 1, newTrials: 1, windowDays: 21, bandBase: 1, graceDays: 7,\s*\n\s*pbDb: 2, pbOrd: 1, pbMain: 1"),
    ("a later pass needs a later day and new trials: renew x the window's trials at the last pass", 'js/game/marks.js', r"A later pass needs a later day and new trials: at least P\.newTrials, and P\.renew times the window's\s*\n\s*trials at the last pass"),
    ('the careful side in words: z 2 -> 98 %', 'js/game/marks.js', r"/\*\* The careful side in words: the one-sided bound of P\.zw as a percentage \(2 → 98\)\. \*/"),
    ('personal bests: careful value (90 %), main dial, after the measuring week, 2 dB or a whole level', 'js/game/marks.js', r"Personal bests \(C3\): only on the careful value \(core\.claim\), only after the measuring week, only for the set's main\s*\n\s*dial, and only when it beats the best careful value so far by P\.pbDb \(2 dB\) or P\.pbOrd \(one whole level\)\."),
    ('level = rungs confirmed: dial rungs, venue masteries and encores, Trace ceilings; never taken away', 'js/game/marks.js', r"var COUNTED = \{ rung: 1, venue: 1, encore: 1, trace: 1 \};"),
    ('the window: the last 150 scored trials of the exercise; a dial reported with 15 focus trials', 'js/game/window.js', r"var P = \{ n: 150, keep: 150, minFocus: 15, minNuis: 5,"),
    ('window: memory-possible, catch, set-aside, listen-only, warm-up and fixed-set trials left out', 'js/game/window.js', r"if \(s\.learn === false \|\| m\.learn === false \|\| s\.noUpdate \|\| s\.warmup \|\| s\.tutorial \|\| m\.demo \|\| m\.catch \|\| m\.memoryPossible === true\) return null;\s*\n\s*if \(result\.aside \|\| result\.isCatch \|\| result\.listen \|\| m\.listen\) return null;\s*\n\s*if \(m\.daily \|\| m\.weekly \|\| m\.yardstick \|\| s\.yardstick\) return null;"),
    ('the first week\'s rungs said once ("you handled N rungs")', 'js/game/record.js', r"'Your first week in ' \+ G\(\)\.venues\.exName\(ex\) \+ ' is measured' \+ \(found\.length \? ': you handled '"),
    ('the ± band widens with weeks away beyond a grace week; never lowers the number', 'js/game/marks.js', r"The ± band is Glicko-style: a break widens it, it never lowers the number"),
    ('the level describes what a player handles now; no growth claim; improvement only from the Lab', 'docs/dev/CONTRACTS-v1.1.md', r"Earshot level describes what a player handles now; it makes no growth claim\.[\s\S]{0,900}claims of improvement come only from the Lab's verdicts"),
    ('R16 sims (5 seeds): unsupported rungs at most 4.2 % of players on any check day; improvers +9 to +11 from day 14 to 56', 'docs/dev/reviews/RV11b-science.md', r"players holding an unsupported counted rung: day 28 4\.2/0/0/0/0 %, day 56 0/0/0/4\.2/0 %[\s\S]{0,200}improvers' rise day 14→56: \+10\.5, \+9, \+10, \+9, \+11"),
    ('R16 sims: non-learners from 2-3.5 at day 14 to 8-10.5 at day 56, mostly first rungs on new exercises or dials', 'docs/dev/reviews/RV11b-science.md', r"Non-learners' median level goes\s*\n?\s*from 2–3\.5 at day 14 to 8–10\.5 at day 56[\s\S]{0,200}mostly first rungs on new exercises or dials"),
    ('non-learner personal bests about 4 % of sessions', 'docs/dev/reviews/RV11b-science.md', r"C3 non-learner personal bests \(40 × 42 days, venues on\) \| 4\.09 % of sessions"),
    ("meters: rungs, a bar toward the next rung from the window's careful reading; one-day passes said; the bar keeps the furthest reached", 'js/game/screen-progress.js', r"\(n\.pending \? 'Handled on one day; a second training day confirms it: ' : 'Next: '\)[\s\S]{0,300}The bar holds the furthest you have reached toward it"),
    ('"How sure did your answers feel" in about one session in three', 'docs/dev/progress/game.md', r"\"How sure did your answers feel\?\" after a set in\s*\n?\s*about one session in three"),
    ('"How sure did your answers feel in that set?"', 'js/game/ui.js', r"'How sure did your answers feel in that set\?'"),
    ('yardsticks: every 14 days, tier at 55 %, up after two runs at 85 %; results side by side; no mark, no claim', 'js/game/yardstick.js', r"its results shown side by side as facts\. They make no mark and no claim of improvement[\s\S]{0,2500}var P = \{ every: 14, dueDays: 13, tierP: 0\.55, upP: 0\.85"),
    ('yardsticks for Crowd, Far, Strange (phone line), Repair, Echo, Conversation', 'js/game/yardstick.js', r"var TIERS = \{\s*\n\s*crowd: [^\n]*\n\s*far: [^\n]*\n\s*strange: \[\{ phone: 2 \}, \{ phone: 4 \}, \{ phone: 6 \}\],\s*\n\s*repair: [^\n]*\n\s*echo: [^\n]*\n(?:\s*//[^\n]*\n)?\s*conversation: "),
    ('yardstick sets two to three minutes: 6-14 trials at the planner\'s 7-20 s a trial', 'js/game/yardstick.js', r"var TRIALS = \{ crowd: 12, far: 12, strange: 12, repair: 14, echo: 6, conversation: 8 \};"),
    ('yardsticks: a Home card; never count toward the day\'s amount', 'docs/dev/CONTRACTS-v1.1.md', r"Home offers a due yardstick as\s*\n?\s*its own card, like a Lab check-in; a reload during one restarts it; they never count toward the day's amount"),
    ('seasons: 42 days; one goal from three about practice and variety; card; nothing resets', 'js/game/season.js', r"lasts DAYS days of the calendar\. The player picks one goal from three \(practice and variety: days trained,\s*\n\s*exercises trained, firsts found\); nothing resets or expires"),
    ('season goals: train on 12 different days, train 4 exercises, find 3 firsts', 'js/game/season.js', r"text: 'Train on ' \+ P\.goalDays \+ ' different days this season' \},\s*\n\s*\{ id: 'exercises', kind: 'exercises', n: P\.goalExercises, text: 'Train ' \+ P\.goalExercises \+ ' different exercises this season' \},\s*\n\s*\{ id: 'firsts', kind: 'firsts', n: P\.goalFirsts, text: 'Find ' \+ P\.goalFirsts \+ ' firsts this season: right answers harder than any before' \}"),
    ('season card: rungs handled, level at start and end, voices, venues, daily minutes, sittings, the goal', 'js/game/season.js', r"marks: ms\.length, families: fams, level0: s\.level0 \|\| 0, level1: ms\.length \+ \(s\.level0 \|\| 0\),\s*\n\s*voices: voices, venues: venues, dailies: dailies, sittings: sittings, goal:"),
    ('Rodrigues 2022: pull faded after about 4 weeks, partly recovered weeks 6-10, 14 weeks', 'docs/research/v1.1/R8-game-features.md', r"the effect held or grew for ~4 weeks, then declined[\s\S]{0,200}partly recovered between weeks 6 and 10"),
    ('weekly plan 1-7 sittings; cumulative counts; gift after a week below the plan: a cast voice, then a measured room', 'js/game/rhythm.js', r"a cast voice met early, with its own\s*\n\s*introduction; once every cast voice is met, a measured room heard with a voice the player knows"),
    ('a sitting counts with a complete training set; not the daily minute, weekly night out or a yardstick alone', 'js/game/rhythm.js', r"A sitting counts toward the plan when it holds a complete training set: not a set tried for a trial or two and\s*\n\s*left \(FRESH-B-11 M6\), not a fixed set alone \(the daily minute, the weekly night out, a yardstick"),
    ('the week card counts sittings (rhythm.sitting)', 'js/ui/widgets.js', r"if \(R && typeof R\.sitting === 'function' && !s\.demo\) \{ try \{ return !!R\.sitting\(s\); \}"),
    ('recap: "5 rooms, 9 voices, 4 kinds of noise"', 'js/game/recap.js', r"\"Last week: 5 rooms, 9 voices, 4 kinds of noise\""),
    ('daily minute: seed = UTC date, identical for everyone, 7-8 trials, never teaches the learner', 'js/game/daily.js', r"One seeded challenge per day, the seed being the UTC date[\s\S]{0,200}a fixed easy → hard ramp of 7–8 trials[\s\S]{0,300}Trials never teach the learner \(learn:false\)"),
    ('daily card: ticks/crosses, score, code, Chimera link; first complete run; no streak', 'js/game/daily.js', r"The first complete run of a day is that day's card; later runs are practice\. No streak[\s\S]*Share text and image carry ✓/✕ per trial \(no answers\), the score, a code a friend can paste, and the Chimera link"),
    ('ghost: own best run one step further, or a friend\'s code; shown only after the set', 'js/game/daily.js', r"your own best run of the\s*\n\s*same exercise, one step further \(its first miss turned into a hit\), or a friend's run of the same day pasted\s*\n\s*as a code, shown as it is\. The race is shown only after the set, never during a stimulus\."),
    ('Feltz 2012: moderate gap best (inverted U)', 'docs/research/v1.1/R8-game-features.md', r"moderate gap best \(\+51\.4 s vs \+22\.5 low,\s*\n\s*\+26\.9 high; inverted U"),
    ('crew card: codes added together, no ranking', 'js/game/daily.js', r"Crew card \(C6\): friends' codes of the same day or week added together with yours: trials right together and the\s*\n\s*rungs at least one of you cleared\. No ranking"),
    ('the cafe lists a Conversation set: two people talking at the next table', 'js/game/data.js', r"\{ ex: 'conversation', pin: \{ talkers: 0, overlap: 1, similar: 0 \}, dial: 'snr', label: 'Two people talking at the next table' \}"),
    ('Many voices venues are all Crowd (stop at 0 dB)', 'js/game/data.js', r"id: 'concert'[\s\S]{0,200}head: \{ ex: 'crowd', pin: \{ talkers: 2, similar: 2, space: 6 \}, dial: 'tmr' \}"),
    ('venue earshot: careful side first; only a careful earshot at the floor reads (top)', 'js/game/venues.js', r"moved to its careful side first, so a player short of the\s*\n\s*// floor sees their own level; only a careful earshot at or past the floor reads as the top"),
    ('encores: venue at its top on two days -> mastered, a rung of the level; encore with closer voices or a harsher room', 'js/game/recap.js', r"a venue whose careful earshot reaches the top of its scale on two days is mastered \(a mark\); an\s*\n\s*encore of it opens \(closer voices, a harsher room\)[\s\S]{0,200}masteries and encores are rungs of the level"),
    ('a mastery pass: read at zw through the window, after a set at that venue or one a day per line', 'js/game/recap.js', r"ok = !\(m && m\.c\) && mastered\(cond, pp\.zw\);[\s\S]{0,200}a pass after a set played at this venue, or else one pass a day per line of venues"),
    ('surprise firsts: after the measuring week, a step beyond the start, at most one a session, never random', 'js/game/recap.js', r"Surprise firsts: the first right answer at a level of a dial harder than every right answer before, at least one\s*\n\s*mark step beyond the dial's start, after the exercise's measuring week, at most one a session; informational,\s*\n\s*never a prize to chase, never random"),
    ('milestones: Tuning in at 3, Equal footing at 0; text "about 7 times in 10 with ..."', 'js/game/milestones.js', r"3: 'Tuning in', 0: 'Equal footing'[\s\S]*'You follow a voice about 7 times in 10 with '"),
    ('Results: answers set aside (faster than your own quickest) are out of the counts and said', 'js/ui/screens/results.js', r"' faster than your own quickest answers, so ' \+ \(T\.aside === 1 \? 'it was' : 'they were'\) \+ ' set aside, not scored\.'"),
    ('Results: a "Played:" line names the levels the set played', 'js/ui/screens/results.js', r"return parts\.length \? 'Played: ' \+ parts\.join\(' · '\) : '';"),
    ('invitations at personal bests, marks, season ends and exports, never during a set', 'docs/dev/CONTRACTS-v1.1.md', r"Chimera invitations at\s*\n?\s*personal bests, marks, season ends and exports only, never during a set\."),
    # chapter 7: data
    ('a 1.0 save loads in 1.1 without loss', 'docs/dev/CONTRACTS-v1.1.md', r"Saves stay compatible: a 1\.0 save loads in 1\.1 without loss"),
    ("trial rows (v2): condition, stage, masker mix, level rank, answer mode, rt, the B7 arm, the room's rt60 and drr", 'js/engine/migrate.js', r"var ROW_V2 = ROW_V1\.concat\(\['cond', 'stage', 'planned', 'clip', 'voice', 'maskers', 'maskerWords', 'masker', 'bed', 'bedOffset', 'levelRank', 'f0gap',\s*\n\s*'mode', 'arm', 'sw', 'review', 'answered', 'options', 'catch', 'aside', 'rt', 'src', 'kinds', 'rt60', 'drr'\]\);"),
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
    # 1.1.0 release candidate (fix round 3: R14-R17), checked with --code against the commit the guide documents
    ('no Today card after fixed sets', 'docs/dev/DECISIONS.md', r"no Today card after fixed sets \(learn false\)"),
    ('the New chip only when the condition changed within the set', 'js/ui/trialcue.js', r"the \"New\" chip shows only when the condition changed from the set's previous trial"),
    ("Crowd opens a new player's first session", 'js/engine/planner.js', r"Crowd opens: loud\s*\n\s*// places are the owner's first priority"),
    ('Home: Play one exercise', 'js/ui/screens/home.js', r"ES\.ui\.button\('Play one exercise'"),
    ('R14: every scored word in a crossed set said by one voice; four answers per cue; answer drawn uniformly; options = the set', 'tools/audio/content_r14.py', r"So every scored word sits in a CROSSED set said by ONE voice: the items that share all their other words \(the\s*\n\s*slot's cue\) say at least four different words in that slot, and the generator offers those words as the options\s*\n\s*\(cue-matched foils\)\. Within a voice, the answer is drawn uniformly at random"),
    ('R14 check: a memory responder that knows the voice and every other word of the item', 'docs/dev/CONTRACTS-v1.1.md', r"Check \(tests/sim/items\.mjs; real planner, flow and\s*\n\s*generators; ≥ 12 players × 28 days; a low-variety and a high-variety profile\): a memory responder remembers every item\s*\n\s*it heard with its answers"),
    ('R14 memory responder 0.216-0.268 with four options (36 players, low variety, every exercise and week)', 'docs/dev/progress/stimuli.md', r"R14 memory responder within target in every\s*\n?\s*exercise and week \(36 players, low variety: 0\.216-0\.268"),
    ('R14 voices: Crowd 17 (12 + 5), Far 12, Strange 13, Repair 78 frames / 312, Echo 10', 'docs/dev/STIMULI.md', r"\| Crowd \|[^\n]*\| 17 voices \(cohort A 12, B 5\), 272 \|[^\n]*\n\| Far \|[^\n]*\| 12 voices, 216 \|[^\n]*\n\| Strange \|[^\n]*\| 13 voices \(tiers 1/2/3: 3/2/3, plain 5\), 208 \|[^\n]*\n\| Repair \|[^\n]*\| 20 voices × 4 frames, 320 \| 78 frames, 312 \|[^\n]*\n\| Echo \|[^\n]*\| 10 voices, 355 \|"),
    ('Repair: the frames of 20 voices ship (two frames of one voice dropped)', 'docs/dev/STIMULI.md', r"Repair two frames of p1100"),
    ('natural recordings and conversations cannot be crossed: heard before = memory-possible', 'docs/dev/STIMULI.md', r"Natural recordings cannot be crossed \(Strange's LibriVox sentences, Conversation's turns\): the generator marks a\s*\n\s*trial `meta\.memoryPossible` when the player has heard the item before, and the learner, level and plateau skip it\."),
    ('memory-possible trials train, are logged and move nothing', 'docs/dev/progress/engine.md', r"memory-possible trials \(R14 c\) train, are logged \(set record `memory`\) and move nothing"),
    ('Crowd: cohort A fan/pan/van/can x two/three/seven/eight; cohort B cake/lake/snake/rake x four/five/six/nine', 'tools/audio/content_r14.py', r"'A': \(P\.STARTER, \['fan', 'pan', 'van', 'can'\], \['two', 'three', 'seven', 'eight'\]\),\s*\n\s*'B': \(P\.WAVE2_KOKORO, \['cake', 'lake', 'snake', 'rake'\], \['four', 'five', 'six', 'nine'\]\),"),
    ("Crowd: one name per voice; the other talkers from the target's cohort", 'tools/audio/content_r14.py', r"Each voice has ONE name and says every word of its cohort's rhyme\s*\n\s*family with every number of the cohort's number set \(4 x 4 = 16 phrases\)[\s\S]{0,200}a trial's other talkers come from the target's cohort"),
    ('Crowd: one voice says its call sign (a name), then a word and a number', 'js/ex/crowd.js', r"it says its call sign \(a name\), then a word and a number\."),
    ('Brungart 2001: a call sign with a colour (4) and a number (8)', 'docs/research/v1.1/R10-papers-read.md', r"Target = a call-sign phrase \(fixed call sign\)\s*\n\s*with a colour \(4\) and a number \(8\)"),
    ('Far: one carrier per voice, two rhyme families crossed (16) + 2 room cues', 'tools/audio/content_r14.py', r"- Far: one carrier sentence per voice with two noun slots, a rhyme family of four in each, crossed \(16 sentences\),\s*\n\s*plus two room-cue sentences per voice"),
    ('Far example: Could you pass me the crab/cab/tab/lab and the boot/suit/fruit/root', 'data/vocab.js', r"^(?=[\s\S]*\"text\":\"Could you pass me the lab and the suit\?\")(?=[\s\S]*\"text\":\"Could you pass me the tab and the fruit\?\")(?=[\s\S]*\"text\":\"Could you pass me the cab and the root\?\")"),
    ('Strange: "The A verbs the B." per voice, two two-syllable rhyme families crossed (16)', 'tools/audio/content_r14.py', r"- Strange: \"The A verbs the B\.\" per voice: one verb, two two-syllable rhyme families, crossed \(16\)\."),
    ('Strange example: The butter chases the feather.', 'data/vocab.js', r"\"text\":\"The butter chases the feather\.\""),
    ('Strange: a natural sentence heard before trains without counting (memoryPossible)', 'js/engine/items/strange.js', r"R14 \(c\): a natural recording cannot be crossed \(its reader said it once\), so after this player's first hearing it"),
    ('Repair: four frames x four endings per voice; strong = all four fit, little = rhymes; only the slot word is lost', 'tools/audio/content_r14.py', r"- Repair: per voice four frames with four endings each \(16\): two class-constrained frames \('hi': the sentence\s*\n\s*narrows the gap to a kind of thing and all four fit; hearing decides\) and two neutral frames \('lo'\) whose four\s*\n\s*endings rhyme\. Only the frame's slot word is ever lost\."),
    ('Repair examples: For dessert she baked a crumble, muffin, pudding or brownie / Please write down the flight, light, night or sight', 'data/vocab.js', r"^(?=[\s\S]*\"text\":\"For dessert she baked a crumble\.\")(?=[\s\S]*\"text\":\"For dessert she baked a muffin\.\")(?=[\s\S]*\"text\":\"For dessert she baked a pudding\.\")(?=[\s\S]*\"text\":\"For dessert she baked a brownie\.\")(?=[\s\S]*\"text\":\"Please write down the flight\.\")(?=[\s\S]*\"text\":\"Please write down the light\.\")(?=[\s\S]*\"text\":\"Please write down the night\.\")(?=[\s\S]*\"text\":\"Please write down the sight\.\")"),
    ('Repair: context "some" draws items one step off (strong or little) and reports what played', 'js/engine/items/repair.js', r"for \(var off = 0; off < 3 && !cand\.length; off\+\+\) \{\s*\n\s*cand = all\.filter\(function \(it\) \{ return Math\.abs\(PRED\.indexOf\(it\.pred\) - want\) === off; \}\);[\s\S]{0,1500}dials\.context = PRED\.indexOf\(hit\.item\.pred\) >= 0"),
    ("Echo: messages put together from one-fact sentences of one voice; one fewer question than facts, at most 3; options = the frame's other values", 'js/engine/items/echo.js', r"a message is put together from one-fact\s*\n\s*sentences said by one voice[\s\S]{0,300}The questions ask one fewer fact than\s*\n\s*the message holds \(at most 3\) and each offers four values of its own frame"),
    ('Echo: six fact frames with six values per voice (36 sentences); thousands of combinations', 'tools/audio/content_r14.py', r"per voice six fact frames with six values each \(36 sentences\), any message\s*\n\s*is one of thousands of combinations"),
    ('Trace: a 4-px time bar in 1-s steps while tracing', 'docs/dev/DECISIONS.md', r"Trace shows a 4-px bar of the time left while tracing, moved in 1-s steps without transition"),
    ('Trace: progress counts only what is traced inside the clear band', 'js/ex/seek-trace.js', r"FRESH-B M5: how far along counts only what was traced inside the clear band"),
    ("Trace board ends at the path's end, at its time limit or on Show the path", 'js/ex/seek-trace.js', r"the board ends at the path's end, at its time limit or on \"Show\s*\n\s*the path\""),
    ('Seek tutorial: a marked example: on the path, 2.5 m off, back on', 'docs/dev/DECISIONS.md', r"Seek's tutorial adds a marked example \(practice board, path drawn: on the path 3\.2 s, 2\.5 m off 3\.2 s, back on 2\.6 s"),
    ("Seek search: decoys from the target's cohort first", 'docs/dev/progress/exB.md', r"R14 search scenes \(cohort decoys, cue answers,\s*\n\s*crossed preview\)"),
    ('a right answer moves on after 2-5 s (1.2 s + 0.22 s a word); a tap holds it', 'js/ui/trialview.js', r"function readMs\(\) \{ var w = String\(fb\.textContent \|\| ''\)\.split\(/\\s\+/\)\.filter\(Boolean\)\.length; return Math\.max\(2000, Math\.min\(5000, 1200 \+ 220 \* w\)\); \}"),
    ('Settings: Wait for me after each answer', 'js/ui/screens/settings.js', r"toggle\('Wait for me after each answer'"),
    ("nothing past an exercise's amount: another exercise only when its whole amount fits, else the sitting ends early", 'js/engine/planner.js', r"time left over \(RV11-play P6\): another exercise whose sets fit \(never a fourth\), never more sets of an exercise\s*\n\s*// past its day's amount; else the sitting ends early"),
    ('a sitting counts on the day it started; a pause of more than 45 minutes ends it', 'js/engine/dose.js', r"a sitting counts on the day it started: a sitting that\s*\n\s*crosses midnight is one training day \(a pause of more than 45 minutes ends a sitting[\s\S]*var SIT_GAP = 45 \* 60000;"),
    ('Lab: a baseline block stays open until its runs are in', 'docs/dev/progress/lab.md', r"a baseline block is done for the day only when its runs are all in; ended runs leave it open"),
    ('Lab: a result at the range\'s end reads "or worse" / "or better" without a margin; every result says which way is better', 'js/lab/runner.js', r"fin\.edge === 'bottom' \? ' or worse' : fin\.edge === 'top' \? ' or better' : ''[\s\S]{0,8000}dir = def\.better === -1 \? 'Lower is better' : 'Higher is better';"),
    ('a record that cannot be migrated is kept as it was, not saved; the app says so and suggests a backup', 'js/app.js', r"var MIGRATE = 'Part of your progress could not be updated by this version\. It is kept as it was and not saved here; export a backup in Settings\.'"),
    ('Results: at most three rungs named ("You handled: ..."), the rest in Progress', 'js/game/ui.js', r"mk\.slice\(0, 3\)\.forEach\(function \(m\) \{ items\.push\(\['k-mark', 'You handled: '"),
    ('map: a dash when the earshot has too few trials (status none)', 'js/game/screen-map.js', r"if \(s\.open\) return s\.earshot && s\.earshot\.status !== 'none' \? s\.earshot\.text : '–';"),
    ('DEMAND: hallway and park scenes added in 1.1 (BEDS3)', 'tools/audio/noise.py', r"'hallway-1': \('Hallway_1', 'demand', 'hum', 'OHALLWAY', 10\.0\),[\s\S]{0,300}'park-1': \('Park_1', 'demand', 'street', 'NPARK', 10\.0\),"),
    ('Freesound: five 60-s babble loops; Babble_2 under the party beat', 'tools/audio/noise.py', r"'babble-3': \('Babble_11', 'freesound', 'babble', 'crowd', 0, 1\),[\s\S]*'babble-4': \('Babble_1', 'freesound', 'babble', 'crowd', 10\.0\), 'babble-5': \('Babble_4', 'freesound', 'babble', 'crowd', 4\.0\),[\s\S]*crowd = load_audio\(CORPORA / 'ms-snsd' / 'wav' / 'Babble_2\.wav'\)"),
    ('Conversation: who said it asks who stated the fact; first, later, last, most speech and most turns each 1/k', 'js/engine/items/conversation-pick.js', r"the first speaker, each later voice, the last speaker, the talker with the most speech and\s*\n\s*the talker with the most turns each say the answer in 1/k of the trials[\s\S]{0,1600}so the voice\s*\n\s*that said the word is the voice that stated the fact"),
    ('Conversation: heard before = memory-possible (R14 c)', 'js/engine/items/conversation-pick.js', r"Memory \(R14 c\): heard\(\) says whether this player has heard an exchange before"),
    # ---- 1.2 (guide12; docs/dev/progress/guide12.md): each row is what the 1.2 guide says and where the code or notes say it
    # chapter 2: the offline file, the web version, parity
    ('offline file: four web-only packs (conversation2, music, rooms2, scenes)', 'data/packs.js', r'"conversation2":\{[^}]*"single":false[^}]*\}[\s\S]*"music":\{[^}]*"single":false[^}]*\}[\s\S]*"rooms2":\{[^}]*"single":false[^}]*\}[\s\S]*"scenes":\{[^}]*"single":false'),
    ('offline file leaves out about 4 MB of sound (3.98 MB, 287 clips)', 'docs/dev/STIMULI.md', r"left out conversation2 2\.33 MB, scenes 0\.64 MB, rooms2 0\.73 MB as WAV, music 0\.29 MB: 287\s*\n\s*clips, 3\.98 MB of sound"),
    ('the offline file says so under About and on each exercise card', 'tools/audio/single_subset.mjs', r"the shell shows `text` under About and,\s*\n//\s*on each exercise's card, ex\[exercise\]: what that exercise lacks"),
    ('a first session loads about 3.9 MB on the web (3.90 MB)', 'docs/dev/DECISIONS.md', r"brings the first session to 3\.90 MB"),
    ('parity rule: the weekly, the daily minute, yardsticks, held-out picks, Lab forms and season places use packs every build carries', 'docs/dev/DECISIONS.md', r"Parity rule: what must mean the same between players or between one player's runs \(the weekly, the daily minute, yardsticks, held-out picks, Lab forms, a season's places\) draws only from packs that every build carries"),
    ('tutorial: a practice trial allows one Listen again; captions wait their reading time', 'js/ui/tutorial.js', r"1\.5–4 s\), and in a practice trial one \"Listen again\" before answering"),
    ('headphones: someone walking past only with headphones (ignored on speakers)', 'js/audio/render-events.js', r"if \(c\.spatial === 'mono'\) rep\.ignored = 'speakers'; // contract §2\.1: headphones only"),
    # chapter 1 and 3
    ('modes: scene changes and surprises in Edge, Focus, Variety and Storm sets, never Path or Free', 'docs/dev/DECISIONS.md', r"Texts say surprises and scene changes come in Edge, Focus, Variety and Storm sets, never in Path or Free"),
    ('Storm row: everything at once, past the first week and first variety stage; else as Edge; never moves levels; right when settled', 'js/game/storm.js', r"when: 'Right when the normal sets feel settled and you want everything at once\.'[\s\S]*Each exercise joins after its first week of training and its first stage of variety; until then it plays as Edge\.'[\s\S]*keeps: 'Storm trials train your ear but never move your levels or your rungs\.'"),
    ('Storm is a sixth mode in Settings', 'js/ui/screens/settings.js', r"\['storm', 'Storm', 'Everything at once, mixed at random"),
    ('plateau: Storm, Wild Night and event trials stay out; a Storm session gets no plateau card', 'docs/dev/DECISIONS.md', r"Storm sets, Wild Night and event trials stay out of plateau windows[\s\S]*a Storm session gets no plateau card: the card waits for a session in the player's own mode"),
    ('fresh noise: places hold in Crowd, Far, Strange voices and Repair (sets of at least 20)', 'js/engine/scene.js', r"SW: \[0, 0\.125, 0\.25, 0\.5, 1\], SW_START: 1, SW_SET: 20, SW_UP: 0\.05, SW_DOWN: 0\.1, SW_N: 8, SW_TALKERS: 1,\s*\n\s*SWX: \{ crowd: 1, far: 1, strange: 1, repair: 1 \}"),
    ('a held place: the same recording continuing, the same babble talkers, noise and tilt', 'js/engine/items/data.js', r"the\s*\n?\s*same recording continuing where the last trial left it, the same babble talkers, synthetic noise and tilt"),
    ('babble talkers start from new points: each clip looped from a random offset', 'js/audio/render-prep.js', r"Babble: N talkers, each at equal active level, looped from a random offset"),
    ('1.2 beds: five other-language crowds (both builds); four music beds and seven scenes (web), for Crowd, Echo and Far', 'data/packs.js', r'"crowds":\{[^}]*"clips":5[^}]*"exercises":\["crowd","echo","far"\][^}]*"single":true[\s\S]*"music":\{[^}]*"clips":4[^}]*"exercises":\["crowd","echo","far"\][\s\S]*"scenes":\{[^}]*"clips":7[^}]*"exercises":\["crowd","echo","far"\]'),
    ('Crowd: at most two other voices while places switch now and then (0 < p < 1), not in pinned venue sets', 'js/engine/scene.js', r"return w && w\.p > 0 && w\.p < 1 && !\(set\.pin && Object\.keys\(set\.pin\)\.length\) \? P\.SW_TALKERS : null;"),
    ('Echo typed: one question typed, the others tapped (B-01)', 'js/engine/answers.js', r"Echo's typed step asks ONE of a message's questions typed and the others\s*\n\s*// tapped[\s\S]*typedOne: \{ echo: 1 \}"),
    ('Echo typed share 14 % in 40 players x 42 days (B-01 sims)', 'docs/dev/progress/engine12.md', r"--mixed \(40 learners × 42 days, Edge\): Echo typed share 0 → 14\.3 %"),
    ('hedging: two candidates typed right 0 % in every exercise (B-10)', 'docs/dev/progress/engine12.md', r"two-candidate hedging now\s*\n\s*right 0 % in every exercise"),
    ('Conversation typed: one line per question', 'js/engine/flow.js', r"var EACH = \{ echo: 1, conversation: 1 \};"),
    # chapter 4
    ('Crowd: scene kinds swell, join, walk and templates retro, pre; Conversation, Far, Echo: swell', 'js/engine/scene.js', r"KINDS: \{ crowd: \['swell', 'join', 'walk'\], conversation: \['swell'\], far: \['swell'\], echo: \['swell'\] \},\s*\n\s*TEMPLATES: \{ crowd: \['retro', 'pre'\] \}"),
    ('Far: 20 simulated rooms of eight loud places, 1 to 15 m (web only)', 'LICENSES-ASSETS.md', r"20 responses of eight shoebox rooms of loud places \(bar, restaurant, canteen, café, station concourse, living room, sports hall, shop\) at 1 to 15 m"),
    ('Far: feedback names a simulated room', 'js/engine/items/far.js', r"room\.synthetic \? ', a simulated room' : ', a measured room'"),
    ('Far: a recording in about half of the places', 'js/ex/far.js', r"in about half of the places, a stretch of a real recording"),
    ('surprise kind weights: Far sirens and horns; Conversation cheers, laughter, crashes, shouts', 'js/engine/events.js', r"W: \{ far: \{ siren: 2, horn: 1\.5, impact: 0\.7 \}, conversation: \{ cheer: 1\.5, laugh: 1\.5, impact: 1\.3, shout: 1\.3 \}"),
    ('Strange: the condition reads "Accented voice" (B-13)', 'js/ex/strange.js', r"var FAM = \{ accent: 'Accented voice'"),
    ('Conversation, web: 133 exchanges (61 with three talkers), 290 questions, 42 voices', 'docs/dev/STIMULI.md', r"133 exchanges \(61 with three talkers\), 533 turns \([^)]*\), 290 questions, 42 voices"),
    ('Conversation, web: 211 scored questions in 121 exchanges, 9 listen-only; 64 new exchanges, 134 new questions', 'docs/dev/STIMULI.md', r"64 exchanges written for 1\.2 \(conv-070 to conv-133, 134\s*\n\s*questions\)[\s\S]*211 questions in 121 exchanges are scored and 9 exchanges are listen-only"),
    ('Conversation: practice questions are never asked; practice-only exchanges play only in listen-only blocks', 'js/engine/items/conversation-pick.js', r"// practice questions \(R17 amended\) are never asked; an exchange with nothing else plays only listen-only"),
    ('R17 1.2: first reader sets 0.381 and 0.373; 44 both right become practice; 90 scored', 'docs/dev/DECISIONS.md', r"scored 0\.381 and 0\.373 against chance 0\.250\. The 44 questions both sets answered right become practice \(never asked\); the other 90 become scored"),
    ('R17 1.2 final: 12/90 and 13/90; contrarian 18/89', 'docs/dev/DECISIONS.md', r"scored 12/90 = 0\.133 and 13/90 = 0\.144 \(chance 0\.250\), and two contrarian readers told to pick the least expected option scored 18/89 = 0\.202"),
    ('Missions: nine, with Hold the thread (eyes on the talker, pitch and timbre first, ask for the lost bit)', 'js/ex/missions.js', r"\{ id: 'thread', title: 'Hold the thread', sit: 'loud', helped: 'asked',\s*\n\s*what: 'When something loud cuts into a conversation \(a truck going by, a cheer, a dropped tray\), keep your eyes on the talker and listen for their voice as the noise fades: its pitch and timbre first\. Then ask only for the bit you lost\.'"),
    ('Missions: nine entries', 'js/ex/missions.js', r"^(?=(?:[\s\S]*?\{ id: '[a-z0-9]+', title: '){9})(?![\s\S]*(?:\{ id: '[a-z0-9]+', title: '[\s\S]*){10})"),
    ('Hold the thread: text only, no sound plays, so for everyone, surprises on or off', 'js/ex/missions.js', r"Text only: no\s*\n\s*// sound plays, so it is for everyone, surprises on or off\."),
    ('diary: a sixth question for everyone, getting back in after a sudden sound, kept out of the five-item average', 'js/lab/probes-12.js', r"DIARY\.items\.push\(\{ id: 'sudden', extra: true, text: 'A sudden sound cut into a conversation \(a siren, a crash, someone calling out\): getting back into what was being said\.' \}\);\s*\n\s*\}\s*\n\s*DIARY\.coreIds = \['loud', 'far', 'unusual', 'memory', 'effort'\];"),
    # chapter 5: research (read levels in the notes)
    ('Hicks & McDermott 2024: benefit of noise already playing levels off at about 0.9 s; recurring background helps', 'docs/research/v1.2/R20-variation.md', r"levelling off at about 0\.9 s\s*\n\s*\(elbows 905–962 ms\)[\s\S]{0,700}a background whose statistics recurred across trials \(new samples each time\) was\s*\n\s*heard through better"),
    ('Best 2018: accuracy rose over the first two to three digits (about two seconds); a switch brought the buildup back', 'docs/research/v1.2/R20-variation.md', r"Accuracy rose over the\s*\n\s*first two to three digits \(about two seconds\) of a stream[\s\S]{0,200}a switch brought the buildup back"),
    ('Brungart & Simpson 2007: nine listeners, 12,240 trials, ~3 months; ~20 points with 3-4 talkers, half at the first small chance; 8-10 trials; not with four', 'docs/research/v1.2/R20-variation.md', r"Nine experienced listeners, 12,240 trials each over about three months[\s\S]*accuracy fell by ≈ 20 points from\s*\n\s*p = 0 to p = 1, and \*\*half of that drop came with the first small amount of uncertainty\*\*[\s\S]*the strategy settled within ≈ 8–10 trials of a new block\. With \*\*four\*\* talkers no\s*\n\s*such adaptation appeared"),
    ('Zhang et al. 2021: babble +15.3, car +9.8, rain +6.3 RAU; at 8-18 weeks only babble held', 'docs/research/v1.2/R20-variation.md', r"lifted babble by \+15\.3 RAU over controls, car noise by \+9\.8 and rain by \+6\.3; at 8–18 weeks the babble gain\s*\n\s*held while the car and rain gains were back at baseline"),
    ('Nagle 2025: 342 learners; two and six talkers equally effective', 'docs/research/v1.2/R20-variation.md', r"342 analysable learners[\s\S]{0,200}Two talkers and six talkers were equally\s*\n\s*effective"),
    ('masker lead 0.1 vs 0.6 s: 1.0 to 2.4 dB (Ben-David 2012 via Schneider 2022), young and older, babble and noise', 'docs/research/v1.2/R20-variation.md', r"to equate 0\.1-s and 0\.6-s leads differ by 1\.0 dB \(young, babble\), 2\.0 dB \(young, noise\), 2\.0 dB \(older, babble\) and 2\.4 dB \(older, noise\)"),
    # chapter 5: scenes that move
    ('lead: 0.3, 0.6, 1, 2 or 3 s, mean about 1 s, in Crowd, Conversation, Echo, Far, Strange, Repair', 'js/engine/scene.js', r"LEAD: \{ values: \[0\.3, 0\.6, 1, 2, 3\], w: \[0\.3, 0\.3, 0\.2, 0\.1, 0\.1\], ex: \{ crowd: 1, conversation: 1, echo: 1, far: 1, strange: 1, repair: 1 \} \}"),
    ('lead: roved from the first trial; the model learns its offset per context from a prior', 'js/engine/scene.js', r"roved from the first trial so that it is never a cue[\s\S]{0,700}g learned per context from a prior of 1\.5 dB"),
    ('lead: applied to every flow trial of those exercises, not yardsticks or demos', 'js/engine/scene.js', r"if \(!spec \|\| !spec\.audio \|\| !P\.LEAD\.ex\[spec\.ex\] \|\| \(spec\.meta && \(spec\.meta\.yardstick \|\| spec\.meta\.demo\)\)\) return null;"),
    ('changes enter like live kinds: after the level held two training days past week one, one a day, blocked, runs of 5-8 named, random; the entering set holds levels', 'js/engine/scene.js', r"Each kind enters like a 1\.1 live kind \(stage\.js\): once the\s*\n\s*exercise's level has held for two training days after the first week, one new kind a training day \(never in a set\s*\n\s*where a live kind entered\), then blocked → runs \(5–8 trials, named\) → random, each stage after two training days;\s*\n\s*a set where a kind enters holds the edge levels"),
    ('swell +4..10 dB for 0.5-2 s, 0.3-1.5 s before a scored word, sudden on half; join 0.5-1.5 s; walk 15-30 deg/s', 'js/engine/scene.js', r"SWELL: \{ db: \[4, 10\], dur: \[0\.5, 2\], pre: \[0\.3, 1\.5\], suddenP: 0\.5, ramp: \[0\.05, 0\.3\] \},\s*\n\s*JOIN: \{ at: \[0\.5, 1\.5\] \},\s*\n\s*WALK: \{ rate: \[15, 30\]"),
    ('join: a new talker at the level of the others, saying a line of its own', 'js/engine/scene.js', r"`join` \(Crowd: a new talker\s*\n\s*starts 0\.5–1\.5 s into the target's speech, at the level of the others, saying a line of its own\)"),
    ('templates named: Who to report comes after; The voice talks first', 'js/engine/scene.js', r"retro: 'Who to report comes after', pre: 'The voice talks first'"),
    ('switches: per-trial chance, starts at 1/8, moves one step at the first set of a training day (up at <= 5 points, down above 10)', 'js/engine/scene.js', r"it starts at 1/8, rises one step at the first set of a training day while the measured switch cost is\s*\n\s*≤ 0\.05 and falls when it is > 0\.10"),
    ('A5: words under a change or starting within 2 s after it; no level moves until 30 such words; planned easier by the cost for the share of words a change touches', 'js/engine/scene.js', r"scored words that a change touches \(during it, or starting less than 2 s after its end[\s\S]{0,120}left out of threshold updates until the cost is\s*\n\s*estimated from 30 such words, then counted with it[\s\S]*A change trial is planned\s*\n\s*easier by the cost times the share of its scored words that the change touches \(learned, prior 1/2\)"),
    ('scene-change switches for swell, join and walk in Settings, Surprises and scene changes', 'js/ui/screens/settings.js', r"U\.el\('strong', null, 'Surprises and scene changes'\)"),
    ('the surprises screen opens the opt-in until the briefing was read (Off is a choice at its last step)', 'js/ui/screens/surprise.js', r"var s = SU\(\)\.get\(\), fresh = !s\.briefedAt \|\| \(params && params\.step\);"),
    # chapter 5: surprises
    ('surprise kinds in the player\'s words (eight switches), never an air-raid wail or a scream', 'js/ui/surprise.js', r"\['siren', 'Sirens', 'An ambulance or police car going by, or switched on nearby\. Never an air-raid or civil-defence wail\.'\],[\s\S]*\['jump', 'The room gets louder', 'The noise steps up for a few seconds\.'\]"),
    ('never made: air-raid wails, explosions, gunfire, screams, eating sounds; made at render time from the seed', 'js/audio/events.js', r"Every event is made at render time from its seed \(no\s*\n\s*recording, no download\)[\s\S]*air-raid or civil-defence wails, explosions, gunfire, screams, eating sounds, coughs\."),
    ('surprises come in Crowd, Conversation and Repair (family crowd) and Far', 'js/engine/events.js', r"EX: \{ crowd: 'crowd', conversation: 'crowd', repair: 'crowd', far: 'far' \}"),
    ('the WHO line', 'js/ui/surprise.js', r"var WHO = 'If sudden loud sounds are hard for you, after a war, an accident or a loud injury, or with hyperacusis, misophonia or tinnitus, leave this off\. Earshot trains everything else without it\.'"),
    ('unlock: three training days in the head exercise and a week since the first session', 'js/engine/events.js', r"Its head exercise has ≥ 3 training days and the player's first trial is ≥ 7 days old\.[\s\S]*return \{ ok: days >= 3 && week"),
    ('a one-time Home card when a family opens', 'js/ui/surprise.js', r"'Surprises are ready in ' \+ fam\.name"),
    ('opt-in: four steps; hear the loudest (Full, Soft beside it, Stop); briefing; settings with Soft suggested; nothing changes until Done', 'js/ui/screens/surprise.js', r"'Surprises · step ' \+ \(i \+ 1\) \+ ' of 4'[\s\S]*'Hear the loudest one first'[\s\S]*'Soft’s loudest'[\s\S]*'Before your first surprise'[\s\S]*'Suggested to start'"),
    ('opt-in: nothing changes until Done', 'js/ui/screens/surprise.js', r"The flow\s+can be left at any step: nothing changes until Done\."),
    ('briefing: about 60 words; the jolt as readiness; the plan pitch and tone; how to stop', 'js/ui/surprise.js', r"\['The jolt', 'A jolt is normal, even after weeks: your body getting ready\. Use it to listen harder\.'\],\s*\n\s*\['The plan', 'Find the voice again by its pitch and tone, then the words\.'\]"),
    ('Soft: rungs 1-2, at most +3 dB; Full: up to +10 dB', 'js/engine/events.js', r"SOFT_MAX: 2, CAP: \{ soft: 3, full: 10 \},"),
    ('Soft and Full texts', 'js/ui/surprise.js', r"'Gentler surprises \(with headphones, from the side\), never over the words that count'[\s\S]*'The whole ladder as you hold the voice: sudden, from its third step sometimes over the words that count'"),
    ('Soft kinds: sirens, cheers and laughter, car horns, dishes and doors', 'js/ui/surprise.js', r"switch on sirens, cheers and laughter, car horns or dishes and doors, or choose Full\."),
    ('event level = its loudest 0.4 s re the target voice as delivered; peaks -5 dBFS and +15 over the mix; never pushes speech down; limiter idle', 'js/audio/render-events.js', r"db = its loudest 0\.4 s re the\s*\n\s*target voice's active level as delivered[\s\S]*so the speech is never pushed down by an event and the\s*\n\s*limiter never acts because of one[\s\S]*P\.EVENT = \{ peakDbfs: -5, overMix: 15"),
    ('where: training sets (not Path or Free), two Lab check-ins that say so first; never tutorials or the daily minute', 'js/ui/screens/surprise.js', r"var WHERE = 'Where: training sets \(not in Path or Free mode\) and two Lab check-ins that say so first; never in tutorials or the daily minute\.';"),
    ('rates 25, 40, 60 % after the first two trials; one set in five none; a gentler one where a trial is at its limit', 'js/engine/events.js', r"RATES: \[0\.25, 0\.4, 0\.6\], NONE: 0\.2, FIRST: 2,"),
    ('the first surprise set of an exercise always holds events', 'js/engine/events.js', r"var firstSet = !r\.n && !\(r\.h && r\.h\.length\), none = rng\.next\(\) < P\.NONE && !firstSet;"),
    ('the trial bar says Surprises in sets that can carry them', 'js/ui/screens/play.js', r"'data-surprises-on': sp \}, 'Surprises'\)"),
    ('never in the first 0.5 s of the voice', 'js/engine/events.js', r"T: \{ lock: 0\.5, before: \[0\.1, 0\.3\], overFrac: 0\.5, after: 1\.5, tail: 1\.0, second: 2\.5 \}"),
    ('ladder: kinds, levels, fades, cover share and directions per step', 'js/engine/events.js', r"\{ name: 'distant', kinds: \['siren', 'cheer', 'laugh'\], db: \[-6, 0\], fade: \[1, 5\], over: 0, az: \[45, 135\], two: 0 \},\s*\n\s*\{ name: 'sudden', kinds: \['siren', 'cheer', 'laugh', 'horn', 'impact'\], db: \[0, 6\], fade: \[0, 0\], over: 0, az: \[45, 135\], two: 0 \},\s*\n\s*\{ name: 'overlap', kinds: \['siren', 'cheer', 'laugh', 'horn', 'impact', 'jump'\], db: \[0, 6\], fade: \[0, 0\], over: 1 / 3, az: \[45, 135\], two: 0 \},\s*\n\s*\{ name: 'mixed', kinds: \['siren', 'cheer', 'laugh', 'horn', 'impact', 'jump', 'alarm', 'shout', 'callout'\], db: \[3, 10\], fade: \[0, 3\], fadeP: 0\.4, over: 1 / 3, az: \[45, 180\], two: 0 \},\s*\n\s*\{ name: 'rush', kinds: \['siren', 'cheer', 'laugh', 'horn', 'impact', 'jump', 'alarm', 'shout', 'callout'\], db: \[4, 10\], fade: \[0, 3\], fadeP: 0\.4, over: 1 / 3, az: \[45, 180\], two: 1 / 3, pass: true \}"),
    ('no-cover: ends 0.1-0.3 s before the next key word, or in the lead-in or tail', 'js/engine/events.js', r"NOCOVER: \{ gap: \[0\.1, 0\.3\], after: 0\.05, start: 0\.15, tail: \[0\.1, 0\.3\], tailMax: 2\.5, pad: 0\.3 \}"),
    ('each kind keeps its own range: only horns and passing sirens reach +10 dB', 'js/engine/events.js', r"DB: \{ siren: \[-6, 6\], pass: \[-3, 10\], horn: \[0, 10\], alarm: \[-3, 6\], impact: \[-10, 3\], cheer: \[0, 6\], laugh: \[0, 6\], shout: \[-3, 6\], callout: \[0, 6\], jump: \[6, 12\] \}"),
    ('the room getting louder: the background up 6 to 12 dB, held at most the cap (Full 10 dB) over the voice', 'js/engine/events.js', r"SOFT_MAX: 2, CAP: \{ soft: 3, full: 10 \}[\s\S]*?jump: \[6, 12\] \}[\s\S]*?the bed up 6–12 dB\), held so that the raised beds stay at most the mode's cap over"),
    ('one surprise kind per player kept out of training (horn, alarm, dishes and doors, or cheers and laughter)', 'data/heldout.js', r'"eventKinds":\{"pick":1,"groups":\[\{"id":"horn","kinds":\["horn"\]\},\{"id":"alarm","kinds":\["alarm"\]\},\{"id":"impact","kinds":\["impact"\]\},\{"id":"crowd-burst","kinds":\["cheer","laugh"\]\}\]'),
    ('training never plays the player\'s held-out kind (so with cheers and laughter held, step 1 is sirens alone)', 'js/engine/events.js', r"var allow = function \(k\) \{ return S\.kinds\[k\] !== false && P\.HELD\.indexOf\(k\) < 0 && !\(E\.heldout && E\.heldout\.kindHeld\(sc\.playerSeed, k\)\); \};"),
    ('key words: scored words; Crowd call sign and cue; Conversation option words', 'js/engine/events.js', r"Key words: the scored words; in Crowd\s*\n\s*also the call sign and a cue phrase \(they say which voice to follow\); in Conversation every word of the question's\s*\n\s*options"),
    ('ladder up 12 trials at >= 62 %, once a sitting day; down on stop, tension mean of 3 >= 2.5, last 8 below 45 %, a set left early', 'js/engine/events.js', r"UP: \{ n: 12, acc: 0\.62 \}, DOWN: \{ n: 8, acc: 0\.45, tense: 2\.5, tenseN: 3 \},"),
    ('stop and tension step down whatever the day; misses and a set left early on a new day', 'js/engine/events.js', r"The player's own signals \(a stop, tension\) step down whatever the day \(RV12-play M1: the once-a-day\s*\n\s*rule is for steps up\)[\s\S]*poor = newDay && last\.length >= P\.DOWN\.n[\s\S]*newDay && r\.left \? 'left'"),
    ('talkers react: +0.35 dB per dB, pause above +6 dB at the next word boundary for at most 4 s; every talker; Lombard tilt', 'js/audio/render-events.js', r"P\.REACT = \{ raise: 0\.35, pauseAbove: 6, maxPause: 4, who: 'all'"),
    ('the stop control: between trials and in Pause; the line says surprises are off; the next ones a step gentler', 'js/ui/surprise.js', r"'Surprises are off for the rest of this session\. '[\s\S]*'Ends the surprises for the rest of this session; the next ones start a step gentler\.'"),
    ('Pause: Stop surprises', 'js/ui/screens/play.js', r"label: 'Stop surprises', value: 'stop-surprises'"),
    # chapter 5: after a surprise
    ('timeline: words marked ✓ or · missed; during, after and clear scored apart', 'js/ui/eventview.js', r"function wordLabel\(w, right\) \{ return w\.replace\([^)]*\) \+ \(right \? ' ✓' : ' · missed'\); \}"),
    ('tip: pitch and tone, then where (headphones), then the words', 'js/ui/eventview.js', r"return 'Find ' \+ w \+ ' again by its pitch and tone, then where' \+ \(where \? ' \(' \+ where \+ '\)' : ''\) \+ ', then the words\.';"),
    ('after a right answer an event trial waits for Next', 'js/ui/trialview.js', r"FRESH-12 L6: an event trial's timeline and tip are its lesson, so after one the set waits for Next"),
    ('coping: once a set each; again without the surprise, other sounds 3 dB down; lean in: voice 3 dB up from the first word after the onset', 'js/engine/events.js', r"again = the target's phrase again without the event,\s*\n\s*over a lighter bed \(every other sound 3 dB down\); lean = the same mix, with the target 3 dB up from the first word\s*\n\s*that starts after the first event's onset"),
    ('coping: one of each action a set', 'js/engine/events.js', r"// C1: one \"Say that again\" and one \"Lean in\" a set, offered after the sound of an event trial while unused"),
    ('coping: a right word after an action counts half in composure', 'js/game/composure.js', r"a right word on a trial where\s*\n\s*the player used a coping action \(\"Say that again\", \"Lean in\"\) counts half"),
    ('notice: own call sign on about 1 in 12 event trials at Full, from the mixed step; right whenever the call sign is said', 'js/engine/events.js', r"NOTICE: 1 / 12, TENSE: 1 / 4, TENSE_MAX: 3, ACTION_DB: 3,[\s\S]*// C2: \"I heard my name\" is right whenever the player's call sign is said in the trial"),
    ('notice: at Full, from the step where names are called out', 'js/ui/screens/surprise.js', r"var CALL_TEXT = 'At Full, from the step where names are called out, someone now and then calls your call sign, or a voice says it\."),
    ('noticing is optional and unscored', 'docs/dev/DECISIONS.md', r"noticing a surprise is optional and unscored"),
    ('tension tap: calm, a little, very; optional; never blocks Next', 'js/ui/eventview.js', r"var TENSE = \[\[1, 'Calm', 'Calm'\], \[2, 'A little tense', 'A little'\], \[3, 'Very tense', 'Very'\]\];"),
    ('breathing reset: 1 or 2 minutes, in 4 s, out 6 s, between sets', 'js/ui/breathe.js', r"var IN_S = 4, OUT_S = 6;[\s\S]*'1 minute'[\s\S]*'2 minutes'"),
    ('Results: trials with a surprise; words right during and just after them', 'js/ui/screens/results.js', r"^(?=[\s\S]*'Trials with a surprise: ' \+ ev\.n \+ '\.')(?=[\s\S]*'just after them ')"),
    ('event, Storm and Wild Night trials are no evidence for the level', 'js/game/window.js', r"if \(m\.wild \|\| m\.storm \|\| \(m\.ev && Array\.isArray\(m\.ev\.list\) && m\.ev\.list\.length\)\) return null;"),
    ('event trials move no threshold', 'js/engine/events.js', r"B10: an event trial moves no threshold, no format offset, no response-time record, no switch cost and never the\s*\n\s*Earshot level"),
    # chapter 5: research (R18, R19)
    ('Liang 2025 JASA: d 1.0-1.65, nine estimates from seven experiments; one meow as much as 48 sounds', 'docs/research/v1.2/R18-sudden-events.md', r"Cohen's d between 1\.0 and 1\.65 \(nine estimates from seven experiments; Liang 2025 JASA\)[\s\S]*One cat meow on every interrupted trial disrupted as much as 48\s*\n\s*unique sounds heard once each"),
    ('interrupter paradigm: 250-ms meow, knock, glass, bark, 125 ms before a syllable; mirror place', 'docs/research/v1.2/R18-sudden-events.md', r"a 250-ms natural non-speech sound \(a\s*\n\s*cat's meow, a door knock, glass breaking, a dog bark\) starts 125 ms before one target syllable"),
    ('unpredictable timing costs more', 'docs/research/v1.2/R18-sudden-events.md', r"\*\*Unpredictable timing makes it worse\.\*\* When the event could come before the first, third or fifth syllable at\s*\n\s*random, the cost was larger than with fixed timing"),
    ('Liang preprint: different voices about 10 points on the next syllable; same voice about 20 and lasting', 'docs/research/v1.2/R18-sudden-events.md', r"In the preprint the next\s*\n\s*syllable lost about 20 points when target and distractor were the same voice and about 10 when they were different\s*\n\s*voices"),
    ('Huang & Elhilali 2020: about a second; salience is change in context, not loudness', 'docs/research/v1.2/R18-sudden-events.md', r"salience is about \*change in context\*, not about a sound being loud in itself[\s\S]*a real-scene event costs attention for roughly a second"),
    ('Levy 2026 preprint: tracking back from 1 s after a remark; comprehension 84.9 vs 83.1 %', 'docs/research/v1.2/R18-sudden-events.md', r"was back at the quiet level in the first epoch measured after it \(from 1 s after its end\)\.\s*\n\s*Comprehension did not change \(84\.9 % quiet vs 83\.1 % disrupted, p = 0\.26\)"),
    ('Rajasingam 2021: rising 12-dB transitions 12.6-14.8 points; falling -0.2 to 5.7', 'docs/research/v1.2/R18-sudden-events.md', r"rising 12-dB transitions cut segregation by 12\.6–14\.8 points, falling ones by −0\.2 to 5\.7"),
    ('a siren at 20-30 m is 30-45 dB above speech (our arithmetic)', 'docs/research/v1.2/R18-sudden-events.md', r"A\s*\n\s*siren passing at 20–30 m is therefore 30–45 dB \*above\* the speech: real conversation stops"),
    ('talkers raise about 3.5 dB per 10 dB of time-varying noise', 'docs/research/v1.2/R18-sudden-events.md', r"talkers reading aloud raised their voices by only about 3\.5 dB for\s*\n\s*each 10 dB of extra background"),
    ('no study trained speech understanding through sudden events', 'docs/research/v1.2/R18-sudden-events.md', r"\*\*No training study was found in this run\*\* that trained listeners to keep understanding speech through sudden\s*\n\s*events and tested transfer"),
    ('Low 2021: 14 studies, g 0.67; one session 0.73; players still anxious', 'docs/research/v1.2/R19-calm-under-stress.md', r"14 studies \(10 sport, 4 police\), 394 people[\s\S]*g = 0\.67 \[0\.41, 0\.94\][\s\S]*one session g = 0\.73[\s\S]*the trained players were still anxious at post-test"),
    ('Bosshard & Gomez 2024: d 0.23, 0.14 after trim-and-fill', 'docs/research/v1.2/R19-calm-under-stress.md', r"d = 0\.23 \[0\.14, 0\.33\]; after trim-and-fill for publication bias d = 0\.14"),
    ('You 2021: RMSSD rose during slow breathing and fell back as soon as it stopped', 'docs/research/v1.2/R19-calm-under-stress.md', r"RMSSD rose during breathing at every duration[\s\S]{0,120}and fell back to baseline as soon as the breathing stopped"),
    ('Niles 2015: labelling, no difference in self-reported fear; steeper physiological recovery at one week', 'docs/research/v1.2/R19-calm-under-stress.md', r"No\s*\n\s*group difference in self-reported fear\. At the one-week follow-up, labelling gave steeper recovery of heart rate"),
    ('Bennett 2018: not knowing when gave the largest anticipatory startle', 'docs/research/v1.2/R19-calm-under-stress.md', r"Not knowing when a\s*\n\s*certain shock would come \(any time 2–10 s\) gave the largest anticipatory startle"),
    ('Grillon 2009: PTSD, unpredictable loud sounds (3 s, 95 dB)', 'docs/research/v1.2/R19-calm-under-stress.md', r"16 PTSD, 18 GAD,\s*\n\s*34 controls; aversive events were 3-s, 95 dB sounds"),
    ('Bridgland 2024: 12 studies; warnings raised anticipatory anxiety, no change in distress (abstract only)', 'docs/research/v1.2/R19-calm-under-stress.md', r"\[abstract only, plus\s*\n\s*secondary report: APS news release\]\. 12 studies: warnings did not change distress after the material \(9 studies\)[\s\S]{0,200}reliably raised anticipatory anxiety"),
    ('Maier & Seligman 2016: control switches off passivity and anxiety; human evidence thin', 'docs/research/v1.2/R19-calm-under-stress.md', r"detecting control over the stressor switches them off[\s\S]*Human evidence is thin"),
    ('Andersen 2020: inverted U between fear and enjoyment', 'docs/research/v1.2/R19-calm-under-stress.md', r"At three jump-scare spots, fear and enjoyment had an inverted-U relation"),
    ('Ren 2021: hyperacusis 0.2-17.2 %', 'docs/research/v1.2/R18-sudden-events.md', r"Hyperacusis \(reduced tolerance to sounds of average intensity\): 0\.2–17\.2 % of the general population"),
    ('Jakubovski 2022: misophonia 5.0-5.9 % of German adults; eating, breathing, tapping', 'docs/research/v1.2/R18-sudden-events.md', r"Misophonia: 5\.0–5\.9 % of 2,519 German adults[\s\S]{0,120}triggers are mostly\s*\n\s*other people's eating, breathing and tapping sounds"),
    ('Li 2024: own name in restaurant chatter slowed responses; every participant noticed', 'docs/research/v1.2/R18-sudden-events.md', r"own name slowed responses from 669 to 772 ms; every participant noticed their\s*\n\s*name"),
    ('Kattner 2017: a fifth task learned faster, first trial the same (visual)', 'docs/research/v1.2/R20-variation.md', r"a fifth task was learned\s*\n\s*faster than by untrained people, while its first-trial threshold was the same"),
    # chapter 6: the Lab
    ('Lab: twelve check-ins', 'js/lab/probes-12.js', r"L\.probeOrder = \['matrix', 'digits', 'twovoices', 'open', 'rooms', 'newvoice', 'story', 'space', 'through', 'newplace', 'storyev', 'diary'\];"),
    ('Through: a step from training, 28 trials, 4.5 min, run SD 2.1 dB working, needs Surprises on', 'js/lab/probes-12.js', r"id: 'through', name: 'Through', distance: 'mid', reach: 'a step from training', minutes: 4\.5, core: false, proc: 'through-1', n: 28[\s\S]{0,300}sigmaW: 2\.1, sigmaSource: 'working'"),
    ('Through: other-sex voice; half the trials in balanced pairs; Lab-only kinds plus the own held-out kind; +3 dB; ends 50-250 ms before the number or kind word', 'js/lab/probes-12.js', r"a second voice of the other sex says another one at the same time[\s\S]*On half the trials, in balanced pairs, a short sudden sound of a kind\s*\n\s*this player never trains \(bark, bell, chirp; the player's own held-out kind[\s\S]*\+3 dB re the voice, ends 50–250 ms before the number or the kind word"),
    ('Through: 14 trials a track; gap 0.05-0.25 s; +3 dB for everyone', 'js/lab/probes-12.js', r"db: 3,[\s\S]{0,700}gap: \[0\.05, 0\.25\],[\s\S]*perCond: 14,"),
    ('Through: a run whose quiet track is at most 0.25 right over >= 12 words is set aside; guessing about one in ten', 'js/lab/probes-12.js', r"chanceMax: 0\.25, chanceMin: 12,"),
    ('Through: result = surprise track minus quiet track in dB; lower is better; rate 50 % none of training', 'js/lab/probes-12.js', r"Result: the surprise track\s*\n\s*minus the quiet track in dB \(the recovery cost; lower is better\) with its interval\. Its event rate \(50 %\) is none\s*\n\s*of training's \(25, 40 or 60 %\), and nothing on screen says which trials hold a sound"),
    ('Through schedule: practice + first measured, second on another day, then one after each block of 6-8 days with surprises', 'js/lab/schedule.js', r"a\s*\n\s*practice run and a first measured run \(best before the first surprise sessions[\s\S]*a second baseline run on another\s*\n\s*day, then one run after each block of 6–8 days with surprises"),
    ('dose blocks of 6-8 days with surprises, size drawn per block', 'js/engine/composure.js', r"BLOCK: \[6, 8\],"),
    ('recovery meter: words starting after an event, before the later of end + 2 s and onset + 3 s', 'js/engine/events.js', r"AFTER: \{ end: 2, onset: 3 \},"),
    ('Levy 2025 eLife: skin conductance peaked 2-3 s after an event', 'docs/research/v1.2/R18-sudden-events.md', r"skin-conductance responses peaked 2–3 s after an event"),
    ('recovery meter: 14-day periods, 150 words for a verdict, 20 for pooling, 90 % interval, one-sided 98 % on two looks a week apart', 'js/lab/recovery.js', r"var P = \{ PERIOD: 14, MIN_WORDS: 150, MIN_POOL: 20, MIN_SHOW: 60, Z: 1\.645, CLAIM_Z: 2\.054, LOOK_BACK: 7 \};"),
    ('recovery meter: honest counts until the range clears zero; the first surprise of a session apart; a meter for scene changes', 'js/lab/screen-12.js', r"' A number shows once its likely range clears zero\.'[\s\S]*'The first surprise of a session: '[\s\S]*'After the scene changes · in training'"),
    ('recovery sims: about 8 words after surprises a session, rungs 1-2; shown for 19-24 of 24 from week 4; 0 of 24 own verdicts by week 10', 'docs/dev/DECISIONS.md', r"16\.5–17 surprise trials and 7\.6–8\.6 words after surprises a session, almost all from rungs 1–2[\s\S]*0 of 24 learners read \"smaller\" by week 10[\s\S]*shown for 19–24 of 24 from week 4"),
    ('held out per player: two recorded scenes (one per category), one measured room, one other-language crowd, one surprise kind; bark, bell, chirp for everyone', 'data/heldout.js', r"\"beds\":\{\"pick\":2,\"maxPerCategory\":1,[\s\S]*\"rooms\":\{\"pick\":1,[\s\S]*\"maskerKinds\":\{\"pick\":1,[\s\S]*\"eventKinds\":\{\"pick\":1,\"groups\":\[\{\"id\":\"horn\"[\s\S]*\"labOnly\":\[\"bark\",\"bell\",\"chirp\"\]"),
    ('held-out picks only from packs every build carries; simulated rooms never held out', 'js/engine/heldout.js', r"only\s*\n\s*clips of packs that every build carries count \(data/packs\.js `single` not false; the lead's parity rule of\s*\n\s*2026-12-11 01:06 UTC\), so a seed's picks are the same in the single offline file and on Pages"),
    ('New places: 16 sentences, 3 min, a step from training; scene, room with a second scene, other-language crowd; each place once; level from the latest Matrix', 'js/lab/probes-12.js', r"16 matrix sentences at one fixed level in a place this player's seed\s*\n\s*holds out of training \(ES\.engine\.heldout\.forSeed: a recorded scene; then a measured room with a second scene; then\s*\n\s*an other-language crowd when the build has one\)\. Each place serves once[\s\S]*id: 'newplace', name: 'New places', distance: 'mid', reach: 'a step from training', minutes: 3"),
    ('New places: easier only on the careful side (one-sided 98 %); non-adapters 2.1-3.5 %, a 20-point easing 13-18 %', 'docs/dev/DECISIONS.md', r"A run reads .easier. only when the careful-side bound \(one-sided 98 %, the claim rule of the level and the meter\) clears zero: a listener who does not adapt reads so in 2\.1–3\.5 % of runs, a true 20-point easing in 13–18 %"),
    ('Story through surprises: far, 2 min; up to four sounds, +3 dB, a jump +6 dB for 3 s; Soft 1.5 s from answer words; never repeats a passage', 'js/lab/probes-12.js', r"db: 3, jumpDb: 6, jumpDur: 3,[\s\S]{0,200}first: 5, every: 9, jitter: 2, endGap: 4, max: 4,[\s\S]*id: 'storyev', name: 'Story through surprises', distance: 'far', reach: 'far from training', minutes: 2"),
    ('Story through surprises: Soft sounds keep 1.5 s from every scored word', 'docs/dev/DECISIONS.md', r"each Soft sound \(siren 2 s, horn 0\.4 s, door 0\.5 s, cut at that length\) keeps 1\.5 s from every scored word"),
    ('Story through surprises: a no-harm check; Story and its event version never repeat a passage', 'js/lab/probes-12.js', r"a far check that surprise training does no harm to taking in a passage[\s\S]*Story and its event version never repeat a\s*\n\s*passage"),
    # chapter 7: the game
    ('Wild Night: three of four stops, seeded by the week, about 4 in 5 right, p = 1/2, changes on about half', 'js/engine/wild.js', r"TARGET: 0\.8, SWITCH_P: 0\.5, CHANGE_P: 0\.5, EVENT_RATE: 0\.4,[\s\S]*STOPS: \[\['crowd', 12\], \['far', 8\], \['conversation', 2\], \['echo', 4\]\], N_STOPS: 3,\s*\n\s*LABEL: \{ crowd: 'Many voices', far: 'Far and echoey', conversation: 'A conversation at the party', echo: 'A message in the noise' \}"),
    ('Wild Night opens after a first exercise\'s measuring week; first complete run is the card with ticks, surprises weathered, night code, Chimera link', 'js/game/wild.js', r"It opens once a first exercise's measuring week is over[\s\S]*The first complete run of a week is its card; later runs are practice and keep the card as it was\. The card and\s*\n\s*its text show ✓/✕ per trial, the surprises weathered, the night's code \(the same for everyone that week\), the\s*\n\s*nickname only if the player typed one, no device facts, and the Chimera link"),
    ('Wild Night screen: a stop never played starts with its how-to; never moves levels; surprises at most as strong as in training', 'js/game/screen-wild.js', r"^(?=[\s\S]*at most as strong as in your training)(?=[\s\S]*A stop you have never played starts with its short how-to\. It never moves your levels\.)"),
    ('Wild Night: until it opens the weekly night out is the challenge', 'js/game/screen-wild.js', r"'Until then the Weekly Night Out is the challenge everyone plays\.'"),
    ('Storm: place switches 1/2 or 1 per set of at least 20; every kind mixed; never the default record', 'js/engine/scene.js', r"// Storm: one switch rate per set, 1/2 or 1 \(drawn from the set's seed\)[\s\S]*if \(storm\) on = all;\s*// E2 Storm: every kind, mixed"),
    ('CI meta-analysis: 54 studies; laboratory 0.92 vs applied 0.23 (n.s.)', 'docs/research/v1.2/R20-variation.md', r"54 studies, 2,068 participants[\s\S]{0,120}\*\*laboratory 0\.92 vs applied 0\.23 \(n\.s\.\)\*\*"),
    ('surprises weathered: totals, milestones 10, 25, 50, 100, 250, 500 ...', 'js/game/composure.js', r"var WEATHERED = \[10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000\];"),
    ('surprises weathered: training, pressure runs and Wild Night; totals only', 'js/game/composure.js', r"every sudden event in an answered trial counts once \(training sets, pressure runs and the\s*\n\s*Wild Night\): a running total and a tally per kind\. Totals only"),
    ('composure: per-step baselines of 40 words, windows of 60, 5-point steps, one-sided 97.5 %, two windows on different days; never lost; 2 % / 13 % over 26 weeks', 'js/game/composure.js', r"var P = \{ baseN: 40, winN: 60, step: 0\.05, z: 1\.96, band: 1\.645, passes: 2, repair: 0\.5, maxK: 6, keepWins: 12, wv: 2,\s*\n\s*calibWeeks: 26, calibFalse: '2 %', calibTrue: '13 %' \};"),
    ('composure: two windows in a row on different sitting days; a confirmed mark is never lost; Wild Night never in the windows', 'js/game/composure.js', r"mark k is confirmed when two windows, one right after\s*\n\s*the other, pass it and end on different sitting days \(B-15\), after mark k − 1\. A confirmed mark is never lost\.[\s\S]*Wild Night trials count toward events weathered and the words in all, never toward the windows"),
    ('pressure run: 12 trials; targets -5, 0, +5 points around the share; first guess before 20 words', 'js/engine/composure.js', r"PRESSURE: \{ trials: 12, steps: \[-0\.05, 0, 0\.05\], min: 0\.3, max: 0\.95, prior: 0\.6, minWords: 20 \}"),
    ('pressure run: one counted a day; a pass is a composure mark; a miss loses nothing; stopped or early never counts; later runs practice; planned in Edge; dry-run check', 'js/game/pressure.js', r"A pass \(share ≥ target\) on the counted attempt becomes a composure mark[\s\S]*A run that ends early, or whose surprises were stopped with the stop control, never counts as an attempt[\s\S]*Planned in Edge whatever the training mode \(RV12-code M2\)\. Before it starts, check\(ex\) dry-runs it"),
    ('pressure run screen: after the first two trials nearly every trial has a surprise', 'js/game/screen-pressure.js', r"after the first two trials nearly every trial has a surprise\. Pass it and it counts as a composure mark\. Miss it and nothing is lost: try again tomorrow\."),
    ('season: three featured surprise kinds, weight 2.5, once your surprises include them; fresh against the season before', 'js/game/season.js', r"var POOL = \{ kinds: 3, places: 2, weight: 2\.5,[\s\S]*', once your surprises include them, come more often than the others\.'"),
    ('Rankin 2009: habituation is stimulus specific; dishabituation by a new stimulus', 'docs/research/v1.2/R19-calm-under-stress.md', r"Stimulus specificity: habituation is largely specific to the repeated stimulus[\s\S]*Dishabituation by a different stimulus"),
    # chapter 8: data
    ('storage: about three years of daily play (store v3)', 'js/core/store-merge.js', r"for three years of daily play"),
    ('export 1.2: training rows with events and changes; recovery meters; held-out groups; tension taps only when ticked', 'js/lab/export.js', r"1\.2: the tension taps \(column `tense`, C3\) only when the player ticked them in[\s\S]*obj\.recovery = \{ events:[\s\S]*obj\.heldout = \{ beds:"),
    ('export sheet: tension taps only if ticked', 'js/lab/export-ui.js', r"'Include my tension taps after surprises \(how tense each felt\)'"),
    # chapter 9: credits
    ('credits: other-language crowds, music, scenes rows', 'LICENSES-ASSETS.md', r"\| Other-language crowds \(1\.2\) \| Kokoro-82M \(Apache License 2\.0\); mixing code MIT \| One 60-second loop per language \(Spanish, French, Italian, Portuguese, Hindi\): six synthetic talkers[\s\S]*\| Music \(1\.2\), from the librosa example data[\s\S]*\| Party and bar scenes \(1\.2\) \| CC BY 4\.0, with the credits of their parts \| Seven 60-second scenes \(jazz bar, pub, wine bar, restaurant, beer hall, café terrace, house party\)"),
    ('credits: Kokoro 1.2 also names called out, shouts at raised effort, voices of seven languages in crowds', 'LICENSES-ASSETS.md', r"from 1\.2 also call signs called out and short shouts at raised effort[\s\S]{0,100}and the voices of Spanish, French, Italian, Portuguese, Hindi, Japanese and Mandarin speaking Spanish, French, Italian, Portuguese and Hindi"),
    ('credits: pyworld and pyroomacoustics at build time', 'LICENSES-ASSETS.md', r"\| pyworld \(WORLD vocoder by Masanori Morise\) \| MIT \(pyworld\) / modified BSD \(WORLD\) \| Build time \(1\.2\): raising the vocal effort of the called-out names and shouts[\s\S]*\| pyroomacoustics 0\.10\.1 \(Copyright \(c\) 2014-2017 EPFL-LCAV\) \| MIT \| Build time \(1\.2\): simulating the synthesised rooms above"),
    ('credits: the restaurant scene for the Story probe only (both Story check-ins use it)', 'js/lab/probes-12.js', r"a Story passage in the restaurant bed with three or four"),
    # ---- 1.2 after fixT12's second pass (626e812; guide12)
    ('first launch: the welcome\'s Start listening opens the first session (no stop on Home)', 'js/app.js', r"if \(full && v === 'start'\) firstStart\(\);"),
    ('welcome: on Home the button is Start listening', 'js/core/chimera.js', r"cur\.name !== 'home' \? 'Continue' : 'Start listening', kind: 'primary', value: 'start'"),
    ('Crowd\'s example labels only the other (blue) voice\'s words; other examples label each kind of mistake', 'js/ex/crowd.js', r"notes: \{ masker: 'blue voice', neighbour: '', number: '', random: '' \}"),
    ('opt-in: the plan, pitch and tone, then the words', 'js/ui/surprise.js', r"\['The plan', 'Find the voice again by its pitch and tone, then the words\.'\]"),
    ('opt-in: the last step\'s button says Turn on (Done when Off)', 'js/ui/screens/surprise.js', r"ES\.ui\.button\(flow\.mode === 'off' \? 'Done' : 'Turn on'"),
    ('Stop surprises on screen at once on the feedback of a set that can bring them; a tap stops a replay too', 'js/ui/screens/play.js', r"the stop control between trials whenever surprises can come in this set[\s\S]{0,200}on screen at once, also while a replay plays; a tap stops that replay"),
    ('Wild Night: at each stop the place switches about every other trial; changes and surprises met come and go', 'js/game/screen-wild.js', r"At each stop the place switches about every other trial, and the changes in the room and the surprises you have met come and go\."),
    ('Wild Night: the same night code means the same night, so cards compare', 'js/game/screen-wild.js', r"the same code means the same night, so cards with it compare"),
    ('Storm: surprises come as in other sets if switched on', 'js/game/storm.js', r"Surprises come as in your other sets, if you switched them on\."),
    ('Storm page: One Storm session plays only the exercises Storm changes now, without changing the mode', 'js/game/screen-storm.js', r"ES\.ui\.button\('One Storm session'[\s\S]{0,500}only: S\.ready\(\)\.filter\(function \(x\) \{ return x\.ready; \}\)"),
    ('Home links the Storm page once Storm changes an exercise', 'js/game/ui-home.js', r"G\.storm && G\.storm\.ready\(\)\.some\(function \(x\) \{ return x\.ready; \}\) \? \[link\('storm'"),
]


def facts(report=True, code=None):
    bad = 0
    out = []
    base = pathlib.Path(code) if code else ROOT
    for what, path, rx in FACTS:
        f = base / path
        # notes written after the documented commit (reviews of it) are read from this checkout, marked "(here)"
        here = not f.exists() and path.startswith('docs/dev/reviews/') and (ROOT / path).exists()
        if here:
            f = ROOT / path
        txt = f.read_text(encoding='utf8') if f.exists() else ''
        m = re.search(rx, txt)
        if m:
            line = txt.count('\n', 0, m.start()) + 1
            end = txt.count('\n', 0, m.end()) + 1
            out.append((what, f'{path}:{line}' + (f'-{end}' if end != line else '') + (' (here)' if here else ''), 'ok'))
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

URLS = """([pages, repo, guide]) => {
  for (const el of document.querySelectorAll('[data-url]')) {
    const k = el.getAttribute('data-url'), u = k === 'pages' ? pages : k === 'install' ? (pages ? pages + '?app' : pages) : k === 'guide' ? guide : repo;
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
    code = args[args.index('--code') + 1] if '--code' in args else None
    if '--facts' in args:
        bad, _ = facts(code=code)
        return 1 if bad else 0
    from playwright.sync_api import sync_playwright
    sys.path.insert(0, str(ROOT / 'tests' / 'e2e'))
    import harness as H
    png_dir = args[args.index('--png') + 1] if '--png' in args else None
    force = '--force' in args
    pages_url = args[args.index('--pages-url') + 1] if '--pages-url' in args else ''
    repo_url = args[args.index('--repo-url') + 1] if '--repo-url' in args else ''
    guide_url = args[args.index('--guide-url') + 1] if '--guide-url' in args else ''
    bad, _ = facts(report=False, code=code)
    if bad:
        facts(code=code)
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
        page.evaluate(URLS, [pages_url, repo_url, guide_url])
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
