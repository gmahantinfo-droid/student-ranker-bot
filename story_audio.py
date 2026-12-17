"""Narration, word times and sound design for a reel made of blocks. Usage: python story_audio.py <id> <out dir>

story.json: {"blocks": [ {"type":"scene","img","say","big"?}, {"type":"ask","img","q","options","answer","say"?,"wait"?},
                          {"type":"reveal","img","name","say"} ], ...}; the install card at the end is added to every reel.
"""
import asyncio, json, os, subprocess, sys
import numpy as np
import edge_tts
import sound as S
from audio import HERE, SR, load

CTA = ['रुको! एसएससी जीडी की तैयारी है?', 'स्टूडेंट रैंकर ऐप में एसएससी, रेलवे, पुलिस समेत बीस परीक्षाओं के मॉक टेस्ट और नोट्स हैं।', 'अभी इंस्टॉल करो!']


async def _speak(text, path, voice, rate='+14%'):
    words = []
    with open(path, 'wb') as f:
        async for c in edge_tts.Communicate(text, voice, rate=rate, boundary='WordBoundary').stream():
            if c['type'] == 'audio':
                f.write(c['data'])
            elif c['type'] == 'WordBoundary':
                words.append([c['offset'] / 1e7, c['text']])
    return words


def speak(text, path, voice, rate='+14%'):
    for attempt in range(6):
        try:
            words = asyncio.run(_speak(text, path, voice, rate))
            a = load(path)
            loud = np.where(np.abs(a) > 0.01)[0]
            cut = max(0, loud[0] - 600)
            return a[cut:loud[-1] + 2000], [[max(0, t - cut / SR), w] for t, w in words]
        except Exception as e:
            print('voice retry', attempt + 1, e); last = e
            import time; time.sleep(2 + attempt * 2)
    raise last


def main(sid, out):
    s = json.load(open(os.path.join(HERE, 'stories', sid, 'story.json'), encoding='utf8'))
    voice = s.get('voice', 'hi-IN-SwaraNeural')
    os.makedirs(out, exist_ok=True)
    parts, fx, T, t = [], [], [], 0.12  # fx: (sound, time, gain, pan)

    def say(text, name):
        nonlocal t
        a, w = speak(text, os.path.join(out, name + '.mp3'), voice, '+26%' if name[0] == 'c' else '+14%')
        parts.append((a, t)); at = t
        t += len(a) / SR
        return [[at + x, y] for x, y in w]

    fx += [(S.impact(), 0, .5, 0), (S.ting(84), 0, .5, 0), (S.ting(91), .12, .4, .3)]
    for i, b in enumerate(s['blocks'] + [{'type': 'cta'}]):
        at = 0 if i == 0 else t
        r = {'at': at}
        if i:
            fx += [(S.ting((84, 88, 91, 86)[i % 4]), at, .38, (-1) ** i * .4), (S.impact(), at, .35, 0)]
            t += 0.15
        if b['type'] == 'ask':
            r['options_at'] = at + 0.45
            fx += [(S.pop(72 + 3 * k), r['options_at'] + k * .12, .3, (-1) ** k * .4) for k in range(len(b['options']))]
            if b.get('say', b['q']):
                say(b.get('say', b['q']), f'b{i}')
            r['count'] = max(t + 0.1, r['options_at'] + 0.9)
            n = b.get('wait', 3)
            for k in range(n):  # wood clock that climbs, with a ting on every second
                fx += [(S.wood(79 + 2 * k), r['count'] + k, .8, -.2), (S.wood(72 + 2 * k), r['count'] + k + .5, .5, .2), (S.ting(79 + 3 * k, 1.0), r['count'] + k, .28, 0)]
            t = r['count'] + n
        else:
            if b['type'] == 'reveal':
                fx += [(S.sparkle(), at, .75, 0), (S.impact(), at, .6, 0)]
                t += 0.15
            if b['type'] == 'cta':
                fx += [(S.impact(), at + .05, .7, 0), (S.ting(91), at + .1, .5, 0)]
                say(CTA[0], 'c0'); t += .04; r['m1'] = t
                fx += [(S.sparkle(), t, .6, 0)] + [(S.ting(79 + 2 * k), t + .1 + k * .16, .35, (-1) ** k * .4) for k in range(3)]
                say(CTA[1], 'c1'); t += .04; r['m2'] = t
                fx += [(S.impact(), t, .5, 0), (S.sparkle(79), t + .05, .7, 0), (S.ting(96), t + .5, .5, .2)]
                say(CTA[2], 'c2'); t += .25
            else:
                r['words'] = say(b['say'], f'b{i}')
            if b.get('big'):  # same moments at which the cards slide in on screen
                d = t + .2 - at
                fx += [(S.ting(79 + 2 * k), at + .2 + (d - 1.2) * k / len(b['big']), .35, (-1) ** k * .4) for k in range(len(b['big']))]
            t += 0.2
        T.append(r)
    end = t + 0.9
    n = int(end * SR)
    voc = np.zeros(n + SR * 3)
    for a, at in parts:
        i = int(at * SR); voc[i:i + len(a)] += a
    voc *= .5 / np.sqrt((voc[np.abs(voc) > .02] ** 2).mean()) * .42
    env = np.convolve(np.abs(voc), np.ones(4410) / 4410, 'same'); duck = 1 - .62 * np.clip(env / .05, 0, 1)
    duck = np.convolve(duck, np.ones(6615) / 6615, 'same')
    bed = np.zeros((len(voc), 2)); m = S.music(end, s.get('mood', 'quest'), len(sid) + sum(map(ord, sid))); bed[:len(m)] = m
    bed *= .20 / np.sqrt((bed[:n] ** 2).mean())
    for r, b in zip(T, s['blocks']):  # the music drops away while the clock runs
        if b['type'] == 'ask':
            i, j = int(r['count'] * SR), int((r['count'] + b.get('wait', 3)) * SR); duck[i:j] = np.minimum(duck[i:j], .45)
    fxb = np.zeros_like(bed)
    for x, at, g, pan in fx:
        S.add(fxb, x, at, g, pan)
    mix = S.st(voc) + S.reverb(bed * duck[:, None] * .62, 1.2, .12) + S.reverb(fxb * .55, 1.6, .22)
    mix = mix[:n]; f = int(.8 * SR); mix[-f:] *= np.linspace(1, 0, f)[:, None]
    mix = np.tanh(mix / np.abs(mix).max() * 1.25).astype(np.float32) * .85
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=9',
                    '-ar', str(SR), os.path.join(out, 'audio.wav')], input=mix.tobytes(), check=True)
    v = voc[:n]; on = env[:n] > .03; b = (bed * duck[:, None] * .62)[:n].mean(1)
    print(sid, 'voice over music %.1f dB' % (20 * np.log10(np.sqrt((v[on] ** 2).mean() * 1.44 / 2) / np.sqrt((b[on] ** 2).mean()))))
    json.dump({'blocks': T, 'end': end}, open(os.path.join(out, 'timing.json'), 'w', encoding='utf8'), ensure_ascii=False)
    print(sid, 'audio', round(end, 1), 's')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
