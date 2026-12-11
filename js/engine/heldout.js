/* Earshot engine — held-out conditions per player (1.2; PLAN-v1.2 D3; CONTRACTS-v1.2 §2.5; R20 §6.2). Each player's
   seed holds some recorded beds (whole recorded scenes), measured rooms, masker kinds (other-language crowds) and one
   trainable surprise kind out of training for good; different players hold out different ones, so pooled exports can
   tell "this condition is hard" from "this condition was never trained". The Lab tests them (probes `newplace`, F3, and
   `through`, F1). The groups come from data/heldout.js (stimuli12, tools/audio/heldout.py: ES.data.heldout = {beds:
   {pick, maxPerCategory, groups: [{id, category, items}]}, rooms: {pick, groups: [{id, label, size, items}]},
   maskerKinds: {pick, groups: [{id, label, items}]}, eventKinds: {pick, groups: [{id, kinds}], labOnly}}); until that
   file is in the build the same rules run on the manifest here (beds: one recorded scene from a category with another
   scene, never in a 'first' pack, never a music bed; rooms: a measured room whose size word has another room; event
   kinds: horn, alarm, impact or the crowd bursts; Lab-only bark, bell and chirp for everyone). As in heldout.py, only
   clips of packs that every build carries count (data/packs.js `single` not false; the lead's parity rule of
   2026-12-11 01:06 UTC), so a seed's picks are the same in the single offline file and on Pages.
   forSeed(playerSeed) → {beds: [clip ids], rooms: [clip ids], maskerKinds: [group ids], maskerBeds: [clip ids],
   eventKinds: [kinds], groups: {beds, rooms, maskerKinds, eventKinds: [group ids]}}: deterministic; the picks are
   uniform and independent per dimension. has(playerSeed, clipId) and kindHeld(playerSeed, kind) for the draws. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};

  var FALLBACK_EVENTS = [{ id: 'horn', kinds: ['horn'] }, { id: 'alarm', kinds: ['alarm'] }, { id: 'impact', kinds: ['impact'] }, { id: 'crowd-burst', kinds: ['cheer', 'laugh'] }];
  var LAB_ONLY = ['bark', 'bell', 'chirp'];
  // bed categories never held out (tools/audio/heldout.py NO_HOLD: a music bed's piece also plays inside the party and
  // bar scenes, so a held-out music bed would still be trained)
  var NO_HOLD = { music: 1 };
  var CACHE = {}, TABLE = null, TABLE_SIG = null;

  function tagOf(c, pre) { var t = (c.tags || []).filter(function (x) { return typeof x === 'string' && x.indexOf(pre) === 0; })[0]; return t ? t.slice(pre.length) : null; }
  /** The table in force: data/heldout.js, else the same rules on the manifest (memoised per manifest). */
  function table() {
    var D = ES.data || {}, man = (D.manifest && D.manifest.clips) || {}, P0 = D.packs || {};
    var sig = (D.manifest && D.manifest.version) + ':' + Object.keys(man).length + ':' + !!D.heldout + ':' + Object.keys(P0).filter(function (p) { return P0[p] && P0[p].single === false; }).join(',');
    if (TABLE && TABLE_SIG === sig) return TABLE;
    TABLE_SIG = sig; CACHE = {};
    if (D.heldout && D.heldout.beds) return (TABLE = D.heldout);
    var packs = D.packs || {}, first = function (p) { return packs[p] && packs[p].stage === 'first'; };
    // only packs every build carries (the parity rule): a web-only pack's clips neither form a group nor count toward
    // the categories and sizes a group must leave
    var webOnly = function (p) { return !!(packs[p] && packs[p].single === false); };
    var scenes = {}, perCat = {}, rooms = {}, perSize = {}, lang = {};
    Object.keys(man).forEach(function (id) {
      var c = man[id];
      if (!c || c.set !== 'train' || webOnly(c.pack)) return;
      if (c.kind === 'bed') {
        var lg = tagOf(c, 'lang:');
        if (lg) { (lang[lg] = lang[lg] || []).push(id); return; }
        var sc = tagOf(c, 'scene:') || id, s = scenes[sc] = scenes[sc] || { category: c.bed, items: [], first: false };
        s.items.push(id); s.first = s.first || first(c.pack);
        (perCat[c.bed] = perCat[c.bed] || {})[sc] = 1;
      } else if (c.kind === 'rir' && c.room) {
        var key = (c.room.db || 'air') + ':' + c.room.name, r = rooms[key] = rooms[key] || { size: c.room.size, label: c.room.name, items: [] };
        r.items.push(id);
        (perSize[c.room.size] = perSize[c.room.size] || {})[key] = 1;
      }
    });
    var bedGroups = Object.keys(scenes).sort().filter(function (sc) { return Object.keys(perCat[scenes[sc].category]).length >= 2 && !scenes[sc].first && !NO_HOLD[scenes[sc].category]; })
      .map(function (sc) { return { id: 'scene:' + sc, category: scenes[sc].category, items: scenes[sc].items.sort() }; });
    var roomGroups = Object.keys(rooms).sort().filter(function (k) { return Object.keys(perSize[rooms[k].size] || {}).length >= 2; })
      .map(function (k) { return { id: 'room:' + k, label: rooms[k].label, size: rooms[k].size, items: rooms[k].items.sort() }; });
    var maskerGroups = Object.keys(lang).sort().map(function (lg) { return { id: 'lang:' + lg, label: lg, items: lang[lg].sort() }; });
    return (TABLE = { v: 0, fallback: true, beds: { pick: 2, maxPerCategory: 1, groups: bedGroups }, rooms: { pick: 1, groups: roomGroups },
      maskerKinds: { pick: maskerGroups.length >= 4 ? 1 : 0, groups: maskerGroups }, eventKinds: { pick: 1, groups: FALLBACK_EVENTS, labOnly: LAB_ONLY } });
  }
  // `k` groups of `groups`, uniform without replacement from the seed's stream, at most `perCat` per category
  function pick(r, groups, k, perCat) {
    var pool = (groups || []).slice(), out = [], cats = {};
    while (out.length < k && pool.length) {
      var g = pool.splice(Math.floor(r.next() * pool.length), 1)[0];
      if (perCat && g.category && (cats[g.category] || 0) >= perCat) continue;
      cats[g.category] = (cats[g.category] || 0) + 1;
      out.push(g);
    }
    return out;
  }
  function forSeed(playerSeed) {
    var T = table(), key = String(playerSeed || 'p');
    if (CACHE[key]) return CACHE[key];
    var dim = function (d) { return ES.core.rng(key + ':heldout:' + d); };
    var b = pick(dim('beds'), T.beds && T.beds.groups, (T.beds && T.beds.pick) || 0, T.beds && T.beds.maxPerCategory);
    var rm = pick(dim('rooms'), T.rooms && T.rooms.groups, (T.rooms && T.rooms.pick) || 0);
    var mk = pick(dim('maskers'), T.maskerKinds && T.maskerKinds.groups, (T.maskerKinds && T.maskerKinds.pick) || 0);
    var ev = pick(dim('events'), T.eventKinds && T.eventKinds.groups, (T.eventKinds && T.eventKinds.pick) || 0);
    var flat = function (gs, f) { var o = []; gs.forEach(function (g) { (g[f] || []).forEach(function (x) { if (o.indexOf(x) < 0) o.push(x); }); }); return o; };
    var out = { beds: flat(b, 'items'), rooms: flat(rm, 'items'), maskerKinds: mk.map(function (g) { return g.id; }), maskerBeds: flat(mk, 'items'),
      eventKinds: flat(ev, 'kinds').concat((T.eventKinds && T.eventKinds.labOnly) || LAB_ONLY),
      groups: { beds: b.map(function (g) { return g.id; }), rooms: rm.map(function (g) { return g.id; }), maskerKinds: mk.map(function (g) { return g.id; }), eventKinds: ev.map(function (g) { return g.id; }) },
      fallback: !!T.fallback };
    out.set = {};
    out.beds.concat(out.rooms, out.maskerBeds).forEach(function (id) { out.set[id] = 1; });
    return (CACHE[key] = out);
  }
  /** Is this clip (a recorded bed, an other-language crowd, a measured room's response) held out for this player? */
  function has(playerSeed, id) { return !!(playerSeed && id && forSeed(playerSeed).set[id]); }
  /** Is this surprise kind held out for this player (or Lab-only for everyone)? */
  function kindHeld(playerSeed, kind) { return forSeed(playerSeed).eventKinds.indexOf(kind) >= 0; }
  /** The player's seed in a generator's context (flow passes ctx.playerSeed; else the learner's). */
  function seedOf(ctx) { var lr = ctx && ctx.learner && ctx.learner.state ? ctx.learner : null; return (ctx && ctx.playerSeed) || (lr && lr.state.seed) || null; }

  E.heldout = { forSeed: forSeed, has: has, kindHeld: kindHeld, seedOf: seedOf, table: table, LAB_ONLY: LAB_ONLY };
})(typeof window !== 'undefined' ? window : globalThis);
