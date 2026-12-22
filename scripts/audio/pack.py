"""Pack a small orchestra out of the VSCO 2 Community Edition (CC0).

  python scripts/audio/pack.py /path/to/vsco-2-ce [pack ...]

Writes public/audio/<pack>.mp3 and src/audio/bank.json. Every file starts with a click at 50 ms, so the game
can measure whatever delay the browser's decoder adds. Notes are trimmed, tuned, evened out and, where they
have to last, looped.
"""
import json, re, subprocess, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

ROOT = Path(__file__).resolve().parents[2]
RATE = 44100
OUT = ROOT / 'public/audio'
NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}

# name: (pack, glob, seconds, loop?, wanted notes, loudness, extra octaves)
TUNED = {
    'piano': ('keys', 'Keys/Upright Piano/Player_dyn2_rr1_*', 3.4, 0, [26, 33, 40, 47, 54, 60, 66, 72, 78, 85, 92], -19),
    'harp': ('keys', 'Strings/Harp/*_mf.wav', 2.8, 0, [36, 43, 50, 57, 62, 67, 72, 77, 82, 88, 93], -19),
    'organ': ('keys', 'Keys/Organ/Quiet/NT5_Man3*', 2.6, 1, [48, 55, 62, 69, 76, 83], -20),
    'marimba': ('mallets', 'Percussion/Marimba/*', 1.7, 0, [36, 43, 48, 53, 60, 67, 72, 77, 84, 90], -17),
    'xylo': ('mallets', 'Percussion/Xylo/*', 1.0, 0, [55, 60, 67, 72, 79, 84, 91, 96], -18),
    'glock': ('mallets', 'Percussion/Glock/*', 2.6, 0, [67, 72, 79, 84, 91, 96], -21),
    'tubular': ('mallets', 'Percussion/TB_hit_*', 3.6, 0, [60, 65, 67, 72], -20),
    'timpani': ('mallets', 'Percussion/Timpani/*_v3_rr1*', 2.0, 0, [36, 40, 43, 46, 50], -15),
    'strings': ('strings', ['Strings/Cello Section/susvib/*_v1_*', 'Strings/Viola Section/susvib/*_v1_*', 'Strings/Violin Section/susVib/*_v1*'], 3.4, 1, [38, 43, 48, 53, 57, 62, 67, 72, 77, 82, 88], -20),
    'tremolo': ('strings', ['Strings/Viola Section/trem/*_v1_*', 'Strings/Violin Section/Trem/*_v1*'], 2.8, 1, [50, 57, 64, 71, 78, 85], -21),
    'pizz': ('strings', ['Strings/Cello Section/pizzT/*_v1_RR1*', 'Strings/Viola Section/pizz/*_v1_rr1*', 'Strings/Violin Section/Pizz/*_v1_rr1*'], 1.1, 0, [38, 43, 48, 53, 57, 62, 67, 72, 77, 82, 88], -17),
    'spic': ('strings', ['Strings/Cello Section/spic/*_v1_RR1*', 'Strings/Viola Section/spic/*_v1_rr1*', 'Strings/Violin Section/Spic/*_v1_rr1*'], 0.7, 0, [43, 50, 57, 64, 71, 78, 85], -18),
    'bass': ('strings', 'Strings/Solo Contrabass/Pizz/*_v1_rr1*', 1.8, 0, [26, 31, 35, 38, 43, 47], -15),
    'violin': ('strings', 'Strings/Solo Violin/Arco Vib/*_p.wav', 3.2, 1, [57, 62, 67, 72, 77, 82, 87], -20),
    'cello': ('strings', 'Strings/Cello Section/susvib/*_v3_*', 3.0, 1, [36, 43, 50, 57, 64], -20),
    'flute': ('winds', 'Woodwinds/Flute/susvib/*_v1_*', 3.0, 1, [60, 67, 72, 77, 84, 91], -20),
    'clarinet': ('winds', 'Woodwinds/Clarinet/susLong/*_v2_*', 2.8, 1, [50, 55, 62, 67, 74, 80], -20),
    'oboe': ('winds', 'Woodwinds/Oboe/Vib/*_v1_*', 2.8, 1, [58, 64, 70, 76, 82], -21),
    'bassoon': ('winds', 'Woodwinds/Bassoon/vib/*_v1_*', 2.8, 1, [36, 43, 50, 57, 62], -19),
    'piccolo': ('winds', 'Woodwinds/Piccolo/Stac/*', 0.6, 0, [], -21),
    'horn': ('brass', 'Brass/F Horn/sus/*_v1_*', 3.0, 1, [43, 48, 53, 58, 62, 67], -20),
    'trumpet': ('brass', 'Brass/Trumpet/susvib/*_v1_*', 2.8, 1, [58, 62, 67, 72, 77, 82], -21),
    'trumpets': ('brass', 'Brass/Trumpet/stac/*_v3_rr1*', 0.7, 0, [58, 62, 67, 72, 77, 82], -18),
    'mute': ('brass', 'Brass/Trumpet/harmonM-sus/*_v1_*', 2.8, 1, [], -21),
    'trombone': ('brass', 'Brass/Tenor Trombone/vib/*_v1_*', 2.8, 1, [], -20),
    'trombones': ('brass', 'Brass/Tenor Trombone/stac/*_v2_rr1*', 0.7, 0, [38, 43, 48, 53, 58, 62], -18),
    'tuba': ('brass', 'Brass/Tuba/stac/*_v2_rr1*', 0.9, 0, [26, 31, 36, 41, 46], -15),
}
P = 'Percussion/'
M1, M2 = 'Miscellania Raw/Misc 1/', 'Miscellania Raw/Misc 2/'
HITS = {
    'kick': ([P + 'BDrumNewhit_v5_rr1_Sum.wav', P + 'BDrumNewhit_v5_rr2_Sum.wav'], 0.9, -13),
    'boom': ([P + 'BDrumNewhit_v7_rr1_Sum.wav'], 2.4, -13),
    'snare': ([P + 'Snare2-HitSN_v3_rr1_Sum.wav', P + 'Snare2-HitSN_v3_rr2_Sum.wav'], 0.6, -17),
    'roll': ([P + 'Snare2-rollSN_v3*.wav'], 3.0, -20),
    'brush': ([P + 'susCymb1-hitstick_pp*.wav'], 1.0, -22),
    'hat': ([P + 'Tamb1-Hit_v1_rr1_Sum.wav', P + 'Tamb1-Hit_v1_rr2_Sum.wav'], 0.35, -23),
    'wood': ([P + 'LogDrumHi_MedM_v2_rr1_Sum.wav', P + 'LogDrumHi_MedM_v2_rr2_Sum.wav', P + 'LogDrumLo_MedM_v2_rr1_Sum.wav'], 0.6, -17),
    'claves': ([P + 'Claves1_Hit_v2_rr1_Sum.wav', P + 'Claves1_Hit_v2_rr2_Sum.wav'], 0.4, -20),
    'tom': ([P + 'Tumba-HitN_v2_rr1_Sum.wav', P + 'Tumba-HitN_v2_rr2_Sum.wav'], 0.9, -15),
    'bongo': ([P + 'Quinto-HitN_v2_rr1_Sum.wav', P + 'Conga-HitN_v2_rr1_Sum.wav', P + 'Quinto-HitN_v2_rr2_Sum.wav'], 0.6, -17),
    'shaker': ([P + 'Tamb1-Shake_v1*.wav', M2 + 'tamb2_1.wav', M2 + 'tamb2_2.wav'], 0.35, -24),
    'triangle': ([P + 'Triangle3-Hit_v1_rr1_Sum.wav', P + 'Triangle3-Hit_v2_rr1_Sum.wav'], 1.8, -24),
    'dink': ([P + 'Triangle6-HitM_v1_rr1_Sum.wav'], 0.5, -23),
    'clap': ([P + 'Slapstick*.wav', M2 + 'spoons_fun.wav'], 0.5, -18),
    'cowbell': ([P + 'Cowbell1_Hit_v2_rr1_Sum.wav', P + 'Cowbell1_Hit_v2_rr2_Sum.wav'], 0.6, -19),
    'crash': ([P + 'cymbal-crash1_mf*.wav'], 3.0, -19),
    'splash': ([P + 'cymbal-crashshort*.wav'], 1.2, -19),
    'swell': ([P + 'susCymb1-cresc-Median*.wav'], 3.5, -21),
    'gong': ([P + 'gongHit_mf.wav'], 5.0, -18),
    'bells': ([P + 'BellTree_Stroke1_v1_Sum.wav', P + 'BellTree_Stroke3_v1_Sum.wav'], 2.6, -24),
    'sleigh': ([P + 'Sleighbells_Hit_v1_rr1_Sum.wav', M2 + 'sleighbell1_hit_1.wav', M2 + 'sleighbell2_hit_1.wav'], 0.6, -22),
    'jingle': ([M2 + 'sleighbell1_shake1.wav'], 1.6, -22),
    'ratchet': ([P + 'Ratchet1-Fast*.wav'], 1.0, -20),
    'guiro': ([P + 'Guiro-Fast_v1_Sum.wav', P + 'Guiro-Slow_v1_Sum.wav'], 0.8, -21),
    'anvil': ([P + 'Anvil_Hit1_v2_Sum.wav'], 1.6, -21),
    'smash': ([M1 + f'glass_break{i}.wav' for i in (2, 4, 6)], 1.8, -19),
    'bubbles': ([M1 + 'bubbles.wav', M1 + 'bubbles2.wav', M1 + 'bubbles4.wav'], 2.2, -20),
    'thunder': ([P + 'bassdrum_rub1*.wav', P + 'gongscrape_mf.wav'], 3.0, -16),
    'zap': ([P + 'zap1_v1*.wav', P + 'zap2_v1*.wav', P + 'zap3_v1*.wav'], 1.0, -20),
    'alien': ([M1 + 'alien1.wav', M1 + 'alien4.wav', M1 + 'alien5.wav'], 2.0, -21),
    'timproll': ([P + 'Timpani/Rolls/Timpani3_Roll_v3_rr1_Sum.wav'], 3.2, -17),
    'spoons': ([M2 + 'spoons_fun.wav'], 2.0, -20),
    'bow': ([P + 'susCymb1-bow-1.wav'], 4.0, -23),
}

def note_of(name):
    m = re.search(r'(?<![A-Za-z])([A-G])(#|b)?(-?\d)(?!\d)', name)
    if not m: return None
    return NAMES[m[1]] + (1 if m[2] == '#' else -1 if m[2] == 'b' else 0) + 12 * (int(m[3]) + 1)

def read(path):
    x, r = sf.read(path, always_2d=True)
    x = x.mean(1)
    if r != RATE:
        g = np.gcd(r, RATE); x = resample_poly(x, RATE // g, r // g)
    return x

def trim(x, seconds):
    e = np.sqrt(np.convolve(x * x, np.ones(256) / 256, 'same')); top = e.max()
    a = int(np.argmax(e > top * 0.04))
    # Back up to where it really begins, so hits stay sharp.
    a = max(0, a - 60)
    x = x[a:a + int(seconds * RATE)].copy()
    x[:40] *= np.linspace(0, 1, 40)
    return x

def pitch(x, guess, octaves=(-24, -12, 0, 12, 24)):
    """Fundamental near a guess (whole octaves may be off), in fractional MIDI."""
    seg = x[int(0.06 * RATE):int(0.9 * RATE)]
    n = 1 << 17; S = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), n)); S = S / S.max()
    f = lambda m: 440 * 2 ** ((m - 69) / 12) * n / RATE
    best = (-9, guess)
    for o in octaves:
        for c in np.arange(-0.7, 0.71, 0.02):
            m = guess + o + c; k = f(m)
            if k * 1.5 > len(S) or m < 20: continue
            peak = lambda h: S[max(0, int(k * h) - 2):int(k * h) + 3].max() if k * h + 3 < len(S) else 0
            sc = sum(peak(h) / h ** 0.6 for h in (1, 2, 3, 4)) - 1.1 * peak(0.5) - 0.8 * peak(1.5) - (0 if o == 0 else 0.12)
            if sc > best[0]: best = (sc, m)
    return best[1]

def refine(x, m, harmonics):
    """To the cent, by listening to the overtones, which low notes have more of than fundamental."""
    seg = x[int(0.08 * RATE):int(1.1 * RATE)]
    n = 1 << 19; S = np.sqrt(np.abs(np.fft.rfft(seg * np.hanning(len(seg)), n)))
    c = np.arange(-60, 61); f = 440 * 2 ** ((m + c / 100 - 69) / 12) * n / RATE; sc = np.zeros(len(c))
    for h in range(1, harmonics + 1):
        k = f * h
        if k[-1] >= len(S) - 2: break
        sc += np.interp(k, np.arange(len(S)), S)
    return float(m + c[int(np.argmax(sc - np.abs(c) * sc.max() * 0.0008))] / 100)

def sweeten(x, m):
    """A glockenspiel close to a microphone is mostly clang. From across the room it is mostly note."""
    S = np.fft.rfft(x, 1 << 18); f = np.arange(len(S)) * RATE / (1 << 18) / (440 * 2 ** ((m - 69) / 12))
    return np.fft.irfft(S * (1 - 0.8 / (1 + np.exp(-(f - 2.3) * 9))), 1 << 18)[:len(x)]

def loop(x, f0):
    """A seam nobody hears: whole periods, best match, crossfaded."""
    per = RATE / f0; n = len(x); a = int(0.75 * RATE)
    if n < a + RATE: a = int(n * 0.35)
    fade = int(min(0.35 * RATE, (n - a) * 0.3))
    want = n - 200; best = (-9, a)
    ref = x[want - 2000:want]
    for s in range(a, min(a + int(per * 40) + 2000, want - int(0.8 * RATE)), max(1, int(per / 16))):
        w = x[s - 2000:s]
        c = float(np.dot(ref, w) / (np.linalg.norm(ref) * np.linalg.norm(w) + 1e-9))
        if c > best[0]: best = (c, s)
    s = best[1]; L = want - s
    fade = min(fade, s - 200, L - 200); y = x[:want].copy()
    t = np.linspace(0, 1, fade); rho = np.clip(best[0], 0, 1)
    g = np.sqrt(t * t + (1 - t) ** 2 + 2 * rho * t * (1 - t))
    y[want - fade:want] = (x[want - fade:want] * (1 - t) + x[s - fade:s] * t) / np.maximum(g, 0.6)
    return y, s / RATE, want / RATE, best[0]

def level(x, db):
    e = np.sqrt(np.convolve(x * x, np.ones(4410) / 4410, 'same')).max()
    x = x * (10 ** (db / 20) / (e + 1e-9)); p = np.abs(x).max()
    return x * (0.97 / p) if p > 0.97 else x

def tuned(a):
    lib, name = a
    pack, globs, seconds, looped, want, db = TUNED[name]
    files = []
    for g in ([globs] if isinstance(globs, str) else globs):
        for f in sorted(lib.glob(g)):
            if f.suffix != '.wav': continue
            m = note_of(f.name)
            if name == 'organ': m = 36 + int(f.name.split('_')[2]) - 122
            if name == 'piano': m = min(108, 21 + 2 * int(f.stem.split('_')[-1]))
            files.append((m, f))
    out = []; seen = []
    for m, f in files:
        x = trim(read(f), seconds)
        if len(x) < 0.2 * RATE: continue
        if m is None: m = {'Timpani1': 38, 'Timpani2': 41, 'Timpani3': 45, 'Timpani4': 48, 'Timpani5': 52}.get(f.name.split('_')[0], 60)
        if name == 'timpani':
            S = np.abs(np.fft.rfft(x[4000:60000] * np.hanning(len(x[4000:60000])), 1 << 18)); k = int(65 * (1 << 18) / RATE)
            p = 69 + 12 * np.log2((k + np.argmax(S[k:int(200 * (1 << 18) / RATE)])) * RATE / (1 << 18) / 440)
        elif name == 'tubular': p = m
        else: p = pitch(x, m)
        seen.append((f.name, m, round(p, 2)))
        out.append((p, x, f.name))
    # The library names its octaves differently per instrument, but consistently within one.
    off = [round((p - m) / 12) * 12 for _, m, p in seen]; usual = max(set(off), key=off.count)
    if name not in ('timpani', 'tubular'):
        for i, (f, m, p) in enumerate(seen):
            if off[i] != usual: p = pitch(out[i][1], m, (usual,)); seen[i] = (f, m, round(p, 2)); out[i] = (p, *out[i][1:])
    ring = name in ('marimba', 'xylo', 'glock', 'timpani', 'tubular')
    if name != 'tubular': out = [(refine(x, p, 1 if ring else 12 if p < 55 else 6), x, f) for p, x, f in out]
    if name == 'glock': out = [(p, sweeten(x, p), f) for p, x, f in out]
    # Nearest recording to each note we want, each used once.
    if want:
        keep = {}
        for w in want:
            i = min(range(len(out)), key=lambda i: abs(out[i][0] - w)); keep[i] = 1
        out = [out[i] for i in sorted(keep, key=lambda i: out[i][0])]
    else:
        out.sort(key=lambda o: o[0]); k = max(1, len(out) // 7); out = out[::k]
    notes = []
    for p, x, f in out:
        q = {'n': round(float(p), 2)}
        if looped:
            x, s, e, c = loop(x, 440 * 2 ** ((p - 69) / 12)); q['l'] = [round(s, 4), round(e, 4)]; q['c'] = round(c, 2)
        else:
            k = int(min(len(x) * 0.4, 0.6 * RATE)); x[-k:] *= np.linspace(1, 0, k) ** 2
        notes.append((q, level(x, db)))
    return name, pack, notes, seen

def hits(a):
    lib, name = a
    globs, seconds, db = HITS[name]; notes = []
    for g in globs:
        for f in sorted(lib.glob(g))[:2]:
            x = trim(read(f), seconds); k = int(len(x) * 0.35); x[-k:] *= np.linspace(1, 0, k) ** 1.5
            notes.append(({}, level(x, db)))
    return name, 'drums', notes[:4], []

def write(pack, rows, bank):
    head = np.zeros(int(0.3 * RATE)); c = int(0.05 * RATE); head[c:c + 12] = 0.9; head[c + 12:c + 24] = -0.9
    parts, at = [head], len(head)
    for name, notes in rows:
        bank[name] = {'pack': pack, 'notes': []}
        for q, x in notes:
            e = {**{k: v for k, v in q.items() if k != 'c'}, 't': round(at / RATE, 4), 'd': round(len(x) / RATE, 3)}
            bank[name]['notes'].append(e); gap = np.zeros(int(0.06 * RATE)); parts += [x, gap]; at += len(x) + len(gap)
    y = np.concatenate(parts); OUT.mkdir(parents=True, exist_ok=True)
    p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', str(OUT / f'{pack}.mp3')], input=y.astype(np.float32).tobytes())
    if p.returncode: raise SystemExit('ffmpeg failed')
    print(f'{pack}: {at / RATE:.0f} s, {(OUT / f"{pack}.mp3").stat().st_size / 1e6:.2f} MB')

if __name__ == '__main__':
    lib = Path(sys.argv[1]); only = sys.argv[2:]
    rows, says = {}, []
    with ProcessPoolExecutor(3) as ex:
        a = ex.map(tuned, [(lib, n) for n in TUNED if not only or TUNED[n][0] in only])
        b = ex.map(hits, [(lib, n) for n in HITS]) if not only or 'drums' in only else []
        for name, pack, notes, seen in [*a, *b]:
            if not notes: print('NOTHING FOR', name); continue
            rows.setdefault(pack, []).append((name, notes)); says.append((name, [q for q, _ in notes], seen))
    p = ROOT / 'src/audio/bank.json'; bank = json.loads(p.read_text()) if p.exists() else {}
    for pack, r in rows.items(): write(pack, r, bank)
    p.write_text(json.dumps(bank, separators=(',', ':')))
    for name, qs, seen in says:
        print(name, [q.get('n') for q in qs], 'loops' if any('l' in q for q in qs) else '', [q['c'] for q in qs if 'c' in q])
        off = [round(p - m) for _, m, p in seen if m]
        if len(set(off)) > 1: print('   octaves disagree:', [(f, m, p) for (f, m, p), o in zip(seen, off) if o != max(set(off), key=off.count)][:6])
