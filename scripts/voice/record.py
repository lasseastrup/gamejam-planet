"""Record every line in src/story/script.txt. Takes are cached, so only new or changed lines cost anything."""
import sys
from concurrent.futures import ThreadPoolExecutor
from common import CAST, lines, speak

RETAKES = {}
try:
    from retakes import RETAKES
except ImportError:
    pass

def take(l):
    return speak(l['say'], CAST[l['who']]['voice'], settings={'stability': 0.5, 'similarity_boost': 0.8}, take=RETAKES.get(l['id'], 0))

if __name__ == '__main__':
    todo = [l for l in lines() if len(sys.argv) < 2 or l['id'] in sys.argv[1:]]
    def go(l):
        try:
            return l['id'], take(l).name
        except Exception as e:
            return l['id'], f'FAILED {e}'
    with ThreadPoolExecutor(4) as ex:
        done = list(ex.map(go, todo))
    bad = [d for d in done if 'FAILED' in d[1]]
    print(len(done) - len(bad), 'recorded', bad)
