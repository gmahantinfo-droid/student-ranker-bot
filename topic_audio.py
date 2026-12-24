"""Narration, word times and sounds for an explaining video. python topic_audio.py <dir with topic.json>  -> audio.wav, timing.json
Kept under 88 seconds, because Facebook takes reels of at most 90."""
import json, os, subprocess, sys
import numpy as np
import sound as S
from audio import SR
from story_audio import speak

CTA = 'पूरे नोट्स और मॉक टेस्ट के लिए, स्टूडेंट रैंकर ऐप अभी इंस्टॉल करो!'


def main(out):
    s = json.load(open(os.path.join(out, 'topic.json'), encoding='utf8'))
    says = [s['say']] + [x['say'] for x in s['secs']] + [CTA]
    for rate in ('+0%', '+8%', '+16%', '+26%'):
        v = [speak(t, os.path.join(out, f'v{i}.mp3'), 'hi-IN-SwaraNeural', rate) for i, t in enumerate(says)]
        total = .3 + sum(len(a) / SR + .85 for a, _ in v) + .8
        if total < 88: break
    else: raise SystemExit(f'too long: {total:.0f} s')
    t, T, fx = .25, [], [(S.impact(), 0, .5, 0), (S.ting(84), 0, .5, 0)]
    voc = np.zeros(int((total + 4) * SR))
    for i, (a, words) in enumerate(v):
        at = 0 if i == 0 else t
        if i:
            fx += [(S.impact(), at, .35, 0), (S.ting((84, 88, 91, 86)[i % 4]), at, .4, (-1) ** i * .4)]; t += .2
        k = int(t * SR); voc[k:k + len(a)] += a; d = len(a) / SR
        r = {'at': at, 'words': [[t + x, y] for x, y in words]}
        if 0 < i < len(v) - 1:
            n = len(s['secs'][i - 1]['items'])
            r['pops'] = [at + .35 + (d - .9) * j / n for j in range(n)]
            fx += [(S.pop(72 + 3 * j), p, .32, (-1) ** j * .4) for j, p in enumerate(r['pops'])]
        elif i: fx += [(S.sparkle(), at, .7, 0)]
        T.append(r); t += d + .65
    end = t + .7; n = int(end * SR); voc = voc[:n]
    voc *= .21 / np.sqrt((voc[np.abs(voc) > .02] ** 2).mean())
    env = np.convolve(np.abs(voc), np.ones(4410) / 4410, 'same'); duck = 1 - .62 * np.clip(env / .05, 0, 1)
    duck = np.convolve(duck, np.ones(6615) / 6615, 'same')
    m = S.music(end, 'quest', sum(map(ord, s['title']))); bed = np.zeros((n, 2)); bed[:len(m)] = m[:n]
    bed *= .17 / np.sqrt((bed ** 2).mean())
    fxb = np.zeros((n + SR * 4, 2))
    for x, at, g, pan in fx: S.add(fxb, x, at, g, pan)
    mix = S.st(voc)[:n] + S.reverb(bed * duck[:, None] * .6, 1.2, .12)[:n] + S.reverb(fxb * .5, 1.4, .2)[:n]
    f = int(.6 * SR); mix[-f:] *= np.linspace(1, 0, f)[:, None]
    mix = np.tanh(mix / np.abs(mix).max() * 1.25).astype(np.float32) * .85
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=9', '-ar', '48000', os.path.join(out, 'audio.wav')], input=mix.tobytes(), check=True)
    json.dump({'blocks': T, 'end': end}, open(os.path.join(out, 'timing.json'), 'w', encoding='utf8'), ensure_ascii=False)
    print('audio', round(end, 1), 's, rate', rate)


main(sys.argv[1])
