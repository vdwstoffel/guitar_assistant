#!/usr/bin/env python3
"""Find a book, render some of its PDF pages, and cut out every tab system.

    python3 book_pages.py "<book name or part of it>" <pages> --out OUT [--printed [--offset K]]
    python3 book_pages.py "<book name or part of it>" --track "43,44" --out OUT

<pages> are PDF page numbers (what the app's PDF viewer shows and what
Track.pdfPage stores): "21", "20-22" or "20,22,25". With --printed they are
the numbers printed on the pages instead; the book's offset (PDF page minus
printed page) is remembered in page-offsets.json once given with --offset.

--track takes tracks or videos instead of pages, comma-separated: a number is
the track/video number in the app's list, anything else is matched against
titles as whole words ("Aura Lee", "Example 2g"). The pages rendered are the
ones the app has assigned to them (pdfPage).

Writes into OUT/<book-slug>/ (printed as DIR):
    tracks.tsv                 every lesson track and lesson video: kind (track|video),
                               id, trackNumber, title, pdfPage, tempo (tracks only),
                               duration (s), markers (name@seconds), existing tabs
    p021-preview.png           whole page, small enough to read in one go
    p021-systems.png           the preview with each detected system boxed S1, S2...
    p021-s1.png ...            each system (notation + TAB + markings) at full
                               resolution, straightened -- transcribe from these
    p021.png                   the full-resolution (straightened) page, for crop.py
and prints the book, the tracks and videos already mapped to these pages, and
the files. A tab can be saved onto either kind (post_tab.py takes both ids).
"""

import argparse
import json
import re
import sqlite3
import subprocess
import sys
from difflib import SequenceMatcher
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

REPO = Path(__file__).resolve().parents[4]
DB = REPO / "prisma" / "guitar_assistant.db"
MUSIC = REPO / "music"
OFFSETS = Path(__file__).resolve().parents[1] / "page-offsets.json"
PREVIEW_WIDTH = 1000


# --- book + tracks -----------------------------------------------------------

def norm(s):
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def find_book(con, query):
    rows = con.execute(
        "select b.id, b.name, a.name, b.pdfPath from Book b join Author a on a.id = b.authorId"
    ).fetchall()
    q = norm(query)
    hits = [r for r in rows if q in norm(r[1]) or q in norm(f"{r[2]} {r[1]}")]
    if len(hits) > 1:
        exact = [r for r in hits if norm(r[1]) == q]
        hits = exact or hits
    if not hits:
        ranked = sorted(rows, key=lambda r: -SequenceMatcher(None, q, norm(r[1])).ratio())
        sys.exit("No book matches %r. Closest:\n  %s" % (query, "\n  ".join(
            f"{r[1]} ({r[2]})" for r in ranked[:5])))
    if len(hits) > 1:
        sys.exit("%r matches several books, be more specific:\n  %s" % (query, "\n  ".join(
            f"{r[1]} ({r[2]})" for r in hits)))
    return hits[0]


def load_tracks(con, book_id):
    """The book's lesson tracks and lesson videos, in book order. Both can hold
    tabs; a video has no tempo column, and its duration may be unknown."""
    tracks = con.execute(
        """select t.id, t.title, t.pdfPage, t.tempo, t.trackNumber, t.duration,
                  (select group_concat(tt.name, ' | ') from TrackTab tt where tt.trackId = t.id),
                  (select group_concat(m.name || '@' || round(m.timestamp, 1), '  ')
                     from (select * from Marker where trackId = t.id order by timestamp) m),
                  t.sortOrder
           from Track t where t.bookId = ?""",
        (book_id,),
    ).fetchall()
    videos = con.execute(
        """select v.id, coalesce(v.title, v.filename), v.pdfPage, null,
                  coalesce(v.trackNumber, v.sortOrder + 1), v.duration,
                  (select group_concat(tt.name, ' | ') from TrackTab tt where tt.bookVideoId = v.id),
                  (select group_concat(m.name || '@' || round(m.timestamp, 1), '  ')
                     from (select * from BookVideoMarker where bookVideoId = v.id order by timestamp) m),
                  v.sortOrder
           from BookVideo v where v.bookId = ?""",
        (book_id,),
    ).fetchall()
    rows = [dict(kind=kind, id=r[0], title=r[1], page=r[2], tempo=r[3], num=r[4], dur=r[5],
                 tabs=r[6] or "", markers=r[7] or "", order=r[8])
            for kind, rs in (("track", tracks), ("video", videos)) for r in rs]
    return sorted(rows, key=lambda t: (t["num"], t["order"], t["kind"]))


def fmt_dur(d, spec):
    return "" if d is None else format(d, spec)


def find_tracks(tracks, spec):
    """The tracks/videos each comma-separated selector names: a number is a
    track/video number, anything else whole words of a title. Returns
    (selector, matches) pairs, in the order given."""
    found = []
    for sel in (x.strip() for x in spec.split(",")):
        if not sel:
            continue
        q = norm(sel)
        hits = [t for t in tracks
                if (sel.isdigit() and t["num"] == int(sel)) or f" {q} " in f" {norm(t['title'])} "]
        found.append((sel, hits))
    return found


def parse_pages(spec):
    pages = []
    for part in spec.split(","):
        a, _, b = part.partition("-")
        pages += range(int(a), int(b or a) + 1)
    return pages


# --- rendering + system detection -------------------------------------------

def render(pdf, page, dpi, out_png):
    stem = out_png.with_suffix("")
    subprocess.run(
        ["pdftoppm", "-r", str(dpi), "-png", "-singlefile", "-f", str(page), "-l", str(page),
         str(pdf), str(stem)],
        check=True,
    )
    return Image.open(out_png).convert("RGB")


def row_profile(ink):
    """Mean ink per row (0..1), computed in C via a 1-px-wide BOX resize."""
    col = ink.resize((1, ink.height), Image.BOX)
    return [v / 255 for v in col.getdata()]


def ink_mask(img):
    """255 where there is any ink, 0 on paper. Staff lines in digital books
    are faint grey hairlines, so this measures COVERAGE, not darkness: a staff
    line inks ~85% of a row, a line of text ~30%. Scans have grey paper, so the
    cut-off sits a fixed step below the paper's own brightness."""
    gray = img.convert("L")
    hist = gray.histogram()
    paper = max(range(256), key=lambda v: hist[v])
    cut = max(180, min(230, paper - 40))
    return gray.point(lambda v: 255 if v < cut else 0)


def deskew(img):
    """Scanned books are tilted a few pixels per page width; staff lines then
    smear across many rows and can't be found. Pick the angle whose row
    profile is sharpest and rotate by it."""
    small = ink_mask(img).reduce(4)
    best = (0.0, -1.0)
    for i in range(-30, 31):
        angle = i / 20  # -1.5 .. 1.5 degrees
        prof = row_profile(small.rotate(angle, resample=Image.BILINEAR))
        score = sum(v * v for v in prof)
        if score > best[1]:
            best = (angle, score)
    angle = best[0]
    if angle:
        img = img.rotate(angle, resample=Image.BICUBIC, fillcolor="white")
    return img, angle


def staff_lines(ink):
    """y-centres of candidate staff lines.

    Coverage alone can't separate staff lines from dense text on scans (both
    sit around 0.3-0.6), but their SHAPE differs: a staff line is a thin peak
    (a few rows tall, standing well above the rows a few pixels away), a line
    of text is a broad band. Keep thin peaks only; group_staves then demands
    even spacing."""
    prof = row_profile(ink)
    n = len(prof)
    max_thick = max(6, int(0.0035 * n))  # ~12 rows at 300 dpi: upscaled scans draw thick lines
    peaks = []
    for y in range(2, n - 2):
        v = prof[y]
        if v < 0.3 or v < max(prof[y - 2:y + 3]):
            continue
        # the line = the run of rows about as inked as its peak
        top = bot = y
        while top > 0 and prof[top - 1] >= v - 0.12:
            top -= 1
        while bot < n - 1 and prof[bot + 1] >= v - 0.12:
            bot += 1
        if bot - top + 1 > max_thick:
            continue  # broad band: text, a filled box
        outside = max(prof[max(0, top - 2)], prof[min(n - 1, bot + 2)])
        if v - outside < 0.2:
            continue  # doesn't stand out (a line through a beam still does)
        centre = (top + bot) / 2
        if peaks and centre - peaks[-1] <= 3:
            continue  # same line
        peaks.append(centre)
    return peaks


def group_staves(lines, page_h):
    """Find staves: chains of 4-7 evenly spaced lines.

    Beams, text and P.M. dashes add stray peaks BETWEEN real staff lines, so
    lines can't be grouped one after another. Instead, every pair of nearby
    lines proposes a spacing, which is projected downwards; the chain keeps
    whichever line sits at each projected position and ignores the rest. One
    line hidden by beams/noteheads (none at its slot, but one at the next --
    or a first pair two spacings apart) is filled in. Most real lines win;
    chains may not overlap."""
    lo, hi = page_h * 0.0045, page_h * 0.0125

    def near(target, tol):
        best = min(lines, key=lambda y: abs(y - target))
        return best if abs(best - target) <= tol else None

    chains = []
    for i, a in enumerate(lines):
        for b in lines[i + 1:]:
            gap = b - a
            if gap < lo:
                continue
            if gap > 2 * hi:
                break
            starts = []
            if gap <= hi:
                starts.append(([a, b], 0))
            if lo <= gap / 2 <= hi:  # the second line is the hidden one
                starts.append(([a, a + gap / 2, b], 1))
            for chain, fills in starts:
                while len(chain) < 7:
                    sp = (chain[-1] - chain[0]) / (len(chain) - 1)
                    nxt = near(chain[-1] + sp, 0.22 * sp)
                    if nxt is not None:
                        chain.append(nxt)
                        continue
                    after = near(chain[-1] + 2 * sp, 0.22 * sp)
                    if fills == 0 and len(chain) >= 3 and after is not None:
                        chain += [chain[-1] + sp, after]
                        fills = 1
                        continue
                    break
                # a pair can start mid-staff (print rounding makes spacings
                # alternate, e.g. 20/25 px), so also extend upwards
                while len(chain) < 7:
                    sp = (chain[-1] - chain[0]) / (len(chain) - 1)
                    prv = near(chain[0] - sp, 0.22 * sp)
                    if prv is None:
                        break
                    chain.insert(0, prv)
                if len(chain) >= 4:
                    chains.append((len(chain) - fills, -fills, chain))
    chains.sort(key=lambda c: (c[0], c[1]), reverse=True)
    staves = []
    for _, _, chain in chains:
        if all(chain[-1] < s[0] or chain[0] > s[-1] for s in staves):
            staves.append(chain)
    return sorted(staves)


def find_systems(img):
    """Each TAB staff (6 lines; 4 = bass, 7 = 7-string) plus the notation staff
    right above it if there is one. Returns (top, bottom, left, right) boxes."""
    ink = ink_mask(img)
    # Half-width staves (a small figure beside text or beside a rhythm line)
    # ink too little of a full row to stand out, so look at each half too;
    # full-width finds win where they overlap.
    found = []
    for x0, x1 in ((0, 1), (0, 0.5), (0.5, 1)):
        strip = ink.crop((int(x0 * ink.width), 0, int(x1 * ink.width), ink.height))
        found += group_staves(staff_lines(strip), img.height)
    # Within half a page, a dense paragraph can ink rows as heavily as a staff
    # line. Text never has a long UNBROKEN horizontal run; staff lines do
    # (even TAB lines, between the fret numbers).
    min_run = 0.05 * img.width

    def longest_run(y):
        band = ink.crop((0, int(y) - 1, ink.width, int(y) + 2)).resize((ink.width, 1), Image.BOX)
        best = cur = 0
        for v in band.getdata():
            cur = cur + 1 if v > 80 else 0
            best = max(best, cur)
        return best

    found = [s for s in found if sum(longest_run(y) >= min_run for y in s) >= 3]
    staves = []
    for s in sorted(found, key=len, reverse=True):
        if all(s[-1] < t[0] or s[0] > t[-1] for t in staves):
            staves.append(s)
    staves.sort()
    # Pair by position and spacing, not by line count: a staff sitting right
    # above a wider-spaced staff is its notation staff, even when a hidden
    # line or a ledger line makes it count 4 or 6.
    def spacing(st):
        return (st[-1] - st[0]) / (len(st) - 1)

    boxes, k = [], 0
    while k < len(staves):
        s = staves[k]
        t = staves[k + 1] if k + 1 < len(staves) else None
        # (fret numbers can break a TAB line badly enough to lose it, so a
        # wider-spaced staff under a notation staff counts as TAB at any
        # line count, and its box is sized for six lines)
        if t is not None:
            h = 5 * spacing(t)
            if t[0] - s[-1] < 2.5 * h and spacing(s) < 0.9 * spacing(t):
                boxes.append([s[0] - 0.9 * h, max(t[-1], t[0] + h) + 0.85 * h, t])
                k += 2
                continue
        if len(s) in (4, 6, 7):
            # rhythm-tab-only staves carry chord names, pick strokes and
            # ending brackets above them, so they get more headroom
            h = s[-1] - s[0]
            boxes.append([s[0] - 1.4 * h, s[-1] + 0.85 * h, s])
        k += 1
    # don't let neighbouring systems overlap: split the gap between them
    for a, b in zip(boxes, boxes[1:]):
        if a[1] > b[0]:
            mid = (a[2][-1] + b[0] + 0.9 * (b[2][-1] - b[2][0])) / 2
            a[1] = min(a[1], mid)
            b[0] = max(b[0], mid)
    out = []
    for top, bottom, s in boxes:
        y = int(s[len(s) // 2])
        row = ink.crop((0, y - 1, img.width, y + 2)).resize((img.width, 1), Image.BOX)
        xs = [x for x, v in enumerate(row.getdata()) if v > 100]
        left, right = (xs[0], xs[-1]) if xs else (0, img.width)
        pad = int(0.02 * img.width)
        out.append((max(0, int(top)), min(img.height, int(bottom)),
                    max(0, left - pad), min(img.width, right + pad)))
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("book")
    ap.add_argument("pages", nargs="?")
    ap.add_argument("--track", help="tracks/videos instead of pages: numbers or title words, "
                                    "comma-separated; renders the pages the app assigned to them")
    ap.add_argument("--out", required=True, help="output dir (use the session scratchpad)")
    ap.add_argument("--printed", action="store_true",
                    help="<pages> are printed page numbers, not PDF pages")
    ap.add_argument("--offset", type=int,
                    help="with --printed: PDF page minus printed page; saved for the book")
    ap.add_argument("--dpi", type=int, default=300)
    a = ap.parse_args()
    if bool(a.pages) == bool(a.track):
        ap.error("give either <pages> or --track")
    if a.track and a.printed:
        ap.error("--track uses the pages assigned in the app; --printed does not apply")

    con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
    book_id, book, author, pdf_rel = find_book(con, a.book)
    tracks = load_tracks(con, book_id)
    if not pdf_rel:
        sys.exit(f"{book} ({author}) has no PDF in the app.")
    pdf = MUSIC / pdf_rel
    info = subprocess.run(["pdfinfo", str(pdf)], capture_output=True, text=True).stdout
    page_count = int(re.search(r"Pages:\s+(\d+)", info).group(1))
    offsets = json.loads(OFFSETS.read_text()) if OFFSETS.exists() else {}
    if a.offset is not None:
        offsets[book_id] = {"book": book, "offset": a.offset}
        OFFSETS.write_text(json.dumps(offsets, indent=2, ensure_ascii=False) + "\n")
    offset = offsets.get(book_id, {}).get("offset")
    out = Path(a.out) / norm(book).replace(" ", "-")
    out.mkdir(parents=True, exist_ok=True)
    with open(out / "tracks.tsv", "w") as f:
        f.write("kind\tid\ttrackNumber\ttitle\tpdfPage\ttempo\tduration\tmarkers\ttabs\n")
        for t in tracks:
            f.write(f"{t['kind']}\t{t['id']}\t{t['num']}\t{t['title']}\t{t['page'] or ''}\t{t['tempo'] or ''}\t"
                    f"{fmt_dur(t['dur'], '.1f')}\t{t['markers']}\t{t['tabs']}\n")

    if a.track:
        found = find_tracks(tracks, a.track)
        print(f"FOUND  (pages as assigned in the app: check each page shows the exercise)")
        for sel, hits in found:
            if not hits:
                print(f"  {sel!r}: no track or video by that number or title -- match it in "
                      f"{out / 'tracks.tsv'} (step 2) or ask the user for the page")
            for t in hits:
                where = f"p{t['page']}" if t["page"] else "NO PAGE assigned -- ask the user"
                print(f"  {sel!r}: {t['kind']} #{t['num']} {t['title']}  {where}  id={t['id']}")
        pages = sorted({t["page"] for _, hits in found for t in hits if t["page"]})
        if not pages:
            sys.exit("Nothing to render: no page found for any of them.")
        print()
    else:
        pages = parse_pages(a.pages)
    if a.printed:
        if offset is None:
            sys.exit(f"No page offset saved for {book}. Run once without --printed on page "
                     f"{pages[0]}, read the number printed on that page, then re-run with "
                     f"--printed --offset <{pages[0]} minus that number>.")
        printed, pages = pages, [p + offset for p in pages]
    bad = [p for p in pages if not 1 <= p <= page_count]
    if bad:
        sys.exit(f"Pages {bad} out of range: the PDF has {page_count} pages.")

    mapped = sum(1 for t in tracks if t["page"])
    print(f"BOOK   {book} ({author})  id={book_id}")
    print(f"PDF    {pdf}  ({page_count} pages)")
    kinds = ", ".join(f"{sum(t['kind'] == k for t in tracks)} {k}s" for k in ("track", "video")
                      if any(t["kind"] == k for t in tracks)) or "none"
    print(f"TRACKS {kinds} ({mapped} mapped to a page) -> {out / 'tracks.tsv'}")
    print(f"DIR    {out}")
    page_list = ", ".join(map(str, pages))
    if a.printed:
        print(f"PAGES  printed {a.pages} = PDF {', '.join(map(str, pages))} (offset {offset:+d})")
    elif offset is not None:
        print(f"PAGES  PDF {page_list} = printed {', '.join(str(p - offset) for p in pages)}")
    else:
        print(f"PAGES  PDF {page_list}")

    lo, wanted = min(pages), set(pages)
    on_pages = [t for t in tracks if t["page"] in wanted]
    before = [t for t in tracks if t["page"] and t["page"] < lo]
    if before:
        last = max(t["page"] for t in before)
        on_pages = [t for t in before if t["page"] == last] + on_pages
    if on_pages:
        print("\nTracks and videos mapped to these pages (the first may only start before them):")
        for t in on_pages:
            tabs = f"  tabs: {t['tabs']}" if t["tabs"] else ""
            marks = f"  markers: {t['markers']}" if t["markers"] else ""
            dur = f"  ({fmt_dur(t['dur'], '.0f')} s)" if t["dur"] is not None else ""
            print(f"  p{t['page']:<4} {t['kind']:<5} #{t['num']:<4} {t['title']}{dur}  id={t['id']}{tabs}{marks}")
    else:
        print("\nNo tracks or videos mapped to these pages: match the labels printed on the page"
              " against tracks.tsv.")

    for p in pages:
        hires = out / f"p{p:03d}.png"
        img, angle = deskew(render(pdf, p, a.dpi, hires))
        img.save(hires)
        scale = PREVIEW_WIDTH / img.width
        preview = img.resize((PREVIEW_WIDTH, int(img.height * scale)), Image.LANCZOS)
        preview.save(out / f"p{p:03d}-preview.png")
        systems = find_systems(img)
        boxed = preview.copy()
        draw = ImageDraw.Draw(boxed)
        print(f"\nPAGE {p}" + (f"  (straightened {angle:+.2f} deg)" if angle else ""))
        print(f"  preview  {out / f'p{p:03d}-preview.png'}")
        for i, (top, bottom, left, right) in enumerate(systems, 1):
            crop = out / f"p{p:03d}-s{i}.png"
            img.crop((left, top, right, bottom)).save(crop)
            box = [v * scale for v in (left, top, right, bottom)]
            draw.rectangle(box, outline=(220, 0, 0), width=3)
            draw.text((box[0] + 4, box[1] + 2), f"S{i}", fill=(220, 0, 0))
            print(f"  S{i}       {crop}  (y {top / img.height:.2f}-{bottom / img.height:.2f})")
        boxed.save(out / f"p{p:03d}-systems.png")
        print(f"  systems  {out / f'p{p:03d}-systems.png'}" if systems else
              "  no tab systems detected -- read the preview, cut with crop.py")


if __name__ == "__main__":
    main()
