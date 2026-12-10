# Research briefs for Earshot 1.2: rules shared by every research agent (lead, 2026-12-10 16:50 UTC)

Earshot is a free web app (phones and desktops) that trains understanding speech in loud multi-talker places, at a
distance and in echoey rooms, from unfamiliar talkers, and remembering what was heard. It renders each trial offline
in Web Audio from recorded and synthesized speech, noise beds and measured room responses, and difficulty adapts on
several dials. 1.1.0 is released. The owner asked for the next version: more variation, and/or a mode with extreme
variation (for example an ambulance that suddenly arrives) to train self-regulation, staying calm in such moments, and
keeping on hearing through them; and whatever else the tool still needs for its goals.

## What you may touch
- Repository: the working copy named in your prompt (branch `build`). You write exactly ONE file, the note your brief names. Do not
  edit any other file, do not commit, do not push: the lead commits.
- Read freely: CLAUDE.md (map of the code), docs/research/ (R1–R6) and docs/research/v1.1/ (R0, R7–R13): build on
  them and do not repeat them; cite them as "R9 §3.2" and so on.

## Rules for the note
- Times: run `date -u` before writing any time and write times in UTC. Paths in the note: repository-relative only,
  never an absolute path.
- The note will be published in a public repository: no personal data, no names except paper authors and products,
  nothing about the project owner, no quotes of the owner.
- Write in your own words. Quote only when the exact wording matters: under 15 words, at most one quote per source.
- For every source, mark how much you read: [full text], [abstract only] or [secondary report: where]. Numbers
  (effect sizes, timings, levels, samples) only from what you read, each with its source.
- Look for what is recent (2018–2026) and under-tested as well as the classics, and for what existing apps, games or
  simulations already do, so that Earshot goes beyond them.
- Write the note as you go, in chunks of at most 400 lines per write, so that a stopped run keeps its work. Start the
  file with a status line and keep it current ("in progress: §3" … "complete").

## Tools
- WebSearch (mode "standard" first; "extended" only when standard comes back thin). The search budget is shared with
  two other agents running now: plan about 20 searches, and never repeat a query.
- WebFetch for pages and open PDFs (PubMed Central, arXiv, PsyArXiv, bioRxiv, institutional repositories, author
  pages, Semantic Scholar, OpenAlex, CORE, Unpaywall). A URL you fetch should come from a search result or a page you
  already fetched.
- You may use the cloud browser (the mcp__remote-browser__* tools) to open Google Scholar results and read an open
  version in the browser. Never download a file with it, never sign in, never fill in a form.

## Papers you could not open
For each paper a design decision would lean on and that you could not read in full: the full reference, its DOI or
link, exactly what is needed from it (procedure, stimuli, timing, levels, sample, effect sizes), and the assumption to
use meanwhile. Put them in a section "## Papers needed", ranked by how much a design decision depends on each.

## Your final reply (40–50 lines)
The main findings with their design consequences for Earshot, the papers-needed list in short form, and anything
surprising or that argues against the owner's idea. The full detail stays in the note.
