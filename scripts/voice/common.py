"""Shared by the voice tools. Needs numpy, scipy, soundfile, pyworld and ffmpeg."""
import base64, hashlib, json, os, pathlib, subprocess, time, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
CACHE = pathlib.Path(os.environ.get('VOICE_CACHE', ROOT / 'scripts/voice/cache.local'))
CACHE.mkdir(parents=True, exist_ok=True)
KEY = os.environ.get('ELEVENLABS_API_KEY', 'none')

CAST = {
    'M': dict(voice='ThT5KcBeYPX3keUQqHPh'),
    'B': dict(voice='JBFqnCBsd6RMkjVDRZzb'),
    'L': dict(voice='pFZP5JQG7iQjIQuC4Bku'),
    'H': dict(voice='oWAxZDx7w5VEj9dCyTzz'),
    'F': dict(voice='nPczCjzI2devNBz1zQrb', shift=-3.0, formant=0.90, speed=0.94),
    'R': dict(voice='jsCqWAovK2LkecY7zXl4'),
    'A': dict(voice='EXAVITQu4vr4xnSDxMaL', shift=-1.0, formant=0.97, speed=0.9),
    'G': dict(voice='pqHfZKP75CvOlQylNhV4', shift=-6.0, formant=0.80, speed=0.78),
}

def lines():
    out = []
    for raw in (ROOT / 'src/story/script.txt').read_text().splitlines():
        if not raw.strip() or raw.startswith('#'):
            continue
        p = [x.strip() for x in raw.split('|')]
        out.append(dict(id=p[0], who=p[1], mood=p[2], text=p[3], say=p[4] if len(p) > 4 and p[4] else p[3]))
    return out

def speak(text, voice, model='eleven_v3', settings=None, seed=1, take=0):
    """Returns the path of a cached mp3 for this reading."""
    body = {'text': text, 'model_id': model, 'seed': seed + take * 1000}
    if settings:
        body['voice_settings'] = settings
    name = hashlib.sha1(json.dumps([body, voice], sort_keys=True).encode()).hexdigest()[:16]
    path = CACHE / f'{name}.mp3'
    if path.exists():
        return path
    req = urllib.request.Request(
        f'https://api.elevenlabs.io/v1/text-to-speech/{voice}/with-timestamps?output_format=mp3_44100_128',
        data=json.dumps(body).encode(), headers={'xi-api-key': KEY, 'content-type': 'application/json'})
    for attempt in range(6):
        try:
            d = json.load(urllib.request.urlopen(req, timeout=120))
            break
        except urllib.error.HTTPError as e:
            message = e.read()[:200]
            if e.code != 429:
                raise RuntimeError(f'{e.code} {message}')
            time.sleep(2 + attempt * 3)
    else:
        raise RuntimeError('still busy')
    path.write_bytes(base64.b64decode(d['audio_base64']))
    path.with_suffix('.json').write_text(json.dumps(d.get('alignment')))
    return path

def load(path, rate=44100):
    import numpy as np
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(rate), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype='<f4').astype(float).copy()

def save_mp3(x, path, rate=44100, bitrate='80k', channels=1):
    import numpy as np
    pathlib.Path(path).parent.mkdir(parents=True, exist_ok=True)
    data = np.asarray(x, dtype='<f4').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(rate), '-ac', str(channels), '-i', '-', '-codec:a', 'libmp3lame', '-b:a', bitrate, '-map_metadata', '-1', str(path)], input=data, check=True)
