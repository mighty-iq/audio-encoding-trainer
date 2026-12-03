/* Earshot audio assets: clips from ES.packs, decoded once and kept in a memory-bounded LRU cache. MIT licence.
   - MP3 clips decode through decodeAudioData in an OfflineAudioContext at the render rate (16 kHz; no user gesture
     needed). 16-bit PCM WAV clips (the measured room responses, kind 'rir', fmt 'wav') are read in JS: exactly
     (sample / 32768, as tools/audio reads them) and the same in every browser; decodeAudioData stays the fallback for
     another rate or format. A clip whose pack is not loaded yet waits for ES.core.loader.pack(name) (plan 1.1 D1).
   - Budget (1.1): bytes of decoded samples, limitBytes = 40 MiB (about 650 s of 16-kHz float audio), the same on
     every device. Recorded beds (manifest kind 'bed', >= 20 s: the 60-s training beds) are kept as 16-bit samples
     scaled to their own peak (1.9 MB a minute instead of 3.8; the step lies about 90 dB under the peak) and leave
     the cache only after every other clip has gone or when beds alone pass BED_SHARE of the budget, so a session
     decodes each bed once. The renderer reads an excerpt straight from those samples (render-prep: D.loopTo with
     the clip's scale); nothing copies a whole bed. Measured (docs/dev/progress/audio.md, 2026-12-03): a first session
     decodes about 200 clips (27 MB, no eviction); a 60-s bed costs about 40 ms of main thread on a 4x slowed CPU.
   - level(id): active level (P.56-style) measured on the decoded clip, cached; for long beds the RMS (as their
     manifest adb), which costs one pass and no buffers. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var A = ES.audio = ES.audio || {};
  var D = A.dsp;

  var MIB = 1048576, LIMIT = 40 * MIB, BED_SHARE = 0.6, BED_MIN_SEC = 20;
  var cache = {}, total = 0, bedBytes = 0, tick = 0, dctx = null;
  var st = { decodes: 0, decodeMs: 0, syncMs: 0, hits: 0, evictions: 0, bedDecodes: 0, peakBytes: 0, wav: 0 };

  function now() { return root.performance && root.performance.now ? root.performance.now() : Date.now(); }
  function OAC() { return root.OfflineAudioContext || root.webkitOfflineAudioContext || null; }
  // One decoding context at the render rate. If an engine refuses 16 kHz, fall back to 48/44.1 kHz and render there.
  function decodeCtx() {
    if (dctx) return dctx;
    var O = OAC(), rates = [A.RENDER_SR, 48000, 44100];
    if (O) for (var i = 0; i < rates.length && !dctx; i++) { try { dctx = new O(1, 1, rates[i]); } catch (e) { dctx = null; } }
    if (!dctx && A.ctx) dctx = A.ctx.ensure();
    if (!dctx) throw new Error('Web Audio is not available');
    if (dctx.sampleRate !== A.RENDER_SR) A.RENDER_SR = dctx.sampleRate;
    return dctx;
  }
  function rate() { try { return decodeCtx().sampleRate; } catch (e) { return A.RENDER_SR || 16000; } }
  function b64ToBytes(s) {
    if (typeof Uint8Array.fromBase64 === 'function') { try { return Uint8Array.fromBase64(s); } catch (e) { /* below */ } }
    var bin = root.atob(s), n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  // decodeAudioData in both forms (promise and the older callback form, e.g. old Safari).
  function decode(ab) {
    var c = decodeCtx();
    return new Promise(function (res, rej) {
      var done = false;
      function ok(b) { if (!done) { done = true; res(b); } }
      function bad(e) { if (!done) { done = true; rej(e instanceof Error ? e : new Error('decode failed')); } }
      try { var p = c.decodeAudioData(ab, ok, bad); if (p && typeof p.then === 'function') p.then(ok, bad); } catch (e) { bad(e); }
    });
  }
  /* PCM WAV (16-, 24- or 32-bit integer, 32-bit float; also WAVE_FORMAT_EXTENSIBLE) -> {sr, bits, chs: [Float32Array]}
     with integer samples scaled by 1/32768 (16-bit), 1/2^23, 1/2^31; null for anything else (then decodeAudioData). */
  function tag4(u, o) { return String.fromCharCode(u[o], u[o + 1], u[o + 2], u[o + 3]); }
  function wavRead(u) {
    if (!u || u.length < 44 || tag4(u, 0) !== 'RIFF' || tag4(u, 8) !== 'WAVE') return null;
    var dv = new DataView(u.buffer, u.byteOffset, u.byteLength), o = 12, fmt = null, at = -1, len = 0;
    while (o + 8 <= u.length) {
      var id = tag4(u, o), n = dv.getUint32(o + 4, true), body = o + 8;
      if (id === 'fmt ' && n >= 16) {
        fmt = { tag: dv.getUint16(body, true), ch: dv.getUint16(body + 2, true), sr: dv.getUint32(body + 4, true), bits: dv.getUint16(body + 14, true) };
        if (fmt.tag === 0xFFFE && n >= 26) fmt.tag = dv.getUint16(body + 24, true); // the sub-format GUID starts with the tag
      } else if (id === 'data') { at = body; len = Math.min(n, u.length - body); break; }
      o = body + n + (n & 1);
    }
    if (!fmt || at < 0 || !(fmt.ch >= 1 && fmt.ch <= 8) || !(fmt.sr > 0)) return null;
    var B = fmt.bits >> 3, isInt = fmt.tag === 1 && (B === 2 || B === 3 || B === 4), isFlt = fmt.tag === 3 && B === 4;
    if (!isInt && !isFlt || fmt.bits !== 8 * B) return null;
    var frames = Math.floor(len / (B * fmt.ch)), chs = [], c, i, p = at;
    for (c = 0; c < fmt.ch; c++) chs.push(new Float32Array(frames));
    for (i = 0; i < frames; i++) {
      for (c = 0; c < fmt.ch; c++, p += B) {
        chs[c][i] = B === 2 ? dv.getInt16(p, true) / 32768 : B === 3 ? ((u[p] | u[p + 1] << 8 | u[p + 2] << 16) << 8 >> 8) / 8388608
          : isFlt ? dv.getFloat32(p, true) : dv.getInt32(p, true) / 2147483648;
      }
    }
    return { sr: fmt.sr, bits: fmt.bits, chs: chs };
  }
  // Decode one clip's base64 data -> {chs, sr, buf?}; WAV at the render rate in JS, everything else natively.
  function decodeClip(b64) {
    var t0 = now(), u = b64ToBytes(b64), w = u.length > 12 && tag4(u, 0) === 'RIFF' ? wavRead(u) : null, t1 = now();
    st.syncMs += t1 - t0;
    var p = w && w.sr === rate() ? Promise.resolve({ chs: w.chs, sr: w.sr, wav: true })
      : decode(u.buffer.byteLength === u.length ? u.buffer : u.slice().buffer).then(function (b) {
        var chs = [];
        for (var c = 0; c < b.numberOfChannels; c++) chs.push(b.getChannelData(c));
        return { chs: chs, sr: b.sampleRate, buf: b };
      });
    return p.then(function (r) { st.decodes++; st.decodeMs += now() - t0; if (r.wav) st.wav++; return r; });
  }
  function manifest() { return ES.data && ES.data.manifest && ES.data.manifest.clips ? ES.data.manifest.clips : {}; }
  function raw(id) {
    var m = manifest()[id], P = ES.packs || {};
    if (m && m.pack && P[m.pack] && P[m.pack][id]) return P[m.pack][id];
    for (var k in P) if (Object.prototype.hasOwnProperty.call(P, k) && P[k] && P[k][id]) return P[k][id];
    return null;
  }
  /* Plan 1.1 D1 (lazy packs on Pages): a clip whose pack is not loaded yet waits for ES.core.loader.pack(name) ->
     Promise (the shell's loader; one wait per pack). Without a loader every pack is present, as in 1.0. */
  function loader() { var L = ES.core && ES.core.loader; return L && typeof L.pack === 'function' ? L : null; }
  var packWait = {};
  function waitPack(name) {
    if (!packWait[name]) {
      var done = function () { delete packWait[name]; };
      packWait[name] = Promise.resolve().then(function () { return loader().pack(name); })
        .then(function (r) { done(); return r; }, function (err) { done(); throw err; });
    }
    return packWait[name];
  }
  function lazyPack(id) { var m = !raw(id) && loader() ? manifest()[id] : null; return m && m.pack ? m.pack : null; }

  // Fill entry e from decoded channels; a long mono bed becomes 16-bit samples scaled to its peak.
  function fill(e, r) {
    var t0 = now(), x = r.chs[0], len = x.length, m = manifest()[e.id];
    e.sr = r.sr; e.len = len; e.sec = len / r.sr;
    if (r.chs.length === 1 && m && m.kind === 'bed' && len >= BED_MIN_SEC * r.sr) {
      var pk = 0, ss = 0, i, v;
      for (i = 0; i < len; i++) { v = x[i]; ss += v * v; if (v < 0) v = -v; if (v > pk) pk = v; }
      var q = new Int16Array(len), k = pk > 0 ? 32767 / pk : 1;
      // rounded by the store (the 16-bit conversion truncates): the same values as Math.round, in half the time
      for (i = 0; i < len; i++) { v = x[i] * k; q[i] = v + (v < 0 ? -0.5 : 0.5); }
      e.i16 = q; e.scale = 1 / k; e.bed = true; e.bytes = 2 * len;
      e.adb = ss > 0 ? 10 * Math.log10(ss / len) : D.FLOOR_DB;
      st.bedDecodes++;
    } else { e.chs = r.chs; e.buf = r.buf || null; e.bytes = 4 * len * r.chs.length; }
    st.syncMs += now() - t0;
  }
  function count(e) {
    total += e.bytes; if (e.bed) bedBytes += e.bytes;
    if (total > st.peakBytes) st.peakBytes = total;
  }
  function drop(id) {
    var e = cache[id];
    if (!e) return;
    if (e.bytes) { total -= e.bytes; if (e.bed) bedBytes -= e.bytes; }
    delete cache[id]; // callers that hold the entry keep its samples until they are done
  }
  // Least recently used first: beds beyond their share, then other clips, then beds. Pinned and decoding: kept.
  function evict() {
    if (total <= LIMIT && bedBytes <= BED_SHARE * LIMIT) return;
    var ids = Object.keys(cache).filter(function (id) { return cache[id].bytes && !cache[id].pin; });
    ids.sort(function (a, b) { return cache[a].t - cache[b].t; });
    var beds = ids.filter(function (id) { return cache[id].bed; }), rest = ids.filter(function (id) { return !cache[id].bed; });
    while (bedBytes > BED_SHARE * LIMIT && beds.length) { drop(beds.shift()); st.evictions++; }
    while (total > LIMIT && rest.length) { drop(rest.shift()); st.evictions++; }
    while (total > LIMIT && beds.length) { drop(beds.shift()); st.evictions++; }
  }
  function entry(id) {
    var e = cache[id];
    if (e) { e.t = ++tick; st.hits++; return e; }
    var d = raw(id), pk = d ? null : lazyPack(id);
    if (!d && !pk) return null;
    e = cache[id] = { id: id, t: ++tick, bytes: 0, sec: 0, sr: 0, len: 0, chs: null, buf: null, i16: null, scale: 1, bed: false, adb: null, pin: false, p: null };
    var loaded = true, src = d ? decodeClip(d) : waitPack(pk).then(function () {
      var r = raw(id);
      if (!r) throw new Error('missing clip ' + id + ' (pack ' + pk + ' loaded without it)');
      return decodeClip(r);
    }, function (err) { loaded = false; throw err; });
    e.p = src.then(function (r) {
      fill(e, r);
      if (cache[id] === e) { count(e); evict(); } // else released while decoding: the caller still gets its data
      return e;
    }, function (err) {
      if (cache[id] === e) delete cache[id]; // a later call tries again
      var msg = err && err.message || err;
      throw new Error(loaded ? (/^missing clip/.test(msg) ? msg : 'cannot decode clip ' + id + ': ' + msg) : 'cannot load the pack of clip ' + id + ' (' + pk + '): ' + msg);
    });
    return e;
  }
  function get(id) { var e = entry(id); return e ? e.p : Promise.reject(new Error('missing clip ' + id)); }
  // Float copy of a 16-bit bed (only when some code asks for the whole clip as floats).
  function floats(e) {
    if (e.chs) return e.chs[0];
    var x = new Float32Array(e.len), q = e.i16, s = e.scale;
    for (var i = 0; i < e.len; i++) x[i] = q[i] * s;
    return x;
  }
  function levelOf(e) {
    if (e.adb != null) return e.adb;
    var lev = D.activeDb(e.chs[0], e.sr, { tail: D.SOURCE_TAIL }), m = manifest()[e.id];
    if (!(lev > D.FLOOR_DB + 1) && m && isFinite(m.adb)) lev = m.adb;
    return (e.adb = lev);
  }
  function record(e) {
    var r = { id: e.id, sr: e.sr, len: e.len, lev: levelOf(e), chs: e.chs, i16: e.i16, scale: e.scale, bed: e.bed };
    if (e.chs) r.x = e.chs[0];
    else Object.defineProperty(r, 'x', { configurable: true, enumerable: true, get: function () { var x = floats(e); Object.defineProperty(r, 'x', { value: x, enumerable: true }); return x; } });
    return r;
  }

  A.assets = {
    limitBytes: LIMIT,
    limitSec: LIMIT / (4 * 16000),
    bedShare: BED_SHARE,
    sampleRate: function () { decodeCtx(); return A.RENDER_SR; },
    has: function (id) { return !!cache[id] || !!raw(id) || !!lazyPack(id); },
    meta: function (id) { return manifest()[id] || null; },
    /* Promise<{id, sr, len, lev, x, chs, i16, scale, bed}>: what the renderers use. Long beds: i16 x scale (read
       excerpts from them); their x is a float copy made on first access. Others: x = chs[0], shared with the cache
       (never modify it in place). */
    clip: function (id) { return get(id).then(record); },
    // Promise<AudioBuffer> (at the render rate): the decoded buffer, or a new one for WAV clips and long beds.
    buffer: function (id) {
      return get(id).then(function (e) { return e.buf || A.native.makeBuffer(e.chs || [floats(e)], e.sr); });
    },
    // Promise<Float32Array>: channel 0 (shared with the cache: never modify it in place; long beds: a copy).
    samples: function (id) { return get(id).then(floats); },
    // Promise<number>: level (dB) measured on the decoded clip, cached; manifest adb as fallback.
    level: function (id) { return get(id).then(levelOf); },
    // Decode ahead (e.g. during the previous trial's feedback). Resolves with {ok:[ids], failed:[{id, error}]}.
    preload: function (ids) {
      ids = (ids || []).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
      var ok = [], failed = [];
      return Promise.all(ids.map(function (id) {
        return A.assets.level(id).then(function () { ok.push(id); }, function (e) { failed.push({ id: id, error: String(e && e.message || e) }); });
      })).then(function () { return { ok: ok, failed: failed }; });
    },
    release: function (ids) { (ids || []).forEach(drop); },
    pin: function (ids, on) { (ids || []).forEach(function (id) { if (cache[id]) cache[id].pin = on !== false; }); },
    /* {seconds, clips, bytes, limitBytes, limitSec, beds: {n, bytes, seconds}, decodes, bedDecodes, wav, hits,
       evictions, decodeMs (wall time from request to samples, summed), syncMs (this file's own main-thread work:
       base64, WAV reading, 16-bit packing), peakBytes} */
    stats: function () {
      var sec = 0, nb = 0, bsec = 0, n = 0;
      Object.keys(cache).forEach(function (id) { var e = cache[id]; if (!e.bytes) return; n++; sec += e.sec; if (e.bed) { nb++; bsec += e.sec; } });
      var r = function (x, k) { var f = Math.pow(10, k || 2); return Math.round(x * f) / f; };
      return { seconds: r(sec), clips: Object.keys(cache).length, decoded: n, bytes: total, limitBytes: LIMIT, limitSec: A.assets.limitSec,
        beds: { n: nb, bytes: bedBytes, seconds: r(bsec) }, decodes: st.decodes, bedDecodes: st.bedDecodes, wav: st.wav, hits: st.hits,
        evictions: st.evictions, decodeMs: r(st.decodeMs, 1), syncMs: r(st.syncMs, 1), peakBytes: st.peakBytes };
    },
    // Budget in bytes of decoded samples (default 40 MiB); setLimit(sec) = that many seconds of mono float audio.
    setLimitBytes: function (bytes) {
      if (bytes > 0) { LIMIT = bytes; A.assets.limitBytes = bytes; A.assets.limitSec = bytes / (4 * rate()); evict(); }
      return LIMIT;
    },
    setLimit: function (sec) { if (sec > 0) A.assets.setLimitBytes(Math.round(sec * 4 * rate())); return A.assets.limitSec; },
    clear: function () { cache = {}; total = 0; bedBytes = 0; },
    _wavRead: wavRead
  };
})(typeof window !== 'undefined' ? window : globalThis);
