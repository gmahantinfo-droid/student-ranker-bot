"""Voice + sounds for one video. Usage: python audio.py <question index> <out dir>
Writes audio.wav and timing.json (seconds of every step, used by make_video.mjs)."""
import asyncio, json, os, subprocess, sys
import numpy as np
import edge_tts

HERE = os.path.dirname(os.path.abspath(__file__))
SR = 44100
VOICE = os.environ.get('VOICE', 'hi-IN-SwaraNeural')


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def trim(a, level=0.01):
    loud = np.where(np.abs(a) > level)[0]
    return a[max(0, loud[0] - 800):loud[-1] + 2500] if len(loud) else a


def speak(text, path):
    for attempt in range(4):
        try:
            asyncio.run(edge_tts.Communicate(text, VOICE, rate='+6%').save(path))
            return trim(load(path))
        except Exception as e:  # network service: try again, then fail loudly
            print('voice retry', attempt + 1, e)
            last = e
    raise last


def main(idx, out):
    q = json.load(open(os.path.join(HERE, 'questions.json'), encoding='utf8'))[idx]
    os.makedirs(out, exist_ok=True)
    answer = q['options'][q['answer']]
    v = [speak(t, os.path.join(out, f'v{i}.mp3')) for i, t in enumerate([
        q['q'],
        f"सही जवाब है, {answer}।",
        q['explain'],
        'ऐसे और सवालों की तैयारी के लिए, प्ले स्टोर से, स्टूडेंट रैंकर ऐप इंस्टॉल करें।'])]
    d = [len(x) / SR for x in v]
    t = {'question': 0.5}
    t['options'] = t['question'] + max(1.2, d[0] * 0.55)
    t['count'] = max(t['question'] + d[0] + 0.3, t['options'] + 1.6)
    t['answer'] = t['count'] + 5
    t['explain'] = t['answer'] + 0.5 + d[1] + 0.25
    t['cta'] = t['explain'] + d[2] + 0.6
    t['end'] = t['cta'] + 0.2 + d[3] + 0.8
    mix = np.zeros(int(t['end'] * SR) + SR, np.float32)

    def put(a, at, gain=1.0):
        i = int(at * SR)
        a = a[:len(mix) - i]
        mix[i:i + len(a)] += a * gain

    put(v[0], t['question']); put(v[1], t['answer'] + 0.5); put(v[2], t['explain']); put(v[3], t['cta'] + 0.2)
    snd = {n: load(os.path.join(HERE, 'assets', n + '.wav')) for n in ('tick', 'correct', 'start')}
    for k in range(5):
        put(snd['tick'][:SR], t['count'] + k, 0.5)
    put(snd['correct'], t['answer'], 0.35)
    # very soft pad underneath, generated here so there is no copyright
    n = np.arange(len(mix)) / SR
    pad = sum(np.sin(2 * np.pi * f * n) for f in (110, 164.81, 220)) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.25 * n))
    mix += (pad * 0.008).astype(np.float32)
    mix = mix[:int(t['end'] * SR)]
    mix[-SR // 2:] *= np.linspace(1, 0, SR // 2)
    mix *= 0.9 / max(1e-6, np.abs(mix).max())
    wav = os.path.join(out, 'audio.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-i', '-',
                    '-af', 'loudnorm=I=-15:TP=-1.5:LRA=9', '-ar', str(SR), wav], input=mix.tobytes(), check=True)
    json.dump(t, open(os.path.join(out, 'timing.json'), 'w'))
    print('audio', round(t['end'], 1), 's', {k: round(x, 1) for k, x in t.items()})


if __name__ == '__main__':
    main(int(sys.argv[1]), sys.argv[2])
