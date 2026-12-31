// Unit tests for Earshot as an app (js/core/install.js): which kind of page this is, and when the one offer may come.
// The user agents are typical published formats with invented device and version numbers. MIT licence.
export const scripts = ['js/core/ns.js', 'js/core/pwa.js', 'js/core/install.js'];

const UA = {
  android: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1',
  chromeIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/127.0.6533.107 Mobile/15E148 Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  firefox: 'Mozilla/5.0 (Android 14; Mobile; rv:131.0) Gecko/131.0 Firefox/131.0',
  firefoxPc: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:131.0) Gecko/20100101 Firefox/131.0'
};
const WEB = { protocol: 'https:', hostname: 'example.github.io', origin: 'https://example.github.io', top: true,
  script: 'https://example.github.io/app/js/core/pwa.js', test: false, ua: UA.android, touch: 5, app: null, standalone: false, event: false, done: false };

export const tests = {
  'iPhone, iPad (which says Macintosh) and Android are phones; a Mac without a touch screen is not': (ES, assert) => {
    const I = ES.core.install;
    for (const [ua, touch, ios, phone] of [[UA.iphone, 5, true, true], [UA.chromeIos, 5, true, true], [UA.mac, 5, true, true], [UA.mac, 0, false, false],
      [UA.android, 5, false, true], [UA.samsung, 5, false, true], [UA.windows, 10, false, false]]) {
      assert.equal(I.ios({ ua, touch }), ios, ua + ' touch ' + touch);
      assert.equal(I.phone({ ua, touch }), phone, ua + ' touch ' + touch);
    }
  },
  'the kind of page: the install dialog, the iPhone steps, the menu, another app\'s browser, a copy that cannot be installed': (ES, assert) => {
    const kind = (o) => ES.core.install.kind(Object.assign({}, WEB, o));
    assert.equal(kind({ event: true }), 'prompt');
    assert.equal(kind({}), 'menu');
    assert.equal(kind({ ua: UA.windows, touch: 0 }), 'menu');
    assert.equal(kind({ ua: UA.windows, touch: 0, event: true }), 'prompt');
    assert.equal(kind({ ua: UA.iphone }), 'ios');
    assert.equal(kind({ ua: UA.mac, touch: 5 }), 'ios');
    assert.equal(kind({ standalone: true }), 'installed');
    assert.equal(kind({ ua: UA.iphone, standalone: true }), 'installed');
    assert.equal(kind({ done: true }), 'installed', 'a page whose install has just finished');
    assert.equal(kind({ app: 'Discord', event: true }), 'inapp', 'another app\'s browser comes before any offer');
    // the single file (inlined scripts), file://, a preview frame, a test build
    assert.equal(kind({ script: '' }), 'file');
    assert.equal(kind({ protocol: 'file:', hostname: '', origin: 'null', script: 'file:///site/js/core/pwa.js' }), 'file');
    assert.equal(kind({ top: false }), 'file');
    assert.equal(kind({ test: true, event: true }), 'file');
    assert.equal(kind({ script: '', ua: UA.iphone }), 'file');
    assert.equal(kind({ protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1:8000', script: 'http://127.0.0.1:8000/js/core/pwa.js' }), 'menu', 'a local server counts');
  },
  'the one offer: after two finished sessions, once, where it can be installed, and not beside a waiting update': (ES, assert) => {
    const I = ES.core.install, may = (o) => I.mayOffer(Object.assign({}, WEB, { event: true, sessions: 2, offered: false, updating: false }, o));
    assert.equal(I.MIN_SESSIONS, 2);
    assert.equal(may({}), true);
    assert.equal(may({ sessions: 0 }), false);
    assert.equal(may({ sessions: 1 }), false);
    assert.equal(may({ sessions: 40 }), true, 'a player from before 1.2.1 gets it too');
    assert.equal(may({ offered: true }), false, 'never a second time');
    assert.equal(may({ updating: true }), false);
    assert.equal(may({ event: false }), false, 'Chrome without its event may have Earshot installed already');
    assert.equal(may({ event: false, ua: UA.firefox }), true, 'Firefox on a phone installs from its menu and never says so');
    assert.equal(may({ event: false, ua: UA.firefoxPc, touch: 0 }), false, 'on a computer it does not');
    assert.equal(may({ event: false, ua: UA.iphone }), true, 'iPhone: the steps');
    assert.equal(may({ standalone: true }), false);
    assert.equal(may({ app: 'Instagram' }), false);
    assert.equal(may({ test: true }), false);
    assert.equal(may({ script: '' }), false);
  },
  'C-14: Safari on a Mac (17 on) can put Earshot in the Dock, where it keeps a record of its own, as on an iPhone': (ES, assert) => {
    const I = ES.core.install, old = UA.mac.replace('Version/17.4', 'Version/16.6'), chrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';
    for (const [ua, touch, mac, own] of [[UA.mac, 0, true, true], [UA.mac.replace('17.4', '26.1'), 0, true, true], [UA.mac, 5, false, true], [UA.iphone, 5, false, true], [old, 0, false, false], [chrome, 0, false, false]]) {
      assert.equal(I.macSafari({ ua, touch }), mac, ua + ' ' + touch); assert.equal(I.ownRecord({ ua, touch }), own, ua + ' ' + touch);
    }
    const may = (ua) => I.mayOffer(Object.assign({}, WEB, { ua, touch: 0, event: false, sessions: 2, offered: false, updating: false }));
    assert.equal(I.kind(Object.assign({}, WEB, { ua: UA.mac, touch: 0 })), 'menu');
    assert.equal(may(UA.mac), true, 'the steps, as on an iPhone'); assert.equal(may(old), false); assert.equal(may(chrome), false);
  },
  'the released address is https, a folder, and the only one named; the mark lives beside the other device notes': (ES, assert) => {
    assert.match(ES.core.install.SITE, /^https:\/\/[a-z0-9.-]+\/[a-z0-9-]+\/$/);
    assert.equal(ES.core.install.KEY, 'earshot.v1.$install');
  },
  'without a document nothing listens and nothing breaks': (ES, assert) => {
    assert.equal(ES.core.install.standalone(), false);
    assert.equal(ES.core.install.freshIos(), false);
    assert.equal(ES.core.install.kind(ES.core.install.env()), 'file');
    assert.equal(ES.core.pwa.between(), false);
    ES.core.pwa.note('x', { spec: () => ({}) });
    ES.core.pwa.renderNotes();                             // no banner function, no document: nothing to show
    ES.core.pwa.note('x', null);
  }
};
