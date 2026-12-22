"""Turn sung readings into the tune in src/audio/theory.ts.

For every phrase: find each letter in every take (wav2vec2 + CTC), choose the take whose syllables are
clearest and longest, lay its vowels on the beat, and give it the written pitch, a little scoop, a little
vibrato and the singer's own wobble. Output is aligned to the bar with PRE seconds of lead-in.
"""
import json, os, sys, warnings
from concurrent.futures import ProcessPoolExecutor
import numpy as np
warnings.filterwarnings('ignore')
from common import CACHE, CAST, ROOT, load

RATE, FP = 44100, 0.005
BEAT = 60 / 96
PRE = 0.6
OUT = CACHE / 'sung'
OUT.mkdir(exist_ok=True)
VOWELS = set('AEIOUY')
NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def midi(n):
    return NAMES[n[0]] + (1 if '#' in n else -1 if n[1] == 'b' else 0) + 12 * (int(n[-1]) + 1)

SONG = {p['who']: p for p in json.loads((ROOT / 'scripts/voice/song.json').read_text())}
# Everybody's own line in the last two bars.
PARTS = {
    'honey': 'D4 A4 A4 G4 F#4', 'rose': 'F#4 D5 D5 D5 D5', 'lagoon': 'A3 F#4 F#4 E4 D4',
    'bram': 'D3 D3 D3 A3 A3', 'frost': 'D2 D2 D2 A1 D2', 'mo': 'A4 A4 A4 A4 A4',
}
STYLE = {  # vibrato depth in semitones, rate, scoop, formant shift, breath
    'bram': (0.30, 5.0, 1.0, 1.0), 'lagoon': (0.22, 4.7, 0.7, 1.0), 'honey': (0.42, 5.7, 1.8, 1.0),
    'frost': (0.18, 4.4, 0.6, 0.86), 'rose': (0.38, 5.6, 0.8, 1.06), 'mo': (0.14, 5.4, 0.5, 1.05),
}

_asr = None
def letters(x, text):
    """Start of every letter, in seconds, and how sure we are."""
    global _asr
    import torch, torchaudio
    from scipy.signal import resample_poly
    if _asr is None:
        from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor
        torch.set_num_threads(1)
        name = 'facebook/wav2vec2-base-960h'
        _asr = Wav2Vec2ForCTC.from_pretrained(name, local_files_only=True).eval(), Wav2Vec2Processor.from_pretrained(name, local_files_only=True).tokenizer.get_vocab()
    model, vocab = _asr
    y = resample_poly(x, 160, 441).astype(np.float32); y = (y - y.mean()) / (y.std() + 1e-7)
    with torch.no_grad():
        lp = torch.log_softmax(model(torch.from_numpy(y)[None]).logits, -1)
    chars = [c for c in text.upper().replace(' ', '|') if c in vocab]
    a, s = torchaudio.functional.forced_align(lp, torch.tensor([[vocab[c] for c in chars]]), blank=0)
    spans = torchaudio.functional.merge_tokens(a[0], s[0].exp())
    k = len(y) / 16000 / lp.shape[1]
    return [(c, sp.start * k, sp.end * k, float(sp.score)) for c, sp in zip(chars, spans)]

def analyse(x):
    import pyworld as pw
    f0, t = pw.harvest(x, RATE, f0_floor=55, f0_ceil=900, frame_period=FP * 1000)
    f0 = pw.stonemask(x, f0, t, RATE)
    return f0, pw.cheaptrick(x, f0, t, RATE), pw.d4c(x, f0, t, RATE)

def syllables(notes, chars, x):
    """Where each syllable begins, where its vowel begins, where it ends."""
    env = np.sqrt(np.convolve(x * x, np.ones(882) / 882, 'same'))
    e = lambda t: env[int(np.clip(t * RATE, 0, len(env) - 1))]
    flat = [c for c in chars if c[0] != '|']
    k, out = 0, []
    for n in notes:
        want = [c for c in n['syllable'].upper() if c.isalpha() or c == "'"]
        got = flat[k:k + len(want)]; k += len(want)
        v = next((i for i, c in enumerate(got) if c[0] in VOWELS), 0)
        out.append(dict(start=got[0][1], vowel=got[v][1], coda=next((c[1] for c in got[v + 1:] if c[0] not in VOWELS), None), last=got[-1][2], score=np.mean([c[3] for c in got]), first=got[0][0], v=got[v][0]))
    end = len(x) / RATE
    loud = env > env.max() * 0.05
    tail = np.where(loud)[0][-1] / RATE
    for i, s in enumerate(out):
        s['end'] = out[i + 1]['start'] if i + 1 < len(out) else max(s['last'] + 0.05, min(tail, end))
        # The model marks a letter a little late: find the swell that starts the vowel.
        ts = np.arange(max(s['start'], s['vowel'] - 0.10), s['vowel'] + 0.05, FP)
        if s['vowel'] > s['start'] + 0.015 and len(ts) > 3:
            g = np.gradient([e(t) for t in ts]); s['vowel'] = float(ts[int(np.argmax(g))])
        if s['coda'] is not None and s['coda'] < s['vowel'] + 0.08: s['coda'] = None
    return out

def take_score(notes, syl, f0):
    want = np.array([n['len'] * BEAT for n in notes]); have = np.array([s['end'] - s['vowel'] for s in syl])
    held = np.mean(np.clip(have / want, 0, 1)) - 0.25 * np.mean(np.clip(have / want - 1.5, 0, 2))
    voiced = np.mean([np.mean(f0[int(s['vowel'] / FP) + 2:max(int(s['vowel'] / FP) + 4, int(s['end'] / FP) - 4)] > 0) for s in syl])
    return 1.4 * np.mean([s['score'] for s in syl]) + 0.8 * min(s['score'] for s in syl) + held + voiced

def perform(who, notes, x, syl, f0, sp, ap, key=0, formant=1.0):
    import pyworld as pw
    vib, rate, scoop, _ = STYLE[who]
    total = PRE + (max(n['at'] + n['len'] for n in notes)) * BEAT + 0.35
    N = int(total / FP); src = np.zeros(N); active = np.zeros(N); T = np.arange(N) * FP - PRE
    note = np.zeros(N); on = [n['at'] * BEAT for n in notes]; off = [(n['at'] + n['len']) * BEAT for n in notes]
    lead = [min(max(s['vowel'] - s['start'], 0.0), 0.21 if s['first'] in 'MNLW' else 0.15) for s in syl]
    for i, (n, s) in enumerate(zip(notes, syl)):
        nxt = on[i + 1] - lead[i + 1] if i + 1 < len(notes) else 9e9
        stop = min(off[i] + 0.02, nxt) if nxt - off[i] > 0.12 else nxt
        coda = min(0.14, s['end'] - s['coda']) if s['coda'] else 0.03
        a, b = s['vowel'], s['end']
        head = min(0.07, (b - a) * 0.3); coda = min(coda, (b - a) * 0.4)
        xs = [on[i] - lead[i], on[i], on[i] + head, stop - coda, stop + 0.04]
        ys = [s['vowel'] - lead[i], a, a + head, b - coda, b + 0.04]
        m = (T >= xs[0]) & (T < xs[-1] if i + 1 == len(notes) or nxt - off[i] > 0.12 else T < nxt)
        t = np.interp(T[m], xs, ys)
        mid = (T[m] > xs[2] + 0.05) & (T[m] < xs[3] - 0.05)
        t[mid] += 0.012 * np.sin(2 * np.pi * 2.7 * T[m][mid] + i)
        src[m] = t; active[m] = 1
    # Pitch: glide into each note a touch early, scoop into the first of a breath.
    want = np.full(N, midi(notes[0]['note']) if isinstance(notes[0]['note'], str) else notes[0]['note'], float)
    p = [midi(n['note']) if isinstance(n['note'], str) else n['note'] for n in notes]
    for i in range(1, len(p)):
        c = on[i] - 0.035
        want += (p[i] - p[i - 1]) / (1 + np.exp(-(T - c) / 0.014))
    for i in range(len(p)):
        fresh = i == 0 or on[i] - off[i - 1] > 0.05
        want -= np.where(T >= on[i] - 0.05, (scoop if fresh else scoop * 0.18) * np.exp(-np.clip(T - on[i] + 0.05, 0, 9) / 0.055), 0)
        d = off[i] - on[i]
        if d > 0.7:
            w = np.clip((T - on[i] - 0.32) / 0.45, 0, 1) * (T < off[i] + 0.1)
            want += vib * w * np.sin(2 * np.pi * rate * (T - on[i]) + 0.6 * np.sin(1.7 * T))
    rng = np.random.default_rng(3)
    drift = np.interp(T, np.arange(-1, total + 1, 0.23), rng.normal(0, 0.05, len(np.arange(-1, total + 1, 0.23)))); want += drift + key
    idx = np.clip(src / FP, 0, len(f0) - 1.001)
    good = np.where(f0 > 0)[0]
    lo = np.floor(idx).astype(int); fr = (idx - lo)[:, None]
    voiced = f0[np.round(idx).astype(int)] > 0
    # Hold voicing through the middle of vowels even if the reading croaked there.
    for i, s in enumerate(syl):
        m = (T > on[i] + 0.02) & (T < off[i] - 0.10); voiced |= m & (active > 0)
        for j in np.where(m)[0]:
            if f0[lo[j]] <= 0 and len(good): lo[j] = good[np.argmin(np.abs(good - lo[j]))]; fr[j] = 0
    n = sp.shape[1]
    S = np.log(sp[lo] + 1e-16) * (1 - fr) + np.log(sp[np.minimum(lo + 1, len(sp) - 1)] + 1e-16) * fr
    A = ap[lo] * (1 - fr) + ap[np.minimum(lo + 1, len(ap) - 1)] * fr
    if formant != 1:
        at = np.clip(np.arange(n) / formant, 0, n - 1.001); q = np.floor(at).astype(int); w = at - q
        S = S[:, q] * (1 - w) + S[:, np.minimum(q + 1, n - 1)] * w; A = A[:, q] * (1 - w) + A[:, np.minimum(q + 1, n - 1)] * w
    # Even out the reading's own loudness, then phrase it like a singer.
    power = np.log(np.exp(S).sum(1) + 1e-12); ref = np.median(power[(active > 0) & voiced])
    k = np.ones(31) / 31; slow = np.convolve(np.pad(power, 15, 'edge'), k, 'valid')
    S += (np.where(voiced & (active > 0), (ref - slow) * 0.72, np.minimum(0, ref - 1.2 - power)))[:, None]
    shape = np.zeros(N) - 40.0
    for i in range(len(p)):
        a, b = on[i] - lead[i], (on[i + 1] - lead[i + 1] if i + 1 < len(p) and on[i + 1] - off[i] < 0.12 else off[i] + 0.12)
        u = np.clip((T - on[i]) / max(0.2, off[i] - on[i]), 0, 1)
        g = 0.25 + 0.55 * np.sin(np.pi * np.clip(u * 0.9 + 0.1, 0, 1)) - 0.9 * np.clip((T - off[i] + 0.10) / 0.2, 0, 2) * (b > off[i])
        m = (T >= a) & (T < b); shape[m] = g[m]
    for i, s in enumerate(syl):
        if s['first'] in 'MNLW': shape[(T >= on[i] - lead[i]) & (T < on[i])] += 0.5
    shape = np.convolve(np.pad(np.exp(shape), 4, 'edge'), np.ones(9) / 9, 'valid'); S += 2 * np.log(shape + 1e-9)[:, None]
    F = np.where(voiced & (active > 0), 440 * 2 ** ((want - 69) / 12), 0.0)
    y = pw.synthesize(F, np.exp(S).copy(order='C'), np.clip(A, 0, 1).copy(order='C'), RATE, FP * 1000)
    return y / (np.sqrt(np.mean(y[np.abs(y) > np.abs(y).max() * 0.05] ** 2)) + 1e-9) * 0.12, F, (on, off, lead)

OPEN = dict(A=0.95, O=0.85, E=0.6, I=0.62, U=0.5, Y=0.45)
WIDE = dict(A=0.15, O=-0.7, E=0.45, I=0.5, U=-0.8, Y=0.4)
def lips(notes, syl, where):
    on, off, lead = where; out = [[-0.3, 0, 0]]
    for i, s in enumerate(syl):
        v = 'I' if notes[i]['syllable'].upper() in ('ING', 'I', 'NING') else s['v']; shut = s['first'] in 'MBPW'
        out += [[on[i] - lead[i] - 0.02, 0.0 if shut else 0.2, 0], [on[i] - 0.01, 0.12 if shut else 0.3, WIDE[v] * 0.5], [on[i] + 0.08, OPEN[v], WIDE[v]], [max(on[i] + 0.1, off[i] - 0.16), OPEN[v] * 0.85, WIDE[v]]]
        if i + 1 == len(syl) or on[i + 1] - off[i] > 0.12: out.append([off[i] + 0.06, 0, 0])
    return [[round(a, 3), round(b, 2), round(c, 2)] for a, b, c in out]

def notes_for(who, part):
    if part == 'solo':
        n = [dict(x) for x in SONG[who]['notes']]
        if who == 'frost':
            for q in n: q['note'] -= 12
        return n
    n = [dict(x) for x in SONG['all']['notes']]
    for q, p in zip(n, PARTS[who].split()): q['note'] = midi(p)
    return n

def job(a):
    who, part = a[:2]; key = a[2] if len(a) > 2 else 0
    notes = notes_for(who, part); best = []
    for t in json.loads((CACHE / 'sung.json').read_text()):
        if t['who'] != who or t['part'] != part or 'file' not in t: continue
        x = load(CACHE / t['file'])
        try:
            syl = syllables(notes, letters(x, t['text']), x)
        except Exception as e:
            continue
        import pyworld as pw
        f0, _ = pw.dio(x, RATE, f0_floor=55, f0_ceil=900, frame_period=FP * 1000)
        best.append((take_score(notes, syl, f0), t, x, syl))
    best.sort(key=lambda b: -b[0])
    out = []
    for r, (sc, t, x, syl) in enumerate(best[:2]):
        f0, sp, ap = analyse(x)
        y, F, where = perform(who, notes, x, syl, f0, sp, ap, key, STYLE[who][3])
        if who == 'frost':
            up, _, _ = perform(who, [dict(n, note=n['note'] + 12) for n in notes], x, syl, f0, sp, ap, key, STYLE[who][3])
            m = min(len(y), len(up)); y = y[:m] + 0.6 * up[:m]
        name = f'{who}-{part}-{r}' + ('e' if key else '')
        import soundfile as sf
        sf.write(OUT / f'{name}.wav', y / max(1, np.abs(y).max() * 1.02), RATE)
        (OUT / f'{name}.json').write_text(json.dumps(dict(lips=lips(notes, syl, where), notes=notes, text=t['text'], say=t['say'], score=sc)))
        out.append((name, round(sc, 2), t['say'][:60], [(n['syllable'], round(s['end'] - s['vowel'], 2), round(s['score'], 2)) for n, s in zip(notes, syl)]))
    return out

if __name__ == '__main__':
    todo = [(w, p, k) for w in STYLE for p in ('solo', 'all') for k in (0, 2) if len(sys.argv) < 2 or f'{w}-{p}' in sys.argv[1:] or w in sys.argv[1:]]
    with ProcessPoolExecutor(int(os.environ.get('JOBS', 3))) as ex:
        for r in ex.map(job, todo):
            for line in r: print(*line, flush=True)
