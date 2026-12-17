# PLAN v1.3: backlog of items deferred during 1.2

Started 2026-12-17 16:06 UTC. One line per item: where it was decided, what is open, and the files it touches.

| Id | Source | Open item | Files |
|---|---|---|---|
| C-01 | DECISIONS 2026-12-17 16:06 UTC | Music beds with vocals (a real party sings): no clean source was reachable in 1.2; a generated fallback (music with TTS vocals) needs the owner to listen first | tools/audio/**, data/** |
| C-02 | stimuli12 D2 | Measured room responses from a second corpus (the owner was asked about a host in 1.2 and has not answered); 1.2 uses simulated rooms as a fallback | tools/audio/**, data/** |
| C-03 | RV12-science L2; backlog B-09 | Crowd's tmr estimate drifts about +1.1 to +1.4 steps for simulated non-learners (pooled drift +0.22 to +0.27); 1.2 adds no rise | js/engine/learner.js, tests/sim/drift.mjs |
| C-04 | RV12-science L5 | Other-language crowds reuse the same talkers across languages, so a held-out language is new in language but not in voices | tools/audio/**, data/** |
| C-05 | fixL12 (2026-12-17) | No in-app viewer for pooled recovery files: one player's recovery change cannot be detected within weeks at 1.2's surprise rates (R18 §6.3: about 600 words a period), so the change verdict lives in pooled exports | js/lab/** |
