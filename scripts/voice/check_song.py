"""Is it in tune, in time, and can you make out the words?"""
import json, sys
import numpy as np
from common import CACHE
from sing import FP, PRE, RATE, BEAT, OUT
import soundfile as sf, pyworld as pw
for name in sys.argv[1:]:
    x, _ = sf.read(OUT / f'{name}.wav'); meta = json.loads((OUT / f'{name}.json').read_text())
    f0, t = pw.harvest(x, RATE, f0_floor=55, f0_ceil=1100, frame_period=FP * 1000)
    off = []
    for n in meta['notes']:
        a, b = PRE + n['at'] * BEAT + 0.12, PRE + (n['at'] + n['len']) * BEAT - 0.12
        seg = f0[int(a / FP):max(int(a / FP) + 6, int(b / FP))]; seg = seg[seg > 0]
        off.append('--' if len(seg) < 4 else f"{100 * (12 * np.log2(np.median(seg) / 440) + 69 - n['note']):+.0f}c")
    env = np.sqrt(np.convolve(x * x, np.ones(882) / 882, 'same'))
    on = [f"{1000 * (np.argmax(np.gradient(env[int((PRE + n['at'] * BEAT - .12) * RATE):int((PRE + n['at'] * BEAT + .12) * RATE)][::44])) * 44 / RATE - .12):+.0f}" for n in meta['notes']]
    heard = ''
    try:
        sys.path.insert(0, __import__('os').environ.get('EARS', '.')); from whisp import words
        heard = ' '.join(w[0] for w in words(str(OUT / f'{name}.wav')))
    except ImportError: pass
    print(f"{name:14s} {len(x)/RATE:.1f}s peak {np.abs(x).max():.2f} | {' '.join(off)} | onsets ms {' '.join(on)} | heard: {heard}")
