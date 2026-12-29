"""Own music and sound effects (no copyright, no hiss): bells, sparkle, wood ticks, plucked strings, drums. Everything is stereo float arrays."""
import numpy as np
SR = 44100
A4 = 440.0


def hz(m): return A4 * 2 ** ((m - 69) / 12)
def tt(d): return np.arange(int(d * SR)) / SR
def st(x, pan=0.0):
    a = (pan + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2


def ting(m=88, d=1.8, g=1.0):
    """clear bell: the 'ting' of a correct answer"""
    n = tt(d); f = hz(m)
    x = sum(a * np.sin(2 * np.pi * f * r * n) * np.exp(-n * k) for r, a, k in ((1, 1, 3), (2.0, .55, 4.5), (3.01, .3, 7), (4.17, .2, 10), (5.43, .1, 15)))
    x[:60] *= np.linspace(0, 1, 60)
    return x * g * .45


def add(buf, x, at, g=1.0, pan=0.0):
    i = int(max(0, at) * SR); x = st(x, pan) if x.ndim == 1 else x
    x = x[:max(0, len(buf) - i)]; buf[i:i + len(x)] += x * g


def sparkle(base=84):
    """rising run of small bells for a reveal"""
    b = np.zeros((int(2.6 * SR), 2))
    for k, s in enumerate((0, 4, 7, 12, 16, 19, 24)):
        add(b, ting(base + s, 1.5), k * .055, .55, (-1) ** k * .5)
    return b


def pop(m=72):
    n = tt(.16); return np.sin(2 * np.pi * (hz(m) * n + 260 * n ** 2)) * np.exp(-n * 30) * .7


def wood(m=84):
    n = tt(.12); return (np.sin(2 * np.pi * hz(m) * n) + .5 * np.sin(2 * np.pi * hz(m) * 2.7 * n)) * np.exp(-n * 55) * .6


def impact():
    n = tt(1.6); return np.sin(2 * np.pi * (46 * n + 5 * (1 - np.exp(-n * 16)))) * np.exp(-n * 3.4)


def pluck(m, d=1.2, bright=.5, seed=0):
    """Karplus-Strong string"""
    f = hz(m); p = int(SR / f); r = np.random.default_rng(seed + m); e = r.uniform(-1, 1, p)
    e = np.convolve(np.r_[e, e, e], np.ones(5) / 5 if bright < .6 else np.ones(3) / 3, 'same')[p:2 * p]
    n = int(d * SR); out = np.empty(n); cur = e - e.mean(); k = 0
    while k < n:
        m_ = min(p, n - k); out[k:k + m_] = cur[:m_]; k += m_
        cur = .996 * (.5 * cur + .5 * np.roll(cur, 1))
    out[-400:] *= np.linspace(1, 0, 400)
    return out * .8


def kick():
    n = tt(.32); return np.sin(2 * np.pi * (48 * n + 5.5 * (1 - np.exp(-n * 38)))) * np.exp(-n * 12)


def tabla(hi=True):
    n = tt(.35); f = 330 if hi else 120
    return (np.sin(2 * np.pi * (f * n + (0 if hi else 3) * (1 - np.exp(-n * 20)))) + .4 * np.sin(2 * np.pi * f * 2.0 * n) * np.exp(-n * 9)) * np.exp(-n * (16 if hi else 11)) * .7


def clap():
    n = tt(.22); r = np.random.default_rng(3); x = np.convolve(r.normal(size=len(n)), [1, -.7, .3], 'same'); return x * (np.exp(-n * 26) + .6 * np.exp(-np.abs(n - .018) * 300)) * .28


def dhol(lo=True):
    n = tt(.42); f = 74 if lo else 190
    return (np.sin(2 * np.pi * (f * n + (4 if lo else 2) * (1 - np.exp(-n * 30)))) * np.exp(-n * (8 if lo else 17)) + (0 if lo else .35) * np.sin(2 * np.pi * 517 * n) * np.exp(-n * 34)) * .95


def bass(m, d):
    n = tt(d); f = hz(m); x = np.tanh(2.2 * (np.sin(2 * np.pi * f * n) + .35 * np.sin(4 * np.pi * f * n))); return x * np.minimum(1, n / .006) * np.exp(-n * 4.5) * .6


def pad(notes, d):
    n = tt(d); x = np.zeros((len(n), 2))
    for i, m in enumerate(notes):
        for det, pan in ((-.06, -.6), (.06, .6)):
            f = hz(m + det); w = sum(np.sin(2 * np.pi * f * h * n + i) / h ** 2 for h in (1, 2, 3)); x += st(w, pan)
    env = np.minimum(1, np.minimum(n / .25, (d - n) / .25)).clip(0)[:, None]
    return x * env * .16


def reverb(x, d=1.5, mix=.18):
    n = int(d * SR); r = np.random.default_rng(9); L = len(x) + n; N = 1 << (L - 1).bit_length(); out = np.zeros_like(x)
    for c in (0, 1):
        ir = r.normal(size=n) * np.exp(-np.arange(n) / SR * 5); ir = np.convolve(ir, np.ones(14) / 14, 'same'); ir /= np.sqrt((ir ** 2).sum())
        out[:, c] = np.fft.irfft(np.fft.rfft(x[:, c], N) * np.fft.rfft(ir, N), N)[:len(x)]
    return x + out * mix


# mood -> tempo, four chords (root, chord notes), feel
MOODS = {
    'quest':  (104, ((45, (57, 60, 64)), (41, (57, 60, 65)), (48, (55, 60, 64)), (43, (55, 59, 62))), 'tabla'),
    'quiz':   (122, ((48, (60, 64, 67)), (45, (60, 64, 69)), (41, (60, 65, 69)), (43, (59, 62, 67))), 'kit'),
    'mystic': (92,  ((50, (57, 62, 65)), (46, (58, 62, 65)), (43, (58, 62, 67)), (45, (57, 61, 64))), 'tabla'),
    'hype':   (128, ((45, (57, 60, 64)), (41, (57, 60, 65)), (48, (55, 60, 64)), (43, (55, 59, 62))), 'hype'),
    'epic':   (96,  ((45, (57, 60, 64)), (41, (57, 60, 65)), (38, (57, 62, 65)), (40, (56, 59, 64))), 'epic'),
    'happy':  (114, ((43, (59, 62, 67)), (48, (60, 64, 67)), (40, (59, 64, 67)), (50, (57, 62, 66))), 'kit'),
}


def music(length, mood='quest', seed=1):
    bpm, ch, feel = MOODS[mood]; b = 60 / bpm; out = np.zeros((int((length + 3) * SR), 2)); bar = 0; t = 0.0
    r = np.random.default_rng(seed); orders = ((0, 1, 2, 1, 0, 2, 1, 2), (0, 2, 1, 2, 0, 1, 2, 1), (2, 1, 0, 1, 2, 0, 1, 2)); cache = {}
    def P(m): return cache.setdefault(m, pluck(m, 1.0, .7))
    K, H, Lo, CL, DL, DH = kick(), tabla(True), tabla(False), clap(), dhol(True), dhol(False)
    while t < length:
        root, notes = ch[bar % 4]; add(out, pad(notes, 4 * b + .25), t, .55); o = orders[(bar // 4) % 3]
        for k in range(8):
            add(out, P(notes[o[k]] + (12 if bar % 8 >= 4 and k % 2 else 0) + 12), t + k * b / 2, .30 if k % 2 else .40, (-1) ** k * .45)
        for k, g in ((0, 1), (1.5, .6), (2, .9), (3.5, .6)): add(out, pluck(root, .7, .3), t + k * b, .75 * g)
        if bar >= 1:
            if feel == 'kit':
                for k in (0, 1, 2, 3): add(out, K, t + k * b, .7)
                for k in (1, 3): add(out, H, t + k * b, .4, .2)
                for k in (.5, 1.5, 2.5, 3.5): add(out, wood(96), t + k * b, .16, -.3)
            elif feel == 'hype':  # fast dance beat: four kicks, claps, dhol roll, driving bass
                for k in range(4): add(out, K, t + k * b, 1.05); add(out, wood(98), t + (k + .5) * b, .2, .3)
                for k in (1, 3): add(out, CL, t + k * b, .8)
                for k in (0, .75, 1.5, 2, 2.75, 3.5): add(out, DL if k in (0, 2) else DH, t + k * b, .55, (-.25 if k in (0, 2) else .25))
                for k in range(8): add(out, bass(root - (0 if k % 4 else 12) + (12 if k % 2 else 0), .3), t + k * b / 2, .55)
                if bar % 4 == 3:
                    for k in range(4): add(out, DH, t + (3 + k * .25) * b, .5 + .12 * k, .1)
            elif feel == 'epic':  # slow big drums and a pulsing low string
                for k in (0, 1.5, 2, 3.5) if bar % 2 else (0, 2, 3, 3.5): add(out, DL, t + k * b, .95, -.1); add(out, K, t + k * b, .6)
                for k in (1, 3): add(out, CL, t + k * b, .32)
                for k in range(8): add(out, bass(root, .34), t + k * b / 2, .5 if k % 2 else .7)
                if bar % 4 == 3:
                    for k in range(6): add(out, DH, t + (2.5 + k * .25) * b, .25 + .09 * k, .2)
            else:
                for k in (0, 2.5): add(out, Lo, t + k * b, .75, -.15)
                for k in (1, 1.5, 3, 3.25, 3.5): add(out, H, t + k * b, .34, .25)
                add(out, K, t, .6)
        if bar % 4 == 3: add(out, ting(notes[2] + 24), t + 3 * b, .22, .4)
        t += 4 * b; bar += 1
    return out[:int(length * SR)]
