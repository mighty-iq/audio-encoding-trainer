# R21 — Earshot as an app on the phone (note for 1.2.1)

Written 2026-12-22 11:53 UTC. Question: what must the install page say, and what must the app do, so that installing works on
Android and on iPhone and nobody loses progress? Read through a page reader (its answers paraphrase the page), so the
wording below is ours; how much was read stands with each source.

| Point | What the source says | Source, how much read |
|---|---|---|
| iPhone steps | Safari: open the page menu, tap Share (with the Bottom or Top tab layout the Share button is visible at once); scroll to Add to Home Screen, or add it with Edit Actions at the end of the list; keep Open as Web App on; Add | Apple, iPhone User Guide, "Open as Web App" (support.apple.com/guide/iphone/iphea86e5236/ios; its links name iOS 27): the steps |
| The same on iOS 26 | Three dots beside the address, Share, Add to Home Screen, the Open as Web App switch, Add | MacRumors how-to (macrumors.com/how-to/save-safari-bookmark-web-app-iphone-home-screen): the steps |
| Every site added from Safari opens as a web app by default since iOS 26 | the switch is on unless the player turns it off | iDownloadBlog and heise online reports: search extracts only |
| The home-screen app has its own record | website data of a home-screen web app is kept isolated from Safari | WebKit, "Tracking Prevention in WebKit" (webkit.org/tracking-prevention), section on home screen web applications; developer report with a test page: WebKit bug 181849 (extract) |
| Safari can delete a site's saved data | script-writable storage (localStorage, IndexedDB, service workers and their caches) goes after 7 days without the player using the site; the home-screen app's own domain is exempt | the same WebKit page, "7-Day Cap on All Script-Writeable Storage" and "Home Screen Web Application Domain Exempt From ITP" |
| Lasting storage | eviction removes a whole origin, least recently used first; an origin in persistent mode is left out; WebKit grants persist() by heuristics such as being opened as a home-screen app | WebKit blog 14403, "Updates to Storage Policy": Storage Eviction, Storage API |
| When a browser offers to install | https, a manifest with name, 192 and 512 px icons, start_url and a standalone display, one tap on the page and 30 seconds on it at any time, and not installed yet; then beforeinstallprompt fires and a page may show its own button | web.dev, "What does it take to be installable?" (web.dev/articles/install-criteria): whole page. Edge and Firefox: similar, details not read |
| The menu on Android, Chrome | the three dots at the right of the address bar, Add to home screen, Install; newer menus call the entry Install app | Google Chrome Help, "Use web apps", Android (support.google.com/chrome/answer/9658361); a Chrome Community answer of 2026 on the new names: search extracts only |
| The menu on Android, Firefox | the three dots, Install, then Add automatically; for a page that is not an app, Add to Home Screen | Mozilla Support, "Use Web Apps with Firefox for Android" and "Add a website shortcut to your home screen on Android": search extracts only |
| The menu on Android, Edge | an entry Add to phone, which offers to install when the page has an app; players report that only a shortcut came of it | a Microsoft Q&A thread and a Microsoft forum thread: search extracts only. The guide names Chrome alone for the button |
| The switch Open as Web App | it came with iOS 26; on an older iPhone the step is not there, and a site with a manifest opens as an app anyway | WebKit, "WebKit Features in Safari 26.0": read by the reviewer of the texts (RV121b) |

What follows for the app:
1. The steps name Share first and the page menu as the way to it, because the layout decides which one is on screen.
2. An iPhone player with progress gets the backup steps on both sides: Export on the page in the browser, Import on the
   same page in the installed app, whose first welcome also leads there while its record is empty.
3. The 7-day line is shown in Safari only: other iPhone browsers were not checked.
4. The install button waits for the browser's event; until then, and again after a dismissed dialog, the page names the
   browser's menu. Firefox on Android sends no event, so there the one offer shows the way instead of a button; Chrome
   without its event may have Earshot installed already, so there no offer comes. The browser's own bar is held back so that it never covers answer keys during a session.
5. persist() is asked for once Earshot runs installed; Firefox is left out because it asks the player.

Not checked by anyone yet: a real iPhone and a real Android phone (the owner's release checklist).
