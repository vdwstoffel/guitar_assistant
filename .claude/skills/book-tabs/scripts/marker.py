#!/usr/bin/env python3
"""Markers on a lesson track, through the app's API (http://localhost:3000).

  marker.py list   <trackId>
  marker.py add    <trackId> "<name>" <seconds>      refuses a name the track already has
  marker.py update <trackId> "<name>" <seconds> [--rename NEW]   move (and rename) by name
  marker.py rename <trackId> "<old name>" "<new name>"

Run from the repo root (reads prisma/guitar_assistant.db read-only for listing).
"""
import json, sqlite3, sys, urllib.request

BASE = "http://localhost:3000"
DB = "prisma/guitar_assistant.db"

def call(method, path, body=None):
    req = urllib.request.Request(BASE + path, method=method,
        data=None if body is None else json.dumps(body).encode(),
        headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or b"null")

def markers(track):
    con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
    rows = con.execute("select id, name, timestamp from Marker where trackId=? order by timestamp", (track,)).fetchall()
    con.close()
    return rows

def find(track, name):
    hits = [r for r in markers(track) if r[1] == name]
    if not hits:
        sys.exit(f"no marker named {name!r} on this track")
    if len(hits) > 1:
        sys.exit(f"{len(hits)} markers named {name!r}; fix by hand")
    return hits[0]

a = sys.argv[1:]
if not a:
    sys.exit(__doc__)
cmd, track = a[0], a[1]
if cmd == "list":
    for mid, name, ts in markers(track):
        print(f"{ts:9.2f}  {name}  ({mid})")
elif cmd == "add":
    name, ts = a[2], float(a[3])
    if any(r[1] == name for r in markers(track)):
        sys.exit(f"marker {name!r} exists; use update")
    m = call("POST", "/api/markers", {"trackId": track, "name": name, "timestamp": ts})
    print(f"added {m['name']} @ {m['timestamp']:.2f}")
elif cmd == "update":
    name, ts = a[2], float(a[3])
    new = a[a.index("--rename") + 1] if "--rename" in a else None
    mid, old, oldts = find(track, name)
    body = {"timestamp": ts}
    if new:
        body["name"] = new
    m = call("PUT", f"/api/markers/{mid}", body)
    print(f"moved {old} @ {oldts:.2f} -> {m['name']} @ {m['timestamp']:.2f}")
elif cmd == "rename":
    mid, old, ts = find(track, a[2])
    m = call("PUT", f"/api/markers/{mid}", {"name": a[3]})
    print(f"renamed {old} -> {m['name']} @ {ts:.2f}")
else:
    sys.exit(__doc__)
