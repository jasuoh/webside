"""Build the data files the page uses.

    python3 tools/build_data.py /path/to/jasuoh/test_maps

Reads the GeoPackages of the shade-routing pipeline plus the recorded program
output in tools/input/, writes src/data/*.json. Standard library only.
Coordinates: decimetres from the centre, x = east, y = north (EPSG:25832).
"""
import json
import math
import re
import sqlite3
import struct
import sys
from collections import defaultdict, deque
from pathlib import Path

HERE = Path(__file__).parent
OUT = HERE.parent / "src" / "data"
E0, N0, R = 515560.0, 5443235.0, 820.0
PAC = (330.0, 90.0, 270.0)  # centre x, y and radius of the Pac-Man streets


def wkb(blob):
    """Yield (type, rings-or-points) for each simple geometry in a gpkg blob."""
    env = [0, 32, 48, 48, 64][(blob[3] >> 1) & 7]
    buf, pos = blob, 8 + env

    def geom(pos):
        en = "<" if buf[pos] else ">"
        kind = struct.unpack_from(en + "I", buf, pos + 1)[0]
        pos += 5
        dim = 2 + (1 if kind // 1000 in (1, 2) else 2 if kind // 1000 == 3 else 0)
        kind %= 1000

        def points(pos, n):
            v = struct.unpack_from(f"{en}{n * dim}d", buf, pos)
            return [(v[i] - E0, v[i + 1] - N0) for i in range(0, n * dim, dim)], pos + 8 * n * dim

        def count(pos):
            return struct.unpack_from(en + "I", buf, pos)[0], pos + 4

        if kind == 1:
            pts, pos = points(pos, 1)
            return [(1, pts[0])], pos
        if kind == 2:
            n, pos = count(pos)
            pts, pos = points(pos, n)
            return [(2, pts)], pos
        if kind == 3:
            n, pos = count(pos)
            rings = []
            for _ in range(n):
                m, pos = count(pos)
                ring, pos = points(pos, m)
                rings.append(ring)
            return [(3, rings)], pos
        n, pos = count(pos)
        out = []
        for _ in range(n):
            part, pos = geom(pos)
            out += part
        return out, pos

    return geom(pos)[0]


def simplify(pts, tol):
    """Douglas-Peucker on an open polyline."""
    if len(pts) < 3:
        return pts
    (ax, ay), (bx, by) = pts[0], pts[-1]
    length = math.hypot(bx - ax, by - ay)
    best, at = 0.0, 0
    for i, (x, y) in enumerate(pts[1:-1], 1):
        d = (abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length
             if length > 1e-6 else math.hypot(x - ax, y - ay))
        if d > best:
            best, at = d, i
    if best <= tol:
        return [pts[0], pts[-1]]
    return simplify(pts[:at + 1], tol)[:-1] + simplify(pts[at:], tol)


def simplify_ring(ring, tol):
    ring = ring[:-1] if ring[0] == ring[-1] else ring
    far = max(range(len(ring)), key=lambda i: math.dist(ring[0], ring[i]))
    pts = simplify(ring[:far + 1], tol)[:-1] + simplify(ring[far:] + ring[:1], tol)[:-1]
    # the start vertex may itself be collinear
    out = []
    for i, p in enumerate(pts):
        a, b = pts[i - 1], pts[(i + 1) % len(pts)]
        area = abs((b[0] - a[0]) * (p[1] - a[1]) - (p[0] - a[0]) * (b[1] - a[1]))
        if area / max(math.dist(a, b), 1e-6) > tol:
            out.append(p)
    return out


def dm(pts):
    return [round(v * 10) for p in pts for v in p]


def buildings(db):
    out = []
    for geom, height, roof in db.execute("select geom, height, roof_type from buildings"):
        for _, rings in wkb(geom):
            ring = rings[0]
            cx = sum(p[0] for p in ring) / len(ring)
            cy = sum(p[1] for p in ring) / len(ring)
            if math.hypot(cx, cy) > R - 12 or (height or 0) < 2:
                continue
            pts = simplify_ring(ring, 0.6)
            if len(pts) < 3:
                continue
            gable = 1 if roof in ("3100", "3200", "3300") and len(pts) == 4 else 0
            out.append([round(height * 10), gable] + dm(pts))
    return out


def streets(db):
    seen, out, graph = set(), [], []
    width = {"primary": 9, "secondary": 8, "tertiary": 7, "residential": 5.5,
             "living_street": 5, "unclassified": 5, "pedestrian": 5, "service": 3}
    for geom, u, v, way in db.execute("select geom, u, v, highway from edges"):
        for _, pts in wkb(geom):
            mid = pts[len(pts) // 2]
            if math.hypot(*mid) > R - 5 or any(math.hypot(*p) > R - 2 for p in pts):
                continue
            key = (min(u, v), max(u, v), round(mid[0] + mid[1])) if len(pts) % 2 else \
                  (min(u, v), max(u, v), len(pts))
            if key in seen:
                continue
            seen.add(key)
            kind = way.split(";")[0]
            pts = simplify(pts, 0.5)
            out.append([round(width.get(kind, 1.8) * 10)] + dm(pts))
            if kind in width and kind != "service" and all(
                    math.hypot(p[0] - PAC[0], p[1] - PAC[1]) < PAC[2] for p in pts):
                graph.append((u, v, pts))
    return out, graph


def pac_graph(edges):
    """Largest connected part, with dead ends trimmed so the chase flows."""
    while True:
        deg = defaultdict(int)
        for u, v, _ in edges:
            deg[u] += 1
            deg[v] += 1
        keep = [e for e in edges if deg[e[0]] > 1 and deg[e[1]] > 1 and e[0] != e[1]]
        if len(keep) == len(edges):
            break
        edges = keep
    adj = defaultdict(set)
    for u, v, _ in edges:
        adj[u].add(v)
        adj[v].add(u)
    best, seen = set(), set()
    for start in adj:
        if start in seen:
            continue
        part, queue = {start}, deque([start])
        while queue:
            for n in adj[queue.popleft()]:
                if n not in part:
                    part.add(n)
                    queue.append(n)
        seen |= part
        best = max(best, part, key=len)
    ids = {n: i for i, n in enumerate(sorted(best))}
    return {"nodes": len(ids),
            "edges": [[ids[u], ids[v]] + dm(p) for u, v, p in edges if u in ids]}


def utm(lon, lat):
    """WGS84 to UTM zone 32 (Krueger series)."""
    f = 1 / 298.257223563
    n = f / (2 - f)
    a = 6378137 / (1 + n) * (1 + n * n / 4)
    al = [n / 2 - 2 * n**2 / 3, 13 * n**2 / 48]
    phi, lam = math.radians(lat), math.radians(lon - 9)
    s = 2 * math.sqrt(n) / (1 + n)
    t = math.sinh(math.atanh(math.sin(phi)) - s * math.atanh(s * math.sin(phi)))
    xi, eta = math.atan2(t, math.cos(lam)), math.atanh(math.sin(lam) / math.hypot(1, t))
    e = eta + sum(c * math.cos(2 * j * xi) * math.sinh(2 * j * eta) for j, c in enumerate(al, 1))
    nn = xi + sum(c * math.sin(2 * j * xi) * math.cosh(2 * j * eta) for j, c in enumerate(al, 1))
    return 500000 + 0.9996 * a * e - E0, 0.9996 * a * nn - N0


def clip_disc(ring, r):
    """Sutherland-Hodgman against a 96-gon."""
    for k in range(96):
        ang = 2 * math.pi * (k + 0.5) / 96
        nx, ny, d = math.cos(ang), math.sin(ang), r
        out = []
        for i, q in enumerate(ring):
            p = ring[i - 1]
            dp, dq = d - p[0] * nx - p[1] * ny, d - q[0] * nx - q[1] * ny
            if (dp >= 0) != (dq >= 0):
                t = dp / (dp - dq)
                out.append((p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])))
            if dq >= 0:
                out.append(q)
        ring = out
        if not ring:
            break
    return ring


def water():
    out = {"outer": [], "inner": []}
    for path in sorted((HERE / "input").glob("water_*.json")):
        els = json.loads(path.read_text())["elements"]
        node = {e["id"]: utm(e["lon"], e["lat"]) for e in els if e["type"] == "node"}
        way = {e["id"]: e["nodes"] for e in els if e["type"] == "way"}
        rel = next(e for e in els if e["type"] == "relation")
        for role in out:
            parts = [list(way[m["ref"]]) for m in rel["members"]
                     if m["role"] == role and m["ref"] in way]
            while parts:
                ring = parts.pop()
                while ring[0] != ring[-1]:
                    for i, p in enumerate(parts):
                        if ring[-1] in (p[0], p[-1]):
                            ring += (p if p[0] == ring[-1] else p[::-1])[1:]
                            parts.pop(i)
                            break
                    else:
                        break
                ring = clip_disc([node[n] for n in ring[:-1]], R - 1)
                if len(ring) > 2:
                    out[role].append(dm(simplify_ring(ring + ring[:1], 0.8)))
    return out


def drones():
    """Per drone: its position [x, y] in grid units after every turn."""
    text = (HERE / "input" / "map_city_grid.txt").read_text()
    zone = {m[2]: (int(m[3]), int(m[4]), m[5] or "") for m in re.finditer(
        r"^(start_hub|end_hub|hub): (\S+) (\S+) (\S+) ?(.*)$", text, re.M)}
    start = re.search(r"^start_hub: (\S+)", text, re.M)[1]
    count = int(re.search(r"nb_drones: (\d+)", text)[1])
    turns = (HERE / "input" / "drones_city_grid.txt").read_text().split("\n")
    pos = {d: zone[start][:2] for d in range(1, count + 1)}
    track = {d: [*p] for d, p in pos.items()}
    for line in filter(None, turns):
        for move in line.split():
            d, *to = move.split("-")
            ends = [zone[z] for z in to]
            pos[int(d[1:])] = tuple(sum(e[i] for e in ends) / len(ends) for i in (0, 1))
        for d, p in pos.items():
            track[d] += p
    links = [[*zone[a][:2], *zone[b][:2]] for a, b in
             re.findall(r"^connection: ([^\s-]+)-([^\s-]+)", text, re.M)]
    return {"turns": len([t for t in turns if t]), "tracks": list(track.values()),
            "zones": [[z[0], z[1], int("blocked" in z[2]), int("restricted" in z[2])]
                      for z in zone.values()], "links": links}


def codexion():
    """Turn recorded logs into [coder, state, start, end] bars."""
    out = {}
    for path in sorted((HERE / "input").glob("codexion_*.log")):
        bars, now, end = [], {}, 0
        for line in path.read_text().splitlines():
            t, coder, what = line.split(" ", 2)
            t, coder, end = int(t), int(coder), int(t)
            state = {"is compiling": "c", "is debugging": "d", "is refactoring": "r",
                     "burned out": "x"}.get(what)
            if not state:
                continue
            if coder in now:
                s, since = now[coder]
                # refactoring takes 100 ms; what follows is waiting for dongles
                bars.append([coder, s, since, min(t, since + 100) if s == "r" else t])
            now[coder] = (state, t)
        stop = end + 200 if "_5_800" in path.name else end
        bars += [[c, s, t, min(stop, t + (200 if s == "c" else 100))] for c, (s, t) in now.items()]
        out[path.stem.removeprefix("codexion_")] = {"end": end, "bars": bars}
    return out


def main():
    src = Path(sys.argv[1]) / "output"
    houses = buildings(sqlite3.connect(src / "buildings_heights.gpkg"))
    ways, graph = streets(sqlite3.connect(src / "edges_shade.gpkg"))
    trees = [[round(x * 10), round(y * 10), round((crown or 5) * 10), round((h or 8) * 10)]
             for g, crown, h in sqlite3.connect(src / "trees.gpkg").execute(
                 "select geom, crown_d, height from trees")
             for _, (x, y) in wkb(g) if math.hypot(x, y) < R - 8]
    routes = {}
    for name, g in sqlite3.connect(src / "route_demo.gpkg").execute(
            "select route, geom from route_demo"):
        routes[name] = [dm(simplify(p, 0.4)) for _, p in wkb(g)]
    OUT.mkdir(parents=True, exist_ok=True)
    pac = pac_graph(graph)
    files = {"city": {"r": R, "buildings": houses, "streets": ways, "trees": trees,
                      "water": water(), "routes": routes, "pac": pac},
             "drones": drones(), "codexion": codexion()}
    for name, data in files.items():
        path = OUT / f"{name}.json"
        path.write_text(json.dumps(data, separators=(",", ":")))
        print(name, f"{path.stat().st_size / 1024:.0f} KB")
    print(len(houses), "buildings,", sum(h[1] for h in houses), "gabled,", len(ways), "streets,",
          len(trees), "trees, pac", pac["nodes"], "nodes", len(pac["edges"]), "edges, routes",
          {k: len(v) for k, v in routes.items()}, "water",
          {k: [len(r) for r in v] for k, v in files["city"]["water"].items()},
          "drone turns", files["drones"]["turns"])


main()
