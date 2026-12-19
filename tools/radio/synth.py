"""Airi's sound engine: clean, high-quality instruments and mixing for the radio (48 kHz, float, no added noise).
Used by lofi_album.py (the 50-track album) and make_radio.py (the ambient stations)."""
import numpy as np
from scipy.signal import lfilter, butter, fftconvolve, sosfilt

SR = 48000


def hz(m): return 440.0 * 2 ** ((m - 69) / 12)


def sos(kind, f, order=2):
    f = np.atleast_1d(f) / (SR / 2)
    return butter(order, f if len(f) > 1 else f[0], kind, output='sos')


def filt(x, kind, f, order=2): return sosfilt(sos(kind, f, order), x)


def adsr(n, a, d, s, r, hold):
    """Smooth envelope: attack a, decay d to sustain s, release r after `hold` seconds."""
    t = np.arange(n) / SR
    e = np.where(t < a, 0.5 - 0.5 * np.cos(np.pi * np.clip(t / max(a, 1e-4), 0, 1)), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4)))
    off = t > hold
    if off.any():
        e[off] = e[np.argmax(off) - 1 if np.argmax(off) > 0 else 0] * np.exp(-(t[off] - hold) / max(r, 1e-4))
    return e


# ---------------- instruments (mono, float) ----------------
def piano(f, dur, vel, rs=None):
    """Two slightly detuned strings per partial, stretched (inharmonic) partials that fade faster when higher,
    brightness that follows velocity, a soft damper at note-off."""
    rel = 0.25
    n = int((dur + rel + 0.05) * SR); t = np.arange(n) / SR
    B = 0.00012 * (f / 261.6) ** 1.2
    w = np.zeros(n)
    t60 = 2.8 * (261.6 / f) ** 0.45 + 0.6
    for k in range(1, 16):
        fk = f * k * np.sqrt(1 + B * k * k)
        if fk > 15000: break
        amp = (1 / k ** 1.15) * (0.55 + 0.45 * vel) ** (k * 0.35)
        dec = 6.9 / (t60 / (1 + 0.32 * (k - 1)))
        det = 1 + 0.00035 * (1 if k % 2 else -1)
        w += amp * 0.5 * (np.sin(2 * np.pi * fk * t) + np.sin(2 * np.pi * fk * det * t + 0.3 * k)) * np.exp(-dec * t)
    env = adsr(n, 0.0025, 9, 1.0, rel * 0.4, dur)
    return w * env * vel * 0.32


def rhodes(f, dur, vel, rs=None):
    rel = 0.35
    n = int((dur + rel + 0.05) * SR); t = np.arange(n) / SR
    idx = (0.9 * vel + 0.25) * np.exp(-t * 4.5) + 0.12
    w = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * t))
    w += 0.06 * vel * np.sin(2 * np.pi * f * 7.1 * t) * np.exp(-t * 28)    # the soft "tine"
    w *= np.exp(-t * (0.9 + f / 900))
    return w * adsr(n, 0.003, 3, 1.0, rel * 0.4, dur) * vel * 0.36


def guitar(f, dur, vel, rs):
    """Karplus-Strong string (a real feedback model via lfilter), softened pluck, a warm body filter."""
    rel = 0.12
    n = int((dur + rel + 0.05) * SR)
    N = max(2, int(round(SR / f - 0.5)))
    exc = np.zeros(n)
    burst = filt(rs.uniform(-1, 1, N), 'low', min(9000, 1200 + 9000 * vel))
    exc[:N] = burst - burst.mean()
    g = 0.5 * (0.9985 - 0.0006 * (f / 200))
    a = np.zeros(N + 2); a[0] = 1; a[N] = -g; a[N + 1] = -g
    y = lfilter([1.0], a, exc)
    y = filt(y, 'low', 5200)
    y *= adsr(n, 0.001, 9, 1, rel * 0.4, dur)
    return y / (np.abs(y).max() + 1e-9) * vel * 0.42


def vibes(f, dur, vel, rs=None):
    n = int((dur + 1.4) * SR); t = np.arange(n) / SR
    w = np.sin(2 * np.pi * f * t) + 0.18 * np.sin(2 * np.pi * f * 3.98 * t) * np.exp(-t * 7) + 0.05 * np.sin(2 * np.pi * f * 9.9 * t) * np.exp(-t * 18)
    return w * np.exp(-t * 1.3) * adsr(n, 0.002, 9, 1, 0.5, dur + 0.6) * vel * 0.3


def pad(f, dur, vel, rs=None):
    n = int((dur + 1.6) * SR); t = np.arange(n) / SR
    w = np.zeros(n)
    for det in (0.9965, 1.0, 1.0042):
        for k in range(1, 9):
            if f * k > 9000: break
            w += (1 / k) * np.sin(2 * np.pi * f * k * det * t + k * det * 7)
    w = filt(w, 'low', 1800 + f)
    return w * adsr(n, 0.55, 1.5, 0.85, 0.9, dur) * vel * 0.08


def flute(f, dur, vel, rs):
    n = int((dur + 0.4) * SR); t = np.arange(n) / SR
    vib = 1 + 0.0045 * np.sin(2 * np.pi * 5.2 * t) * np.clip((t - 0.25) / 0.4, 0, 1)
    ph = 2 * np.pi * f * np.cumsum(vib) / SR
    w = np.sin(ph) + 0.12 * np.sin(2 * ph) + 0.04 * np.sin(3 * ph)
    breath = filt(rs.normal(0, 1, n), 'band', [f * 1.5, min(f * 6, 12000)]) * 0.025 * np.exp(-t * 6)
    return (w + breath) * adsr(n, 0.06, 0.5, 0.85, 0.12, dur) * vel * 0.3


def bass(f, dur, vel, rs=None):
    rel = 0.1
    n = int((dur + rel + 0.05) * SR); t = np.arange(n) / SR
    w = np.sin(2 * np.pi * f * t) + 0.12 * np.sin(4 * np.pi * f * t) * np.exp(-t * 3)
    return w * adsr(n, 0.008, 0.6, 0.65, rel * 0.4, dur) * vel * 0.5


# ---------------- drums: clean and soft ----------------
def kick(vel, rs):
    n = int(0.45 * SR); t = np.arange(n) / SR
    f = 48 + 72 * np.exp(-t * 32)
    w = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7.5)
    click = filt(rs.normal(0, 1, n), 'band', [1200, 4000]) * np.exp(-t * 900) * 0.08
    return (w + click) * vel * 0.85


def snare(vel, rs, soft=True):
    n = int(0.4 * SR); t = np.arange(n) / SR
    body = np.sin(2 * np.pi * 185 * t) * np.exp(-t * 28) * 0.5
    sn = filt(rs.normal(0, 1, n), 'band', [1800, 7000]) * np.exp(-t * (16 if soft else 26)) * (0.22 if soft else 0.35)
    return (body + sn) * vel * 0.45


def brush(vel, rs):
    n = int(0.35 * SR); t = np.arange(n) / SR
    s = filt(rs.normal(0, 1, n), 'band', [1500, 5500]) * np.sin(np.pi * np.clip(t / 0.32, 0, 1)) ** 2 * 0.12
    return s * vel


def hat(vel, rs, open_=False):
    n = int((0.25 if open_ else 0.07) * SR); t = np.arange(n) / SR
    s = filt(rs.normal(0, 1, n), 'high', 7500) * np.exp(-t * (14 if open_ else 70))
    return s * vel * 0.07


def shaker(vel, rs):
    n = int(0.09 * SR); t = np.arange(n) / SR
    return filt(rs.normal(0, 1, n), 'band', [4000, 11000]) * np.sin(np.pi * t / t[-1]) * vel * 0.03


# ---------------- space and mix ----------------
_ir = {}
def reverb_ir(seconds=2.2, seed=7, damp=5200, pre=0.018):
    key = (seconds, seed, damp, pre)
    if key in _ir: return _ir[key]
    rs = np.random.RandomState(seed)
    n = int(seconds * SR); t = np.arange(n) / SR
    out = []
    for ch in range(2):
        x = rs.normal(0, 1, n) * np.exp(-6.9 * t / seconds)
        # darker as it fades (a smooth, warm tail)
        lo = filt(x, 'low', damp); hi_fade = np.exp(-t * 3)
        x = lo + (x - lo) * hi_fade * 0.25
        x = np.concatenate([np.zeros(int(pre * SR)), x])
        for d, g in ((0.011, 0.5), (0.019, 0.35), (0.027, 0.3), (0.041, 0.22)):  # a few early reflections
            k = int((d + 0.002 * ch) * SR); x[k] += g * 6
        out.append(x / np.sqrt((x ** 2).sum()))
    _ir[key] = out
    return out


def stereo_reverb(L, R, wet=0.2, **kw):
    irL, irR = reverb_ir(**kw)
    m = 0.5 * (L + R)
    wl = fftconvolve(m, irL)[:len(L)]; wr = fftconvolve(m, irR)[:len(R)]
    wl = filt(wl, 'high', 180); wr = filt(wr, 'high', 180)
    g = wet * np.sqrt((L ** 2).mean() + (R ** 2).mean()) / (np.sqrt((wl ** 2).mean() + (wr ** 2).mean()) + 1e-12)
    return L + wl * g, R + wr * g


def compress(L, R, thresh_db=-16, ratio=2.2, attack=0.015, release=0.25):
    """Gentle bus compression (smooth gain, no pumping)."""
    m = np.maximum(np.abs(L), np.abs(R))
    a = np.exp(-1 / (attack * SR)); r = np.exp(-1 / (release * SR))
    # envelope follower via two one-pole filters on the peak signal
    env = lfilter([1 - r], [1, -r], m)
    env = np.maximum(env, lfilter([1 - a], [1, -a], m))
    db = 20 * np.log10(env + 1e-9)
    over = np.maximum(0, db - thresh_db)
    gain = 10 ** (-(over - over / ratio) / 20)
    gain = lfilter([1 - r], [1, -r], gain) + gain * 0  # smooth
    return L * gain, R * gain


def master(L, R, lowcut=28, highcut=16000):
    L = filt(L, 'high', lowcut); R = filt(R, 'high', lowcut)
    L = filt(L, 'low', highcut); R = filt(R, 'low', highcut)
    L, R = compress(L, R)
    peak = max(np.abs(L).max(), np.abs(R).max(), 1e-9)
    return np.stack([L, R], 1) / peak * 0.89


class Track:
    """A stereo buffer you place sounds into."""
    def __init__(self, seconds):
        self.N = int(seconds * SR); self.L = np.zeros(self.N); self.R = np.zeros(self.N)

    def put(self, sig, t0, pan=0.0, gain=1.0, wrap=False):
        a = int(round(t0 * SR))
        if wrap: a %= self.N
        if a >= self.N or a < 0: return
        s = sig * gain
        gl, gr = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        end = min(self.N, a + len(s))
        self.L[a:end] += s[:end - a] * gl; self.R[a:end] += s[:end - a] * gr
        if wrap and a + len(s) > self.N:  # loops: the tail continues at the start
            rest = s[end - a:]; self.L[:len(rest)] += rest * gl; self.R[:len(rest)] += rest * gr
