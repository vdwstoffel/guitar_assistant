#!/usr/bin/env python3
"""Where the playing is in a long lesson track, and what it starts with.

  segments.py <trackId> [--start S] [--seconds N] [--gap 0.4] [--db -26] [--notes 16]

Splits the recording at silences (>= --gap seconds below --db dBFS-relative-to-peak)
and prints, per sounding stretch: start, end, length, and the first --notes pitches
(YIN, collapsed, as note names like E2 A2 D3 G3 B3 E4 = open strings). Speech shows as
unstable/odd pitches; count-in clicks show as short stretches with no pitch.
Needs numpy, which the system python lacks. Once per session, from the repo root:
  python3 -m venv $OUT/venv && $OUT/venv/bin/pip install -q numpy
  $OUT/venv/bin/python .claude/skills/book-tabs/scripts/segments.py <trackId> --db -26 --gap 0.4
"""
import argparse, sqlite3, subprocess, sys
try:
    import numpy as np
except ImportError:
    sys.exit("segments.py needs numpy: python3 -m venv $OUT/venv && $OUT/venv/bin/pip install -q numpy, then run it with $OUT/venv/bin/python")

ap = argparse.ArgumentParser()
ap.add_argument("track"); ap.add_argument("--start", type=float, default=0)
ap.add_argument("--seconds", type=float, default=0); ap.add_argument("--gap", type=float, default=0.4)
ap.add_argument("--db", type=float, default=-26); ap.add_argument("--notes", type=int, default=16)
a = ap.parse_args()
con = sqlite3.connect("file:prisma/guitar_assistant.db?mode=ro", uri=True)
fp = con.execute("select filePath from Track where id=?", (a.track,)).fetchone()[0]
path = fp if fp.startswith("/") else "music/" + fp
SR = 22050
cmd = ["ffmpeg", "-v", "error", "-ss", str(a.start)] + (["-t", str(a.seconds)] if a.seconds else []) + ["-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
x = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, dtype=np.float32)
hop = 512; win = 2048
n = (len(x) - win) // hop
rms = np.array([np.sqrt(np.mean(x[i*hop:i*hop+win]**2)) + 1e-9 for i in range(n)])
db = 20*np.log10(rms / rms.max())
loud = db > a.db
NAMES = "C C# D D# E F F# G G# A A# B".split()
def yin(frame, fmin=70, fmax=1400):
    tmin, tmax = SR//fmax, SR//fmin
    d = np.array([np.sum((frame[:-tmax] - frame[t:t+len(frame)-tmax])**2) for t in range(tmax)])
    cm = d[1:] * np.arange(1, tmax) / (np.cumsum(d[1:]) + 1e-12)
    cand = np.where(cm[tmin:] < 0.15)[0]
    if not len(cand): return None
    t = cand[0] + tmin
    while t + 1 < len(cm) and cm[t+1] < cm[t]: t += 1
    return SR / (t + 1)
def name(f):
    m = int(round(69 + 12*np.log2(f/440))); return f"{NAMES[m%12]}{m//12-1}"
gapf = int(a.gap * SR / hop)
segs = []; i = 0
while i < n:
    if loud[i]:
        j = i; quiet = 0; k = i
        while k < n and quiet < gapf:
            quiet = 0 if loud[k] else quiet + 1; k += 1
        j = k - quiet
        segs.append((i, j)); i = k
    else:
        i += 1
for s, e in segs:
    t0 = a.start + s*hop/SR; t1 = a.start + e*hop/SR
    notes = []
    for f in range(s, min(e, s + 400), 2):
        if db[f] < a.db + 6: continue
        p = yin(x[f*hop:f*hop+win])
        nm = name(p) if p else None
        if nm and (not notes or notes[-1][0] != nm): notes.append([nm, 1])
        elif nm: notes[-1][1] += 1
        if len(notes) > a.notes: break
    stable = [nm for nm, c in notes if c >= 2][:a.notes]
    print(f"{t0:8.2f} - {t1:8.2f}  ({t1-t0:6.2f}s)  {' '.join(stable)}")
