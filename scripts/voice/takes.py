"""Ask each singer for several sung readings of their line. Cached; run again any time."""
import json, sys
from concurrent.futures import ThreadPoolExecutor
from common import CACHE, CAST, speak

LINES = {
    'bram': ('B', 'Good morning, little world', '[singing, warm old baritone, slow lullaby]'),
    'lagoon': ('L', 'Good morning, sleepy sea', '[singing, dreamy, slow lullaby]'),
    'honey': ('H', 'Good morning, gorgeous me', '[singing, big band diva, slow, showing off]'),
    'frost': ('F', 'Morning', '[singing, very deep, long held notes]'),
    'rose': ('R', 'And if the night was long, and you were all alone', '[singing, soprano, slow ballad, longing]'),
    'mo': ('M', 'So was I', '[singing softly, shy, slow, long held notes]'),
}
ALL = 'Good morning, we\'re home'
# Her last word is one letter long, and stretching it turns it into a different one.
MO = ['{tag} ♪ So... was... I ♪', '[singing] Soooo wuzz eyyye', '[sings slowly, sadly] So... was... I.', '{tag} ♪ Sooo was eye ♪']
STYLES = ['{tag} ♪ {text} ♪', '{tag} {long}...', '[sings slowly, holding each note] ♪ {long} ♪', '{tag} ♪ {long} ♪']

def stretch(t):
    for a, b in [('Good', 'Gooood'), ('morning', 'mooorning'), ('Morning', 'Moooorniiing'), ('little', 'liittle'), ('world', 'wooorld'), ('sleepy', 'sleeepy'), ('sea', 'seeea'), ('gorgeous', 'gooorgeous'), (' me', ' meee'),
                 ('night', 'niiight'), ('long', 'looong'), (' all', ' aaall'), ('alone', 'alooone'), ('So was I', 'Sooo... was... I...'), ('home', 'hooome'), ('we\'re', 'weee\'re')]:
        t = t.replace(a, b)
    return t

def jobs():
    for who, (c, text, tag) in LINES.items():
        for part, t in [('solo', text), ('all', ALL)]:
            for s, style in enumerate(MO if who == 'mo' and part == 'solo' else STYLES):
                for seed in range(2):
                    yield dict(who=who, cast=c, part=part, text=t, say=style.format(tag=tag, text=t, long=stretch(t)), seed=seed, style=s)

if __name__ == '__main__':
    todo = list(jobs())
    def go(j):
        try:
            j['file'] = speak(j['say'], CAST[j['cast']]['voice'], settings={'stability': 0.0 if j['style'] % 2 == 0 else 0.5, 'similarity_boost': 0.8}, seed=10 + j['seed']).name
        except Exception as e:
            j['error'] = str(e)[:200]
        return j
    with ThreadPoolExecutor(4) as ex:
        done = list(ex.map(go, todo))
    (CACHE / 'sung.json').write_text(json.dumps(done))
    print(sum('file' in d for d in done), 'takes', [d['error'] for d in done if 'error' in d][:3])
