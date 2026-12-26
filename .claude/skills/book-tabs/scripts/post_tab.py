#!/usr/bin/env python3
"""Save a validated AlphaTex tab onto a lesson track or lesson video in the running app.

    python3 post_tab.py <track id | video id> "<tab name>" tab.tex [--page N] [--set-page N] [--replace] [--dry-run]

- runs validate_alphatex.mjs first and refuses to save a failing tab
- takes the tab's tempo from its `\\tempo N` line (the app stores both)
- refuses to overwrite a tab of the same name on that track or video unless --replace
- --page N sets THIS TAB's own PDF page (the page the exercise is printed on),
  also on --replace. A tab book (Practise from tabs) lists its tabs by it.
- --set-page N is different: it records the PDF page on the TRACK or VIDEO, only
  if that has none yet, so later lookups by page find it straight away
Talks to http://localhost:3000 (the Docker app) with urllib -- never curl
from zsh, which mangles the backslashes in AlphaTex.
"""

import argparse
import json
import re
import sqlite3
import subprocess
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[3]
BASE = "http://localhost:3000"

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("track_id", help="a Track or BookVideo id from tracks.tsv")
ap.add_argument("name")
ap.add_argument("tex")
ap.add_argument("--page", type=int,
                help="the TAB's own PDF page (set after saving, also with --replace)")
ap.add_argument("--set-page", type=int,
                help="the TRACK's or VIDEO's PDF page, only if it has none yet (not the tab's)")
ap.add_argument("--replace", action="store_true")
ap.add_argument("--dry-run", action="store_true")
a = ap.parse_args()


def call(method, path, body=None):
    req = urllib.request.Request(
        BASE + path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or "null")


con = sqlite3.connect(f"file:{REPO / 'prisma' / 'guitar_assistant.db'}?mode=ro", uri=True)
kind = "track"
row = con.execute(
    "select t.title, t.pdfPage, b.name, b.id from Track t join Book b on b.id = t.bookId where t.id = ?",
    (a.track_id,),
).fetchone()
if not row:
    kind = "video"
    row = con.execute(
        "select coalesce(v.title, v.filename), v.pdfPage, b.name, b.id"
        " from BookVideo v join Book b on b.id = v.bookId where v.id = ?",
        (a.track_id,),
    ).fetchone()
if not row:
    sys.exit(f"No track or video with id {a.track_id}")
title, page, book, book_id = row
# The tab routes, and the route that records the PDF page, for each kind.
if kind == "track":
    TABS = f"/api/tracks/{a.track_id}/tabs"
    OWNER = f"/api/tracks/{a.track_id}"
else:
    TABS = f"/api/books/{book_id}/videos/{a.track_id}/tabs"
    OWNER = f"/api/books/{book_id}/videos/{a.track_id}"

tex = Path(a.tex).read_text()
m = re.search(r"\\tempo\s+\(?\s*(\d+)", tex)
if not m:
    sys.exit("The tab has no \\tempo line; add one (the app plays tabs at their own tempo).")
tempo = int(m.group(1))

check = subprocess.run(["node", str(HERE / "validate_alphatex.mjs"), a.tex], capture_output=True, text=True)
print(check.stdout.rstrip())
if check.returncode != 0:
    sys.exit("Not saved: fix the problems above first.")

existing = {t["name"]: t for t in call("GET", TABS)}
clash = existing.get(a.name)
if clash and not a.replace:
    sys.exit(f'Not saved: "{title}" already has a tab named "{a.name}". '
             "Pick another name, or pass --replace to overwrite it.")

action = "replace" if clash else "create"
print(f'{action}: "{a.name}" (tempo {tempo}) on {kind} "{title}" -- {book}')
if a.page:
    old = clash.get("pdfPage") if clash else None
    print(f"tab page: {'empty' if old is None else old} -> PDF page {a.page}")
if a.set_page:
    if page is None:
        page_note = f"{kind} page: empty -> PDF page {a.set_page}"
    elif page == a.set_page:
        page_note = f"{kind} page: already {page}"
    else:
        page_note = f"{kind} page: stays {page} (already set; you passed {a.set_page})"
    print(page_note)
if a.dry_run:
    print("dry run: nothing saved")
    sys.exit(0)

if clash:
    tab = call("PATCH", f"{TABS}/{clash['id']}", {"alphatex": tex, "tempo": tempo})
else:
    tab = call("POST", TABS, {"name": a.name, "alphatex": tex, "tempo": tempo})
print(f"saved: tab id {tab['id']}")

if a.set_page and page is None:
    call("PATCH", OWNER, {"pdfPage": a.set_page})
    print(f"{kind} page set to PDF page {a.set_page}")

if a.page:
    call("PATCH", f"{TABS}/{tab['id']}", {"pdfPage": a.page})
    print(f'tab "{a.name}" page set to PDF page {a.page}')
