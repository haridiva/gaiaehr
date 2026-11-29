#!/usr/bin/env python3
"""Chiptune score + 8-bit SFX for the retro reel, from film/timeline.json.

    python3 tools/audio.py            -> film/audio/music.wav, film/audio/sfx.wav, film/beats.json

Four NES-style voices (two pulse, triangle, noise), all original material: chord progressions
per mood, a seeded melody generator (stepwise motion on chord tones, repeated phrases) and
hand-written jingles. Every sound is a pure function of the timeline + seed, so re-runs match.
"""
import json, math, wave, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
FILM = ROOT / "film"
SR = 48000

def tvec(n): return np.arange(n) / SR

# ------------------------------------------------------------------ oscillators
def pulse(f, dur, duty=0.5, vol=0.2, attack=0.004, decay=0.0, release=0.03, vib=0.0, slide=None):
    n = max(1, int(dur * SR)); t = tvec(n)
    freq = np.full(n, float(f))
    if slide: freq = f * (slide / f) ** (t / max(dur, 1e-6))
    if vib: freq = freq * (1 + vib * np.sin(2 * np.pi * 5.5 * t) * np.clip((t - 0.12) * 4, 0, 1))
    ph = np.cumsum(freq) / SR
    x = np.where((ph % 1.0) < duty, 1.0, -1.0)
    return x * env(n, attack, decay, release) * vol

def tri(f, dur, vol=0.3, release=0.02, slide=None):
    n = max(1, int(dur * SR)); t = tvec(n)
    freq = np.full(n, float(f)) if not slide else f * (slide / f) ** (t / max(dur, 1e-6))
    ph = np.cumsum(freq) / SR % 1.0
    x = 4 * np.abs(ph - 0.5) - 1
    x = np.round(x * 8) / 8          # 4-bit steps like the NES triangle
    return x * env(n, 0.002, 0, release) * vol

_rng = np.random.default_rng(1234)
NOISE = _rng.uniform(-1, 1, SR * 4)
def noise(dur, vol=0.2, decay=0.08, hp=False, rate=1):
    n = max(1, int(dur * SR))
    idx = (np.arange(n) // max(1, rate)) % len(NOISE)
    x = NOISE[idx]
    if hp: x = np.diff(np.concatenate([[0], x]))
    e = np.exp(-tvec(n) / max(decay, 1e-4))
    return x * e * vol

def env(n, a, d, r):
    e = np.ones(n)
    na = min(n, int(a * SR)); nr = min(n, int(r * SR))
    if na: e[:na] = np.linspace(0, 1, na)
    if d: e *= np.exp(-tvec(n) / d) * 0.6 + 0.4
    if nr: e[-nr:] *= np.linspace(1, 0, nr)
    return e

def hz(m): return 440.0 * 2 ** ((m - 69) / 12)

class Track:
    def __init__(self, dur):
        self.n = int((dur + 1.0) * SR)
        self.L = np.zeros(self.n); self.R = np.zeros(self.n)
    def add(self, t, x, pan=0.0, gain=1.0):
        i = int(t * SR)
        if i >= self.n or i + len(x) <= 0: return
        if i < 0: x = x[-i:]; i = 0
        j = min(self.n, i + len(x)); x = x[: j - i] * gain
        self.L[i:j] += x * (1 - max(0, pan)); self.R[i:j] += x * (1 + min(0, pan))
    def clip_range(self, t0, t1):
        i0, i1 = int(t0 * SR), int(t1 * SR)
        m = np.ones(self.n); m[:max(0, i0)] = 0; m[min(self.n, i1):] = 0
        fade = int(0.03 * SR)
        if i1 < self.n: m[max(0, i1 - fade):i1] = np.linspace(1, 0, min(fade, i1))
        return m

# ------------------------------------------------------------------ moods (all original)
# scale degrees are semitones from the key root; chords as (root offset, quality)
MOODS = {
    "upbeat":  dict(bpm=140, key=60, scale=[0, 2, 4, 5, 7, 9, 11], prog=[(0, "M"), (9, "m"), (5, "M"), (7, "M")], drums="pop", arp="up16", mel="bouncy", duty=0.5),
    "calm":    dict(bpm=140, key=65, scale=[0, 2, 4, 5, 7, 9, 11], prog=[(0, "M7"), (9, "m7"), (5, "M7"), (7, "7")], drums="soft", arp="up8", mel="long", duty=0.25),
    "panic":   dict(bpm=140, key=57, scale=[0, 2, 3, 5, 7, 8, 11], prog=[(0, "m"), (8, "M"), (5, "m"), (7, "M")], drums="drive", arp="pulse16", mel="tense", duty=0.125),
    "sad":     dict(bpm=140, key=62, scale=[0, 2, 3, 5, 7, 8, 10], prog=[(0, "m"), (8, "M"), (3, "M"), (7, "M")], drums="none", arp="up8", mel="long", duty=0.25),
    "victory": dict(bpm=140, key=60, scale=[0, 2, 4, 5, 7, 9, 11], prog=[(0, "M"), (5, "M"), (7, "M"), (0, "M")], drums="pop", arp="up16", mel="bouncy", duty=0.5),
    "ending":  dict(bpm=140, key=67, scale=[0, 2, 4, 5, 7, 9, 11], prog=[(5, "M7"), (7, "M"), (4, "m7"), (9, "m")], drums="soft", arp="up8", mel="long", duty=0.25),
    "mystery": dict(bpm=140, key=64, scale=[0, 1, 3, 5, 7, 8, 10], prog=[(0, "m"), (1, "M"), (0, "m"), (10, "M")], drums="soft", arp="up8", mel="tense", duty=0.25),
    "funny":   dict(bpm=140, key=65, scale=[0, 2, 4, 5, 7, 9, 10], prog=[(0, "M"), (10, "M"), (5, "M"), (0, "M")], drums="pop", arp="oom", mel="bouncy", duty=0.5),
}
QUAL = {"M": [0, 4, 7], "m": [0, 3, 7], "M7": [0, 4, 7, 11], "m7": [0, 3, 7, 10], "7": [0, 4, 7, 10]}

RHYTHMS = {  # in 8th notes per bar (8 per bar), (start, length)
    "bouncy": [[(0, 1), (1, 1), (2, 2), (4, 1), (5, 1), (6, 2)], [(0, 2), (2, 1), (3, 1), (4, 3), (7, 1)], [(0, 1), (1, 2), (3, 1), (4, 1), (5, 1), (6, 2)], [(0, 3), (3, 1), (4, 4)]],
    "long": [[(0, 4), (4, 4)], [(0, 6), (6, 2)], [(0, 2), (2, 2), (4, 4)], [(0, 8)]],
    "tense": [[(0, 1), (1, 1), (2, 1), (3, 1), (4, 2), (6, 2)], [(0, 1), (1, 1), (3, 1), (4, 1), (5, 1), (6, 1), (7, 1)], [(0, 2), (2, 1), (3, 1), (4, 2), (6, 1), (7, 1)]],
}

def melody(cfg, seed, bars):
    """Seeded melody: 2-bar phrases A A' B A'' using chord tones on strong beats, steps between."""
    r = np.random.default_rng(seed)
    key, sc = cfg["key"], cfg["scale"]
    deg_pitch = lambda d: key + 12 + sc[d % 7] + 12 * (d // 7)
    phrases = {}
    def make_phrase(bi0, var):
        notes = []
        d = int(r.integers(2, 6))
        for b in range(2):
            ch_root, q = cfg["prog"][(bi0 + b) % len(cfg["prog"])]
            chord_pcs = [(ch_root + i) % 12 for i in QUAL[q]]
            rhy = RHYTHMS[cfg["mel"]][int(r.integers(len(RHYTHMS[cfg["mel"]])))]
            for (s, l) in rhy:
                strong = s % 4 == 0
                step = int(r.choice([-2, -1, -1, 1, 1, 2, 0, 3, -3]))
                d = max(0, min(11, d + step))
                p = deg_pitch(d)
                if strong:  # snap to the nearest chord tone
                    best = min(range(-3, 4), key=lambda k: (0 if (deg_pitch(d + k) - key) % 12 in chord_pcs else 9) + abs(k))
                    d = max(0, min(11, d + best)); p = deg_pitch(d)
                if r.random() < 0.08 * var: continue   # rests in variations
                notes.append((b * 8 + s, l, p))
        return notes
    A = make_phrase(0, 0); B = make_phrase(2, 1)
    A2 = [(s, l, p) for (s, l, p) in A]
    if A2: A2[-1] = (A2[-1][0], A2[-1][1], A2[-1][2] + (2 if r.random() < 0.5 else -1))
    order = [A, A2, B, A]
    out = []
    for k in range(math.ceil(bars / 2)):
        for (s, l, p) in order[k % 4]: out.append((k * 16 + s, l, p))
    return out

def render_mood(trk, seg, seed, gain=1.0):
    cfg = MOODS.get(seg["mood"], MOODS["upbeat"])
    spb = 60.0 / cfg["bpm"]; e8 = spb / 2
    t0, t1 = seg["t0"], seg["t1"]
    bars = int(math.ceil((t1 - t0) / (4 * spb))) + 1
    key = cfg["key"]
    sub = Track(trk.n / SR - 1.0)
    for b in range(bars):
        tb = t0 + b * 4 * spb
        if tb >= t1: break
        root, q = cfg["prog"][b % len(cfg["prog"])]
        chord = [key + root + i for i in QUAL[q]]
        # bass (triangle)
        bpat = {"pop": [0, 0, 7, 0, 0, 12, 7, 0], "soft": [0, None, None, None, 7, None, None, None], "drive": [0] * 8, "none": [0, None, None, None, None, None, None, None]}[cfg["drums"]]
        if cfg["arp"] == "oom": bpat = [0, None, 7, None, 0, None, 7, None]
        for i, iv in enumerate(bpat):
            if iv is None: continue
            L = e8 * (4 if cfg["drums"] in ("soft", "none") else 0.95)
            sub.add(tb + i * e8, tri(hz(key + root - 24 + iv), L, vol=0.34))
        # arpeggio / harmony (pulse 2)
        arp = cfg["arp"]
        if arp in ("up16", "pulse16"):
            notes = (chord + [chord[0] + 12]) if arp == "up16" else [chord[0], chord[0] + 12] * 2
            for i in range(16):
                p = notes[i % len(notes)] + 12
                sub.add(tb + i * e8 / 2, pulse(hz(p), e8 / 2 * 0.8, duty=0.125, vol=0.045), pan=0.25)
        elif arp == "up8":
            notes = chord + [chord[1] + 12]
            for i in range(8):
                sub.add(tb + i * e8, pulse(hz(notes[i % len(notes)] + 12), e8 * 0.9, duty=0.25, vol=0.04, release=0.08), pan=0.25)
        elif arp == "oom":
            for i in (1, 3, 5, 7):
                for p in chord: sub.add(tb + i * e8, pulse(hz(p + 12), e8 * 0.5, duty=0.25, vol=0.022), pan=0.2)
        # drums (noise)
        d = cfg["drums"]
        for i in range(8):
            ti = tb + i * e8
            if d in ("pop", "drive"):
                if i % 4 == 0: sub.add(ti, tri(110, 0.09, vol=0.5, slide=40) + noise(0.09, 0.08, 0.02))
                if i % 4 == 2: sub.add(ti, noise(0.14, 0.16, 0.05, rate=2))
                sub.add(ti, noise(0.03, 0.05 if i % 2 else 0.035, 0.012, hp=True), pan=-0.2)
                if d == "drive": sub.add(ti + e8 / 2, noise(0.03, 0.035, 0.01, hp=True), pan=-0.2)
            elif d == "soft":
                if i % 2 == 1: sub.add(ti, noise(0.03, 0.028, 0.012, hp=True), pan=-0.2)
    # melody (pulse 1)
    mel = melody(cfg, seed * 101 + hash(seg["mood"]) % 997, bars)
    for (s, l, p) in mel:
        ts = t0 + s * e8
        if ts >= t1: break
        sub.add(ts, pulse(hz(p), l * e8 * 0.92, duty=cfg["duty"], vol=0.075, release=0.04, vib=0.006 if l >= 2 else 0), pan=-0.15)
    m = sub.clip_range(t0, t1)
    trk.L += sub.L * m * gain; trk.R += sub.R * m * gain

# ------------------------------------------------------------------ jingles + sfx
def arp_notes(trk, t, notes, step, vol=0.09, duty=0.5, last=0.5):
    for i, p in enumerate(notes):
        L = last if i == len(notes) - 1 else step * 0.95
        trk.add(t + i * step, pulse(hz(p), L, duty=duty, vol=vol, release=0.05))
        trk.add(t + i * step, pulse(hz(p - 12), L, duty=0.25, vol=vol * 0.5, release=0.05), pan=0.3)

def sfx(trk, t, name, f=None):
    a = trk.add
    if name == "blip": a(t, pulse(f or 700, 0.035, duty=0.25, vol=0.035, release=0.01))
    elif name == "step": a(t, noise(0.025, 0.03, 0.008, hp=True))
    elif name == "cursor": a(t, pulse(1320, 0.04, duty=0.25, vol=0.07))
    elif name == "select": a(t, pulse(988, 0.06, vol=0.08)); a(t + 0.06, pulse(1480, 0.1, vol=0.08))
    elif name == "buzzer": a(t, pulse(140, 0.5, duty=0.5, vol=0.12, slide=90)); a(t, pulse(147, 0.5, duty=0.25, vol=0.08, slide=95))
    elif name == "chime": arp_notes(trk, t, [76, 79, 84], 0.07, vol=0.08, last=0.3)
    elif name == "alert": a(t, pulse(1760, 0.05, vol=0.07)); a(t + 0.07, pulse(1760, 0.09, vol=0.07))
    elif name == "question": a(t, pulse(880, 0.08, vol=0.06, slide=1320))
    elif name == "dots": [a(t + i * 0.12, pulse(660, 0.04, duty=0.25, vol=0.05)) for i in range(3)]
    elif name == "angry": a(t, pulse(220, 0.18, duty=0.5, vol=0.08, slide=180)); a(t + 0.05, noise(0.1, 0.05, 0.04))
    elif name == "pop": a(t, pulse(660, 0.07, duty=0.5, vol=0.08, slide=1320))
    elif name == "pickup": arp_notes(trk, t, [84, 88, 91], 0.05, vol=0.06, last=0.12)
    elif name == "whoosh": a(t, noise(0.35, 0.06, 0.2, rate=3) * np.sin(np.linspace(0, np.pi, int(0.35 * SR))))
    elif name == "thud": a(t, tri(90, 0.18, vol=0.5, slide=40) + noise(0.18, 0.08, 0.05, rate=4))
    elif name == "explode":
        a(t, noise(1.2, 0.35, 0.35, rate=6)); a(t, noise(0.6, 0.25, 0.15, rate=2)); a(t, tri(70, 0.6, vol=0.6, slide=30))
    elif name == "stinger":
        a(t, noise(0.5, 0.22, 0.18, rate=4)); arp_notes(trk, t, [60, 64, 67, 72, 76], 0.045, vol=0.08, duty=0.125, last=0.4)
    elif name == "damage": [a(t + i * 0.06, pulse(400 - i * 60, 0.05, vol=0.08)) for i in range(4)]; a(t, noise(0.2, 0.08, 0.06, rate=3))
    elif name == "rewind":
        n = int(1.2 * SR); tt = tvec(n); fq = 1200 * (0.25 + 0.75 * (1 - tt / 1.2)) * (1 + 0.15 * np.sin(2 * np.pi * 14 * tt))
        x = np.where((np.cumsum(fq) / SR % 1) < 0.25, 1, -1) * 0.05 * env(n, 0.01, 0, 0.1); a(t, x)
    elif name == "jingle_over":
        arp_notes(trk, t, [74, 72, 69, 65, 64, 62], 0.22, vol=0.09, duty=0.25, last=1.0)
        trk.add(t, tri(hz(38), 2.2, vol=0.3))
    elif name == "jingle_clear":
        for i, (p, l) in enumerate([(72, 0.14), (72, 0.14), (72, 0.14), (72, 0.42), (68, 0.42), (70, 0.42), (72, 0.28), (70, 0.14), (72, 0.8)]):
            pass
        seq = [(0.0, 72, 0.13), (0.14, 72, 0.13), (0.28, 72, 0.13), (0.42, 76, 0.38), (0.84, 74, 0.2), (1.05, 79, 0.75)]
        for (dt, p, l) in seq:
            trk.add(t + dt, pulse(hz(p), l, duty=0.5, vol=0.09, release=0.05)); trk.add(t + dt, pulse(hz(p - 5), l, duty=0.25, vol=0.05), pan=0.3)
        trk.add(t + 1.05, tri(hz(43), 0.75, vol=0.3))
    elif name == "levelup": arp_notes(trk, t, [72, 76, 79, 84, 88, 91, 96], 0.05, vol=0.07, duty=0.125, last=0.3)
    elif name == "splash": a(t, noise(0.5, 0.15, 0.2, rate=1))
    elif name == "door": a(t, noise(0.12, 0.1, 0.05, rate=6)); a(t + 0.12, tri(160, 0.1, vol=0.3))
    elif name == "coin": a(t, pulse(988, 0.07, vol=0.07)); a(t + 0.07, pulse(1319, 0.25, vol=0.07, release=0.2))
    elif name == "zap": a(t, pulse(200, 0.3, duty=0.125, vol=0.08, slide=1600)); a(t, noise(0.3, 0.08, 0.1, hp=True))
    elif name == "glitch": [a(t + i * 0.04, pulse(200 + 300 * (i % 3), 0.03, duty=0.125, vol=0.06)) for i in range(8)]
    elif name == "fall": a(t, pulse(900, 0.5, duty=0.5, vol=0.07, slide=120))
    elif name == "laugh": [a(t + i * 0.11, pulse(700 - (i % 2) * 100, 0.06, duty=0.25, vol=0.05)) for i in range(5)]
    else: print("unknown sfx:", name)

def loop_sound(trk, t0, t1, name):
    if t1 <= t0: return
    n = int((t1 - t0) * SR); tt = tvec(n)
    fade = np.minimum(1, np.minimum(tt / 0.08, (t1 - t0 - tt) / 0.15).clip(0))
    if name == "fire":
        x = NOISE[(np.arange(n) * 3 // 4) % len(NOISE)] * 0.03
        pops = np.zeros(n); r = np.random.default_rng(int(t0 * 100))
        for i in r.integers(0, n, int((t1 - t0) * 14)): pops[i:i + 300] += np.exp(-np.arange(min(300, n - i)) / 60) * r.uniform(-1, 1) * 0.25
        x = x + pops * 0.5
    elif name == "alarm":
        f = np.where((tt * 2.5 % 1) < 0.5, 988, 740)
        x = np.where((np.cumsum(f) / SR % 1) < 0.5, 1, -1) * 0.045
    elif name.startswith("spray"):
        k = name.split("_")[-1]
        x = NOISE[(np.arange(n) // (1 if k == "co2" else 2)) % len(NOISE)] * (0.07 if k == "co2" else 0.05)
        if k == "water": x = x * (0.7 + 0.3 * np.sin(2 * np.pi * 9 * tt))
    elif name == "electric":
        x = np.where((tt * 120 % 1) < 0.5, 1, -1) * 0.02 * (NOISE[np.arange(n) % len(NOISE)] > 0.6)
    else:
        return
    trk.add(t0, x * fade)

def write_wav(path, L, R, peak_db=-3.0, soft=False):
    st = np.stack([L, R], 1)
    if soft:  # level by the loud-but-common parts, soft-clip the rare peaks (explosions)
        ref = np.percentile(np.abs(st[np.abs(st).max(1) > 1e-4]), 99.0) or 1.0
        st = np.tanh(st / ref * 0.6) / np.tanh(0.6 * 3)
    pk = np.abs(st).max() or 1.0
    st = st / pk * 10 ** (peak_db / 20)
    data = (st * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(data.tobytes())

def main():
    tl = json.loads((FILM / "timeline.json").read_text(encoding="utf-8"))
    D = tl["duration"]; seed = int(tl.get("seed", 1))
    (FILM / "audio").mkdir(exist_ok=True)
    mus = Track(D)
    for seg in tl["audio"]["music"]:
        render_mood(mus, seg, seed)
    n = int(D * SR)
    write_wav(FILM / "audio" / "music.wav", mus.L[:n], mus.R[:n], peak_db=-4.0)
    fx = Track(D)
    for b in tl["audio"]["blips"]: sfx(fx, b["t"], "blip", b["f"])
    for s in tl["audio"]["sfx"]: sfx(fx, s["t"], s["s"])
    for l in tl["audio"]["loops"]: loop_sound(fx, l["t0"], l["t1"], l["s"])
    write_wav(FILM / "audio" / "sfx.wav", fx.L[:n], fx.R[:n], peak_db=-2.0, soft=True)
    # voices (ElevenLabs lines from film/audio/vo/<key>.mp3), laid on their planned times
    vo_wav = FILM / "audio" / "vo.wav"
    if tl["audio"].get("vo"):
        import subprocess
        vt = Track(D)
        for v in tl["audio"]["vo"]:
            src = FILM / "audio" / "vo" / f"{v['key']}.mp3"
            r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(src), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True)
            x = np.frombuffer(r.stdout, dtype="<f4").astype(float)
            if len(x): vt.add(v["t"], x)
        write_wav(vo_wav, vt.L[:n], vt.R[:n], peak_db=-1.0)
        print(f"audio: vo.wav with {len(tl['audio']['vo'])} voiced lines")
    elif vo_wav.exists():
        vo_wav.unlink()
    period = 60.0 / tl.get("bpm", 140)
    beats = [round(i * period, 4) for i in range(int(D / period) + 1)]
    grid = {"offset": 0.0, "period": period, "bpm": tl.get("bpm", 140), "beats": beats, "downbeats": beats[::4],
            "sections": [{"name": s["mood"], "start": s["t0"], "end": s["t1"]} for s in tl["audio"]["music"]]}
    (FILM / "beats.json").write_text(json.dumps(grid))
    print(f"audio: music.wav + sfx.wav ({D:.1f}s), {len(tl['audio']['music'])} music segments")

if __name__ == "__main__":
    main()
