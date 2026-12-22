"""Cut the state shapes into triangles so the cube's map can be filled with colour.

Run by hand if docs/topojson/usa_110m.json ever changes:
    pip install mapbox-earcut numpy
    python pipeline/make_floor.py
Writes docs/topojson/usa_floor.json. Alaska and Hawaii are left out; the page
shows them as labelled markers beside the mainland.
"""
import json
from pathlib import Path

import mapbox_earcut as earcut
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
topo = json.loads((ROOT / "docs/topojson/usa_110m.json").read_text())
sx, sy = topo["transform"]["scale"]
tx, ty = topo["transform"]["translate"]

arcs = []
for arc in topo["arcs"]:
    px = py = 0
    pts = []
    for dx, dy in arc:
        px += dx
        py += dy
        pts.append((px * sx + tx, py * sy + ty))
    arcs.append(pts)


def ring(ids):
    out = []
    for i in ids:
        pts = arcs[i] if i >= 0 else arcs[~i][::-1]
        out.extend(pts if not out else pts[1:])
    if out[0] == out[-1]:
        out.pop()
    return out


def area(pts):
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]))) / 2


states, xs, ys, tri, owner = [], [], [], [], []
for g in topo["objects"]["subunits"]["geometries"]:
    code = g["id"]
    if code in ("AK", "HI"):
        continue
    polys = [g["arcs"]] if g["type"] == "Polygon" else g["arcs"]
    for poly in polys:
        rings = [ring(r) for r in poly]
        pts = np.array([p for r in rings for p in r], dtype=np.float64)
        ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
        faces = earcut.triangulate_float64(pts, ends).reshape(-1, 3)
        want = area(rings[0]) - sum(area(r) for r in rings[1:])
        got = sum(area([tuple(pts[a]), tuple(pts[b]), tuple(pts[c])]) for a, b, c in faces)
        assert abs(got - want) <= 1e-6 * max(want, 1e-9) + 1e-9, (code, got, want)
        base = len(xs)
        xs += [round(float(p[0]), 3) for p in pts]
        ys += [round(float(p[1]), 3) for p in pts]
        if code not in states:
            states.append(code)
        for a, b, c in faces:
            tri.append([base + int(a), base + int(b), base + int(c)])
            owner.append(states.index(code))

out = {"states": states, "x": xs, "y": ys, "i": [t[0] for t in tri], "j": [t[1] for t in tri], "k": [t[2] for t in tri], "face": owner}
dest = ROOT / "docs/topojson/usa_floor.json"
dest.write_text(json.dumps(out, separators=(",", ":")))
print(f"wrote {dest.relative_to(ROOT)}: {len(states)} states, {len(xs)} points, {len(tri)} triangles, {dest.stat().st_size:,} bytes")
