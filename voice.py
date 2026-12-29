"""Voice, music and sounds of both videos (free, no key).  python voice.py <quiz|film> <dir with lesson.json>  -> audio.wav, timing.json"""
import asyncio, json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import edge_tts
import sound as S
SR = S.SR
# a deep, energetic man's voice; the others are only used when the first one gives no answer
VOICES = ['en-US-BrianMultilingualNeural', 'en-US-AndrewMultilingualNeural', 'hi-IN-MadhurNeural', 'hi-IN-SwaraNeural']
ONES = 'शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे'.split()


def num(n):
    if n < 100: return ONES[n]
    if 1100 <= n < 2000: return ONES[n // 100] + ' सौ' + (' ' + ONES[n % 100] if n % 100 else '')
    for v, w in ((10 ** 7, 'करोड़'), (10 ** 5, 'लाख'), (1000, 'हज़ार'), (100, 'सौ')):
        if n >= v: return num(n // v) + ' ' + w + (' ' + num(n % v) if n % v else '')


ORD = {1: 'पहला', 2: 'दूसरा', 3: 'तीसरा', 4: 'चौथा'}
def spoken(s):
    s = re.sub(r'₹\s*([\d,.]*\d)', r'\1 रुपये', s)
    for x, y in (('÷', ' भाग '), ('×', ' गुणा '), ('−', ' घटा '), ('+', ' जमा '), ('=', ' बराबर ')): s = s.replace(x, y)
    s = re.sub(r'(?<=\d)/(?=\d)', ' बटा ', s)
    s = re.sub(r'\s*\([^)]*\)', '', s.replace('*', '')).replace('ई.पू.', 'ईसा पूर्व').replace('ई. पू.', 'ईसा पूर्व').replace('°C', ' डिग्री सेल्सियस').replace('°', ' डिग्री').replace('%', ' प्रतिशत').replace('₹', ' रुपये ').replace('किमी', 'किलोमीटर').replace('सेमी', 'सेंटीमीटर').replace('डॉ.', 'डॉक्टर')
    s = re.sub(r'(\d),(?=\d{2,3})', r'\1', s); s = re.sub(r'(\d+)\s*[-–]\s*(\d+)', r'\1 से \2', s); s = re.sub(r'(\d+)\s*[:]\s*(?=\d)', r'\1, ', s)
    s = re.sub(r'(\d+)\.(\d+)', lambda m: num(int(m[1])) + ' दशमलव ' + ' '.join(ONES[int(c)] for c in m[2]), s)
    s = re.sub(r'\d+', lambda m: ' ' + num(int(m[0])) + ' ' if len(m[0]) < 10 else m[0], s)
    return re.sub(r'\s+', ' ', re.sub(r'["\'“”‘’]', '', s)).replace(' वें', 'वें').replace(' वाँ', 'वाँ').replace(' वीं', 'वीं').strip()


def load(p): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], check=True, capture_output=True).stdout, np.float32).copy()


async def _say(text, path, voice, rate):
    words = []
    with open(path, 'wb') as f:
        async for c in edge_tts.Communicate(text, voice, rate=rate, boundary='WordBoundary').stream():
            if c['type'] == 'audio': f.write(c['data'])
            elif c['type'] == 'WordBoundary': words.append([c['offset'] / 1e7, c['text']])
    return words


def say(text, path, voice, rate):
    last = None
    for k in range(4):
        try:
            w = asyncio.run(asyncio.wait_for(_say(text, path, voice, rate), 25)); a = load(path); loud = np.where(np.abs(a) > .012)[0]; cut = max(0, loud[0] - 500)
            return a[cut:loud[-1] + 1800], [[max(0, t - cut / SR), x] for t, x in w]
        except Exception as e: last = e; import time; time.sleep(1 + 2 * k)
    raise last


def speak(texts, out, rate):
    """all lines with one voice, several at the same time"""
    for v in VOICES:
        try:
            with ThreadPoolExecutor(4) as ex: r = list(ex.map(lambda x: say(x[1], os.path.join(out, f'v{x[0]}.mp3'), v, rate), enumerate(texts)))
            print('voice', v, rate); return r
        except Exception as e: print('::warning::voice', v, 'gave nothing:', str(e)[:90])
    raise SystemExit('no voice answered')


def punch(x):
    """makes the voice big: rumble out, chest and clarity up, even loudness, a little warmth"""
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-i', '-', '-af',
        'highpass=f=70,equalizer=f=115:t=q:w=1:g=4.5,equalizer=f=320:t=q:w=1.2:g=-2.5,equalizer=f=3400:t=q:w=1:g=4,equalizer=f=8500:t=q:w=1.2:g=2,acompressor=threshold=-22dB:ratio=4:attack=6:release=90:makeup=6,alimiter=limit=0.9', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], input=x.astype(np.float32).tobytes(), capture_output=True, check=True)
    y = np.frombuffer(p.stdout, np.float32).copy(); y = np.tanh(y * 1.35) / np.tanh(1.35); return np.pad(y, (0, max(0, len(x) - len(y))))[:len(x)]


def finish(out, voc, bed, fx, end, music=.5):
    n = int(end * SR); voc = punch(voc[:n]); voc *= .23 / np.sqrt((voc[np.abs(voc) > .02] ** 2).mean())
    env = np.convolve(np.abs(voc), np.ones(4410) / 4410, 'same'); duck = 1 - .55 * np.clip(env / .05, 0, 1); duck = np.convolve(duck, np.ones(6615) / 6615, 'same')
    b = np.zeros((n, 2)); b[:len(bed)] = bed[:n]; b *= .17 / np.sqrt((b ** 2).mean())
    f = np.zeros((n + SR * 4, 2))
    for x, at, g, pan in fx: S.add(f, x, at, g, pan)
    mix = S.st(voc)[:n] + b * duck[:, None] * music + S.reverb(f * .55, 1.1, .14)[:n]
    k = int(.7 * SR); mix[-k:] *= np.linspace(1, 0, k)[:, None]; mix = np.tanh(mix / np.abs(mix).max() * 1.35).astype(np.float32) * .86
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-af', 'loudnorm=I=-13:TP=-1.2:LRA=9', '-ar', '48000', os.path.join(out, 'audio.wav')], input=mix.tobytes(), check=True)


def quiz(L, out):
    Q = L['quiz'][L.get('set', 0) % len(L['quiz'])]; T0 = spoken(L['title'].split(':')[0]); n = len(Q)
    opener = [f'आइए, आज {T0} के {ONES[n]} प्रश्न हल करके देखते हैं! हर सवाल पर सिर्फ़ तीन सेकंड। चलो, शुरू!',
              f'आइए, आज हल करके देखते हैं {T0} के {ONES[n]} ज़रूरी प्रश्न! सोचने के लिए सिर्फ़ तीन सेकंड। चलो, शुरू!',
              f'आइए, आज {T0} के {ONES[n]} प्रश्न हल करके देखते हैं, आपके कितने सही होते हैं! हर सवाल पर सिर्फ़ तीन सेकंड। चलो, शुरू!'][L['n'] % 3]
    texts = [opener] + [x for q, o, a in Q for x in (spoken(q), spoken(o[a]) + '!')] + ['बताओ, बीस में से कितने सही हुए? कमेंट करो! और रोज़ ऐसे टेस्ट के लिए, स्टूडेंट रैंकर ऐप अभी इंस्टॉल करो!'.replace('बीस', ONES[n])]
    WAIT = 3.0
    for rate in ('+14%', '+22%', '+30%', '+38%', '+46%'):
        v = speak(texts, out, rate); total = .2 + sum(len(a) / SR for a, _ in v) + n * (WAIT + .62) + 2.2
        if total < 176: break
    else: raise SystemExit(f'quiz too long: {total:.0f} s')
    t, fx, T = .15, [(S.impact(), 0, .6, 0), (S.sparkle(), .05, .5, 0)], []; voc = np.zeros(int((total + 6) * SR))
    def put(a): nonlocal t; k = int(t * SR); voc[k:k + len(a)] += a; t += len(a) / SR
    put(v[0][0]); intro = v[0][1]; t += .25
    for i in range(n):
        r = {'at': t}; fx.append((S.pop(70 + i % 5 * 2), t, .5, (-1) ** i * .4)); t += .08; put(v[1 + 2 * i][0]); r['count'] = t
        for k in range(int(WAIT)): fx += [(S.wood(88 if k < 2 else 93), t + k, .75, 0), (S.wood(81), t + k + .5, .3, 0)]
        t += WAIT; r['ans'] = t; fx += [(S.ting(84 + i % 4 * 2), t, .55, .2), (S.ting(91 + i % 4 * 2), t + .07, .4, -.2), (S.kick(), t, .6, 0)]
        t += .1; put(v[2 + 2 * i][0]); t += .4; T.append(r)
    cta = t; fx += [(S.impact(), t, .6, 0), (S.sparkle(), t, .8, 0)]; t += .15; a = t; put(v[-1][0]); end = t + 1.0
    finish(out, voc, S.music(end, 'hype', L['n']), fx, end, .5)
    json.dump({'q': T, 'intro': intro, 'cta': cta, 'say': [[a + x, w] for x, w in v[-1][1]], 'wait': WAIT, 'end': end}, open(os.path.join(out, 'timing.json'), 'w', encoding='utf8'), ensure_ascii=False)
    print('quiz audio', round(end, 1), 's')


STOPW = set('का की के को में से पर है हैं था थी थे और या यह वह एक ने तक भी ही तो लगभग सबसे प्रमुख'.split())
def words(x): return [w for w in re.findall(r'[\u0900-\u0963A-Za-z]+', x) if w not in STOPW and len(w) > 1]
def like(a, b): k = min(len(a), len(b), 4); return a[:k] == b[:k] and (k > 2 or a == b)


def script(L):
    """the story, line by line: [block, text, points that appear with this line]. A point whose key words are already in the
    teller's own sentence appears while that sentence is spoken; every other point is read out."""
    name = spoken(L['title'].split(':')[0]); S1 = [[0, x, []] for x in L['say']] + [[0, f'आइए, {name} की पूरी कहानी आसान भाषा में समझते हैं।', []]]
    go = ['सबसे पहले, {}।', 'अब जानते हैं, {}।', 'अब देखिए, {}।', 'आगे बढ़ते हैं, {}।', 'अब समझते हैं, {}।', 'ध्यान दीजिए, {}।']; n = len(L['secs'])
    for i, s in enumerate(L['secs']):
        told = words(' '.join(spoken(x) for x in s['say'])); items = [[spoken(y) for y in it] for it in s['items'][:6]]; S1.append([i + 1, (go[i % 6] if i < n - 1 or n < 3 else 'और आख़िर में, {}।').format(spoken(s['head'])), []])
        keys = [words(' '.join(spoken(k) for y in it for k in re.findall(r'\*(.+?)\*', y)) or ' '.join(spoken(y) for y in it)) for it in s['items'][:6]]
        got = [k and all(any(like(a, b) for b in told) for a in k) for k in keys]
        for q, x in enumerate(s['say']): S1.append([i + 1, spoken(x), [[j, keys[j]] for j in range(len(items)) if got[j] and (q == 0 or 0)]])
        for j, it in enumerate(items):
            if not got[j]: S1.append([i + 1, ': '.join(it).replace(';', ',').rstrip('।') + '।', [[j, None]]])
    if L['rev']:
        S1.append([n + 1, 'अब सुनिए, परीक्षा में यही पूछा जाता है।', []])
        for j, (a, b) in enumerate(L['rev'][:5]): S1.append([n + 1, f'{spoken(a)}: {spoken(b)}।', [[j, None]]])
    return S1, n + 2, f'तो ये थी {name} की पूरी कहानी! ऐसे ही वीडियो, नोट्स और मॉक टेस्ट के लिए, स्टूडेंट रैंकर ऐप अभी इंस्टॉल करो!'


def film(L, out):
    S1, last, bye = script(L); S1.append([last, bye, []]); MAX = 175
    def guess(k): return sum(len(x[1]) for x in S1) / (11.6 * k) + len(S1) * .27 + (last + 1) * .5 + 2.5
    while guess(1.3) > MAX:  # too much for three minutes: the longest section shows its last point without reading it
        c = [x for x in S1 if x[2] and x[2][0][1] is None and 0 < x[0] < last]; b = max({x[0] for x in c}, key=lambda b: sum(len(x[1]) for x in S1 if x[0] == b)); x = [x for x in c if x[0] == b][-1]; at = S1.index(x); S1[at - 1][2].append([x[2][0][0], None]); S1.pop(at)
    pct = max(8, min(30, int((guess(1) / MAX - 1) * 100) + 2))
    for _ in range(4):
        v = speak([x[1] for x in S1], out, f'+{pct}%'); total = sum(len(a) / SR for a, _ in v) + len(S1) * .27 + (last + 1) * .5 + 2.5
        print('film', pct, round(total, 1), 's, guess', round(guess(1 + pct / 100), 1))
        if total <= MAX + 1: break
        pct = min(45, int(((1 + pct / 100) * total / MAX - 1) * 100) + 2)
    else: raise SystemExit(f'film too long: {total:.0f} s')
    t, T, fx, prev = .3, [], [(S.impact(), 0, .7, 0), (S.ting(79), 0, .4, 0)], -1; voc = np.zeros(int((total + 8) * SR))
    for (i, x, pops), (a, w) in zip(S1, v):
        if i != prev:
            if prev >= 0: T[-1]['end'] = t; t += .5; fx += [(S.impact(), t - .28, .5, 0), (S.ting((79, 83, 86, 81)[i % 4]), t - .2, .35, (-1) ** i * .4)]
            T.append({'at': t - .35 if i else 0, 'words': [], 'pops': {}}); prev = i
        k = int(t * SR); voc[k:k + len(a)] += a; T[-1]['words'] += [[round(t + q, 3), y] for q, y in w]
        for j, key in pops: T[-1]['pops'][j] = t if key is None else t + next((q for q, y in w if any(like(z, y) for z in key)), .2)
        t += len(a) / SR + .27
    end = t + 1.1; T[-1]['end'] = end
    for b in T:  # two points never appear at the same moment
        z = -9
        for j in sorted(b['pops'], key=lambda j: b['pops'][j]): b['pops'][j] = z = round(max(b['pops'][j], z + .45), 3); fx.append((S.pop(72 + 3 * (j % 6)), z, .4, (-1) ** j * .4))
    fx.append((S.sparkle(), T[-1]['at'], .7, 0)); finish(out, voc, S.music(end, 'epic', L['n']), fx, end, .52)
    json.dump({'blocks': T, 'end': end}, open(os.path.join(out, 'timing.json'), 'w', encoding='utf8'), ensure_ascii=False); print('film audio', round(end, 1), 's')


if __name__ == '__main__':
    L = json.load(open(os.path.join(sys.argv[2], 'lesson.json'), encoding='utf8')); {'quiz': quiz, 'film': film}[sys.argv[1]](L, sys.argv[2])
