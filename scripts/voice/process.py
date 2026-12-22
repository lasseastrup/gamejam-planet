"""Trim, level and pack the recordings, and work out when each word is said and what the mouth does.

Writes public/voice/<group>.mp3 and src/story/voice.json. Word times come from faster-whisper when it
is installed (set WHISPER_DIR to its model folder), otherwise from the synthesiser's own alignment.
"""
import json, os, re, sys, hashlib
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from common import CACHE, CAST, ROOT, lines, load, save_mp3
from record import take

RATE = 44100
GAP = 0.35

def shift(x, semis, formant, speed):
    """Move pitch and vocal-tract size separately (WORLD)."""
    import pyworld as pw
    f0, t = pw.harvest(x, RATE, f0_floor=50, f0_ceil=700, frame_period=5)
    sp, ap = pw.cheaptrick(x, f0, t, RATE), pw.d4c(x, f0, t, RATE)
    n = sp.shape[1]
    at = np.clip(np.arange(n) / formant, 0, n - 1)
    lo = np.floor(at).astype(int); hi = np.minimum(lo + 1, n - 1); f = at - lo
    sp = np.exp(np.log(sp[:, lo]) * (1 - f) + np.log(sp[:, hi]) * f)
    ap = ap[:, lo] * (1 - f) + ap[:, hi] * f
    return pw.synthesize(f0 * 2 ** (semis / 12), sp.copy(order='C'), ap.copy(order='C'), RATE, 5 / speed)

def trim(x):
    e = np.sqrt(np.convolve(x * x, np.ones(441) / 441, 'same'))
    on = np.where(e > max(0.004, e.max() * 0.02))[0]
    a = max(0, on[0] - int(0.03 * RATE)); b = min(len(x), on[-1] + int(0.14 * RATE))
    x = x[a:b].copy()
    n = int(0.008 * RATE); x[:n] *= np.linspace(0, 1, n)
    n = int(0.06 * RATE); x[-n:] *= np.linspace(1, 0, n)
    return x

def level(x, target=0.105):
    e = np.sqrt(np.convolve(x * x, np.ones(2205) / 2205, 'same'))
    loud = np.sqrt(np.mean(e[e > e.max() * 0.15] ** 2))
    x = x * min(target / loud, 12)
    # Soft ceiling rather than clipping.
    return np.tanh(x * 1.15) / 1.15

_model = None
def heard(x, key):
    p = CACHE / f'{key}.words.json'
    if p.exists():
        return json.loads(p.read_text())
    global _model
    from faster_whisper import WhisperModel
    from scipy.signal import resample_poly
    if _model is None:
        _model = WhisperModel('small.en', device='cpu', compute_type='int8', cpu_threads=1, download_root=os.environ.get('WHISPER_DIR'), local_files_only=True)
    y = resample_poly(x, 160, 441).astype(np.float32)
    segs, _ = _model.transcribe(y, word_timestamps=True, beam_size=1)
    w = [[a.word.strip(), round(float(a.start), 3), round(float(a.end), 3)] for s in segs for a in s.words]
    p.write_text(json.dumps(w))
    return w

norm = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())

def match(text, w, dur):
    """Start and end of every written word, borrowing from the nearest heard ones."""
    words = text.split()
    a, b = [norm(t) for t in words], [norm(t[0]) for t in w]
    n, m = len(a), len(b)
    import difflib
    cost = np.full((n + 1, m + 1), 1e9); cost[0, 0] = 0; back = {}
    for i in range(n + 1):
        for j in range(m + 1):
            if i < n and j < m:
                r = 1 - difflib.SequenceMatcher(None, a[i], b[j]).ratio() if a[i] and b[j] else 0.8
                if cost[i, j] + r < cost[i + 1, j + 1]: cost[i + 1, j + 1] = cost[i, j] + r; back[i + 1, j + 1] = (i, j, True)
            if i < n and cost[i, j] + 0.7 < cost[i + 1, j]: cost[i + 1, j] = cost[i, j] + 0.7; back[i + 1, j] = (i, j, False)
            if j < m and cost[i, j] + 0.7 < cost[i, j + 1]: cost[i, j + 1] = cost[i, j] + 0.7; back[i, j + 1] = (i, j, False)
    at = [None] * n; k = (n, m)
    while k != (0, 0):
        i, j, hit = back[k]
        if hit: at[i] = (w[j][1], w[j][2])
        k = (i, j)
    known = [(i, t) for i, t in enumerate(at) if t]
    for i in range(n):
        if at[i]: continue
        before = [t for k, t in known if k < i]; after = [t for k, t in known if k > i]
        lo = before[-1][1] if before else 0.03; hi = after[0][0] if after else dur - 0.1
        gap = [k for k in range(n) if not at[k] and (not before or k > max(q for q, _ in known if q < i)) and (not after or k < min(q for q, _ in known if q > i))]
        s = (hi - lo) / max(1, len(gap)); g = gap.index(i)
        at[i] = (lo + g * s, lo + (g + 1) * s)
    out, last = [], 0.0
    for t0, t1 in at:
        t0 = max(t0, last); out.append((round(t0, 2), round(max(t1, t0 + 0.05), 2))); last = t0 + 0.02
    return words, out

OPEN = dict(a=1.0, o=0.85, e=0.62, i=0.55, u=0.45, y=0.45, h=0.5, l=0.4, r=0.35, w=0.2, m=0.0, b=0.0, p=0.0, f=0.12, v=0.12)
WIDE = dict(o=-0.75, u=-0.9, w=-1.0, q=-0.8, e=0.55, i=0.6, y=0.5, s=0.45, z=0.4, a=0.15, c=0.2, t=0.15, r=-0.25, m=-0.05, b=-0.05, p=-0.05)

def lips(x, words, at):
    """[seconds, open, wide] every 40 ms: loudness says how far, spelling says what shape."""
    step = 0.04; n = int(len(x) / RATE / step) + 2
    x = np.concatenate([x, np.zeros(int(step * 3 * RATE))])
    env = np.array([np.sqrt(np.mean(x[int(max(0, (i - .5) * step) * RATE): int((i + .5) * step * RATE) + 1] ** 2) + 1e-12) for i in range(n)])
    env = np.clip(env / (np.percentile(env, 92) + 1e-6), 0, 1.25) ** 0.7
    o = np.full(n, 0.5); w = np.zeros(n)
    for word, (a, b) in zip(words, at):
        ls = [c for c in word.lower() if c.isalpha()]
        if not ls: continue
        # Vowels take longer than consonants.
        weight = np.array([2.2 if c in 'aeiouy' else 1.0 for c in ls]); edge = a + (b - a) * np.concatenate([[0], np.cumsum(weight) / weight.sum()])
        for c, s, e in zip(ls, edge[:-1], edge[1:]):
            i0, i1 = int(round(s / step)), max(int(round(s / step)) + 1, int(round(e / step)))
            o[i0:i1] = OPEN.get(c, 0.3); w[i0:i1] = WIDE.get(c, 0.1)
    o = np.convolve(np.pad(o, 1, 'edge'), [0.22, 0.56, 0.22], 'valid'); w = np.convolve(np.pad(w, 2, 'edge'), [0.12, 0.22, 0.32, 0.22, 0.12], 'valid')
    v = np.where(env < 0.12, 0, env) * (0.18 + 0.82 * o)
    track = [[round(i * step, 2), round(float(np.clip(v[i], 0, 1.1)), 2), round(float(w[i] * min(1, env[i] * 2)), 2)] for i in range(n)]
    # Drop points a straight line would hit anyway.
    keep = [track[0]]
    for i in range(1, n - 1):
        p, q, r = keep[-1], track[i], track[i + 1]; f = (q[0] - p[0]) / max(1e-6, r[0] - p[0])
        if abs(p[1] + (r[1] - p[1]) * f - q[1]) > 0.045 or abs(p[2] + (r[2] - p[2]) * f - q[2]) > 0.08: keep.append(q)
    return keep + [track[-1]]

def one(l):
    c = CAST[l['who']]
    src = take(l)
    x = trim(load(src))
    if 'shift' in c: x = trim(shift(x, c['shift'], c['formant'], c['speed']))
    x = level(x)
    key = src.stem + '-' + hashlib.sha1(json.dumps(c, sort_keys=True).encode()).hexdigest()[:6]
    words, at = match(l['text'], heard(x, key), len(x) / RATE)
    return l, x, words, at, lips(x, words, at)

if __name__ == '__main__':
    with ProcessPoolExecutor(int(os.environ.get('JOBS', 4))) as ex:
        done = list(ex.map(one, lines(), chunksize=4))
    if '--warm' in sys.argv: sys.exit()
    groups, index = {}, {}
    for l, x, words, at, track in done:
        g = re.match(r'[a-z]+', l['id']).group()
        g = 'ow' if g == 'ow' else g
        parts = groups.setdefault(g, [np.zeros(int(0.1 * RATE))])
        start = sum(map(len, parts)) / RATE
        parts += [x, np.zeros(int(GAP * RATE))]
        index[l['id']] = dict(g=g, t=round(start, 3), d=round(len(x) / RATE, 3), w=[a for a, _ in at], v=[v for row in track for v in row])
    for g, parts in groups.items():
        save_mp3(np.concatenate(parts), ROOT / f'public/voice/{g}.mp3', bitrate='72k')
    (ROOT / 'src/story/voice.json').write_text(json.dumps(index, separators=(',', ':')))
    print(len(index), 'lines', {g: round(sum(map(len, p)) / RATE, 1) for g, p in groups.items()})
