"""Airi's ambient radio stations, rebuilt for quality: seamless 3-minute loops made from scratch with synth.py
(48 kHz float, no hiss, no crackle laid over everything), saved once each as Ogg/Opus 192 kbps.
The bot changes the volume live, so there is one file per station.
  rain  · thousands of single drops and drips with real pitch, gentle patter on the window, a soft low rumble
  fire  · a warm low roar, crackles and pops, a log settling now and then
  night · crickets with their own pitch and pace, a faraway owl, a very soft breeze
  cafe  · cups and spoons, saucers set down, the espresso machine far away, a doorbell, soft piano in another room
  lofi  · Airi's piano: a clean, gentle piano loop with soft keys and space
  cozy  · Airi's piano with rain and a little fire
python3 make_radio.py [station ...] → bot/assets/radio/<station>.ogg"""
import os, subprocess, sys, wave
import numpy as np
import synth as S

SR = S.SR
LEN = 180.0                  # 3-minute loops
N = int(LEN * SR)
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'bot', 'assets', 'radio')


def bubble(f0, tau, rise, n_max):
    """One rain drop: a tiny bubble that rings with a rising pitch and fades fast (the sound of real rain)."""
    n = min(n_max, int(tau * 7 * SR)); t = np.arange(n) / SR
    f = f0 * (1 + rise * t / max(tau * 7, 1e-4))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / tau) * np.minimum(1, t / 0.0004)


def rain():
    rs = np.random.RandomState(11)
    T = S.Track(LEN)
    # the patter: many small drops all around (no noise used)
    for _ in range(int(LEN * 420)):
        f0 = rs.uniform(1500, 5200); tau = rs.uniform(0.0012, 0.0045)
        s = bubble(f0, tau, rs.uniform(0.3, 1.2), 2000) * rs.uniform(0.006, 0.02)
        T.put(s, rs.uniform(0, LEN), pan=rs.uniform(-0.9, 0.9), wrap=True)
    # bigger drops on the glass and the sill, closer
    for _ in range(int(LEN * 9)):
        f0 = rs.uniform(700, 2200); tau = rs.uniform(0.004, 0.012)
        s = bubble(f0, tau, rs.uniform(0.5, 1.6), 6000) * rs.uniform(0.03, 0.08)
        T.put(s, rs.uniform(0, LEN), pan=rs.uniform(-0.6, 0.6), wrap=True)
    # a slow drip from the gutter: a steady, soft rhythm
    t = 0.0
    while t < LEN:
        T.put(bubble(rs.uniform(900, 1100), 0.02, 0.8, 12000) * 0.05, t, pan=-0.45, wrap=True); t += rs.uniform(1.6, 2.6)
    # the body of the rain: low and soft (filtered far below where hiss lives)
    body = S.filt(S.filt(rs.normal(0, 1, N), 'low', 900, 4), 'high', 120) * 0.035
    swell = 0.8 + 0.2 * np.sin(2 * np.pi * np.arange(N) / SR / 37)
    T.L += body * swell; T.R += np.roll(body, 1700) * swell
    L, R = S.stereo_reverb(T.L, T.R, wet=0.18, seconds=1.4, seed=3, damp=4000)
    return L, R


def fire():
    rs = np.random.RandomState(12)
    T = S.Track(LEN)
    roar = S.filt(rs.normal(0, 1, N), 'low', 260, 4) * 0.12  # warm, deep, no hiss
    flick = 0.75 + 0.25 * S.filt(rs.normal(0, 1, N), 'low', 1.5) * 8
    T.L += roar * flick; T.R += np.roll(roar, 900) * flick
    for _ in range(int(LEN * 7)):  # crackles: tiny sharp clicks with a woody ring
        n = rs.randint(60, 500); t = np.arange(n) / SR
        c = S.filt(rs.normal(0, 1, n), 'band', [rs.uniform(900, 2000), rs.uniform(3500, 7000)]) * np.exp(-t * rs.uniform(500, 1800))
        T.put(c * rs.uniform(0.04, 0.22), rs.uniform(0, LEN), pan=rs.uniform(-0.6, 0.6), wrap=True)
        if rs.uniform() < 0.35:  # crackles come in little clusters
            base = rs.uniform(0, LEN)
            for k in range(rs.randint(2, 6)): T.put(c * rs.uniform(0.03, 0.12), base + k * rs.uniform(0.01, 0.06), pan=rs.uniform(-0.5, 0.5), wrap=True)
    for _ in range(int(LEN / 4)):  # pops
        n = int(0.05 * SR); t = np.arange(n) / SR
        p = (np.sin(2 * np.pi * rs.uniform(250, 600) * t) * 0.6 + S.filt(rs.normal(0, 1, n), 'band', [600, 3000]) * 0.4) * np.exp(-t * 90)
        T.put(p * rs.uniform(0.15, 0.3), rs.uniform(0, LEN), pan=rs.uniform(-0.4, 0.4), wrap=True)
    for _ in range(int(LEN / 30)):  # a log settling
        n = int(0.6 * SR); t = np.arange(n) / SR
        th = S.filt(rs.normal(0, 1, n), 'low', 300, 4) * np.exp(-t * 6) * 0.6
        T.put(th, rs.uniform(0, LEN), wrap=True)
    return S.stereo_reverb(T.L, T.R, wet=0.12, seconds=1.0, seed=4, damp=3500)


def night():
    rs = np.random.RandomState(13)
    T = S.Track(LEN)
    breeze = S.filt(rs.normal(0, 1, N), 'low', 380, 4) * 0.03
    sw = 0.5 + 0.5 * (S.filt(rs.normal(0, 1, N), 'low', 0.08) * 30).clip(-1, 1)
    T.L += breeze * sw; T.R += np.roll(breeze, 2400) * sw
    for k in range(6):  # crickets
        f = rs.uniform(3900, 5100); every = rs.uniform(0.55, 1.3); pan = rs.uniform(-0.85, 0.85); vol = rs.uniform(0.02, 0.05)
        t0 = rs.uniform(0, 1)
        while t0 < LEN:
            for c in range(rs.choice([2, 3, 3, 4])):
                n = int(0.028 * SR); t = np.arange(n) / SR
                ch = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * f * 2 * t)) * np.sin(np.pi * t / t[-1]) ** 2
                T.put(ch * vol, t0 + c * 0.042, pan=pan, wrap=True)
            t0 += every * rs.uniform(0.85, 1.15)
    for _ in range(int(LEN / 40)):  # a faraway owl
        a = rs.uniform(0, LEN)
        for j, (d, fq) in enumerate(((0.32, 400), (0.55, 372))):
            n = int(d * SR); t = np.arange(n) / SR
            s = (np.sin(2 * np.pi * fq * t * (1 - 0.03 * t)) + 0.15 * np.sin(4 * np.pi * fq * t)) * np.sin(np.pi * t / d) ** 1.5 * 0.05
            T.put(s, a + j * 0.48, pan=0.5, wrap=True)
    return S.stereo_reverb(T.L, T.R, wet=0.35, seconds=2.6, seed=5, damp=3000)


def piano_loop(seconds=LEN, seed=21, quiet=1.0):
    """Airi's piano: soft chords and a gentle melody with smooth voice leading, looping cleanly."""
    rs = np.random.RandomState(seed)
    bpm = 66; beat = 60 / bpm; bar = 4 * beat
    bars = int(seconds / bar); seconds = bars * bar
    T = S.Track(seconds)
    prog = [(5, [0, 4, 7, 11, 14]), (4, [0, 3, 7, 10]), (2, [0, 3, 7, 10, 14]), (0, [0, 4, 7, 11]),
            (9, [0, 3, 7, 10, 14]), (5, [0, 4, 7, 11]), (7, [0, 5, 10, 14]), (0, [0, 4, 7, 11, 14])]
    key = 2
    prev = None
    melody_scale = [0, 2, 4, 7, 9, 12, 14, 16]
    for b in range(bars):
        t0 = b * bar; root, ch = prog[b % len(prog)]
        pcs = sorted(set((key + root + i) % 12 for i in ch))
        best = None; cost = 1e9
        for base in range(48, 62):
            v = []; cur = base
            for pc in pcs: n = cur + ((pc - cur) % 12); v.append(n); cur = n + 1
            c = sum(min(abs(a - p) for p in prev) for a in v) if prev else abs(np.mean(v) - 60)
            if c < cost: best, cost = v, c
        prev = best
        T.put(S.piano(S.hz(36 + (key + root) % 12), bar * 0.95, 0.5), t0, -0.1, wrap=True)
        for k, n in enumerate(best): T.put(S.piano(S.hz(n), bar * 0.9, 0.42 * rs.uniform(0.85, 1)), t0 + 0.015 * k, (k - 2) * 0.15, wrap=True)
        if b % 8 >= 2:
            pos = 0.0; d = [[1.5, 0.5, 2], [1, 1, 1, 1], [2, 1, 1], [0.5, 1.5, 2]][int(rs.randint(0, 4))]
            deg = int(rs.randint(2, 6))
            for dd in d:
                deg = int(np.clip(deg + rs.choice([-1, 1, 2, -2]), 0, len(melody_scale) - 1))
                if rs.uniform() > 0.15:
                    T.put(S.piano(S.hz(72 + key + melody_scale[deg]), dd * beat * 0.95, 0.36 * rs.uniform(0.85, 1)), t0 + pos * beat + rs.normal(0, 0.005), 0.25, wrap=True)
                pos += dd
    L, R = S.stereo_reverb(T.L, T.R, wet=0.28, seconds=2.6, seed=6)
    return L * quiet, R * quiet, seconds


def cafe():
    rs = np.random.RandomState(14)
    T = S.Track(LEN)
    room = S.filt(rs.normal(0, 1, N), 'low', 160, 4) * 0.02  # the room itself, very low
    T.L += room; T.R += np.roll(room, 1300)
    def clink(f, gain, pan, t):
        n = int(0.9 * SR); tt = np.arange(n) / SR
        s = sum(a * np.sin(2 * np.pi * f * r * tt) * np.exp(-tt * d) for r, a, d in ((1, 1, 9), (2.76, 0.5, 14), (5.4, 0.25, 22), (8.9, 0.12, 30)))
        T.put(s * np.minimum(1, tt / 0.0005) * gain, t, pan=pan, wrap=True)
    for _ in range(int(LEN * 0.8)): clink(rs.uniform(1800, 3600), rs.uniform(0.01, 0.035), rs.uniform(-0.8, 0.8), rs.uniform(0, LEN))
    for _ in range(int(LEN / 9)):  # a spoon stirring in a cup
        a = rs.uniform(0, LEN); f = rs.uniform(2600, 3400); p = rs.uniform(-0.6, 0.6)
        for k in range(rs.randint(4, 9)): clink(f * rs.uniform(0.98, 1.02), 0.012, p, a + k * rs.uniform(0.22, 0.3))
    for _ in range(int(LEN / 6)):  # a cup set down on a saucer
        n = int(0.25 * SR); tt = np.arange(n) / SR
        th = (np.sin(2 * np.pi * 180 * tt) * np.exp(-tt * 40) * 0.5 + S.filt(rs.normal(0, 1, n), 'band', [400, 2500]) * np.exp(-tt * 80) * 0.3)
        T.put(th * rs.uniform(0.05, 0.1), rs.uniform(0, LEN), pan=rs.uniform(-0.7, 0.7), wrap=True)
        clink(rs.uniform(2000, 2800), 0.02, rs.uniform(-0.5, 0.5), rs.uniform(0, LEN))
    for _ in range(int(LEN / 45)):  # the espresso machine, far away
        n = int(rs.uniform(3, 5) * SR); tt = np.arange(n) / SR
        h = S.filt(rs.normal(0, 1, n), 'band', [1500, 4500]) * np.minimum(1, tt / 0.4) * np.minimum(1, (tt[-1] - tt) / 0.6) * 0.012
        T.put(h, rs.uniform(0, LEN), pan=0.6, wrap=True)
    for _ in range(int(LEN / 70)):  # the doorbell
        a = rs.uniform(0, LEN)
        for j, f in enumerate((1318.5, 1046.5)): clink(f, 0.03, -0.5, a + j * 0.35)
    pl, pr, sec = piano_loop(LEN, seed=31, quiet=0.18)  # soft piano in the next room
    reps = int(np.ceil(N / len(pl))); pl = np.tile(pl, reps); pr = np.tile(pr, reps)
    pl = S.filt(pl, 'low', 2500); pr = S.filt(pr, 'low', 2500)
    T.L += pl[:N]; T.R += pr[:N]
    return S.stereo_reverb(T.L, T.R, wet=0.3, seconds=1.6, seed=7)


def save(name, L, R):
    st = S.master(L, R, lowcut=30, highcut=17000)
    os.makedirs(OUT, exist_ok=True)
    tmp = f'/tmp/radio_{name}.wav'
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(np.clip(st * 32767, -32768, 32767).astype(np.int16).tobytes())
    out = os.path.join(OUT, f'{name}.ogg')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-af', 'loudnorm=I=-21:TP=-1.5:LRA=10', '-c:a', 'libopus', '-b:a', '192k', '-vbr', 'on',
                    '-compression_level', '10', '-ar', '48000', '-ac', '2', '-application', 'audio', '-f', 'ogg', out + '.tmp'], check=True)
    os.replace(out + '.tmp', out)
    print(name, os.path.getsize(out) // 1024, 'KB', flush=True)


if __name__ == '__main__':
    want = sys.argv[1:] or ['rain', 'fire', 'night', 'cafe', 'lofi', 'cozy']
    cache = {}
    def get(k):
        if k not in cache:
            if k == 'lofi':
                l, r, sec = piano_loop(); n = int(sec * SR); reps = int(np.ceil(N / n))
                cache[k] = (np.tile(l, reps)[:N], np.tile(r, reps)[:N])
            else: cache[k] = {'rain': rain, 'fire': fire, 'night': night, 'cafe': cafe}[k]()
        return cache[k]
    for k in want:
        if k == 'cozy':
            (pl, pr), (rl, rr), (fl, fr) = get('lofi'), get('rain'), get('fire')
            save('cozy', pl + rl * 0.45 + fl * 0.3, pr + rr * 0.45 + fr * 0.3)
        else:
            save(k, *get(k))
