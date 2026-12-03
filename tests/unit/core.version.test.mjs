// ES.VERSION 1.0.1 (M0) and save compatibility: a save that the 1.0.0 store wrote (fixture below, made by running the
// 1.0.0 core from the release commit for a simulated player) loads unchanged; 1.0.0 backups import; exports say 1.0.1.
export const scripts = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js', 'js/core/store-schema.js', 'js/core/store-merge.js', 'js/core/store.js'];
// Raw localStorage of a simulated 1.0.0 player (keys → envelopes), and that player's 1.0.0 backup file.
const SAVE_100 = {"earshot.v1.profile": "{\"rev\":1,\"at\":1795802400000,\"by\":\"tab_mx7mk18s11avzpa\",\"rec\":{\"createdAt\":1795802400000,\"nickname\":\"sim-player\",\"settings\":{\"theme\":\"dark\",\"mode\":\"edge\",\"sessionMin\":15,\"headphones\":true,\"hpCheck\":null,\"volumeSet\":1795802400000,\"playtest\":false,\"captions\":false,\"free\":null},\"welcomeSeen\":1,\"tutorials\":{\"crowd\":true,\"far\":true,\"demo\":true},\"cards\":{},\"v\":1}}","earshot.v1.learner": "{\"rev\":1,\"at\":1795802460000,\"by\":\"tab_mx7mk18s11avzpa\",\"rec\":{\"dials\":{\"crowd.tmr\":{\"m\":-3.5,\"s\":2.1,\"n\":46,\"at\":1795802460000},\"far.dist\":{\"m\":4.2,\"s\":1.5,\"n\":30,\"at\":1795802460000}},\"breadth\":{\"crowd\":0.3},\"recent\":{\"crowd\":[1,1,0,1,0,1]},\"edge\":{},\"cond\":{},\"path\":{},\"best\":{},\"plat\":{},\"cast\":{},\"n\":0,\"seed\":\"\",\"v\":1}}","earshot.v1.log": "{\"rev\":1,\"at\":1795802520000,\"by\":\"tab_mx7mk18s11avzpa\",\"rec\":{\"sessions\":[{\"id\":\"s-sim-1\",\"start\":1795801620000,\"end\":1795802520000,\"activeMs\":840000,\"mode\":\"edge\",\"sets\":[{\"ex\":\"crowd\",\"n\":12,\"correct\":9,\"focus\":\"tmr\",\"end\":{\"tmr\":-3.5},\"pb\":true},{\"ex\":\"far\",\"n\":12,\"correct\":8,\"focus\":\"dist\",\"end\":{\"dist\":4.2},\"pb\":false}],\"answered\":24}],\"v\":1}}","earshot.v1.game": "{\"rev\":1,\"at\":1795802580000,\"by\":\"tab_mx7mk18s11avzpa\",\"rec\":{\"venues\":{\"cafe\":{\"at\":1795802580000,\"best\":2}},\"cast\":{\"af_bella\":{\"met\":1,\"seen\":4,\"idOk\":2}},\"badges\":{\"first\":1795802580000},\"pbs\":{\"crowd.tmr\":-3.5},\"weekly\":{},\"v\":1}}"};
const BACKUP_100 = {"format":"earshot-backup","fv":1,"app":"Earshot","appVersion":"1.0.0","exportedAt":"2026-11-27T18:03:00.000Z","records":{"profile":{"createdAt":1795802400000,"nickname":"sim-player","settings":{"theme":"dark","mode":"edge","sessionMin":15,"headphones":true,"hpCheck":null,"volumeSet":1795802400000,"playtest":false,"captions":false,"free":null},"welcomeSeen":1,"tutorials":{"crowd":true,"far":true,"demo":true},"cards":{},"v":1},"learner":{"dials":{"crowd.tmr":{"m":-3.5,"s":2.1,"n":46,"at":1795802460000},"far.dist":{"m":4.2,"s":1.5,"n":30,"at":1795802460000}},"breadth":{"crowd":0.3},"recent":{"crowd":[1,1,0,1,0,1]},"edge":{},"cond":{},"path":{},"best":{},"plat":{},"cast":{},"n":0,"seed":"","v":1},"log":{"sessions":[{"id":"s-sim-1","start":1795801620000,"end":1795802520000,"activeMs":840000,"mode":"edge","sets":[{"ex":"crowd","n":12,"correct":9,"focus":"tmr","end":{"tmr":-3.5},"pb":true},{"ex":"far","n":12,"correct":8,"focus":"dist","end":{"dist":4.2},"pb":false}],"answered":24}],"v":1},"trials":{"rows":[],"v":1},"lab":{"runs":[],"v":1},"game":{"venues":{"cafe":{"at":1795802580000,"best":2}},"cast":{"af_bella":{"met":1,"seen":4,"idOk":2}},"badges":{"first":1795802580000},"pbs":{"crowd.tmr":-3.5},"weekly":{},"v":1},"diary":{"entries":[],"events":[],"v":1},"missions":{"weeks":{},"v":1}}};

const KEYS = Object.keys(SAVE_100).map((k) => k.replace('earshot.v1.', ''));
const recOf = (k) => JSON.parse(SAVE_100['earshot.v1.' + k]).rec;
function load(env) {
  const st = env.makeStorage();
  for (const [k, v] of Object.entries(SAVE_100)) st.setItem(k, v);
  return { st, ...env.spawn({ storage: st }) };
}

export const tests = {
  'the app version is 1.0.1'(ES, assert) {
    assert.equal(ES.VERSION, '1.0.1');
  },
  'the 1.0.0 fixture is a current-schema save (nothing to migrate)'(ES, assert) {
    for (const k of KEYS) {
      const m = ES.core.storeSchema ? ES.core.storeSchema.migrate(k, recOf(k)) : null;
      if (m) { assert.equal(m.newer, false, k + ' is not from a newer version'); assert.deepEqual(m.rec, recOf(k), k + ' needs no migration'); }
    }
  },
  async 'a save written by 1.0.0 loads unchanged'(ES0, assert, env) {
    const { st, ES } = load(env);
    const r = await ES.core.store.init();
    assert.deepEqual(r, { mode: 'persistent', reason: 'ok' });
    const s = ES.core.store.status();
    assert.equal(s.saved, true);
    assert.ok(!s.readOnly && !s.newerVersion, 'not read-only, not newer');
    for (const k of KEYS) assert.deepEqual(ES.core.store.get(k), recOf(k), k + ' reads back as 1.0.0 wrote it');
    for (const [k, v] of Object.entries(SAVE_100)) assert.equal(st.getItem(k), v, k + ' is not rewritten on load');
  },
  async 'after loading, a change touches only its own field and record'(ES0, assert, env) {
    const { st, ES } = load(env);
    await ES.core.store.init();
    assert.equal(ES.core.store.update('profile', (p) => { p.settings.theme = 'light'; }), true);
    const want = recOf('profile');
    want.settings.theme = 'light';
    assert.deepEqual(JSON.parse(st.getItem('earshot.v1.profile')).rec, want);
    for (const k of KEYS.filter((x) => x !== 'profile')) assert.equal(st.getItem('earshot.v1.' + k), SAVE_100['earshot.v1.' + k], k + ' untouched');
  },
  async 'a 1.0.0 backup imports whole; a 1.0.1 export says 1.0.1'(ES0, assert, env) {
    const { ES } = env.spawn({ storage: env.makeStorage() });
    await ES.core.store.init();
    const res = ES.core.store.importAll(JSON.stringify(BACKUP_100));
    assert.equal(res.ok, true, JSON.stringify(res));
    for (const k of KEYS) assert.ok(res.imported.includes(k), k + ' imported');
    assert.equal(ES.core.store.get('log').sessions[0].id, 's-sim-1');
    assert.equal(ES.core.store.get('learner').dials['crowd.tmr'].m, -3.5);
    assert.equal(ES.core.store.get('profile').nickname, 'sim-player');
    const out = ES.core.store.exportAll();
    assert.equal(out.format, 'earshot-backup');
    assert.equal(out.fv, 1);
    assert.equal(out.appVersion, '1.0.1');
  }
};
