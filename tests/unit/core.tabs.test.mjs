// Two tabs writing at once (Earshot 1.2; js/core/store.js header). localStorage is only eventually consistent between
// browser processes: in Chromium each tab reads its own copy, another tab's write reaches that copy (with its storage
// event) a moment later, and a tab whose own write to the same key is still on its way ignores the older one. A tab
// can therefore write from a view that lacks the other tab's newer write. The store keeps both changes: each envelope
// names the record it came from (pv), and a tab whose own write meets such a sibling merges the two and writes the
// result. These tests run two stores on a model of that storage and check that both changes survive in either
// delivery order, that the writes settle, and that a late event never rolls a tab back.
export const scripts = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js', 'js/core/store-schema.js', 'js/core/store-merge.js', 'js/core/store.js'];
const P = 'earshot.v1.', KEY = P + 'profile';

/** Storage as Chromium's tabs see it: one stored copy (master), one view per tab, writes delivered one at a time. */
function splitStorage(env, opts = {}) {
  const master = new Map(), queue = [], tabs = [];
  const pendingRule = opts.pendingRule !== false;
  return {
    master, queue,
    tab() {
      const view = new Map(master), st = env.makeStorage({ map: view });
      const t = { st, view, win: null, ES: null, pending: new Map(), writes: 0, timers: [] };
      st.onWrite = (k, oldValue, newValue) => {
        queue.push({ from: t, k, v: newValue });
        t.pending.set(k, (t.pending.get(k) || 0) + 1);
        if (k === KEY) t.writes++;
      };
      const s = env.spawn({ storage: st });
      t.win = s.win; t.ES = s.ES;
      s.win.setTimeout = (fn) => { t.timers.push(fn); return t.timers.length; };   // the loop guard's wait, run by settle()
      s.win.clearTimeout = () => {};
      tabs.push(t);
      return t;
    },
    /** One queued write reaches the stored copy, then every other tab's view (with its storage event). */
    step() {
      const m = queue.shift();
      if (m.v === null) master.delete(m.k); else master.set(m.k, m.v);
      m.from.pending.set(m.k, m.from.pending.get(m.k) - 1);
      for (const t of tabs) {
        if (t === m.from) continue;
        if (pendingRule && t.pending.get(m.k) > 0) continue;       // its own later write to this key wins anyway
        const old = t.view.has(m.k) ? t.view.get(m.k) : null;
        if (m.v === null) t.view.delete(m.k); else t.view.set(m.k, m.v);
        t.win.dispatchEvent({ type: 'storage', key: m.k, oldValue: old, newValue: m.v, storageArea: t.st });
      }
      // without the rule every view still follows the stored copy: the writer's own view too, silently
      if (!pendingRule && m.from.view.get(m.k) !== m.v) { if (m.v === null) m.from.view.delete(m.k); else m.from.view.set(m.k, m.v); }
    },
    /** Deliver until nothing is on its way, then run any write the loop guard held back, and again; returns the
        number of deliveries (a store that kept writing would throw). */
    settle(max = 120) {
      let n = 0;
      for (let round = 0; round < 20; round++) {
        while (queue.length) { if (++n > max) throw new Error('the writes never settle'); this.step(); }
        const due = tabs.filter((t) => t.timers.length);
        if (!due.length) break;
        due.forEach((t) => t.timers.splice(0).forEach((fn) => fn()));
      }
      return n;
    }
  };
}

/** A stored 1.2 profile both tabs open with (rev 4, written by a tab that has since closed). */
function seed(ES0, sp) {
  const rec = ES0.core.storeSchema.defaultRecord('profile');
  rec.nickname = 'Seed';
  sp.master.set(KEY, JSON.stringify({ rev: 4, at: 1797000000000, by: 'tabSeed', rec }));
}
async function twoTabs(ES0, env, opts) {
  const sp = splitStorage(env, opts);
  seed(ES0, sp);
  const A = sp.tab(), B = sp.tab();
  await A.ES.core.store.init(); await B.ES.core.store.init();
  sp.settle();                                   // the stores' own start-up probes (other keys)
  A.writes = 0; B.writes = 0;
  return { sp, A, B };
}
const full = (t) => t.ES.core.store.update('profile', (r) => { Object.assign(r.settings.surprise, { mode: 'full', at: Date.now() }); });
const hornOff = (t) => t.ES.core.store.update('profile', (r) => { r.settings.surprise.kinds.horn = false; });
const walkOff = (t) => t.ES.core.store.update('profile', (r) => { r.settings.changes.walk = false; });
const fields = (rec) => [rec.settings.surprise.mode, rec.settings.surprise.kinds.horn, rec.settings.changes.walk, rec.nickname];
const stored = (sp) => JSON.parse(sp.master.get(KEY));

export const tests = {
  async 'two tabs write at once from the same record: both changes kept in either order, and the writes settle'(ES0, assert, env) {
    for (const order of ['AB', 'BA']) {
      const { sp, A, B } = await twoTabs(ES0, env);
      const [first, second] = order === 'AB' ? [A, B] : [B, A];
      if (first === A) { full(A); hornOff(B); walkOff(B); } else { hornOff(B); full(A); walkOff(B); }
      void second;
      const env0 = stored(sp);
      assert.equal(env0.rev, 4, order + ': nothing delivered yet');
      const n = sp.settle();
      assert.ok(n <= 6, order + ': the writes settle within six deliveries (' + n + ')');
      const want = ['full', false, false, 'Seed'];
      assert.deepEqual(fields(stored(sp).rec), want, order + ': stored with every change');
      assert.deepEqual(fields(A.ES.core.store.get('profile')), want, order + ': the first tab has every change');
      assert.deepEqual(fields(B.ES.core.store.get('profile')), want, order + ': the second tab has every change');
      assert.equal(A.view.get(KEY), sp.master.get(KEY), order + ': the views agree with the stored copy');
      assert.equal(B.view.get(KEY), sp.master.get(KEY), order + ': the views agree with the stored copy');
    }
  },
  async 'each write names the stored record it came from'(ES0, assert, env) {
    const { sp, A, B } = await twoTabs(ES0, env);
    full(A);
    assert.deepEqual(JSON.parse(A.view.get(KEY)).pv, ['4:tabSeed']);
    sp.settle();
    hornOff(B);
    const e = JSON.parse(B.view.get(KEY));
    assert.deepEqual(e.pv, ['5:' + A.ES.core.store.tab, '4:tabSeed'], 'the first tab\'s write first, then its line');
    sp.settle();
    assert.deepEqual(fields(A.ES.core.store.get('profile')), ['full', false, true, 'Seed']);
    assert.equal(A.writes, 1, 'a write derived from this tab\'s own is adopted: no merge write');
  },
  async 'a stale tab that writes twice: all three changes kept'(ES0, assert, env) {
    const { sp, A, B } = await twoTabs(ES0, env);
    full(A); hornOff(B); walkOff(B);
    const n = sp.settle();
    assert.ok(n <= 6, 'settles (' + n + ')');
    const want = ['full', false, false, 'Seed'];
    assert.deepEqual(fields(stored(sp).rec), want);
    assert.deepEqual(fields(A.ES.core.store.get('profile')), want);
    assert.deepEqual(fields(B.ES.core.store.get('profile')), want);
  },
  async 'both tabs see each other\'s write (no pending rule): one merge each, then they stop'(ES0, assert, env) {
    const { sp, A, B } = await twoTabs(ES0, env, { pendingRule: false });
    full(A); hornOff(B);
    const n = sp.settle();
    assert.ok(n <= 6, 'settles (' + n + ')');
    assert.ok(A.writes <= 2 && B.writes <= 2, 'one merge write each at most (' + A.writes + ', ' + B.writes + ')');
    const want = ['full', false, true, 'Seed'];
    assert.deepEqual(fields(stored(sp).rec), want);
    assert.deepEqual(fields(A.ES.core.store.get('profile')), want);
    assert.deepEqual(fields(B.ES.core.store.get('profile')), want);
  },
  async '300 random interleavings of two to four tabs: every opt-out kept, every tab agrees with the stored copy'(ES0, assert, env) {
    let rs = 12345;
    const rnd = () => { rs = (rs + 0x6D2B79F5) | 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const KINDS = ['siren', 'horn', 'alarm', 'impact', 'cheer', 'shout', 'callout', 'jump'], CH = ['swell', 'join', 'walk'];
    const FIELDS = KINDS.map((k) => ['surprise', 'kinds', k]).concat(CH.map((k) => ['changes', k]));
    const setOff = (r, f) => { if (f.length === 3) r.settings[f[0]][f[1]][f[2]] = false; else r.settings[f[0]][f[1]] = false; };
    const isOff = (rec, f) => (f.length === 3 ? rec.settings[f[0]][f[1]][f[2]] : rec.settings[f[0]][f[1]]) === false;
    let worst = 0, lostRuns = 0, apart = 0;
    for (let run = 0; run < 300; run++) {
      const sp = splitStorage(env, { pendingRule: rnd() < 0.8 });
      seed(ES0, sp);
      const tabs = [sp.tab(), sp.tab()].concat(rnd() < 0.5 ? [sp.tab()] : []).concat(rnd() < 0.3 ? [sp.tab()] : []);
      for (const t of tabs) await t.ES.core.store.init();
      sp.settle();
      const off = new Set();
      const plan = [];
      tabs.forEach((t, i) => { const n = 1 + Math.floor(rnd() * 4); for (let j = 0; j < n; j++) plan.push(i); });
      plan.sort(() => rnd() - 0.5);
      for (const i of plan) {
        if (rnd() < 0.25) { const th = ['dark', 'light', 'auto'][Math.floor(rnd() * 3)]; tabs[i].ES.core.store.update('profile', (r) => { r.settings.theme = th; }); continue; }
        const f = FIELDS[Math.floor(rnd() * FIELDS.length)];
        off.add(f.join('.'));
        tabs[i].ES.core.store.update('profile', (r) => { setOff(r, f); });
        const k = Math.floor(rnd() * 3);
        for (let d = 0; d < k && sp.queue.length; d++) sp.step();
      }
      const n = sp.settle();
      worst = Math.max(worst, n);
      const check = (rec) => FIELDS.every((f) => isOff(rec, f) === off.has(f.join('.')));
      const canon = (x) => Array.isArray(x) ? '[' + x.map(canon).sort().join(',') + ']' : (x && typeof x === 'object') ? '{' + Object.keys(x).sort().map((k) => k + ':' + canon(x[k])).join(',') + '}' : JSON.stringify(x);
      const rec = stored(sp).rec;
      if (!(check(rec) && tabs.every((t) => check(t.ES.core.store.get('profile'))))) lostRuns++;
      if (!tabs.every((t) => canon(t.ES.core.store.get('profile')) === canon(rec))) apart++;
    }
    assert.equal(lostRuns, 0, 'runs that lost an opt-out somewhere: ' + lostRuns + ' of 300');
    assert.equal(apart, 0, 'runs where a tab ended apart from the stored copy: ' + apart + ' of 300');
    assert.ok(worst <= 80, 'the most deliveries any run needed: ' + worst);
  },
  async 'one value changed in two tabs at once: every tab ends with the same pick'(ES0, assert, env) {
    for (const order of ['AB', 'BA']) {
      const { sp, A, B } = await twoTabs(ES0, env);
      const dark = () => A.ES.core.store.update('profile', (r) => { r.settings.theme = 'dark'; });
      const light = () => B.ES.core.store.update('profile', (r) => { r.settings.theme = 'light'; });
      if (order === 'AB') { dark(); light(); } else { light(); dark(); }
      sp.settle();
      const t = stored(sp).rec.settings.theme;
      assert.ok(t === 'dark' || t === 'light', order + ': one of the two picks (' + t + ')');
      assert.equal(A.ES.core.store.get('profile').settings.theme, t, order + ': the first tab agrees');
      assert.equal(B.ES.core.store.get('profile').settings.theme, t, order + ': the second tab agrees');
    }
  },
  async 'a late event for a record the tab already holds never rolls it back'(ES0, assert, env) {
    const shared = env.sharedStorage();
    const A = env.spawn({ storage: shared }), B = env.spawn({ storage: shared });
    await A.ES.core.store.init(); await B.ES.core.store.init();
    A.ES.core.store.update('profile', (r) => { r.nickname = 'One'; });
    const one = shared.map.get(KEY);
    A.ES.core.store.update('profile', (r) => { r.nickname = 'Two'; });
    shared.flush();
    assert.equal(B.ES.core.store.peek('profile').nickname, 'Two');
    let changes = 0;
    B.ES.hooks.on('store:changed', (ev) => { if (ev.source === 'remote') changes++; });
    B.win.dispatchEvent({ type: 'storage', key: KEY, oldValue: shared.map.get(KEY), newValue: one, storageArea: B.win.localStorage });
    assert.equal(changes, 0, 'the late event is ignored: no change announced');
    assert.equal(B.ES.core.store.peek('profile').nickname, 'Two');
  },
  async 'a sibling from an unknown record is adopted as before (the limit of the rule)'(ES0, assert, env) {
    const { sp, A } = await twoTabs(ES0, env);
    full(A);
    sp.settle();
    const rec = ES0.core.storeSchema.defaultRecord('profile');
    rec.nickname = 'Elsewhere';
    const raw = JSON.stringify({ rev: 5, at: Date.now(), by: 'tabGone', pv: ['3:tabOlder'], rec });
    A.view.set(KEY, raw);
    A.win.dispatchEvent({ type: 'storage', key: KEY, oldValue: null, newValue: raw, storageArea: A.st });
    assert.equal(A.ES.core.store.peek('profile').nickname, 'Elsewhere');
  },
  async 'the loop guard: past sixteen merge writes in five seconds the merged record waits a second, nothing dropped'(ES0, assert, env) {
    const st = env.makeStorage(), { win, ES } = env.spawn({ storage: st });
    const rec0 = ES0.core.storeSchema.defaultRecord('profile');
    st.setItem(KEY, JSON.stringify({ rev: 4, at: 1, by: 'tabSeed', rec: rec0 }));
    let writes = 0, last = null;
    st.onWrite = (k, o, v) => { if (k === KEY) { writes++; last = JSON.parse(v); } };
    const timers = [];
    win.setTimeout = (fn) => { timers.push(fn); return timers.length; };
    win.clearTimeout = () => {};
    await ES.core.store.init();
    ES.core.store.update('profile', (r) => { r.settings.theme = 'dark'; });
    assert.equal(writes, 1);
    for (let i = 0; i < 24; i++) {
      // a sibling of this tab's latest write: from the record that write came from, without the dark theme
      const r = JSON.parse(JSON.stringify(rec0)); r.nickname = 'N' + i;
      const raw = JSON.stringify({ rev: last.rev, at: last.at, by: 'tabZ' + i, pv: [last.pv[0]], rec: r });
      st._map.set(KEY, raw);
      win.dispatchEvent({ type: 'storage', key: KEY, oldValue: null, newValue: raw, storageArea: st });
    }
    assert.equal(writes, 1 + 16, 'sixteen merge writes, then the guard holds the next ones');
    assert.deepEqual(ES.core.store.status().pending, ['profile'], 'the merged record waits in memory');
    assert.equal(ES.core.store.peek('profile').settings.theme, 'dark', 'nothing of this tab dropped');
    assert.equal(timers.length, 1, 'one wait, however many events came');
    timers.shift()();
    assert.equal(writes, 1 + 16 + 1, 'written when the wait ends');
    assert.equal(last.rec.settings.theme, 'dark');
    assert.equal(last.rec.nickname, 'N23', 'with the last sibling\'s change');
    assert.equal(ES.core.store.status().saved, true);
  }
};
