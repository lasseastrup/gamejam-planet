"""Pack the singers: public/audio/choir.mp3 (animals, oohs) and public/audio/sung.mp3 (the song), plus their lips."""
import json, subprocess, sys, warnings
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import soundfile as sf
warnings.filterwarnings('ignore')
from common import ROOT
from animals import CALLS, tune
from sing import OUT, PRE, RATE

# Which of the two best readings we liked, after measuring them.
TAKE = {'bram-solo': 1, 'rose-solo': 1, 'mo-all': 1, 'bram-all': 0, 'frost-solo': 0}
sys.path.insert(0, str(ROOT / 'scripts/audio'))
from pack import level, loop, write

if __name__ == '__main__':
    p = ROOT / 'src/audio/bank.json'; bank = json.loads(p.read_text())
    with ProcessPoolExecutor(3) as ex: made = dict(ex.map(tune, CALLS))
    rows = []
    for n, notes in made.items():
        out = []
        for m, y, *_ in notes:
            q = {'n': m}
            if n in ('ooh', 'aah', 'hum') and len(y) > 1.4 * RATE:
                y, a, b, c = loop(y, 440 * 2 ** ((m - 69) / 12)); q['l'] = [round(a, 4), round(b, 4)]
            out.append((q, level(y, -19)))
        rows.append((n, out))
    write('choir', rows, bank)
    sung, rows = {}, []
    for who in ('bram', 'lagoon', 'honey', 'frost', 'rose', 'mo'):
        for part in ('solo', 'all'):
            for key in ('', 'e'):
                f = f"{who}-{part}-{TAKE.get(f'{who}-{part}', 0)}{key}"
                y, _ = sf.read(OUT / f'{f}.wav'); meta = json.loads((OUT / f'{f}.json').read_text())
                name = f'{who}-{part}{key}'; rows.append((name, [({}, level(y, -16 if part == 'solo' else -18))]))
                if not key: sung[f'{who}-{part}'] = [v for k in meta['lips'] for v in k]
    write('sung', rows, bank)
    p.write_text(json.dumps(bank, separators=(',', ':')))
    (ROOT / 'src/audio/sung.json').write_text(json.dumps(dict(pre=PRE, lips=sung), separators=(',', ':')))
