"""Airi's café radio: original, seamless 2-minute loops made from scratch (no samples), encoded as Ogg/Opus
so the bot streams them as they are, without an audio encoder.
python3 make_radio.py → bot/assets/radio/{rain,lofi,cafe,cozy,fire,night}_{1,2,3}.ogg (quiet, medium, normal)"""
import os, subprocess, wave
import numpy as np

SR = 48000
BPM = 72
BAR = 4 * 60 / BPM            # 3.333 s
LEN = 36 * BAR                # 120 s, a whole number of bars so the music loops cleanly
N = int(round(LEN * SR))
TAIL = int(4 * SR)            # rendered past the end, then folded back in for a seamless loop
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'bot', 'assets', 'radio')
rs = np.random.RandomState(20261219)


def band(x, lo, hi):
    """Band-pass with an FFT (smooth edges)."""
    f = np.fft.rfft(x); fr = np.fft.rfftfreq(len(x), 1 / SR)
    g = np.clip((fr - lo * 0.7) / (lo * 0.3 + 1e-9), 0, 1) * np.clip((hi * 1.3 - fr) / (hi * 0.3), 0, 1)
    return np.fft.irfft(f * g, len(x))


def fold(st):
    """Make a loop: add the tail onto the start with a crossfade."""
    body, tail = st[:N].copy(), st[N:N + TAIL]
    fade = np.linspace(0, 1, TAIL)[:, None]
    body[:TAIL] = body[:TAIL] * fade + tail * (1 - fade)
    return body


def rain():
    T = N + TAIL
    L = band(rs.normal(0, 1, T), 400, 9000) * 0.22
    R = band(rs.normal(0, 1, T), 400, 9000) * 0.22
    slow = 0.85 + 0.15 * np.sin(np.arange(T) / SR * 2 * np.pi / 17)
    L *= slow; R *= slow
    low = band(rs.normal(0, 1, T), 60, 300) * 0.25  # a soft rumble
    L += low; R += low
    for _ in range(int(LEN * 7)):  # drops on the window
        a = rs.randint(0, T - 4000); n = rs.randint(600, 2400); t = np.arange(n) / SR
        f = rs.uniform(1800, 5200)
        d = np.sin(2 * np.pi * f * t * (1 - t * 3)) * np.exp(-t * rs.uniform(60, 140)) * rs.uniform(0.04, 0.12)
        p = rs.uniform(0, 1); L[a:a + n] += d * (1 - p); R[a:a + n] += d * p
    return np.stack([L, R], 1)


def lofi():
    T = N + TAIL
    L = np.zeros(T); R = np.zeros(T)
    hz = lambda m: 440 * 2 ** ((m - 69) / 12)
    beat = 60 / BPM

    def add(sig, start, pan=0.0):
        a = int(start * SR) % N
        for k in range(len(sig)):  # place, wrapping into the tail
            break
        end = min(T, a + len(sig)); s = sig[:end - a]
        L[a:end] += s * (1 - pan) * 0.7; R[a:end] += s * (1 + pan) * 0.7

    def key(m, dur, vol):
        n = int((dur + 1.4) * SR); t = np.arange(n) / SR; f = hz(m)
        w = np.sin(2 * np.pi * f * t) + 0.22 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 3) + 0.06 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t * 6)
        w *= 1 + 0.03 * np.sin(2 * np.pi * 4.2 * t)
        env = np.minimum(1, t / 0.012) * np.exp(-t * 1.0)
        cut = int(dur * SR); env[cut:] *= np.exp(-(t[cut:] - dur) * 5)
        return w * env * vol
    prog = [[53, 57, 60, 64, 67], [52, 55, 59, 62], [50, 53, 57, 60, 64], [48, 52, 55, 59],
            [46, 50, 53, 57], [45, 48, 52, 55], [50, 53, 57, 60], [43, 47, 50, 53, 57]]
    mel = [[(0, 72, 1.5), (2, 69, 1), (3, 67, 1)], [(0, 71, 2), (2.5, 67, 1.2)], [(0, 69, 1), (1, 72, 1), (2, 74, 1.5)], [(0.5, 71, 1), (2, 67, 2)],
           [(0, 70, 1), (1.5, 69, 1), (3, 65, 1)], [(0, 67, 2), (2, 64, 1.5)], [(0, 69, 1), (1, 72, 1.5), (3, 74, 0.8)], [(0, 71, 3)]]
    for b in range(36):
        t0 = b * BAR; ch = prog[b % 8]
        for k, m in enumerate(ch): add(key(m, BAR * 0.9, 0.055), t0 + 0.02 + k * 0.03, (k - 2) * 0.15)
        add(key(ch[0] - 12, beat * 1.8, 0.09), t0 + 2.5 * beat, -0.1)
        n = int(BAR * SR); t = np.arange(n) / SR
        add(np.sin(2 * np.pi * hz(ch[0] - 24) * t) * np.exp(-t * 0.9) * 0.15, t0)
        if b % 16 >= 4:  # the melody comes and goes
            for (bt, m, d) in mel[b % 8]: add(key(m + 12, d * beat, 0.03), t0 + bt * beat + 0.03, 0.25)
        for k in (0, 2.5):
            n = int(0.3 * SR); t = np.arange(n) / SR
            add(np.sin(2 * np.pi * (45 + 60 * np.exp(-t * 25)) * t) * np.exp(-t * 9) * 0.28, t0 + k * beat)
        for k in (1, 3):
            n = int(0.25 * SR); t = np.arange(n) / SR; w = np.convolve(rs.uniform(-1, 1, n), np.ones(6) / 6, 'same')
            add(w * np.exp(-t * 14) * 0.09, t0 + k * beat + 0.03)
        for k in range(8):
            n = int(0.06 * SR); t = np.arange(n) / SR; w = np.diff(rs.uniform(-1, 1, n + 1))
            add(w * np.exp(-t * 70) * (0.022 if k % 2 else 0.035), t0 + k * beat / 2 + (0.06 if k % 2 else 0), 0.3)
    crack = np.zeros(T); idx = rs.randint(0, T, int(LEN * 8)); crack[idx] = rs.uniform(-0.2, 0.2, len(idx))
    crack = np.convolve(crack, [0.6, 1, 0.4], 'same')
    L += crack; R += crack
    return np.stack([L, R], 1)


def cafe():
    T = N + TAIL
    # a room full of soft talk: band-limited noise with slow, voice-like swells (no real voices)
    st = []
    for side in range(2):
        x = np.zeros(T)
        for k in range(6):
            n = band(rs.normal(0, 1, T), 250 + k * 80, 1400 + k * 120)
            sw = band(rs.normal(0, 1, T), 0.3, 4) ; sw = (sw - sw.min()) / (sw.max() - sw.min() + 1e-9)
            x += n * (0.25 + 0.75 * sw) * 0.07
        st.append(x)
    L, R = st
    for _ in range(int(LEN * 0.6)):  # cups and spoons
        a = rs.randint(0, T - 20000); n = rs.randint(6000, 16000); t = np.arange(n) / SR
        f = rs.uniform(1800, 4200)
        d = (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 2.7 * t)) * np.exp(-t * rs.uniform(18, 40)) * rs.uniform(0.02, 0.06)
        p = rs.uniform(0.2, 0.8); L[a:a + n] += d * (1 - p); R[a:a + n] += d * p
    for _ in range(int(LEN / 40)):  # now and then the espresso machine, far away
        a = rs.randint(0, T - SR * 5); n = int(SR * rs.uniform(2.5, 4)); t = np.arange(n) / SR
        h = band(rs.normal(0, 1, n), 2000, 7000) * np.minimum(1, t / 0.3) * np.minimum(1, (t[-1] - t) / 0.5) * 0.05
        L[a:a + n] += h; R[a:a + n] += h * 0.8
    return np.stack([L, R], 1)


def fireplace():
    T = N + TAIL
    base = band(rs.normal(0, 1, T), 80, 900) * 0.18  # the soft roar of the fire
    L = base.copy(); R = np.roll(base, 900)
    for _ in range(int(LEN * 9)):  # crackles and pops
        a = rs.randint(0, T - 3000); n = rs.randint(80, 900); t = np.arange(n) / SR
        c = rs.normal(0, 1, n) * np.exp(-t * rs.uniform(200, 900)) * rs.uniform(0.05, 0.35)
        p = rs.uniform(0.1, 0.9); L[a:a + n] += c * (1 - p); R[a:a + n] += c * p
    for _ in range(int(LEN / 12)):  # a log settling now and then
        a = rs.randint(0, T - SR); n = int(SR * 0.4); t = np.arange(n) / SR
        th = band(rs.normal(0, 1, n), 60, 400) * np.exp(-t * 8) * 0.4; L[a:a + n] += th; R[a:a + n] += th
    return np.stack([L, R], 1)


def night():
    T = N + TAIL
    L = band(rs.normal(0, 1, T), 200, 2500) * 0.05; R = band(rs.normal(0, 1, T), 200, 2500) * 0.05  # a soft breeze
    for k in range(5):  # crickets, each with its own pitch, pace and place
        f = rs.uniform(3800, 5200); every = rs.uniform(0.6, 1.4); p = rs.uniform(0.1, 0.9); off = rs.uniform(0, 1)
        t0 = off
        while t0 < (T / SR) - 1:
            for c in range(3):
                a = int((t0 + c * 0.045) * SR); n = int(0.03 * SR); t = np.arange(n) / SR
                ch = np.sin(2 * np.pi * f * t) * np.sin(np.pi * t / 0.03) * 0.045
                L[a:a + n] += ch * (1 - p); R[a:a + n] += ch * p
            t0 += every * rs.uniform(0.8, 1.2)
    for _ in range(int(LEN / 25)):  # an owl, far away
        a = rs.randint(0, T - 2 * SR)
        for j, (d, fq) in enumerate(((0.35, 410), (0.6, 380))):
            n = int(d * SR); t = np.arange(n) / SR; s = np.sin(2 * np.pi * fq * t) * np.sin(np.pi * t / d) * 0.05
            b = a + int(j * 0.5 * SR); L[b:b + n] += s * 0.7; R[b:b + n] += s * 0.4
    return np.stack([L, R], 1)


def write(name, st, gain=1.0):
    st = fold(st) * gain
    st = np.tanh(st * 1.2) * 0.8
    st /= max(1e-6, np.abs(st).max()) / 0.85
    os.makedirs(OUT, exist_ok=True)
    tmp = f'/tmp/radio_{name}.wav'
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32000).astype(np.int16).tobytes())
    # three volume levels, ready to stream (the panel switches between them, nothing is re-encoded on the bot)
    for lvl, db in ((1, -12), (2, -6), (3, 0)):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-af', f'loudnorm=I=-22:TP=-2:LRA=8,volume={db}dB', '-c:a', 'libopus', '-b:a', '48k', '-ar', '48000', '-ac', '2',
                        '-application', 'audio', '-f', 'ogg', f'{OUT}/{name}_{lvl}.ogg'], check=True)
    print(name, sum(os.path.getsize(f'{OUT}/{name}_{l}.ogg') for l in (1, 2, 3)) // 1024, 'KB for 3 levels')
    return st


if __name__ == '__main__':
    import sys
    only = sys.argv[1:]
    if not only or 'fire' in only: write('fire', fireplace())
    if not only or 'night' in only: write('night', night())
    if not only:
        r = rain(); m = lofi(); c = cafe()
        write('rain', r); write('lofi', m); write('cafe', c)
        write('cozy', m * 0.9 + r * 0.45 + c * 0.35)
