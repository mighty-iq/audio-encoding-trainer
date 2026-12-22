# RV121 — review of the install, update and Back change (commit 80aaaeb)

Reviewed 2026-12-22, 11:53 to 12:22 UTC, by an agent that did not build it. Lines are those of 80aaaeb. Everything was
reproduced in Chromium 153 (Playwright) on a served copy of the site with its worker, unless a line says "read only".
No real phone was used. The working copy changed during the review (install.js, screens/install.js); M4 says where.

## High

### H1. Back twice in a row closes the app, from a running set too
- **What a player meets:** Home > Settings > App, Back (Settings), Back: the app closes instead of showing Home. In a set:
  Back opens Pause, Back again closes the app instead of resuming. The set waits on Home at the next start; a Lab
  check-in is gone whole, because nothing of a run is kept before its end. A tap between the two Backs avoids it.
- **Why:** after each Back, `sync()` adds the entry above again with nobody having tapped. Chromium lets its own Back
  button skip entries added that way, and on Android a Back with nothing left closes the tab. The rule and "a Back ends
  the earlier tap's credit" are in Chromium's docs/history_manipulation_intervention.md. `history.back()` is exempt.
- **Why the tests are green** (pwa_install.py offer, install, worker and back: 103/103 here): `check_back` calls
  `history.back()`, and `page.evaluate` counts as a tap. Before this change every Back closed the app, so it is no
  step back; but "one screen up" holds for one Back per tap only.
- **Reproduce:** headed Chromium under xvfb-run, persistent context with a small extension that calls
  `chrome.tabs.goBack(tabId)`; between presses wait with `wait_for_timeout` and read state only through CDP
  `Runtime.evaluate` with `userGesture: false`. With the app as the tab's first page the second press answers "Cannot
  find a next page in history"; by the same Chromium page a phone then closes the tab. Not seen on a phone yet; a
  ten-second check there: Settings, Earshot as an app, then Back twice without touching the screen.
- **Where:** js/core/backkey.js:25-31 and 54-63.
- **Fix:** one entry per open level (screen, sheet), added in the tap that opens it, and `history.go(-n)` when the app
  goes up by itself; for a set or a Lab run, add a few spare entries in the tap that starts it, for Pause. Checked on a
  small page: three levels opened by taps, and two entries added in one tap, both came back one Back at a time. Add a
  test with the browser's own Back.
- Edge and Samsung Internet share the engine (not tried). Safari and Firefox have their own rules (not checked).

### H2. An update can reload the page in the middle of a set
- **What a player meets:** (a) They come back after 30 minutes and start at once; about 1 s later the page reloads inside
  the first trial. (b) They tap Update now while sounds are being saved: nothing changes on screen, they start a
  session, and 5.2 s after the tap the page reloads while they answer trial 1. The rule says never during a session.
- **Reproduce:** a waiting version, `ES.core.pwa.AWAY_MS = 100`, hidden, visible, then `ES.ui.session.start(...)` at once;
  for (b) see M1. At the reload: screen play, inSet true, session active. The session is offered again on Home.
- **Where:** js/core/pwa.js:150-165 (`reload()` never asks `between()` again), 232.
- **Fix:** after the hand-over, reload only if `between()` still holds, else at the next free moment (an old page plays on
  under the new worker, see "Held up"). From the tap on, show "Starting the new version…" so nothing else is started.

## Medium

### M1. Update now during the background save brings the old version back
- **What a player meets:** 5 s of nothing, a reload, the same old version and the same notice; again until the save ends.
  The save starts 15 s into a visit and is up to 29 MB, so on mobile data it runs for minutes, next to a fresh notice.
- **Reproduce:** hold each lazy pack for 4 s, `fill('visit')`, publish a new version, Update now.
- **Where:** js/core/pwa.js:164: the new worker cannot take over while the old one is busy with `fill`, and the plain
  reload after 5 s is still served by the old one.
- **Fix:** send `{type:'pause'}` to the active worker first and wait for `controllerchange` (longer than 5 s, with a line
  on screen).

### M2. Back (or Pause) while sounds load: the trial then plays under the Pause sheet
- **What a player meets:** "Loading sounds…", Back, "Paused. Nothing is lost while you pause", and the first trial's sound
  plays underneath. In the Lab the run then stands at the answer, and Resume does not play the sound again, so a
  sound heard under a sheet is measured. The same in the Lab in the 350 ms after an answer.
- **Reproduce:** hold the lazy packs 3 s; an Echo set with `packs: 'all'`, or Lab `matrix` > Start; Back at once.
- **Where:** js/ui/screens/play.js:120-130; js/lab/runner.js:120, 275, 424. The Pause button takes the same path (read
  only: the gap is older than this change, Back makes it easier to reach).
- **Fix:** hold the start (`loop()`, `start()`) while a sheet is open and go on at Resume.

### M3. "Is saving itself" and "It is the newest" when neither is true (first visit)
- A first save that fails (one file with other bytes): the page says "Earshot is saving itself on this device. This
  happens once, in the background." for good. `state()` has `broken: true, saved: false`. js/ui/screens/install.js:95.
  Fix: with `S.broken`, say that it could not and tries again on the next visit.
- First visit (page not controlled yet), a new version out, Check for a new version: "A new version is downloading.",
  then "It is the newest.", although the new worker is active by then. install.js:116, 124; pwa.js:189. Fix: a worker
  that activates when one was saved before means "ready, starts the next time you open Earshot".

### M4. The iPhone app says "works without internet" while it is still saving itself
- Right after its first start the page says so above "Earshot is saving itself", and Settings says "Installed. It opens
  and plays without internet." js/ui/screens/install.js:34, js/core/install.js:119. The working copy already changes
  both lines (seen 12:18 UTC); not retested.

### M5. The keyboard focus falls to the top of the page
- Enter on "Check for a new version" or "Save the rest now" leaves the focus on `<body>`, and it does not come back with
  the button; the same after "Not now" (and "Later", read only). Keyboard and screen reader players start over.
- **Where:** js/ui/screens/install.js:135 focuses the emptied slot, but css/screens.css:170 hides an empty
  `.row-buttons`, so it cannot take focus.
- **Fix:** keep the button, disabled, while it works, or focus the status line; after a notice closes, focus the screen's h1.

### M6. The automatic start drops what was typed or picked
- Diary, "Log a listening moment" filled in but not saved, 30 minutes away: the page reloads and the picks are gone. A
  nickname typed in Settings and not left yet is lost too. js/core/pwa.js:111 and 232.
- **Fix:** add `diary` to BUSY, and do not start by itself while a text field has the focus or unsaved text.

### M7. "Voices from your life": Back drops a recording or a practice round
- Back while recording: Settings, no voice kept, no word about it, and "Cannot set properties of null (setting 'rec')"
  (js/ex/voices-own.js:281-282, 412). Back in a practice round leaves for Settings; the round's own ‹ leads to the
  list of voices, and a set would pause (voices-own.js:363-365: no `onBack`).
- **Fix:** an `onBack` for this screen: ask before a recording is dropped; in a round, go to the list.

## Low

- **L1. A stopped save stays "Saving the sounds that come later: 0 of 19 packs."** After the browser stops the worker
  (CDP `ServiceWorker.stopAllWorkers` during a save) no pack is asked for, the button is gone and `filling` stays set
  until a reload. js/core/pwa.js:244-256. Fix: ask again when the count has not moved for a while.
- **L2. Two notices at once.** An offer on screen and an update that arrives take 208 px of a 640 px screen (320 px
  wide). The update notice also appears without a change of screen and moves the page 104 px, which the offer was
  built to avoid. js/core/pwa.js:166-177.
- **L3. When the offer comes.**
  - It comes a second time after "Delete everything" and two more sessions: the wipe removes `$install`
    (js/core/store.js:485). Keep the mark, or log that a wiped device counts as new.
  - It came with one finished session and one left after its first set: the log is written at every set's end
    (js/core/install.js:58).
  - On an iPhone it is marked while the Chimera pop-up still covers it; close the tab there and it never comes
    (install.js:143).
  - Players of only the daily minute or the weekly night never get it: fixed sets do not count as sessions.
- **L4. A session left waiting blocks updates while the app stays in memory,** also past the 12 hours after which a reload
  would drop it. Left three days ago, back from the background: no start, no notice. js/core/pwa.js:112-117.
- **L5. The single file opened from a web address** says "This copy is a single file and already works without internet",
  which is true only once it is downloaded. js/ui/screens/install.js:56, js/core/install.js:121.
- **L6. Surprises opt-in:** Back at step 3 of 4 leaves it, and it starts at step 1 again. js/ui/screens/surprise.js (no
  `onBack`; `unmount` clears the flow).
- **L7. By design, worth a thought:** the Chimera pop-up opens at every start, and Back on it closes the app instead of
  the pop-up (js/core/backkey.js:18-23). Read only.
- **L8. "It starts the next time you open Earshot"** is not true while another Earshot window stays open. Read only.

## Held up

- A single Back from the install page, Settings, the results between sets, a sheet, a set, a Lab run, Seek and
  Conversation; Pause and Resume keep a typed answer; ‹ Back to Home leaves no extra entry; one Back on Home leaves.
- A #link with a sheet open (the sheet closes first) and during a set (the set waits, Back returns to it); Forward; a
  reload two screens deep (Back leads to Home).
- Two tabs: Update now in one does not reload the other, which finishes its set under the new worker.
- The offer: not between two sets, not in a set, once across a reload, not beside an update that was there first.
- 320 px in both themes, and 180 px (200 % zoom on a 360 px phone): nothing sticks out sideways.

## Not covered

A real Android phone or iPhone, Safari, Firefox, Samsung Internet, a screen reader's speech, Discord's own browser and
Chrome's tab inside Discord. sw.js in this commit still lists 1.2.0's files and `ES.VERSION` is 1.2.0: release steps.

# Re-check of 492a023

2026-12-22, 13:09 to 13:33 UTC, by the same agent, with its own cases from above (not the new tests, which were not run).
Lines are those of 492a023. Same limits: Chromium 153 on a computer, no phone. The working copy had further uncommitted
changes (install screen, pwa_install.py, DECISIONS.md, seen 13:32 UTC); they were not looked at.

| Finding | Status | What was seen |
|---|---|---|
| H1 | closed | The browser's own Back, no tap between: App > Settings > Home > leaves; a sheet, a set and a Lab run the same |
| H2 | closed | A session started in the same moment is not reloaded and its set ends normally; Update now loads once |
| M1 | closed | Update now during the save: the new version after 1.2 s, no second notice |
| M2 | closed | No sound under Pause or Help (Echo, Conversation, Repair, Strange; Lab while loading and right after an answer) |
| M3 | closed | A failed first save says so; a version found on a first visit says "is ready" |
| M4, M5 | closed | "Installed." while it still saves; the focus stays on the status line, or goes to the heading |
| M6 | closed | Diary and nickname are left alone; one more field has the same fault: R3 |
| M7 | closed | Back asks before a recording is dropped and leads from a round to the list; see R2 |
| L1–L5 | closed | A stopped save goes on by itself; one notice, nothing moves; no second offer after Delete everything; a daily and a weekly night count (sent as events, not played); the old waiting session; the single file |
| L6 | closed | One step back at a time; see R4 for the end of the opt-in |

## New

### R1 (Medium). Back while "Starting the new version…" is up cancels the update
- **What a player meets:** Update now, then the phone's Back within about a second: the cover stays for 20 s, then "The new
  version could not start just now", and Update now does nothing any more until the app is closed. The same can follow
  the automatic start on any screen above Home (read only).
- **Why:** the new worker takes over after 0.1 s and `reload()` runs, but the browser's Back calls a reload in flight off;
  `reloaded` stays true, so no later call reloads. `history.back()` does not do this, so a test needs the real button.
- **Where:** js/core/pwa.js:168-173, 197.
- **Fix:** while `S.starting`, call `location.reload()` again on `popstate` (tried: the new version loads after 1.5 s), and
  clear `reloaded` in `notYet()`.

### R2 (Medium). "Stop and leave" can keep the recording
- Leave the question open until the recording ends by itself at 20 s: the voice is saved behind it, "Stop and leave" then
  leaves, and the voice is in the list although the text says it would be lost. js/ex/voices-own.js:281-288, 431-437.
- **Fix:** drop what is saved while the question is open when the answer is yes, or close the question when it ends.

### R3 (Low). A friend's code typed on the Daily minute page is lost by the automatic start
- `daily` is in CALM, but the page holds a text field (js/core/pwa.js:121-122, js/game/screen-daily.js:24). The weekly page
  has one too (read only). Fix: take both out, or never start while a text field holds text that is not saved.

### R4 (Low). After the surprises opt-in is finished, Back walks through its four steps again
- "Surprises: Soft", then Back: step 4, 3, 2, 1, then Settings; the entries are used up by then, so the next Back closes the
  app from Settings. js/ui/screens/surprise.js:273. Fix: no step back from the last screen (`flow.i` 4).

## Held up

- Entries: three sets by taps with Pause and Resume in each, results, Home: always as many as steps back (plus three in a
  set), and one Back on Home leaves. Two Backs 0 to 300 ms apart from screens with spare entries; a sheet that opens after
  a wait; Pause opened by a hidden tab (five Backs before the app leaves a set); a reload in a set; the main thread busy
  for 1.6 s during the app's own step back.
- Held starts: Pause, Help, Back and a note sheet while a set loads, and a note sheet at a trial's end: it goes on once,
  never twice, never stuck; End set while loading.
- The cover: with the old worker busy for 32 s (another tab waiting for a file) it goes after 20 s with its message and the
  app works on. Two tabs: the one in a set is left alone and gets the notice after its session.
