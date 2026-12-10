#!/usr/bin/env python3
"""Example renders of every 1.2 sudden-event kind and scene-change kind, for the owner's listening check (brief audio12,
acceptance; the lead builds the check page from them). Chromium via Playwright on the audio test page with the real
manifest and packs (cast, babble, beds-a, starter; 'events' too once stimuli12 publishes it). Run in a browser slot:
    tools/with-browser.sh python3 tests/e2e/audio_events_render.py OUT_FOLDER [--spatial hrtf|ild|mono]
Writes OUT_FOLDER/<name>.wav (16-bit stereo, 16 kHz) and OUT_FOLDER/index.json (what each file holds and what the
renderer reported: asked and delivered level, peak, pauses, the target's words). The scene: a talker says a sentence
(the others were already talking: lead 1 s), another voice talks 3 dB lower at the side, a babble bed 6 dB under the
target; each event starts 0.2 s before the target's third word, from behind and to one side. MIT licence."""
import base64
import json
import pathlib
import sys
import wave

import numpy as np
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
PAGE = ROOT / 'tests' / 'e2e' / 'audio_page.html'
PACKS = ['cast', 'babble', 'beds-a', 'starter', 'events']

PICK_JS = '''() => {
  const M = ES.data.manifest.clips, ok = (id) => !!(ES.packs[M[id].pack] && ES.packs[M[id].pack][id]);
  const timed = (f) => Object.keys(M).filter((id) => M[id].wt && M[id].set === 'train' && ok(id) && f(M[id])).sort();
  const target = timed((m) => m.pack === 'cast' && m.kind === 'sentence' && m.dur > 2.4 && m.dur < 3.6)[0];
  const tv = M[target].voice;
  const other = timed((m) => m.pack === 'cast' && m.kind === 'sentence' && m.voice !== tv && /\\.(am|bm)_/.test(m.voice) && m.dur > 2)[0]
    || timed((m) => m.pack === 'cast' && m.kind === 'sentence' && m.voice !== tv)[0];
  const third = timed((m) => m.pack === 'cast' && m.kind === 'sentence' && m.voice !== tv && m.voice !== M[other].voice)[0];
  const shout = timed((m) => m.pack === 'cast' && m.kind === 'sentence' && m.voice !== tv && m.voice !== M[other].voice && m.dur < 2.6)[0];
  const callouts = Object.keys(M).filter((id) => M[id].kind === 'callout' && ok(id)).sort();
  const call = callouts[0] || timed((m) => m.pack === 'starter' && m.kind === 'phrase' && m.voice !== tv)[0];
  const babble = Object.keys(M).filter((id) => M[id].pack === 'babble' && ok(id)).sort().slice(0, 6);
  return { target, other, third, shout, call, callIsCallout: !!callouts[0], babble, first: M[target].wt[0][0], words: M[target].words };
}'''

RENDER_JS = '''async ([spec, seed]) => {
  const r = await ES.audio.render(spec, {seed});
  const b64 = (f) => { const u = new Uint8Array(f.buffer, f.byteOffset, f.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  return { sr: r.buffer.sampleRate, ch: [b64(r.buffer.getChannelData(0)), b64(r.buffer.getChannelData(1))], report: r.report };
}'''


def f32(s):
    return np.frombuffer(base64.b64decode(s), dtype='<f4')


def write_wav(path, chs, sr):
    x = np.stack(chs, axis=1)
    pcm = np.clip(np.round(x * 32767), -32768, 32767).astype('<i2')
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args:
        print(__doc__)
        return 2
    out = pathlib.Path(args[0]).resolve()
    out.mkdir(parents=True, exist_ok=True)
    spatial = 'hrtf'
    for a in sys.argv[1:]:
        if a.startswith('--spatial'):
            spatial = a.split('=', 1)[1] if '=' in a else sys.argv[sys.argv.index(a) + 1]
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        pg = b.new_page()
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(PAGE.as_uri())
        pg.add_script_tag(path=str(ROOT / 'data' / 'manifest.js'))
        for p in PACKS:
            f = ROOT / 'audio' / ('pack-%s.js' % p)
            if f.exists():
                pg.add_script_tag(path=str(f))
        if spatial == 'hrtf':
            warm = pg.evaluate('ES.audio.warm()')
            if not warm.get('hrtf'):
                print('HRTF unavailable in this browser (%s): the head model is used' % warm.get('error'), flush=True)
        c = pg.evaluate(PICK_JS)
        at = round(1.0 - c['first'], 3)  # the target's first word at 1.0 s: the others were already talking (A1)
        base = {'spatial': spatial, 'lead': 1.0,
                'parts': [{'clip': c['target'], 'at': at, 'db': 0, 'role': 'target', 'az': 0},
                          {'clip': c['other'], 'at': max(0.05, at - 0.6), 'db': -3, 'role': 'masker', 'az': 55}],
                'beds': [{'kind': 'babble', 'db': -6, 'clips': c['babble']}]}
        anchor = {'part': 0, 'word': 2, 'rel': -0.2}
        react = {'raise': 0.35, 'pauseAbove': 6, 'maxPause': 4}
        call_p = {'clip': c['call']} if c['callIsCallout'] else {'clip': c['call'], 'effort': 'raised'}
        events = [
            ('event-siren-wail', 'siren, wail, switched on nearby', {'kind': 'siren', 'db': 3, 'az': 135, 'p': {'type': 'wail', 'dur': 6}}),
            ('event-siren-yelp', 'siren, yelp, switched on nearby', {'kind': 'siren', 'db': 3, 'az': -135, 'p': {'type': 'yelp', 'dur': 5}}),
            ('event-siren-twotone', 'siren, two-tone, switched on nearby', {'kind': 'siren', 'db': 3, 'az': 120, 'p': {'type': 'twotone', 'dur': 5}}),
            ('event-siren-passby', 'siren, wail, passing at 50 km/h, closest at 12 m, loud enough to pause the talkers', {'kind': 'siren', 'db': 9, 'az': 180, 'p': {'type': 'wail', 'v': 13.9, 'd0': 12, 'dur': 9, 'dir': 1, 'fade': 1}}),
            ('event-horn', 'car horn', {'kind': 'horn', 'db': 3, 'az': -120, 'p': {}}),
            ('event-alarm', 'alarm, two tones', {'kind': 'alarm', 'db': 3, 'az': 150, 'p': {'type': 'alt', 'dur': 2.5}}),
            ('event-impact-dishes', 'impact: dishes', {'kind': 'impact', 'db': 0, 'az': -100, 'p': {'type': 'dishes', 'n': 5}}),
            ('event-impact-door', 'impact: a door', {'kind': 'impact', 'db': 0, 'az': 110, 'p': {'type': 'door'}}),
            ('event-cheer', 'cheer from the crowd', {'kind': 'cheer', 'db': 3, 'az': -150, 'p': {'clips': c['babble']}}),
            ('event-laugh', 'laugh burst', {'kind': 'laugh', 'db': 0, 'az': 130, 'p': {'clips': c['babble']}}),
            ('event-shout', 'a raised voice from elsewhere', {'kind': 'shout', 'db': 0, 'az': -110, 'p': {'clip': c['shout']}}),
            ('event-callout', 'a call sign called from elsewhere' + ('' if c['callIsCallout'] else ' (no callout clips yet: a call-sign phrase, effort raised in DSP)'),
             {'kind': 'callout', 'db': 0, 'az': 120, 'p': call_p}),
            ('event-jump', 'scene jump: the bed rises 9 dB and stays', {'kind': 'jump', 'db': 9, 'p': {'db': 9}}),
            ('heldout-bark', 'held out for the Lab: a dog bark', {'kind': 'bark', 'db': 0, 'az': -140, 'p': {}}),
            ('heldout-bell', 'held out for the Lab: a bicycle bell', {'kind': 'bell', 'db': 0, 'az': 140, 'p': {}}),
            ('heldout-chirp', 'held out for the Lab: a phone-like chirp', {'kind': 'chirp', 'db': 0, 'az': -130, 'p': {}}),
        ]
        changes = [
            ('change-swell', 'the crowd swells: maskers and bed +8 dB for 1.2 s', [{'kind': 'swell', 'at': 1.6, 'dur': 1.2, 'db': 8, 'ramp': 0.25}]),
            ('change-swell-sudden', 'a sudden swell: +8 dB for 1 s, 30-ms ramps', [{'kind': 'swell', 'at': 1.6, 'dur': 1.0, 'db': 8, 'ramp': 0.03}]),
            ('change-join', 'a third talker joins mid-sentence', [{'kind': 'join', 'at': 1.7, 'part': {'clip': c['third'], 'db': -3, 'az': -60}}]),
            ('change-walk', 'the other talker walks past (headphones): from 55 to -35 degrees at 30 degrees a second', [{'kind': 'walk', 'part': 1, 'at': 0.8, 'dur': 3, 'from': 55, 'to': -35}]),
            ('change-jump', 'the bed jumps 9 dB and stays', [{'kind': 'jump', 'at': 1.9, 'db': 9}]),
        ]
        index, seed = [], 'listen'
        jobs = [('plain', 'the scene without an event', dict(base))]
        for i, (name, what, ev) in enumerate(events):
            e = dict(ev, at=1.0, seed='listen-%d' % i, id='e0', anchor=anchor)
            jobs.append((name, what, dict(base, events=[e], react=react)))
        for name, what, ch in changes:
            jobs.append((name, what, dict(base, changes=ch)))
        lean_src = next(j for j in jobs if j[0] == 'event-siren-passby')[2]
        lean = json.loads(json.dumps(lean_src))
        lean['parts'][0]['lean'] = {'from': 2, 'db': 3}
        jobs.append(('coping-lean', 'Lean in: the passing-siren trial with the target 3 dB up from its third word', lean))
        again = json.loads(json.dumps(base))
        again['parts'][1]['db'] -= 3
        again['beds'][0]['db'] -= 3
        jobs.append(('coping-again', 'Say that again: the sentence without the event, everything else 3 dB down', again))
        for name, what, spec in jobs:
            r = pg.evaluate(RENDER_JS, [{'audio': spec}, seed])
            rep = r['report']
            write_wav(out / (name + '.wav'), [f32(x) for x in r['ch']], r['sr'])
            ev = (rep.get('events') or [{}])[0]
            index.append({'file': name + '.wav', 'what': what, 'dur': rep['dur'], 'spatial': rep['spatial'], 'peakDb': rep['peakDb'],
                          'event': {k: ev.get(k) for k in ('kind', 'type', 'at', 'end', 'asked', 'db', 'peakDb', 'rise') if k in ev} or None,
                          'pauses': rep.get('pauses'), 'changes': rep.get('changes'), 'lead': rep.get('lead'),
                          'words': [[w['w'], w['t0'], w['t1']] for w in rep['parts'][0]['words']], 'warnings': rep['warnings']})
            print('%-22s %5.2f s  %s%s' % (name, rep['dur'], json.dumps(index[-1]['event']) if index[-1]['event'] else '',
                                           ('  WARN ' + '; '.join(rep['warnings'])) if rep['warnings'] else ''), flush=True)
        (out / 'index.json').write_text(json.dumps({'spatial': spatial, 'clips': c, 'files': index}, indent=1))
        b.close()
        if errors:
            print('page errors: ' + '; '.join(errors[:3]))
            return 1
    print('%d files in %s' % (len(index), out))
    return 0


if __name__ == '__main__':
    sys.exit(main())
