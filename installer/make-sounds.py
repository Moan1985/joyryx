import numpy as np, wave
from scipy import signal
SR = 48000
rng = np.random.default_rng(1985)
def t_(d): return np.arange(int(SR * d)) / SR
def env_adsr(n, a, d, s, r, sus_t):
    t = np.arange(n) / SR; e = np.zeros(n)
    e = np.where(t < a, t / max(a, 1e-4), e)
    m = (t >= a) & (t < a + d); e[m] = 1 - (1 - s) * (t[m] - a) / d
    m = (t >= a + d) & (t < sus_t); e[m] = s
    m = t >= sus_t; e[m] = s * np.exp(-(t[m] - sus_t) / max(r, 1e-4))
    return e
def lp(x, f, q=0.707):
    b, a = signal.iirfilter(2, f / (SR / 2), btype='low', ftype='butter'); return signal.lfilter(b, a, x)
def hp(x, f):
    b, a = signal.butter(2, f / (SR / 2), 'high'); return signal.lfilter(b, a, x)
def bp(x, f, q):
    b, a = signal.iirpeak(f / (SR / 2), q); return signal.lfilter(b, a, x)
def sweep_filter(x, f0, f1, q=4.0, block=256, kind='bp', curve=2.0):
    # time-varying resonant filter, processed in blocks with state carried over
    out = np.zeros_like(x); n = len(x); zi = None
    for i in range(0, n, block):
        k = (i / max(1, n - 1)) ** curve; f = f0 * (f1 / f0) ** k
        if kind == 'bp': b, a = signal.iirpeak(min(f, SR * 0.45) / (SR / 2), q)
        else: b, a = signal.iirfilter(2, min(f, SR * 0.45) / (SR / 2), btype='low', ftype='butter')
        if zi is None: zi = signal.lfilter_zi(b, a) * 0
        out[i:i + block], zi = signal.lfilter(b, a, x[i:i + block], zi=zi)
    return out
def saw(freq, t, detune=0.0):
    ph = np.cumsum(np.full_like(t, freq) * (1 + detune)) / SR if np.isscalar(freq) else np.cumsum(freq * (1 + detune)) / SR
    x = 2 * (ph % 1) - 1
    return x
def sine_sweep(f0, f1, d, curve=3):
    t = t_(d); f = f1 + (f0 - f1) * np.exp(-t * curve); return np.sin(2 * np.pi * np.cumsum(f) / SR)
def fm(fc, ratio, index, d, idx_decay=6):
    t = t_(d); mod = np.sin(2 * np.pi * fc * ratio * t) * index * np.exp(-t * idx_decay)
    return np.sin(2 * np.pi * fc * t + mod)
def sat(x, drive=1.6): return np.tanh(x * drive) / np.tanh(drive)
def place(buf, x, at, pan=0.0, gain=1.0):
    x = np.array(x, dtype=float); k = min(len(x) // 4, int(0.03 * SR))
    if k > 1: x[-k:] *= np.linspace(1, 0, k) ** 2; x[:8] *= np.linspace(0, 1, 8)
    i = int(at * SR); n = min(len(x), buf.shape[0] - i)
    if n <= 0: return
    l = np.cos((pan + 1) * np.pi / 4); r = np.sin((pan + 1) * np.pi / 4)
    buf[i:i + n, 0] += x[:n] * l * gain * 1.414; buf[i:i + n, 1] += x[:n] * r * gain * 1.414
def reverb(st, mix=0.22, size=1.0, damp=3500):
    # small Schroeder-style room: combs then allpasses, a bit different per side for width
    out = np.zeros_like(st)
    for ch in range(2):
        x = st[:, ch]; acc = np.zeros_like(x)
        for d, g in [(1557, .80), (1617, .79), (1491, .81), (1422, .82), (1277, .83), (1356, .80)]:
            d = int((d + ch * 23) * size); y = np.zeros(len(x) + d)
            b = np.zeros(len(x))
            for i in range(0, len(x), d):
                seg = x[i:i + d] + g * y[i:i + d][:len(x[i:i + d])]
                y[i + d:i + d + len(seg)] = seg
            acc += y[d:d + len(x)]
        acc = lp(acc, damp)
        for d, g in [(225, .5), (556, .5), (441, .5)]:
            d = d + ch * 7; b, a = np.zeros(d + 1), np.zeros(d + 1); b[0] = -g; b[d] = 1; a[0] = 1; a[d] = -g
            acc = signal.lfilter(b, a, acc)
        out[:, ch] = acc
    return st * (1 - mix) + out * mix * 0.35
def finish(st, peak_db=-3.0):
    st = np.tanh(st * 1.15)
    st = st / (np.max(np.abs(st)) + 1e-9) * (10 ** (peak_db / 20))
    fade = np.ones(len(st)); f = int(0.02 * SR); fade[-f:] = np.linspace(1, 0, f); st *= fade[:, None]
    return st
def save(name, st):
    st = np.clip(st, -1, 1); w = wave.open(name, 'w'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st * 32767).astype('<i2').tobytes()); w.close()
def noise(d): return rng.standard_normal(int(SR * d))

# ---- intro: power-up, data chirps and a deep metallic lock as the logo lands (~3.4 s) ----
D = 3.6; B = np.zeros((int(SR * D), 2))
thump = sat(sine_sweep(110, 38, 0.9, 7) * np.exp(-t_(0.9) * 4.5), 2.5); place(B, thump, 0.18, 0, 0.9)
click = hp(noise(0.012), 2500) * np.exp(-t_(0.012) * 400); place(B, click, 0.18, 0, 0.35)
riser = sweep_filter(noise(1.15), 180, 3800, q=6, curve=1.6) * np.linspace(0, 1, int(SR * 1.15)) ** 2.2
place(B, riser, 0.0, -0.15, 0.55); place(B, sweep_filter(noise(1.15), 220, 4200, q=6, curve=1.7) * np.linspace(0, 1, int(SR * 1.15)) ** 2.2, 0.0, 0.15, 0.55)
# detuned saw pad, filter slowly opening (D minor colour, low)
for f, pan in [(73.42, -0.4), (110.0, 0.4), (146.83, -0.1), (174.61, 0.2)]:
    tt = t_(3.2); x = (saw(f, tt, -0.004) + saw(f, tt, 0.0045)) * 0.5
    x = sweep_filter(x, 160, 1400, kind='lp', curve=0.8) * env_adsr(len(tt), 0.9, 0.6, 0.55, 0.8, 2.2)
    place(B, x, 0.25, pan, 0.16)
# data chirps: tiny FM blips scattered in stereo
for i in range(22):
    at = 0.55 + rng.random() * 0.75; fc = rng.choice([1760, 2349, 2637, 3136, 3520, 4186]) * (1 + rng.normal() * 0.01)
    blip = fm(fc, rng.choice([1.5, 2.01, 3.5]), 3, 0.03, 120) * np.exp(-t_(0.03) * 140)
    place(B, blip, at, rng.uniform(-0.9, 0.9), 0.05 + rng.random() * 0.05)
# the lock: sub boom + inharmonic metal ping + short gated noise
L = 1.05
place(B, sat(sine_sweep(95, 42, 1.6, 5) * np.exp(-t_(1.6) * 2.6), 2.2), L, 0, 1.0)
ping = (fm(440, 1.414, 4, 2.2, 3) * 0.6 + fm(659, 2.76, 2, 2.2, 4) * 0.4) * np.exp(-t_(2.2) * 2.2)
place(B, lp(ping, 5200), L, -0.12, 0.28); place(B, lp(fm(441.5, 1.414, 4, 2.2, 3) * np.exp(-t_(2.2) * 2.3), 5000), L + 0.012, 0.18, 0.18)
place(B, bp(noise(0.08), 1800, 2) * np.exp(-t_(0.08) * 50), L, 0, 0.25)
save('intro.wav', finish(reverb(B, 0.28, 1.1), -4))

# ---- move: a soft, low tick ----
B = np.zeros((int(SR * 0.12), 2))
place(B, sat(sine_sweep(260, 150, 0.06, 40) * np.exp(-t_(0.06) * 70), 1.5), 0, 0, 0.6)
place(B, bp(noise(0.02), 3200, 3) * np.exp(-t_(0.02) * 250), 0, 0, 0.18)
save('move.wav', finish(B, -14))

# ---- select: deeper click with a short metallic tail ----
B = np.zeros((int(SR * 0.45), 2))
place(B, sat(sine_sweep(180, 70, 0.25, 22) * np.exp(-t_(0.25) * 18), 2.0), 0, 0, 0.9)
place(B, hp(noise(0.015), 1800) * np.exp(-t_(0.015) * 300), 0, 0, 0.3)
place(B, fm(1318, 1.41, 2.5, 0.3, 14) * np.exp(-t_(0.3) * 16), 0.01, 0.15, 0.12)
save('select.wav', finish(reverb(B, 0.18, 0.7), -8))

# ---- engage: servo spin-up into a mechanical clunk (install starts) ----
D = 1.6; B = np.zeros((int(SR * D), 2)); tt = t_(1.0)
f = 55 + 120 * (tt / 1.0) ** 1.4
servo = (saw(f, tt, 0) * 0.5 + saw(f * 2.01, tt, 0) * 0.25); servo = sweep_filter(servo, 250, 2400, q=3, curve=1.2) * np.linspace(0.2, 1, len(tt)) * np.exp(-np.clip(tt - 0.85, 0, None) * 20)
place(B, servo, 0, -0.1, 0.35); place(B, sweep_filter(noise(0.9), 3000, 400, q=5, curve=0.7) * np.hanning(int(SR * 0.9)), 0.05, 0.2, 0.35)
place(B, sat(sine_sweep(130, 48, 0.7, 9) * np.exp(-t_(0.7) * 6), 2.4), 0.92, 0, 0.9)
place(B, bp(noise(0.05), 900, 3) * np.exp(-t_(0.05) * 70), 0.92, 0, 0.4)
save('engage.wav', finish(reverb(B, 0.22, 0.9), -6))

# ---- done: reversed swell into a deep resolved chord and a glassy shimmer ----
D = 4.2; B = np.zeros((int(SR * D), 2)); H = 0.4
sw = sweep_filter(noise(0.4), 600, 5000, q=4, curve=1.0) * np.linspace(0, 1, int(SR * 0.4)) ** 3
place(B, sw, 0, -0.2, 0.4); place(B, sweep_filter(noise(0.4), 700, 5600, q=4, curve=1.0) * np.linspace(0, 1, int(SR * 0.4)) ** 3, 0, 0.2, 0.4)
place(B, sat(sine_sweep(80, 36, 2.2, 3.5) * np.exp(-t_(2.2) * 1.6), 2.0), H, 0, 1.0)
place(B, hp(noise(0.02), 2000) * np.exp(-t_(0.02) * 200), H, 0, 0.3)
for f, pan in [(73.42, -0.5), (110.0, 0.5), (185.0, -0.2), (277.18, 0.25), (329.63, 0.0)]:
    tt = t_(3.6); x = (saw(f, tt, -0.003) + saw(f, tt, 0.0035) + 0.5 * np.sin(2 * np.pi * f * tt)) * 0.4
    x = sweep_filter(x, 300, 2600, kind='lp', curve=0.5) * env_adsr(len(tt), 0.04, 0.8, 0.45, 1.1, 1.6)
    place(B, x, H, pan, 0.14)
for i, (fc, r) in enumerate([(587.3, 2.76), (880.0, 1.414), (1174.7, 3.01), (1760.0, 2.01)]):
    bell = fm(fc, r, 3, 2.6, 2.5) * np.exp(-t_(2.6) * (2.4 + i * 0.5))
    place(B, lp(bell, 6500), H + 0.06 + i * 0.07, (-0.6, 0.6, -0.25, 0.3)[i], 0.12)
shimmer = sweep_filter(noise(2.4), 5000, 9000, q=12, curve=1.0) * np.exp(-t_(2.4) * 1.8)
place(B, shimmer, H + 0.1, -0.4, 0.05); place(B, sweep_filter(noise(2.4), 5400, 9500, q=12, curve=1.0) * np.exp(-t_(2.4) * 1.8), H + 0.12, 0.4, 0.05)
save('done.wav', finish(reverb(B, 0.32, 1.25), -3.5))

# ---- error: two low falling tones ----
B = np.zeros((int(SR * 0.9), 2))
for i, f0 in enumerate([220, 165]):
    x = sat((saw(np.linspace(f0, f0 * 0.82, int(SR * 0.22)), t_(0.22)) * 0.6), 1.4)
    x = lp(x, 1200) * np.exp(-t_(0.22) * 9); place(B, x, i * 0.2, 0, 0.6)
save('error.wav', finish(reverb(B, 0.2, 0.8), -9))
print('ok')
