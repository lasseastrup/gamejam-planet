"""Sheep, cows, frogs and hummers. People doing impressions, then tuned like instruments."""
import json, sys, warnings
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from common import CACHE, CAST, ROOT, load, speak

warnings.filterwarnings('ignore')
RATE, FP = 44100, 0.005
CALLS = {
    # name: who, what they are asked for, notes, seconds
    'baa': (['H', 'B', 'R'], ['[bleating like a sheep] Baaaaaaa!', '[sheep impression] Baaa-aa-aah!', '[bleats] Meeeeh-eh-eh!'], [55, 62, 69, 76], 0.75),
    'moo': (['G', 'B', 'F'], ['[mooing like a cow] Moooooooo!', '[cow impression] Muuuuuuuh!', '[low cow moo] Mmmmoooooo.'], [40, 47, 54, 61], 1.1),
    'ribbit': (['F', 'B', 'M'], ['[croaking like a frog] Ribbit!', '[frog impression] Rrribbit.', '[croaks] Wribbit!'], [45, 52, 59, 66], 0.55),
    'hum': (['B', 'L', 'M'], ['[humming a long low note] Mmmmmmmmmmm.', '[hums softly] Hmmmmmmmmm.', '[humming warmly] Mmmmmmmmm, mmmmmm.'], [45, 52, 59, 66, 73], 1.6),
    'ooh': (['L', 'R', 'B'], ['[singing softly, choir] Ooooooooooh.', '[sings one long soft note] Oooooooooo.', '[angelic choir singer] Oooooooh...'], [45, 52, 57, 62, 67, 72, 77], 2.6),
    'aah': (['H', 'L', 'B'], ['[singing, choir] Aaaaaaaaaah.', '[sings one long note] Aaaaaaaaaaah!', '[gospel choir singer] Aaaaaaaah!'], [45, 52, 57, 62, 67, 72, 77], 2.6),
}

def fetch():
    jobs = [(n, w, t, s) for n, (who, texts, _, _) in CALLS.items() for w in who for t in texts for s in (0, 1)]
    def go(j):
        n, w, t, s = j
        v = 'pqHfZKP75CvOlQylNhV4' if w == 'G' else CAST[w]['voice']
        try: return dict(name=n, who=w, say=t, file=speak(t, v, settings={'stability': 0.0, 'similarity_boost': 0.7}, seed=30 + s).name)
        except Exception as e: return dict(name=n, who=w, say=t, error=str(e)[:120])
    with ThreadPoolExecutor(4) as ex: done = list(ex.map(go, jobs))
    (CACHE / 'calls.json').write_text(json.dumps(done)); print(len(done), 'calls', [d for d in done if 'error' in d][:2])

def best_stretch(f0, e, seconds):
    """The steadiest, loudest voiced run at least so long."""
    v = f0 > 0; runs = []; i = 0
    while i < len(v):
        if v[i]:
            j = i
            while j < len(v) and (v[j] or (j + 6 < len(v) and v[j:j + 6].any())): j += 1
            runs.append((i, j)); i = j
        else: i += 1
    if not runs: return None
    return max(runs, key=lambda r: min(r[1] - r[0], seconds / FP * 1.6) * (0.3 + e[r[0]:r[1]].mean() / e.max()))

def tune(name):
    import pyworld as pw
    who, _, notes, seconds = CALLS[name]; found = []
    for c in json.loads((CACHE / 'calls.json').read_text()):
        if c['name'] != name or 'file' not in c: continue
        x = load(CACHE / c['file']); f0, t = pw.harvest(x, RATE, f0_floor=55, f0_ceil=900, frame_period=FP * 1000)
        e = np.array([np.sqrt(np.mean(x[int(k * FP * RATE):int(k * FP * RATE) + 441] ** 2) + 1e-12) for k in range(len(f0))])
        r = best_stretch(f0, e, seconds)
        if not r: continue
        f0 = pw.stonemask(x, f0, t, RATE); q = f0[r[0]:r[1]]; q = q[q > 0]
        found.append((min((r[1] - r[0]) * FP / seconds, 1.3) - 0.2 * np.std(12 * np.log2(q / np.median(q))) * (name in ('ooh', 'aah', 'hum')), c, x, f0, t, r, 69 + 12 * np.log2(np.median(q) / 440)))
    found.sort(key=lambda f: -f[0]); out = []; used = {}
    for n in notes:
        # Whoever naturally sits nearest sings it.
        pick = min(found[:8], key=lambda f: abs(f[6] - n) + 2.5 * used.get(f[1]['file'], 0) - f[0] * 3)
        used[pick[1]['file']] = used.get(pick[1]['file'], 0) + 1
        _, c, x, f0, t, (a, b), was = pick
        a = max(0, a - (8 if name in ('baa', 'moo', 'ribbit') else 0)); sp, ap = pw.cheaptrick(x, f0, t, RATE), pw.d4c(x, f0, t, RATE)
        N = int(seconds / FP); src = np.linspace(a, min(b, a + N * (1.0 if b - a > N else (b - a) / N)) - 1, N) if b - a < N * 1.4 else np.arange(a, a + N)
        i = np.clip(np.round(src).astype(int), 0, len(f0) - 1); T = np.arange(N) * FP
        wob = {'baa': 0.55 * np.sin(2 * np.pi * 8.5 * T), 'moo': 0.9 * np.sin(np.pi * np.clip(T / seconds, 0, 1)) - 0.7, 'ribbit': 2.0 * np.sign(np.sin(2 * np.pi * 3.6 * T)) * 0}.get(name, 0.16 * np.clip((T - 0.4) / 0.5, 0, 1) * np.sin(2 * np.pi * 5.0 * T))
        own = 0
        if name == 'ribbit':
            q = np.where(f0 > 0, f0, np.nan); own = np.nan_to_num(12 * np.log2(q[i] / np.nanmedian(q))) * 0.7
        F = np.where(f0[i] > 0, 440 * 2 ** ((n + wob + own - 69) / 12), 0)
        if name != 'ribbit': F = 440 * 2 ** ((n + wob - 69) / 12) * np.ones(N)
        y = pw.synthesize(F, sp[i].copy(order='C'), ap[i].copy(order='C') * 0.9, RATE, FP * 1000)
        y[:220] *= np.linspace(0, 1, 220); k = int(0.16 * RATE); y[-k:] *= np.linspace(1, 0, k)
        out.append((n, y, c['who'], c['say'], round(float(was), 1)))
    return name, out

if __name__ == '__main__':
    fetch()
