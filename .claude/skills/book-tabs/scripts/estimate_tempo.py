#!/usr/bin/env python3
"""Estimate a track's or lesson video's tempo from its recording (for books that print none).

    python3 estimate_tempo.py <track id | video id | audio or video file> [--start 0] [--seconds 60]

A lesson video is read straight from its .mp4 (ffmpeg decodes the sound); no
audio copy is needed.

Long tracks that hold several examples change tempo along the way: point
--start at the example (in seconds; markers or the waveform show where).

Prints, in order of reliability:
  count-in at ...   runs of evenly spaced clicks (found above 2.5 kHz). Book
                    recordings count in before each pass; two count-ins at
                    1x and 2x = a slow pass, then a fast pass.
  tempo ~...        the strongest pulse of the whole window (autocorrelated
                    onset envelope, refined over a 4-beat lag), with its
                    half/double. Syncopated riffs can fool this one.
Pure Python: numpy is not installed on this machine.
"""

import argparse
import math
import sqlite3
import subprocess
import sys
from array import array
from pathlib import Path

REPO = Path(__file__).resolve().parents[4]
RATE, HOP = 8000, 80  # 100 frames per second
FPS = RATE // HOP

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("source", help="Track or video id from tracks.tsv, or a path to an audio/video file")
ap.add_argument("--start", type=float, default=0)
ap.add_argument("--seconds", type=float, default=60)
a = ap.parse_args()

path, duration = Path(a.source), None
if not path.exists():
    con = sqlite3.connect(f"file:{REPO / 'prisma' / 'guitar_assistant.db'}?mode=ro", uri=True)
    kind = "track"
    row = con.execute("select filePath, duration, title from Track where id = ?", (a.source,)).fetchone()
    if not row:
        kind = "video"
        row = con.execute("select filePath, duration, coalesce(title, filename) from BookVideo where id = ?",
                          (a.source,)).fetchone()
    if not row:
        sys.exit(f"{a.source!r} is neither a file nor a track or video id")
    path, duration = REPO / "music" / row[0], row[1]
    length = f"{duration:.1f} s" if duration is not None else "length unknown"
    print(f"{kind:<5}  {row[2]}  ({length})  {path}")

def onsets(highpass=None):
    """Onset envelope: rise in log frame energy, 10 ms frames."""
    filt = ["-af", f"highpass=f={highpass}"] if highpass else []
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", str(a.start), "-i", str(path), "-t", str(a.seconds),
         "-ac", "1", "-ar", str(RATE), *filt, "-f", "s16le", "-"],
        capture_output=True, check=True,
    ).stdout
    pcm = array("h", raw)
    energy = [math.log1p(sum(s * s for s in pcm[i:i + HOP]) / HOP) for i in range(0, len(pcm) - HOP, HOP)]
    return [max(0.0, energy[i] - energy[i - 1]) for i in range(1, len(energy))]


def report_count_ins():
    """Count-in clicks are the most reliable tempo in a book recording. They
    are mostly high-frequency, so look for them above 2.5 kHz, where a note
    still ringing from the previous pass can't hide them. 4+ evenly spaced
    strong onsets = a count-in (steady notes can look the same)."""
    hp = onsets(highpass=2500)
    m = sum(hp) / len(hp)
    std = (sum((o - m) ** 2 for o in hp) / len(hp)) ** 0.5
    peaks = [i for i in range(len(hp))
             if hp[i] > m + 2.5 * std and hp[i] == max(hp[max(0, i - 15):i + 16])]
    runs, i = [], 0
    while i < len(peaks) - 3:
        j = i + 1
        while j < len(peaks):
            gaps = [peaks[k + 1] - peaks[k] for k in range(i, j)]
            avg = sum(gaps) / len(gaps)
            if not (25 <= avg <= 150 and all(abs(g - avg) <= 0.05 * avg + 1 for g in gaps)):
                break
            j += 1
        j -= 1
        if j - i >= 3:  # 4+ onsets
            span = (peaks[j] - peaks[i]) / (j - i)
            runs.append((peaks[i] / FPS + a.start, j - i + 1, 60 * FPS / span))
            i = j
        else:
            i += 1
    for t, count, tempo in runs[:6]:
        print(f"count-in at {t:6.1f} s: {count} even onsets @ {tempo:.1f} BPM"
              "  (clicks; the last one may be the first note)")


report_count_ins()
onset = onsets()
mean = sum(onset) / len(onset)
onset = [o - mean for o in onset]
n = len(onset)


def acf(lag):
    return sum(onset[i] * onset[i + lag] for i in range(n - lag)) / (n - lag)


lags = range(int(60 * FPS / 250), int(60 * FPS / 45) + 1)  # 250..45 BPM
scores = {lag: acf(lag) for lag in lags}
peaks = [l for l in lags if l - 1 in scores and l + 1 in scores
         and scores[l] >= scores[l - 1] and scores[l] >= scores[l + 1] and scores[l] > 0]
peaks.sort(key=lambda l: -scores[l])
if not peaks:
    sys.exit("no clear pulse found")


def refine(lag):
    """Look for the same pulse 4 beats later, where 1 frame of error costs
    4x less tempo error; parabolic interpolation adds sub-frame precision."""
    lo, hi = 4 * lag - 4, 4 * lag + 4
    if hi + 1 >= n:
        return 60 * FPS / lag
    best = max(range(lo, hi + 1), key=acf)
    y0, y1, y2 = acf(best - 1), acf(best), acf(best + 1)
    denom = y0 - 2 * y1 + y2
    shift = 0.5 * (y0 - y2) / denom if denom else 0
    return 4 * 60 * FPS / (best + shift)


top = peaks[0]
bpm = refine(top)
print(f"tempo  ~{bpm:.1f} BPM   (alternatives: {bpm / 2:.1f} or {bpm * 2:.1f})")
others = [f"{60 * FPS / l:.0f}" for l in peaks[1:4]]
if others:
    print(f"other pulses: {', '.join(others)} BPM")
