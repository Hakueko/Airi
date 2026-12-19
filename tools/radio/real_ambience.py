"""Airi's ambient stations from real recordings (no synthesis), as seamless loops in Ogg/Opus 192 kbps.

Sources: the open-source Moodist app (github.com/remvze/moodist, public/sounds), whose sounds are CC0 or under the
Pixabay Content License; both allow use inside an app without credit. Copy these files into tools/radio/real/
(they are not kept in git):
  rain/light-rain.mp3, rain/rain-on-window.mp3, nature/campfire.mp3, animals/crickets.mp3, animals/owl.mp3,
  nature/wind-in-trees.mp3, places/restaurant.mp3
python3 real_ambience.py [station ...] → bot/assets/radio/<station>.ogg  (cozy also needs lofi.ogg from make_radio.py)"""
import os, subprocess, sys, wave
import numpy as np

SR = 48000
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'real')
OUT = os.path.join(HERE, '..', '..', 'bot', 'assets', 'radio')


def load(name):
    """Decode at 48 kHz stereo with a high-quality resampler."""
    path = name if os.path.isabs(name) else os.path.join(SRC, name)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-af', 'aresample=48000:resampler=soxr:precision=28', '-ac', '2',
                          '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)
    return x


def trim(x, head=0.5, tail=0.5):
    return x[int(head * SR):len(x) - int(tail * SR)]


def loop(x, fade=5.0):
    """Make a recording loop without a seam: its end is crossfaded (equal power) into its start."""
    f = int(fade * SR); n = len(x) - f
    t = np.linspace(0, np.pi / 2, f)[:, None]
    out = x[:n].copy()
    out[:f] = x[:f] * np.sin(t) + x[n:] * np.cos(t)
    return out


def fit(x, n):
    """Repeat a seamless loop to exactly n samples."""
    return np.tile(x, (int(np.ceil(n / len(x))), 1))[:n]


def place(bed, clip, t, gain):
    i = int(t * SR) % len(bed)
    end = i + len(clip)
    if end <= len(bed): bed[i:end] += clip * gain
    else:
        cut = len(bed) - i; bed[i:] += clip[:cut] * gain; bed[:end - len(bed)] += clip[cut:] * gain


def rain():
    a = loop(trim(load('light-rain.mp3')))
    b = loop(trim(load('rain-on-window.mp3')))
    return a + fit(b, len(a)) * 0.35


def fire():
    return loop(trim(load('campfire.mp3')))


def night():
    c = loop(trim(load('crickets.mp3')))
    w = loop(trim(load('wind-in-trees.mp3')))
    bed = c + fit(w, len(c)) * 0.18
    owl = trim(load('owl.mp3'), 0.05, 0.05)
    f = np.minimum(1, np.minimum(np.arange(len(owl)), np.arange(len(owl))[::-1]) / (0.3 * SR))[:, None]
    L = len(bed) / SR
    for t in (L * 0.22, L * 0.71): place(bed, owl * f, t, 0.35)
    return bed


def cafe():
    return loop(trim(load('restaurant.mp3')))


def cozy():
    p = load(os.path.join(OUT, 'lofi.ogg'))  # Airi's piano (already a seamless loop)
    r = rain(); f = fire()
    n = len(p)
    return p + fit(r, n) * 0.4 + fit(f, n) * 0.3


def save(name, x, pre=''):
    x = x - x.mean(axis=0)
    os.makedirs(OUT, exist_ok=True)
    tmp = f'/tmp/real_{name}.wav'
    pk = np.abs(x).max()
    if pk > 0.99: x = x * (0.99 / pk)
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(3); w.setframerate(SR)  # 24-bit
        q = np.clip(x * 8388607, -8388608, 8388607).astype(np.int32)
        b = q.astype('<i4').view(np.uint8).reshape(-1, 4)[:, :3].tobytes()
        w.writeframes(b)
    out = os.path.join(OUT, f'{name}.ogg')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-af', pre + 'highpass=f=25,loudnorm=I=-21:TP=-3:LRA=11',
                    '-c:a', 'libopus', '-b:a', '192k', '-vbr', 'on', '-compression_level', '10', '-application', 'audio',
                    '-ar', '48000', '-ac', '2', '-f', 'ogg', out + '.tmp'], check=True)
    os.replace(out + '.tmp', out)
    print(name, round(len(x) / SR), 's', os.path.getsize(out) // 1024, 'KB', flush=True)


# crackles are sharp peaks: a gentle compressor so the fire is as loud as the others without clipping
PRE = {'fire': 'acompressor=threshold=-26dB:ratio=3:attack=1:release=60:knee=6,'}

if __name__ == '__main__':
    for k in sys.argv[1:] or ['rain', 'fire', 'night', 'cafe', 'cozy']:
        save(k, {'rain': rain, 'fire': fire, 'night': night, 'cafe': cafe, 'cozy': cozy}[k](), PRE.get(k, ''))
