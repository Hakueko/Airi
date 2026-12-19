"""Airi's own lo-fi album: 50 original tracks, composed from scratch by code (no samples, no existing melodies).
Each track gets its own key, tempo, swing, chord progression, instruments, melody and texture, with an intro,
a groove, a melody section and an outro. Written to bot/assets/radio/music/ at 3 volume levels, and added to
tracks.json (credited "by Airi") for the radio's 🎧 Lo-fi music station.
python3 lofi_album.py [first last]   (track numbers 1-50; default all)"""
import json, os, subprocess, sys, wave
import numpy as np
from scipy.signal import lfilter, butter

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'bot', 'assets', 'radio', 'music')

TITLES = [
    'Oat Milk Morning', 'Window Seat', 'Steam on the Glass', 'Slow Pour', 'Cinnamon Hours', 'Paper Cup Daydream', 'Late Bus Home',
    'Corner Table', 'Honey & Rain', 'Sunday Crema', 'Foam Hearts', 'Library Lights', 'Two Sugars', 'Warm Hands', 'Night Shift Barista',
    'Fogged Lenses', 'Puddle Steps', 'Quiet Counter', 'Moonlit Kettle', 'Biscuit Crumbs', 'Last Order', 'Little Rooftop',
    'Notebook Margins', 'Blanket Weather', 'Chalkboard Menu', 'Soft Rewind', 'Pastry Case Glow', 'Tram Window', 'Mug Rings',
    'Snowy Doorbell', 'Afternoon Nap', 'Lantern Street', 'Spilled Stars', 'Matcha Cloud', 'Cassette Garden', 'Rain Check',
    'Sleepy Grinder', 'Marigold Café', 'Velvet Couch', 'Early Shift', 'Sugar Cube Waltz', 'Porch Light', 'Drizzle Diary',
    'Warm Radiator', 'Closing Time Lights', 'Fern & Feather', 'Pillow Fort', 'Orange Peel Sky', 'Hazelnut Haze', 'See You Tomorrow',
]

# chord progressions as (root offset from the key, chord type) per bar
PROGS = [
    [(2, 'm9'), (7, '13'), (0, 'maj9'), (0, 'maj9')],          # ii – V – I
    [(0, 'maj7'), (9, 'm7'), (2, 'm9'), (7, '9')],             # I – vi – ii – V
    [(5, 'maj7'), (4, 'm7'), (9, 'm9'), (0, 'maj7')],          # IV – iii – vi – I
    [(0, 'm9'), (5, 'm7'), (10, '9'), (3, 'maj7')],            # i – iv – VII – III (minor)
    [(0, 'm7'), (8, 'maj7'), (3, 'maj7'), (10, '7')],          # i – VI – III – VII
    [(5, 'maj9'), (7, '9'), (4, 'm7'), (9, 'm9')],             # IV – V – iii – vi
    [(0, 'maj9'), (5, 'maj7'), (0, 'maj9'), (5, 'maj7')],      # I – IV floating
    [(9, 'm9'), (5, 'maj7'), (0, 'maj7'), (7, '9')],           # vi – IV – I – V
    [(2, 'm7'), (4, 'm7'), (5, 'maj7'), (7, '13')],            # ii – iii – IV – V
    [(0, 'm9'), (10, '9'), (8, 'maj7'), (7, '7')],             # minor descending
]
CHORD = {'maj7': [0, 4, 7, 11], 'maj9': [0, 4, 7, 11, 14], 'm7': [0, 3, 7, 10], 'm9': [0, 3, 7, 10, 14],
         '7': [0, 4, 7, 10], '9': [0, 4, 10, 14], '13': [0, 4, 10, 14, 21]}
MINOR_PROGS = {3, 4, 9}
BASS_PATS = [[(0, 1.5), (2.5, 1)], [(0, 2), (2, 1.5)], [(0, 1), (1.5, 0.5), (2.5, 1.2)]]
SCALE_MAJ = [0, 2, 4, 7, 9]   # pentatonic for melodies
SCALE_MIN = [0, 3, 5, 7, 10]

hz = lambda m: 440.0 * 2 ** ((m - 69) / 12)


# ---------------- instruments (each returns a mono note) ----------------
def env_adsr(n, a, d, s, r, sustain_len):
    t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4)))
    rel = t > sustain_len
    e[rel] *= np.exp(-(t[rel] - sustain_len) / max(r, 1e-4))
    return e


def rhodes(f, dur, vel):
    n = int((dur + 1.2) * SR); t = np.arange(n) / SR
    idx = 1.6 * np.exp(-t * 5) + 0.25
    w = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * t))
    w += 0.12 * np.sin(2 * np.pi * f * 14 * t) * np.exp(-t * 30)  # the tine
    w *= 1 + 0.08 * np.sin(2 * np.pi * 4.8 * t)                      # tremolo
    return w * env_adsr(n, 0.005, 1.6, 0.25, 0.35, dur) * vel


def piano(f, dur, vel):
    n = int((dur + 1.4) * SR); t = np.arange(n) / SR
    w = np.zeros(n)
    for h, (amp, dec) in enumerate([(1, 1.1), (0.45, 1.8), (0.22, 2.6), (0.1, 3.5), (0.05, 5)], start=1):
        w += amp * np.sin(2 * np.pi * f * h * (1 + 0.0004 * h * h) * t) * np.exp(-t * dec)
    return w * env_adsr(n, 0.004, 3, 0.6, 0.3, dur) * vel * 0.7


def pluck(f, dur, vel):
    n = int((dur + 0.8) * SR); t = np.arange(n) / SR
    w = np.zeros(n)
    for h in range(1, 9):
        w += (1 / h) * np.sin(2 * np.pi * f * h * t) * np.exp(-t * (2.5 + h * 1.6))
    return w * env_adsr(n, 0.002, 2, 0.5, 0.15, dur) * vel * 0.8


def vibes(f, dur, vel):
    n = int((dur + 1.6) * SR); t = np.arange(n) / SR
    w = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 6)
    w *= 1 + 0.2 * np.sin(2 * np.pi * 5.5 * t)
    return w * np.exp(-t * 1.4) * np.minimum(1, t / 0.003) * vel * 0.7


def flute(f, dur, vel, rs):
    n = int((dur + 0.3) * SR); t = np.arange(n) / SR
    vib = 1 + 0.006 * np.sin(2 * np.pi * 5 * t) * np.minimum(1, t / 0.4)
    w = np.sin(2 * np.pi * f * np.cumsum(vib) / SR) + 0.15 * np.sin(4 * np.pi * f * np.cumsum(vib) / SR)
    breath = lfilter(*butter(2, [1500 / (SR / 2), 6000 / (SR / 2)], 'band'), rs.normal(0, 1, n)) * 0.08
    return (w + breath) * env_adsr(n, 0.08, 0.4, 0.8, 0.12, dur) * vel * 0.55


def pad(f, dur, vel):
    n = int((dur + 1.5) * SR); t = np.arange(n) / SR
    w = sum(np.sin(2 * np.pi * f * d * t) for d in (0.997, 1.0, 1.004)) / 3
    w += 0.3 * sum(np.sin(2 * np.pi * f * 2 * d * t) for d in (0.998, 1.003)) / 2
    return w * env_adsr(n, 0.6, 1, 0.8, 1.0, dur) * vel * 0.5


INSTR = {'rhodes': rhodes, 'piano': piano, 'pluck': pluck, 'pad': pad}
LEADS = ['piano', 'vibes', 'pluck', 'flute', 'rhodes']


# ---------------- a track ----------------
def compose(no):
    rs = np.random.RandomState(1000 + no)
    key = int(rs.randint(0, 12))
    bpm = int(rs.choice([64, 66, 68, 70, 72, 74, 76, 78, 80, 82, 85, 88]))
    beat = 60 / bpm; bar = 4 * beat
    swing = rs.uniform(0.04, 0.16)
    prog_i = int(rs.randint(0, len(PROGS))); prog = PROGS[prog_i]
    minor = prog_i in MINOR_PROGS
    scale = SCALE_MIN if minor else SCALE_MAJ
    chord_ins = rs.choice(['rhodes', 'rhodes', 'piano', 'pluck', 'pad'])
    lead_ins = rs.choice(LEADS)
    drums = rs.uniform() > 0.12        # a few gentle tracks without drums
    brushes = rs.uniform() > 0.55
    rain = rs.uniform() > 0.7
    bars = int(round(120 / bar / 4)) * 4 or 16  # about 2 minutes, in whole phrases
    total = bars * bar + 3
    N = int(total * SR)
    L = np.zeros(N); R = np.zeros(N)
    base = 48 + key if key < 7 else 36 + key  # chord register

    def put(sig, t0, pan=0.0, gain=1.0):
        a = int(t0 * SR)
        if a >= N: return
        s = sig[:N - a] * gain
        L[a:a + len(s)] += s * np.sqrt(0.5 * (1 - pan)); R[a:a + len(s)] += s * np.sqrt(0.5 * (1 + pan))

    sw = lambda pos: pos * beat + (swing * beat if (round(pos * 2) % 2 == 1) else 0)  # swung eighths

    # sections: intro (chords only) · groove · melody A · melody B · groove · outro
    q = bars // 4
    section = lambda b: 'intro' if b < max(2, q // 2) else 'outro' if b >= bars - max(2, q // 2) else ('mel' if (b // 4) % 3 != 0 else 'groove')

    # a melody motif (2 bars), varied through the track
    motif = []
    pos = 0.0
    while pos < 8:
        dur = rs.choice([0.5, 0.5, 1, 1, 1.5, 2]); rest = rs.uniform() < 0.28
        deg = int(rs.randint(0, len(scale))); octv = int(rs.choice([0, 0, 12]))
        if not rest: motif.append((pos, deg, octv, dur))
        pos += dur
    motif2 = [(p, (d + int(rs.choice([-1, 1, 2]))) % len(scale), o, du) for (p, d, o, du) in motif]

    lead_fn = (lambda f, d, v: flute(f, d, v, rs)) if lead_ins == 'flute' else {'vibes': vibes, **INSTR}[lead_ins]
    chord_fn = INSTR[chord_ins]
    comp = rs.choice(['hold', 'pulse', 'arp'])

    for b in range(bars):
        t0 = 1.0 + b * bar
        root, kind = prog[b % len(prog)]
        sec = section(b)
        notes = [base + root + i for i in CHORD[kind]]
        notes = [n - 12 if n > base + 19 else n for n in notes]
        vel = 0.10 if sec in ('intro', 'outro') else 0.13
        # chords
        if comp == 'hold' or sec == 'intro':
            for k, n in enumerate(notes): put(chord_fn(hz(n), bar * 0.95, vel), t0 + 0.015 * k + rs.uniform(0, 0.01), (k - 2) * 0.2)
        elif comp == 'pulse':
            for p in (0, 1.5, 2.5):
                for k, n in enumerate(notes): put(chord_fn(hz(n), beat * 0.9, vel * 0.8), t0 + sw(p) + 0.012 * k, (k - 2) * 0.2)
        else:
            for k in range(8):
                n = notes[[0, 2, 1, 3, 2, 1, 3, 2][k] % len(notes)] + 12 * (k // 6)
                put(chord_fn(hz(n), beat * 0.8, vel * 0.9), t0 + sw(k / 2), (k % 3 - 1) * 0.3)
        # bass
        if sec != 'intro':
            r0 = 36 + (key + root) % 12
            if b % 4 == 0 or 'pat' not in dir(): pat = BASS_PATS[int(rs.randint(0, len(BASS_PATS)))]
            for p, d in pat:
                n = int((d + 0.3) * SR); t = np.arange(n) / SR
                put(np.sin(2 * np.pi * hz(r0) * t) * np.exp(-t * 1.6) * np.minimum(1, t / 0.01) * np.minimum(1, (d - t + 0.3) / 0.08).clip(0, 1) * 0.42, t0 + sw(p))
        # drums
        if drums and sec not in ('intro', 'outro'):
            kicks = [0, 2.5] if b % 2 == 0 else [0, 1.75, 2.5]
            for p in kicks:
                n = int(0.32 * SR); t = np.arange(n) / SR
                put(np.sin(2 * np.pi * (46 + 70 * np.exp(-t * 28)) * t) * np.exp(-t * 9) * 0.55, t0 + sw(p))
            for p in (1, 3):
                n = int(0.3 * SR); t = np.arange(n) / SR
                if brushes: s = lfilter(*butter(2, [900 / (SR / 2), 5000 / (SR / 2)], 'band'), rs.normal(0, 1, n)) * np.exp(-t * 10) * 0.32
                else: s = (lfilter(*butter(2, [1200 / (SR / 2), 7000 / (SR / 2)], 'band'), rs.normal(0, 1, n)) * 0.6 + np.sin(2 * np.pi * 190 * t) * 0.4) * np.exp(-t * 22) * 0.3
                put(s, t0 + sw(p) + 0.01, 0.1)
            for k in range(8):
                n = int(0.05 * SR); t = np.arange(n) / SR
                put(np.diff(rs.uniform(-1, 1, n + 1)) * np.exp(-t * 80) * (0.05 if k % 2 else 0.08) * rs.uniform(0.7, 1), t0 + sw(k / 2), 0.35)
        # melody
        if sec == 'mel':
            m = motif if (b // 2) % 2 == 0 else motif2
            half = (b % 2) * 4
            for (p, d, o, du) in m:
                if half <= p < half + 4:
                    deg = scale[d]
                    put(lead_fn(hz(60 + key + deg + o if key < 7 else 48 + key + deg + o + 12), du * beat * 0.95, 0.10), t0 + sw(p - half), 0.25)

    # texture: vinyl crackle, a little rain sometimes, tape hiss
    crack = np.zeros(N); idx = rs.randint(0, N, int(total * 10)); crack[idx] = rs.uniform(-0.25, 0.25, len(idx))
    crack = np.convolve(crack, [0.5, 1, 0.5], 'same')
    hiss = lfilter(*butter(1, 6000 / (SR / 2), 'high'), rs.normal(0, 0.006, N))
    L += crack + hiss; R += crack + hiss
    if rain:
        rr = lfilter(*butter(2, [500 / (SR / 2), 8000 / (SR / 2)], 'band'), rs.normal(0, 1, N)) * 0.05
        L += rr; R += np.roll(rr, 2000)
    # warm low-pass and a gentle tape wobble
    b_, a_ = butter(2, rs.uniform(5200, 7500) / (SR / 2), 'low')
    L = lfilter(b_, a_, L); R = lfilter(b_, a_, R)
    tt = np.arange(N) / SR
    wob = (0.0009 * np.sin(2 * np.pi * 0.45 * tt) + 0.0004 * np.sin(2 * np.pi * 3.1 * tt)) * SR
    idx = np.clip(np.arange(N) - 40 - wob, 0, N - 1)
    L = np.interp(idx, np.arange(N), L); R = np.interp(idx, np.arange(N), R)
    # fade in/out
    fi, fo = int(1.2 * SR), int(4 * SR)
    for ch in (L, R): ch[:fi] *= np.linspace(0, 1, fi); ch[-fo:] *= np.linspace(1, 0, fo) ** 1.5
    st = np.stack([L, R], 1)
    st = np.tanh(st * 1.5) / 1.5
    st /= max(1e-6, np.abs(st).max()) / 0.9
    meta = {'key': int(key), 'bpm': bpm, 'minor': minor, 'chords': str(chord_ins), 'lead': str(lead_ins), 'drums': bool(drums), 'rain': bool(rain), 'seconds': round(total)}
    return st, meta


def save(no, st, meta):
    os.makedirs(OUT, exist_ok=True)
    tid = f'airi_{no:02d}'
    tmp = f'/tmp/lofi_{no:02d}.wav'
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32000).astype(np.int16).tobytes())
    for lvl, db in ((1, -12), (2, -6), (3, 0)):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-af', f'loudnorm=I=-19:TP=-1.5:LRA=8,volume={db}dB', '-c:a', 'libopus', '-b:a', '32k',
                        '-ar', '48000', '-ac', '2', '-application', 'audio', '-f', 'ogg', os.path.join(OUT, f'{tid}_{lvl}.ogg')], check=True)
    return {'id': tid, 'title': TITLES[no - 1], 'artist': 'Airi', 'license': 'original, made for Airi', 'link': '', **{'meta': meta}}


if __name__ == '__main__':
    a, b = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1, 50)
    done = []
    for no in range(a, b + 1):
        st, meta = compose(no)
        done.append(save(no, st, meta)); print(no, TITLES[no - 1], meta, flush=True)
    part = os.path.join(OUT, f'.part_{a}_{b}.json')
    json.dump(done, open(part, 'w'), ensure_ascii=False)
